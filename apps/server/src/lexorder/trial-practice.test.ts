import { afterEach, expect, mock, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import type { TrialPracticeProgress, TrialPracticeStepId } from "@legalwork/types/lexorder-trial-practice";
import type { SqliteHandle } from "../runtime-db.js";
import type { Actor, ServerConfig, WorkspaceInfo } from "../types.js";
import { ApiError } from "../errors.js";
import { matchRoute, type RequestContext, type Route } from "../routes/registry.js";
import { resolveWorkspaceFile } from "../project-storage-paths.js";

// Only track real SQLite handles so isolated Windows profiles can be removed.
const database = await import("../runtime-db.js"), openDatabase = database.openSqlite;
const handles = new Set<SqliteHandle>();
mock.module("../runtime-db.js", () => ({ ...database, async openSqlite(path: string) {
  const handle = await openDatabase(path);
  let closed = false;
  const tracked: SqliteHandle = { ...handle, close() { if (closed) return; closed = true; handles.delete(tracked); handle.close(); } };
  handles.add(tracked); return tracked;
} }));
const { closeCloudPluginConfig } = await import("../cloud-plugins.js");
const { closeRuntimeOpencodeConfig } = await import("../runtime-opencode-config-store.js");
const { closeEigenweltConnectionForTests } = await import("../eigenwelt-connection-store.js");
const { resetOrgPolicyRuntimeForTests } = await import("../org-policy.js");
const { getLexorderEngineRuntime } = await import("./engine/runtime.js");
const { openTrialCase, trialCaseReceiptPath } = await import("./trial-case.js");
const { readTrialPractice, trialSmsText, trialServiceDate } = await import("./trial-practice.js");
const { registerTrialPracticeRoutes } = await import("./trial-practice-routes.js");
const { readPersonalLegalPreference, writePersonalLegalPreference } = await import("./personal-preferences.js");
const { readEvidenceView, writeEvidenceList } = await import("./evidence/store.js");
const { snapshotEvidenceSources } = await import("./evidence/sources.js");
const { buildEvidencePdf } = await import("./evidence/bundle.js");
const { createEvidenceBundleMap, evidenceExportNames, evidenceMetadataPath, writeEvidenceBundleMap } = await import("./evidence/bundle-map.js");
const { renderEvidenceCatalog } = await import("./evidence/catalog-export.js");
const { renderEvidenceCatalogXlsx } = await import("./evidence/catalog-xlsx.js");
const { readMatterFacts, writeMatterFacts } = await import("./matter/store.js");
const { generateDocumentDraft, listDocumentDrafts } = await import("./drafting/service.js");
const { readCiteCheck, runCiteCheck } = await import("./cite-check/service.js");
const { ingestCourtSms, assignCourtSms, reviewCourtSmsCandidate, registerCourtSmsCandidate, listCourtSmsCandidates } = await import("./sms/suggestions.js");
const { parseSingleCourtSms } = await import("./sms/parser.js");
const { updateServiceRecord, listServiceRecords } = await import("./service-records/store.js");
const { calendarStore } = await import("../calendar/store.js");
const { startServer } = await import("../server.js");
const profiles: ServerConfig[] = [], roots: string[] = [], restores: (() => void)[] = [];
const owner: Actor = { type: "host", scope: "owner" };
const sha256 = (value: Uint8Array | string) => createHash("sha256").update(value).digest("hex");
const practiceStep = (progress: TrialPracticeProgress, id: TrialPracticeStepId) => {
  const step = progress.steps.find(value => value.id === id); if (!step) throw new Error("Missing practice step " + id); return step;
};

afterEach(async () => {
  for (const config of profiles.splice(0)) {
    await getLexorderEngineRuntime(config).closeAll();
    await Promise.all([closeCloudPluginConfig(config), closeRuntimeOpencodeConfig(config), closeEigenweltConnectionForTests(config), resetOrgPolicyRuntimeForTests(config)]);
  }
  for (const handle of handles) handle.close();
  Bun.gc(true);
  for (const root of roots.splice(0)) {
    if (dirname(resolve(root)) !== resolve(tmpdir()) || !basename(root).startsWith("lexorder-trial-progress-")) throw new Error("Unexpected cleanup directory");
    await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 30 });
  }
  for (const restore of restores.splice(0).reverse()) restore();
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-trial-progress-")); roots.push(root);
  for (const [key, value] of Object.entries({ LEGALWORK_RUNTIME_DB: join(root, "runtime.sqlite"), XDG_CONFIG_HOME: join(root, "config"), LEGALWORK_DATA_DIR: join(root, "data"), LEGALWORK_PROJECTS_DIR: join(root, "legacy-projects") })) {
    const previous = process.env[key]; process.env[key] = value;
    restores.push(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host",
    configPath: join(root, "server.json"), projectsDirectory: join(root, "projects"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false };
  profiles.push(config);
  return { root, config, async trial() {
    const opened = await openTrialCase(config);
    const workspace = config.workspaces.find(value => value.id === opened.workspaceId); if (!workspace) throw new Error("Trial factory did not register its workspace");
    return workspace;
  } };
}

/** Use the worker's public pure functions under Bun; Node worker execution is a separate acceptance. */
let exportNumber = 0;
async function actualEvidenceExport(workspace: WorkspaceInfo) {
  const { list } = await readEvidenceView(workspace);
  const createdAt = new Date().toISOString(), exportId = randomUUID(), relativeFolder = `证据导出/20261210-第${++exportNumber}次`;
  const sources = await snapshotEvidenceSources(workspace, list.items);
  const pdf = await buildEvidencePdf(sources, list.pageNumberPosition, createdAt, { includeSeparators: list.includeSeparators });
  const map = createEvidenceBundleMap(workspace, list, await readMatterFacts(workspace.path), pdf, createdAt, exportId, relativeFolder);
  const catalog = renderEvidenceCatalog(map), excel = renderEvidenceCatalogXlsx(map);
  const folder = resolveWorkspaceFile(workspace, relativeFolder).path;
  await mkdir(folder, { recursive: true });
  await Promise.all([
    writeFile(join(folder, evidenceExportNames.pdf), pdf.bytes), writeFile(join(folder, evidenceExportNames.word), catalog.bytes),
    writeFile(join(folder, evidenceExportNames.excel), excel), writeFile(join(folder, evidenceExportNames.map), JSON.stringify(map)),
  ]);
  await writeEvidenceBundleMap(workspace, map);
  return { map, folder, pdf: pdf.bytes, word: catalog.bytes, excel };
}

async function actualDraft(workspace: WorkspaceInfo) {
  return generateDocumentDraft(workspace, { draftId: randomUUID(), templateId: "civil-complaint-elements", generatedByAi: false,
    fields: { court: "合成演练法院（不存在）", cause: "合成买卖合同纠纷", plaintiffs: [{ name: "合成原告", details: "合成主体，全部资料虚构。" }],
      defendants: [{ name: "合成被告", details: "合成主体，全部资料虚构。" }], claims: [{ text: "请求给付合成货款。", amount: "100.00" }], facts: "全部事实均为虚构演练。",
      legalBasis: "依据《中华人民共和国民法典》第五百零九条。", signer: "合成原告", date: "2026-12-07" } });
}

test("fresh factory progress stays not-started and reads never recreate a case or change Germany preference", async () => {
  const { config, trial } = await fixture();
  await writePersonalLegalPreference(config, owner, { forum: "DE", hasOwnForum: true, expectedRevision: 0 }, null);
  const workspace = await trial();
  const receipt = await readFile(trialCaseReceiptPath(config)), savedConfig = await readFile(config.configPath!);
  const listPath = await evidenceMetadataPath(workspace, "evidence-list.json"), savedList = await readFile(listPath);
  const first = await readTrialPractice(config, workspace), again = await readTrialPractice(config, workspace);
  expect(first.steps.map(step => step.status)).toEqual(Array(5).fill("not-started"));
  expect(again.steps.map(step => step.status)).toEqual(first.steps.map(step => step.status));
  expect(first.steps.flatMap(step => step.results)).toEqual([]);
  expect(first.steps[0].sourceFiles).toHaveLength(5);
  expect(first.steps.flatMap(step => step.sourceFiles).every(file => file.available)).toBe(true);
  expect(config.workspaces.map(value => value.id)).toEqual([workspace.id]);
  expect(await readdir(config.projectsDirectory!)).toHaveLength(1);
  expect(await readFile(trialCaseReceiptPath(config))).toEqual(receipt);
  expect(await readFile(config.configPath!)).toEqual(savedConfig);
  expect(await readFile(listPath)).toEqual(savedList);
  expect(await readPersonalLegalPreference(config, owner, null)).toMatchObject({ forum: "DE", revision: 1 });
}, 20_000);

test("only real matching Word/Excel/PDF exports count; list edits, changed sources and removed outputs keep history for review", async () => {
  const { config, trial } = await fixture(), workspace = await trial();
  const first = await actualEvidenceExport(workspace);
  expect((await PDFDocument.load(first.pdf)).getPageCount()).toBe(first.map.pageCount);
  expect(first.map.entries).toHaveLength(5);
  expect(strFromU8(unzipSync(first.word)["word/document.xml"])).toContain("证据目录");
  expect(strFromU8(unzipSync(first.excel)["xl/worksheets/sheet1.xml"])).toContain("证据");
  let step = practiceStep(await readTrialPractice(config, workspace), "evidence");
  expect(step.status).toBe("done");
  expect(step.results).toHaveLength(3);
  expect(step.results.every(reference => reference.kind === "file" && reference.exportId === first.map.exportId)).toBe(true);
  const { list } = await readEvidenceView(workspace);
  await writeEvidenceList(workspace, { revision: list.revision, pageNumberPosition: list.pageNumberPosition, items: list.items.map((item, index) => index ? item : { ...item, purpose: item.purpose + " 合成复核补充" }) });
  expect(practiceStep(await readTrialPractice(config, workspace), "evidence").status).toBe("needs-review");
  const second = await actualEvidenceExport(workspace);
  expect(practiceStep(await readTrialPractice(config, workspace), "evidence").status).toBe("done");
  const source = resolveWorkspaceFile(workspace, list.items[0].path).path;
  const bytes = await readFile(source);
  await writeFile(source, Buffer.concat([bytes, Buffer.from("\n% synthetic changed source\n")]));
  expect(practiceStep(await readTrialPractice(config, workspace), "evidence").status).toBe("needs-review");
  await writeFile(source, bytes);
  expect(practiceStep(await readTrialPractice(config, workspace), "evidence").status).toBe("done");
  await unlink(join(second.folder, evidenceExportNames.excel));
  step = practiceStep(await readTrialPractice(config, workspace), "evidence");
  expect(step.status).toBe("needs-review");
  expect(step.results).toHaveLength(2);
  expect(await readFile(join(first.folder, evidenceExportNames.word))).toEqual(Buffer.from(first.word));
  expect(await readFile(join(first.folder, evidenceExportNames.pdf))).toEqual(Buffer.from(first.pdf));
  expect(await readFile(join(second.folder, evidenceExportNames.pdf))).toEqual(Buffer.from(second.pdf));
}, 30_000);

test("native draft receipts and exact project-file reports bind current versions while old reports remain reopenable", async () => {
  const { config, trial } = await fixture(), workspace = await trial();
  const draft = await actualDraft(workspace), path = resolveWorkspaceFile(workspace, draft.relativePath).path;
  const bytes = await readFile(path);
  expect(sha256(bytes)).toBe(draft.sha256);
  expect((await listDocumentDrafts(workspace))[0]?.result).toEqual(draft);
  expect(practiceStep(await readTrialPractice(config, workspace), "draft").results).toContainEqual({ kind: "file", label: "打开当前草稿", path: draft.relativePath, sha256: draft.sha256 });
  const detached = await runCiteCheck(workspace, "synthetic-detached", { kind: "text", text: "依据《中华人民共和国民法典》第五百零九条。" });
  expect(detached.status).not.toBe("unchecked");
  expect(practiceStep(await readTrialPractice(config, workspace), "cite").status).toBe("needs-review");
  const sessionId = "synthetic-draft-chat";
  const report = await runCiteCheck(workspace, sessionId, { kind: "project_file", path: draft.relativePath, expectedSha256: draft.sha256 });
  if (report.status === "unchecked") throw new Error("Real check did not produce a report");
  let step = practiceStep(await readTrialPractice(config, workspace), "cite");
  expect(step.status).toBe("done");
  expect(step.results).toContainEqual({ kind: "cite-report", label: "打开本版核引报告", sessionId, reportId: report.id, documentPath: draft.relativePath, inputSha256: draft.sha256 });
  const parts = unzipSync(bytes);
  parts["word/document.xml"] = strToU8(strFromU8(parts["word/document.xml"]).replace("</w:body>", "<w:p><w:r><w:t>合成律师修订正文。</w:t></w:r></w:p></w:body>"));
  const edited = zipSync(parts);
  await writeFile(path, edited);
  step = practiceStep(await readTrialPractice(config, workspace), "cite");
  expect(step.status).toBe("needs-review");
  expect(step.results).toContainEqual({ kind: "cite-report", label: "重开已有核引报告", sessionId, reportId: report.id, documentPath: draft.relativePath, inputSha256: draft.sha256 });
  expect(await readCiteCheck(workspace, sessionId, report.id)).toEqual(report);
  const newer = await runCiteCheck(workspace, sessionId, { kind: "project_file", path: draft.relativePath, expectedSha256: sha256(edited) });
  if (newer.status === "unchecked") throw new Error("Real check did not produce a second report");
  expect(practiceStep(await readTrialPractice(config, workspace), "cite").results).toContainEqual({ kind: "cite-report", label: "打开本版核引报告", sessionId, reportId: newer.id, documentPath: draft.relativePath, inputSha256: sha256(edited) });
  expect(await readCiteCheck(workspace, sessionId, report.id)).toEqual(report);
  const evidence = await actualEvidenceExport(workspace);
  await writeFile(await evidenceMetadataPath(workspace, "evidence-list.json"), "{broken");
  const broken = await readTrialPractice(config, workspace);
  expect(practiceStep(broken, "evidence").status).toBe("unavailable");
  expect(practiceStep(broken, "draft").status).toBe("done");
  expect(practiceStep(broken, "cite").status).toBe("done");
  expect(await readFile(join(evidence.folder, evidenceExportNames.pdf))).toEqual(Buffer.from(evidence.pdf));
}, 30_000);

test("canonical undated SMS stays pending until saved service facts are reviewed and an actual calendar item is registered", async () => {
  const { config, trial } = await fixture(), workspace = await trial();
  const account = "synthetic-owner";
  const parsed = parseSingleCourtSms(trialSmsText);
  expect(parsed.delivery?.servedOn).toBeUndefined();
  const intake = await ingestCourtSms(config, config.workspaces, { text: trialSmsText, account, reviewAssignment: true });
  expect(intake.messages[0]?.workspaceId).toBeUndefined();
  expect(practiceStep(await readTrialPractice(config, workspace), "sms").status).toBe("not-started");
  const assigned = await assignCourtSms(config, config.workspaces, workspace, parsed.sourceId, account);
  const candidate = assigned.messages[0]?.candidates.find(value => value.kind === "deadline");
  if (!candidate?.serviceRecordId) throw new Error("Canonical SMS must create a service-linked deadline candidate");
  expect(candidate.date).toBeNull();
  expect(candidate.deadlineCandidate).toBeUndefined();
  await expect(registerCourtSmsCandidate(config, workspace, candidate.id)).rejects.toMatchObject({ status: 400 });
  expect(practiceStep(await readTrialPractice(config, workspace), "sms").status).toBe("needs-review");
  await expect(reviewCourtSmsCandidate(config, workspace, candidate.id)).rejects.toMatchObject({ status: 422 });
  await updateServiceRecord(workspace.path, candidate.serviceRecordId, { method: "direct", serviceDate: trialServiceDate });
  const reviewed = (await reviewCourtSmsCandidate(config, workspace, candidate.id)).candidate;
  expect(reviewed.version).toBeGreaterThan(1);
  expect(reviewed.deadlineCandidate).toBeDefined();
  const before = await readTrialPractice(config, workspace);
  expect(practiceStep(before, "sms").status).toBe("done");
  expect(practiceStep(before, "deadline").status).toBe("needs-review");
  expect(practiceStep(before, "deadline").results.some(reference => reference.kind === "calendar")).toBe(false);
  const registered = await registerCourtSmsCandidate(config, workspace, candidate.id);
  const store = await calendarStore(config), item = store.get(workspace.id, registered.calendarItemId);
  expect(item.kind).toBe("deadline");
  if (!item.start) throw new Error("Actual registered deadline must have a date");
  const after = await readTrialPractice(config, workspace);
  expect(practiceStep(after, "deadline").status).toBe("done");
  expect(practiceStep(after, "deadline").results).toContainEqual({ kind: "calendar", label: "打开本案已登记期限", itemId: item.id, smsId: parsed.sourceId, candidateId: candidate.id, date: item.start, timeZone: item.timeZone });
  await writeMatterFacts(workspace.path, { instance: "二审" });
  expect(practiceStep(await readTrialPractice(config, workspace), "deadline").status).toBe("needs-review");
  expect(store.get(workspace.id, item.id)).toEqual(item);
  expect((await listCourtSmsCandidates(workspace)).find(value => value.id === candidate.id)?.calendarItemId).toBe(item.id);
  expect((await listServiceRecords(workspace.path)).find(value => value.id === candidate.serviceRecordId)?.serviceDate).toBe(trialServiceDate);
}, 25_000);

test("progress GET requires the factory case and host owner, rejects Agent access, and remains read-only in a locked server", async () => {
  const { config, root, trial } = await fixture(), workspace = await trial();
  await expect(readTrialPractice(config, { ...workspace, id: randomUUID() })).rejects.toMatchObject({ status: 404, code: "lexorder_trial_not_registered" });
  const routes: Route[] = []; let resolutions = 0;
  registerTrialPracticeRoutes({ routes, config, jsonResponse: value => Response.json(value),
    requireClientScope: ctx => { if (ctx.actor?.scope !== "owner") throw new ApiError(403, "forbidden", "Synthetic scope check"); },
    resolveWorkspace: async (_config, id) => { resolutions++; if (id !== workspace.id) throw new ApiError(404, "workspace_missing", "Synthetic case missing"); return workspace; } });
  const route = matchRoute(routes, "GET", `/lexorder/workspaces/${workspace.id}/trial-progress`); if (!route) throw new Error("Missing progress route");
  expect(route.auth).toBe("host-token");
  const invoke = (actor: Actor, agentAccess?: RequestContext["agentAccess"]) => route.handler({ request: new Request("http://localhost"), url: new URL("http://localhost"),
    params: route.params, config, actor, agentAccess, get approvals(): never { throw new Error("Read cannot request approval"); },
    get reloadEvents(): never { throw new Error("Read cannot reload"); }, get tokens(): never { throw new Error("Outer authentication owns tokens"); } });
  await expect(invoke({ type: "host", scope: "viewer" })).rejects.toMatchObject({ status: 403 });
  await expect(invoke({ type: "remote", scope: "owner" })).rejects.toMatchObject({ status: 403 });
  await expect(invoke(owner, { actor: owner, workspace, directory: root, sessionId: "synthetic-chat", originSessionId: "synthetic-chat", generation: "synthetic" })).rejects.toMatchObject({ status: 403 });
  expect(resolutions).toBe(0);
  const bytes = await readFile(trialCaseReceiptPath(config));
  config.readOnly = true;
  const response = await invoke(owner);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await readFile(trialCaseReceiptPath(config))).toEqual(bytes);
  const server = await startServer(config);
  try {
    const url = `http://127.0.0.1:${server.port}/lexorder/workspaces/${workspace.id}/trial-progress`;
    expect((await fetch(url, { headers: { Authorization: "Bearer synthetic-client" } })).status).toBe(401);
    const actual = await fetch(url, { headers: { Authorization: "Bearer synthetic-client", "X-LegalWork-Host-Token": "synthetic-host" } });
    expect(actual.status).toBe(200);
    expect((await actual.json()).workspaceId).toBe(workspace.id);
    expect(config.workspaces).toHaveLength(1);
  } finally { await server.stop(); }
}, 25_000);
