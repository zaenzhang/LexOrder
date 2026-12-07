// Isolated, synthetic HTTP acceptance. Compile legalwork-server first.
// Does not invoke a model, Office host, Rust, or an external service.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import { isAbsolute, join, resolve } from "node:path";

const args = process.argv.slice(2), index = args.indexOf("--out");
if (index < 0 || !args[index + 1] || !isAbsolute(args[index + 1])) throw new Error("Pass --out with a new absolute synthetic output directory.");
const output = resolve(args[index + 1]);
await mkdir(output);
const home = join(output, "isolated-profile"); await mkdir(home);
// Keep every default path in this child process away from the installed app.
os.homedir = () => home; syncBuiltinESMExports();
Object.assign(process.env, { LEGALWORK_RUNTIME_DB: join(output, "runtime.sqlite"), LEGALWORK_DATA_DIR: join(output, "data"),
  XDG_CONFIG_HOME: join(output, "config"), XDG_DATA_HOME: join(output, "data"), LEGALWORK_PROJECTS_DIR: join(output, "projects"),
  LEGALWORK_SERVER_CONFIG: join(output, "server.json"), LEGALWORK_ENCRYPTION_KEY: "synthetic-abc-acceptance-only" });
const nativeFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") throw new Error("Synthetic acceptance only permits loopback HTTP.");
  return nativeFetch(input, init);
};
const { startServer } = await import(new URL("../../apps/server/dist/server.js", import.meta.url));
const { trialSmsText, trialServiceDate } = await import(new URL("../../apps/server/dist/lexorder/trial-practice.js", import.meta.url));
let workspace;
const sessionId = "synthetic-practice-session-a";
const engine = createServer((request, response) => {
  const path = new URL(request.url, "http://127.0.0.1").pathname;
  response.setHeader("Content-Type", "application/json");
  const session = workspace ? {
    id: sessionId, title: "合成文书核引会话", projectID: workspace.id, location: { directory: workspace.path },
    cost: 0, tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } }, time: { created: 1, updated: 1 },
  } : null;
  if (path === `/api/session/${sessionId}` && session) response.end(JSON.stringify({ data: session }));
  else if (path === "/api/session" && session) response.end(JSON.stringify({ data: [session], cursor: { next: null, previous: null } }));
  else response.end(JSON.stringify({ data: {} }));
});
await new Promise(resolve => engine.listen(0, "127.0.0.1", resolve));
const address = engine.address(); if (!address || typeof address === "string") throw new Error("Missing synthetic engine address");
const config = { host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host", configPath: join(output, "server.json"),
  projectsDirectory: join(output, "projects"), approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: ["http://127.0.0.1:5185"],
  workspaces: [], authorizedRoots: [], readOnly: false, startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false };
const server = await startServer(config);
const baseUrl = `http://127.0.0.1:${server.port}`;
const startedAt = new Date().toISOString();
const headers = { Authorization: "Bearer synthetic-client", "X-LegalWork-Host-Token": "synthetic-host", "Content-Type": "application/json" };
async function request(path, body, method = body === undefined ? "GET" : "POST") {
  const response = await fetch(baseUrl + "/lexorder" + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const result = await response.json();
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${result.code || ""} ${result.message || ""}`);
  return result;
}
const state = { synthetic: true, transport: "real local HTTP and compiled Node worker", engine: "synthetic session ownership only; no model execution", startedAt, baseUrl };
try {
  await request("/personal-preferences", { forum: "DE", hasOwnForum: true, expectedRevision: 0 }, "PUT");
  const trial = await request("/trial-case", {});
  workspace = config.workspaces.find(value => value.id === trial.workspaceId); assert.ok(workspace);
  workspace.baseUrl = `http://127.0.0.1:${address.port}`;
  state.workspaceId = workspace.id;
  const sessionList = await fetch(`${baseUrl}/workspace/${workspace.id}/sessions`, { headers });
  assert.equal(sessionList.status, 200);
  assert.equal((await sessionList.json()).items.some(session => session.id === sessionId), true);
  const scope = "/workspaces/" + encodeURIComponent(workspace.id);
  assert.equal((await request("/personal-preferences")).forum, "DE");
  assert.equal((await request(scope + "/trial-progress")).steps.every(step => step.status === "not-started"), true);
  const evidence = await request(scope + "/evidence");
  let job = await request(scope + "/evidence/export", { revision: evidence.list.revision });
  const until = Date.now() + 180_000;
  while (job.status === "queued" || job.status === "running") {
    if (Date.now() > until) throw new Error("Evidence worker exceeded the acceptance deadline");
    await new Promise(resolve => setTimeout(resolve, 150));
    job = await request(scope + "/evidence/export/" + encodeURIComponent(job.id));
  }
  assert.equal(job.status, "complete", JSON.stringify(job));
  assert.equal(job.bundle.pageCount, 8);
  state.evidence = job.bundle;
  const draft = await request(scope + "/document-draft", { draftId: randomUUID(), templateId: "civil-complaint-elements", generatedByAi: false,
    fields: { court: "合成演练法院（不存在）", cause: "买卖合同纠纷（合成）",
      plaintiffs: [{ name: "合成甲方贸易有限公司（虚构）", details: "合成主体；无真实地址、联系人或电话。" }],
      defendants: [{ name: "合成乙方科技有限公司（虚构）", details: "合成主体；无真实地址、联系人或电话。" }],
      claims: [{ text: "请求支付合成设备货款余额。", amount: "40000.00" }], facts: "合成合同于2026年9月10日签订，9月20日交货。总价120000元，三次付款合计80000元，合成余额40000元。",
      legalBasis: "演练引用《中华人民共和国民法典》第五百零九条。适用性待律师核对。", signer: "合成原告角色（无真实签章）", date: "2026-12-07" } });
  state.draft = draft;
  const citePath = scope + "/sessions/" + sessionId + "/cite-check";
  const report = await request(citePath, { kind: "project_file", path: draft.relativePath, expectedSha256: draft.sha256 });
  assert.notEqual(report.status, "unchecked");
  assert.equal(report.inputSnapshot.sha256, draft.sha256);
  assert.equal(report.inputSnapshot.sessionId, sessionId);
  state.cite = { id: report.id, sessionId, status: report.status, rows: report.rows.length, inputSnapshot: report.inputSnapshot };
  const exportedReport = await request(citePath + "/export?reportId=" + report.id);
  await writeFile(join(output, "核引报告（合成）.xlsx"), Buffer.from(exportedReport.base64, "base64"));
  await request("/sms/parse", { text: trialSmsText, workspaceId: workspace.id, reviewAssignment: true });
  const inbox = await request("/sms/inbox?workspaceId=" + workspace.id);
  const source = inbox.messages.find(message => message.sms.rawText === trialSmsText); assert.ok(source);
  const assigned = await request("/sms/assign", { workspaceId: workspace.id, sourceId: source.sms.sourceId });
  const candidate = assigned.messages[0].candidates.find(value => value.kind === "deadline"); assert.ok(candidate?.serviceRecordId);
  assert.equal(candidate.date, null);
  await request(scope + "/service-records/" + encodeURIComponent(candidate.serviceRecordId), { method: "direct", serviceDate: trialServiceDate, basis: "按07号合成送达回证核对，非真实送达。" }, "PUT");
  const reviewed = await request("/sms/review", { workspaceId: workspace.id, candidateId: candidate.id });
  assert.ok(reviewed.candidate.version > 1);
  const registered = await request("/sms/register", { workspaceId: workspace.id, candidateId: candidate.id });
  assert.equal(typeof registered.calendarItemId, "string");
  state.calendar = registered;
  const progress = await request(scope + "/trial-progress");
  assert.equal(progress.steps.every(step => step.status === "done"), true, JSON.stringify(progress.steps));
  state.progress = progress;
  state.finishedAt = new Date().toISOString();
  state.elapsedSeconds = (Date.parse(state.finishedAt) - Date.parse(startedAt)) / 1000;
  state.outputRoot = workspace.contentPath || workspace.path;
  state.artifacts = await Promise.all([job.bundle.catalogPath, job.bundle.pdfPath, job.bundle.excelPath, draft.relativePath].map(async path => {
    const bytes = await readFile(join(state.outputRoot, path));
    return { path, byteLength: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") };
  }));
  await writeFile(join(output, "acceptance.json"), JSON.stringify(state, null, 2));
  console.log(JSON.stringify({ status: "passed", workspaceId: workspace.id, pageCount: job.bundle.pageCount, reportId: report.id,
    calendarItemId: registered.calendarItemId, elapsedSeconds: state.elapsedSeconds, baseUrl, resultFile: join(output, "acceptance.json") }));
  if (args.includes("--serve")) {
    console.log("Synthetic local API retained for component inspection; write any input to stop.");
    process.stdin.resume(); await new Promise(resolve => process.stdin.once("data", resolve)); process.stdin.pause();
  }
} catch (error) {
  await writeFile(join(output, "failure.json"), JSON.stringify({ ...state, error: String(error) }, null, 2));
  throw error;
} finally {
  await server.stop(); await new Promise(resolve => engine.close(resolve));
}
