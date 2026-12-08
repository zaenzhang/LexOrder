import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { z } from "zod";
import { DOMParser } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { DocumentPreparation } from "../../document-preparation/service.js";
import { OcrManager } from "../../ocr/manager.js";
import { ApiError } from "../../errors.js";
import { matchRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { projectLexorderPath, writeJson } from "../json-store.js";
import { exportChronologyWord } from "./export.js";
import { readChronologyExports, saveChronologyExportReceipt, verifyChronologyExport } from "./export-history.js";
import { registerChronologyRoutes } from "./routes.js";
import { readChronology, reviewChronologyEvent } from "./store.js";
import type { ChronologyEvent, ChronologyRecord } from "./schema.js";

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) {
    if (resolve(dirname(root)) !== resolve(tmpdir()) || !basename(root).startsWith("lexorder-chronology-history-")) throw new Error("Unsafe test cleanup target");
    await rm(root, { recursive: true, force: true });
  }
});
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-chronology-history-")); roots.push(root);
  const workspace: WorkspaceInfo = { id: "synthetic-a", name: "合成大事记", path: join(root, "a"), workspaceType: "local", preset: "default" };
  const other: WorkspaceInfo = { ...workspace, id: "synthetic-b", path: join(root, "b") };
  await Promise.all([mkdir(workspace.path), mkdir(other.path)]);
  const source = "2026年12月1日签收合成设备。";
  await writeFile(join(workspace.path, "合成材料.txt"), source);
  const event: ChronologyEvent = { id: "a".repeat(64), date: { precision: "day", text: "2026年12月1日", start: "2026-12-01", end: null }, event: source,
    source: { path: "合成材料.txt", sha256: hash(source), page: null, section: 1, sectionLabel: "", paragraph: 1, start: 0, end: source.length, quote: source, extraction: "native", complete: true },
    decision: "included", note: "合成律师备注", extractedAt: "2026-12-08T09:00:00Z", reviewedAt: "2026-12-08T09:00:00Z", generatedByAi: false };
  const record: ChronologyRecord = { version: 1, status: "draft", revision: 1, updatedAt: "2026-12-08T09:00:00Z", documents: [], events: [event] };
  await writeJson(await projectLexorderPath(workspace.path, "lexorder", "chronology.json"), record);
  return { root, workspace, other, event };
}

test("actual Word exports persist exact receipts, event/source versions and reopen independently of current case edits", async () => {
  const f = await fixture();
  expect((await readChronology(f.workspace)).exports).toEqual([]);
  const receipt = await exportChronologyWord(f.workspace, { revision: 1, selection: "included" });
  const bytes = await readFile(join(f.workspace.path, receipt.relativePath));
  expect(receipt.sha256).toBe(hash(bytes));
  expect(receipt.eventIds).toEqual([f.event.id]);
  expect(receipt.sources).toEqual([{ path: f.event.source.path, sha256: f.event.source.sha256 }]);
  await reviewChronologyEvent(f.workspace, f.event.id, { revision: 1, decision: "excluded", note: "后续排除" });
  await writeFile(join(f.workspace.path, f.event.source.path), "2026年12月2日改写后的另一版本。");
  const reopened = await readChronology(f.workspace);
  expect(reopened.record.revision).toBe(2);
  expect(reopened.exports).toEqual([receipt]);
  expect(await verifyChronologyExport(f.workspace, receipt.id)).toEqual(receipt);
  await expect(exportChronologyWord(f.workspace, { revision: 1, selection: "included" })).rejects.toMatchObject({ status: 409 });
});

test("Word review rows stay together and left-aligned metadata retains full notes, warnings and source identity", async () => {
  const f = await fixture();
  const original = await exportChronologyWord(f.workspace, { revision: 1, selection: "included" });
  const originalBytes = await readFile(join(f.workspace.path, original.relativePath));
  const note = "合成律师备注：此处逐字保留用户判断，不以通信时间代替交付事实。".repeat(4);
  await writeJson(await projectLexorderPath(f.workspace.path, "lexorder", "chronology.json"), {
    version: 1, status: "draft", revision: 2, updatedAt: "2026-12-08T10:00:00Z", documents: [],
    events: [{ ...f.event, decision: "pending", note, source: { ...f.event.source, complete: false } }],
  });
  await writeFile(join(f.workspace.path, f.event.source.path), "另一版本合成原文。");
  const receipt = await exportChronologyWord(f.workspace, { revision: 2, selection: "active" });
  const bytes = await readFile(join(f.workspace.path, receipt.relativePath));
  const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const document = new DOMParser().parseFromString(strFromU8(unzipSync(bytes)["word/document.xml"]), "application/xml");
  const rows = Array.from(document.getElementsByTagNameNS(word, "tr"));
  expect(rows).toHaveLength(2);
  for (const row of rows) expect(row.getElementsByTagNameNS(word, "cantSplit").length).toBe(1);
  expect(rows[0].getElementsByTagNameNS(word, "tblHeader").length).toBe(1);
  expect(rows[1].getElementsByTagNameNS(word, "tblHeader").length).toBe(0);
  const paragraphs = Array.from(document.getElementsByTagNameNS(word, "p"));
  const text = paragraphs.map(paragraph => paragraph.textContent).join("\n");
  expect(text).toContain(note);
  expect(text).toContain(f.event.source.quote);
  expect(text).toContain(f.event.source.sha256);
  expect(text).toContain(f.event.extractedAt);
  expect(receipt.warnings).toHaveLength(3);
  for (const warning of receipt.warnings) expect(text).toContain(warning);
  const metadata = paragraphs.filter(paragraph => paragraph.textContent?.startsWith("材料版本摘要"));
  expect(metadata).toHaveLength(1);
  expect(metadata[0].getElementsByTagNameNS(word, "jc").item(0)?.getAttributeNS(word, "val")).toBe("left");
  expect(metadata[0].getElementsByTagNameNS(word, "sz").item(0)?.getAttributeNS(word, "val")).toBe("28");
  expect(metadata[0].getElementsByTagNameNS(word, "spacing").item(0)?.getAttributeNS(word, "line")).toBe("500");
  expect(paragraphs[0].getElementsByTagNameNS(word, "jc").item(0)?.getAttributeNS(word, "val")).toBe("center");
  expect(hash(await readFile(join(f.workspace.path, original.relativePath)))).toBe(hash(originalBytes));
  expect(receipt.eventIds).toEqual([f.event.id]);
  expect(receipt.sources).toEqual(original.sources);
});

test("concurrent repeated exports keep independent files and all receipts; registering the same receipt is idempotent", async () => {
  const f = await fixture();
  const receipts = await Promise.all(Array.from({ length: 3 }, () => exportChronologyWord(f.workspace, { revision: 1, selection: "included" })));
  expect(new Set(receipts.map(receipt => receipt.id)).size).toBe(3);
  expect(new Set(receipts.map(receipt => receipt.relativePath)).size).toBe(3);
  expect((await readChronologyExports(f.workspace)).map(receipt => receipt.id).sort()).toEqual(receipts.map(receipt => receipt.id).sort());
  await saveChronologyExportReceipt(f.workspace, receipts[0]);
  expect((await readChronologyExports(f.workspace)).length).toBe(3);
  for (const receipt of receipts) expect(await verifyChronologyExport(f.workspace, receipt.id)).toEqual(receipt);
});

test("modified, renamed, missing and foreign-case outputs never resolve through a same-name or latest substitute", async () => {
  const f = await fixture();
  const first = await exportChronologyWord(f.workspace, { revision: 1, selection: "included" });
  const second = await exportChronologyWord(f.workspace, { revision: 1, selection: "active" });
  await writeFile(join(f.workspace.path, first.relativePath), "different bytes in the original path");
  await expect(verifyChronologyExport(f.workspace, first.id)).rejects.toMatchObject({ status: 409, code: "lexorder_chronology_export_changed" });
  await rename(join(f.workspace.path, second.relativePath), join(f.workspace.path, "重命名.docx"));
  await expect(verifyChronologyExport(f.workspace, second.id)).rejects.toMatchObject({ status: 404 });
  await expect(verifyChronologyExport(f.other, first.id)).rejects.toMatchObject({ status: 404 });
  expect((await readChronologyExports(f.workspace)).length).toBe(2);
});

test("a source changed after extraction stays an explicit warning and retains its exact extracted version in the receipt", async () => {
  const f = await fixture();
  await writeFile(join(f.workspace.path, f.event.source.path), "另一份合成材料");
  const receipt = await exportChronologyWord(f.workspace, { revision: 1, selection: "included" });
  expect(receipt.warnings.some(warning => warning.includes("来源已变化或无法核对"))).toBe(true);
  expect(receipt.sources[0].sha256).toBe(f.event.source.sha256);
  expect((await readChronology(f.workspace)).exports[0]).toEqual(receipt);
});

test("export reopen uses the viewer read boundary, keeps writes gated, and rejects an agent from another matter", async () => {
  const f = await fixture();
  const receipt = await exportChronologyWord(f.workspace, { revision: 1, selection: "included" });
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", configPath: join(f.root, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [f.workspace, f.other], authorizedRoots: [], readOnly: true,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false };
  const routes: Route[] = [];
  registerChronologyRoutes({ routes, config, preparation: new DocumentPreparation(new OcrManager(join(f.root, "ocr"))),
    jsonResponse: value => Response.json(value), readJsonBodyLimited: async request => z.record(z.string(), z.unknown()).parse(await request.json()),
    ensureWritable: current => { if (current.readOnly) throw new ApiError(403, "read_only", "Synthetic read only"); },
    requireClientScope: (ctx, required) => { if (required !== "viewer" && ctx.actor?.scope === "viewer") throw new ApiError(403, "scope", "Synthetic viewer"); },
    resolveWorkspace: async (_current, id) => { const workspace = [f.workspace, f.other].find(value => value.id === id); if (!workspace) throw new Error("Unknown fixture workspace"); return workspace; },
  });
  async function request(method: "GET" | "POST", suffix: string, agent = false) {
    const url = new URL(`/lexorder/workspaces/${f.workspace.id}/chronology${suffix}`, "http://127.0.0.1");
    const match = matchRoute(routes, method, url.pathname); if (!match) throw new Error("Missing chronology route");
    const actor = { type: "remote", scope: "viewer" } satisfies NonNullable<RequestContext["actor"]>;
    const ctx: RequestContext = { config, url, params: match.params, actor, request: new Request(url, { method }),
      ...(agent ? { agentAccess: { actor, workspace: f.other, directory: f.other.path, sessionId: "synthetic-b-chat", originSessionId: "synthetic-b-chat", generation: "synthetic" } } : {}),
      get approvals(): never { throw new Error("No external approval"); }, get reloadEvents(): never { throw new Error("No reload"); }, get tokens(): never { throw new Error("Outer authentication owns token checks"); } };
    return match.handler(ctx);
  }
  const response = await request("GET", "/exports/" + receipt.id);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual(receipt);
  await expect(request("POST", "/export")).rejects.toMatchObject({ status: 403 });
  await expect(request("GET", "/exports/" + receipt.id, true)).rejects.toMatchObject({ status: 403, code: "lexorder_chronology_scope" });
});
