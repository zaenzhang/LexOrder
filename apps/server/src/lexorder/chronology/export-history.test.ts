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
import { readAigcLabel } from "../aigc-label/readback.js";
import { matchRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { projectLexorderPath, writeJson } from "../json-store.js";
import { exportChronologyWord } from "./export.js";
import { readChronologyExports, saveChronologyExportReceipt, verifyChronologyExport } from "./export-history.js";
import { registerChronologyRoutes } from "./routes.js";
import { readChronology, reviewChronologyEvent } from "./store.js";
import { chronologyDetails, type ChronologyEvent, type ChronologyRecord } from "./schema.js";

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

test("the original five-column report keeps review rows, fixed quotations, source identity and independent receipts", async () => {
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
  const parts = unzipSync(bytes);
  const document = new DOMParser().parseFromString(strFromU8(parts["word/document.xml"]), "application/xml");
  const rows = Array.from(document.getElementsByTagNameNS(word, "tr"));
  expect(rows).toHaveLength(2);
  for (const row of rows) expect(row.getElementsByTagNameNS(word, "cantSplit").length).toBe(1);
  expect(rows[0].getElementsByTagNameNS(word, "tblHeader").length).toBe(1);
  expect(rows[1].getElementsByTagNameNS(word, "tblHeader").length).toBe(0);
  expect(rows[0].getElementsByTagNameNS(word, "tc").length).toBe(5);
  const paragraphs = Array.from(document.getElementsByTagNameNS(word, "p"));
  const text = paragraphs.map(paragraph => paragraph.textContent).join("\n");
  expect(text).toContain(note);
  expect(text).toContain(f.event.source.quote);
  expect(text).not.toContain(f.event.source.sha256);
  expect(text).toContain(f.event.extractedAt);
  expect(receipt.warnings).toHaveLength(3);
  for (const warning of receipt.warnings) expect(text).toContain(warning);
  const metadata = paragraphs.filter(paragraph => paragraph.textContent?.startsWith("来源身份:"));
  expect(metadata).toHaveLength(1);
  expect(metadata[0].getElementsByTagNameNS(word, "jc").item(0)?.getAttributeNS(word, "val")).toBe("left");
  const styles = new DOMParser().parseFromString(strFromU8(parts["word/styles.xml"]), "application/xml");
  const defaults = styles.getElementsByTagNameNS(word, "docDefaults").item(0);
  expect(defaults?.getElementsByTagNameNS(word, "sz").item(0)?.getAttributeNS(word, "val")).toBe("20");
  expect(defaults?.getElementsByTagNameNS(word, "spacing").item(0)?.getAttributeNS(word, "line")).toBe("265");
  expect(defaults?.getElementsByTagNameNS(word, "rFonts").item(0)?.getAttributeNS(word, "eastAsia")).toBe("Microsoft YaHei");
  expect(paragraphs[0].getElementsByTagNameNS(word, "pStyle").item(0)?.getAttributeNS(word, "val")).toBe("Title");
  const bookmarks = new Set(Array.from(document.getElementsByTagNameNS(word, "bookmarkStart")).map(node => node.getAttributeNS(word, "name")));
  const targets = Array.from(document.getElementsByTagNameNS(word, "hyperlink")).map(node => node.getAttributeNS(word, "anchor"));
  expect(targets.sort()).toEqual(["event_1", "passage_1"]);
  for (const target of targets) expect(bookmarks.has(target)).toBe(true);
  expect(rows[1].getElementsByTagNameNS(word, "tc").item(0)?.getElementsByTagNameNS(word, "bookmarkStart").item(0)?.getAttributeNS(word, "name")).toBe("event_1");
  expect(document.getElementsByTagNameNS(word, "highlight").item(0)?.getAttributeNS(word, "val")).toBe("yellow");
  expect(document.getElementsByTagNameNS(word, "pageBreakBefore").length).toBe(1);
  const footer = strFromU8(parts["word/footer1.xml"]);
  expect(footer).toContain("PAGE"); expect(footer).toContain("NUMPAGES");
  expect(hash(await readFile(join(f.workspace.path, original.relativePath)))).toBe(hash(originalBytes));
  expect(receipt.eventIds).toEqual([f.event.id]);
  expect(receipt.sources).toEqual(original.sources);
});

function parseCsv(text: string): string[][] {
  const rows: string[][] = [], row: string[] = [];
  let cell = "", quoted = false;
  for (let index = text.charCodeAt(0) === 0xfeff ? 1 : 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index++; }
      else quoted = !quoted;
    } else if (character === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((character === "\r" || character === "\n") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index++;
      row.push(cell); rows.push([...row]); row.length = 0; cell = "";
    } else cell += character;
  }
  if (cell || row.length) { row.push(cell); rows.push([...row]); }
  if (quoted) throw new Error("Unclosed CSV field");
  return rows;
}

test("the original CSV stays one fact per row; Word links every fixed quote and exports only the selected history lineage", async () => {
  const f = await fixture(), transcript = "合成整理稿第1版。", original = '{"timestamp":"2026-10-16","content":"合成人物甲表示：计划交付23台。"}';
  await writeFile(join(f.workspace.path, "合成通信.json"), original);
  await writeFile(join(f.workspace.path, "合成整理稿.md"), transcript);
  const source = { kind: "correspondence", path: "合成通信.json", sha256: hash(original), page: null,
    importId: "wechat-" + "d".repeat(64), recordId: "synthetic-record-a", entryIndex: 0,
    transcript: { path: "合成整理稿.md", sha256: hash(transcript) }, lineStart: 1, lineEnd: 1,
    quote: "合成人物甲表示：计划交付23台。", extraction: "structured", complete: true } satisfies Extract<ChronologyEvent["source"], { kind: "correspondence" }>;
  const before = { ...f.event, decision: "pending", note: "修改前的合成备注" } satisfies ChronologyEvent;
  const event: ChronologyEvent = { ...f.event, event: "=1+2", generatedByAi: true,
    details: { ...chronologyDetails(f.event), nature: "statement", eventType: "communication", actors: ["合成人物甲"], disputed: true,
      issues: ["classification_pending", "交付日期仍待核"], assertions: [chronologyDetails(f.event).assertions[0],
        { id: "e".repeat(64), source, date: { precision: "month", text: "2026年10月", start: "2026-10", end: null }, nature: "planned", basis: "stated", note: "发言时间不等于履行发生时间" }] } };
  const unrelatedText = "UNSELECTED_SYNTHETIC_FACT_MUST_NOT_LEAK";
  await writeFile(join(f.workspace.path, "未选事件.txt"), unrelatedText);
  const unrelated: ChronologyEvent = { ...f.event, id: "f".repeat(64), event: unrelatedText, decision: "excluded",
    source: { path: "未选事件.txt", sha256: hash(unrelatedText), page: null, section: 1, sectionLabel: "", paragraph: 1,
      start: 0, end: unrelatedText.length, quote: unrelatedText, extraction: "native", complete: true } };
  const actor = { kind: "client", role: "member", sessionId: null } satisfies NonNullable<ChronologyRecord["history"]>[number]["actor"];
  const history: NonNullable<ChronologyRecord["history"]> = [
    { revision: 1, at: before.extractedAt, action: "extract", actor, reason: "同批提取两个合成事件", before: [], after: [before, unrelated] },
    { revision: 2, at: "2026-12-08T10:00:00Z", action: "review", actor, reason: "逐来源人工核对", before: [before], after: [event] },
  ];
  await writeJson(await projectLexorderPath(f.workspace.path, "lexorder", "chronology.json"), {
    version: 1, status: "draft", revision: 2, updatedAt: "2026-12-08T10:00:00Z", documents: [], events: [event, unrelated], history,
  });
  const receipt = await exportChronologyWord(f.workspace, { revision: 2, selection: "included" });
  const bytes = await readFile(join(f.workspace.path, receipt.relativePath)), parts = unzipSync(bytes);
  const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const doc = new DOMParser().parseFromString(strFromU8(parts["word/document.xml"]), "application/xml");
  if (!doc.documentElement) throw new Error("Missing Word document root");
  const text = doc.documentElement.textContent;
  expect(text).toContain("修改前"); expect(text).toContain("修改后"); expect(text).toContain("陈述或发言");
  expect(text).toContain("计划或约定"); expect(text).not.toContain(source.transcript.sha256); expect(text).toContain("性质、人物和类型尚待人工核对");
  expect(text).toContain("发言时间不等于履行发生时间"); expect(text).not.toContain(unrelatedText); expect(text).not.toContain('{"stage":');
  expect(doc.getElementsByTagNameNS(word, "hyperlink").length).toBe(4);
  expect(doc.getElementsByTagNameNS(word, "pageBreakBefore").length).toBe(2);
  expect(receipt.sources).toHaveLength(3); expect(receipt.sources.some(item => item.path === unrelated.source.path)).toBe(false);
  expect(receipt.labelStatus).toBe("written"); expect(readAigcLabel(bytes)?.ProduceID).toBe(receipt.id);
  expect(strFromU8(parts["docProps/core.xml"])).toContain("LexOrder");
  const csv = await exportChronologyWord(f.workspace, { revision: 2, selection: "included", format: "csv" });
  const csvBytes = await readFile(join(f.workspace.path, csv.relativePath)), rows = parseCsv(csvBytes.toString("utf8"));
  expect(rows).toHaveLength(2); expect(rows[1]).toHaveLength(rows[0].length);
  expect(rows[0].slice(0, 13)).toEqual(["日期", "事项", "性质", "内容", "固定出处", "核对状态", "关键事实", "复核备注", "事件分类", "记录时刻", "人物", "标签", "日期原文"]);
  const cell = (name: string) => rows[1][rows[0].indexOf(name)];
  expect(cell("事项")).toBe("'=1+2"); expect(cell("event_id")).toBe(event.id); expect(cell("generated_by_ai")).toBe("true");
  expect(JSON.parse(cell("assertions"))).toEqual(event.details?.assertions);
  expect(JSON.parse(cell("decision_history"))[0].after).toEqual([before]);
  expect(csvBytes.toString("utf8")).not.toContain(unrelatedText); expect(csv.sha256).toBe(hash(csvBytes));
  expect(await verifyChronologyExport(f.workspace, receipt.id)).toEqual(receipt);
  const evidenceDirectory = process.env.LEXORDER_CHRONO_EVIDENCE_DIR;
  if (evidenceDirectory) {
    await mkdir(evidenceDirectory, { recursive: true });
    await writeFile(join(evidenceDirectory, "tauri-chronology-synthetic.docx"), bytes);
    await writeFile(join(evidenceDirectory, "tauri-chronology-synthetic.csv"), csvBytes);
  }
});

test("Word rejects unrepresentable XML characters before publishing a file or receipt", async () => {
  const f = await fixture(), event = { ...f.event, event: "合成\u0000无效字符" };
  await writeJson(await projectLexorderPath(f.workspace.path, "lexorder", "chronology.json"), {
    version: 1, status: "draft", revision: 1, updatedAt: event.extractedAt, documents: [], events: [event],
  });
  await expect(exportChronologyWord(f.workspace, { revision: 1, selection: "included" })).rejects.toMatchObject({ status: 422, code: "lexorder_chronology_word" });
  expect(await readChronologyExports(f.workspace)).toEqual([]);
});

test("a human-revised record retains the AI label when its exported decision history still contains AI-generated text", async () => {
  const f = await fixture(), before = { ...f.event, event: "合成助手旧文本", generatedByAi: true };
  const history: NonNullable<ChronologyRecord["history"]> = [{ revision: 1, at: f.event.extractedAt,
    action: "review", actor: { kind: "client", role: "member", sessionId: null }, reason: "人工改写后保留原决定史", before: [before], after: [f.event] }];
  await writeJson(await projectLexorderPath(f.workspace.path, "lexorder", "chronology.json"), {
    version: 1, status: "draft", revision: 1, updatedAt: f.event.extractedAt, documents: [], events: [f.event], history,
  });
  const receipt = await exportChronologyWord(f.workspace, { revision: 1, selection: "included" });
  const bytes = await readFile(join(f.workspace.path, receipt.relativePath));
  expect(f.event.generatedByAi).toBe(false); expect(receipt.labelStatus).toBe("written");
  expect(readAigcLabel(bytes)?.ProduceID).toBe(receipt.id);
  expect(strFromU8(unzipSync(bytes)["word/document.xml"])).toContain(before.event);
  const csv = await exportChronologyWord(f.workspace, { revision: 1, selection: "included", format: "csv" });
  const rows = parseCsv(await readFile(join(f.workspace.path, csv.relativePath), "utf8"));
  expect(rows[1][rows[0].indexOf("generated_by_ai")]).toBe("false");
  expect(rows[1][rows[0].indexOf("contains_ai_history")]).toBe("true");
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
