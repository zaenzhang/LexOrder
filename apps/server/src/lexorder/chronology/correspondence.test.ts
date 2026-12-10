import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { DOMParser } from "@xmldom/xmldom";
import { DocumentPreparation } from "../../document-preparation/service.js";
import { OcrManager } from "../../ocr/manager.js";
import { importWechat, reextractWechat } from "../wechat/import.js";
import { importMail } from "../mail/import.js";
import { OcrService } from "../../ocr/service.js";
import type { OcrEngine } from "../../ocr/types.js";
import { sha256 } from "../mail/materials.js";
import { exportChronologyWord } from "./export.js";
import { verifyChronologyExport } from "./export-history.js";
import { chronologySourceLabel } from "./schema.js";
import { extractChronology, readChronology, reviewChronologyEvent } from "./store.js";

const roots: string[] = [];
const screenshot = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=", "base64");
afterEach(async () => {
  for (const root of roots.splice(0)) {
    if (resolve(dirname(root)) !== resolve(tmpdir()) || !basename(root).startsWith("lexorder-chronology-communication-")) throw new Error("Unsafe test cleanup");
    await rm(root, { recursive: true, force: true });
  }
});
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-chronology-communication-")); roots.push(root);
  const workspace = { path: join(root, "support"), contentPath: join(root, "materials") };
  await Promise.all([mkdir(workspace.path), mkdir(workspace.contentPath)]);
  const preparation = new DocumentPreparation(new OcrManager(join(root, "ocr")));
  const extract = (paths: string[], revision: number) => extractChronology(workspace, { paths, revision }, preparation, new AbortController().signal);
  return { workspace, extract };
}
async function mixedBatch(workspace: { path: string; contentPath: string }) {
  return importWechat(workspace, { title: "合成多来源通信", files: [
    { name: "chat-mixed-zones.json", base64: Buffer.from(JSON.stringify({ messages: [
      { sender: "合成甲", timestamp: "2026-10-16T10:15:00+02:00", content: "已交付23台，余下8台待核。" },
      { sender: "合成乙", timestamp: "2026-10-17 09:30", content: "尚未注明时区，不得推定。" },
    ] })).toString("base64") },
    { name: "source-a.png", base64: screenshot.toString("base64") },
    { name: "source-b.png", base64: screenshot.toString("base64") },
  ] });
}

test("the actual mixed-zone chat import contributes two pending statements, never transcript metadata or unread images", async () => {
  const f = await fixture(), batch = await mixedBatch(f.workspace);
  expect(batch.records).toHaveLength(4);
  const result = await f.extract([batch.transcriptPath], 0);
  expect(result.record.events).toHaveLength(2);
  const first = result.record.events[0], unknown = result.record.events[1];
  expect(first).toMatchObject({ date: { precision: "day", start: "2026-10-16", text: "2026-10-16T10:15:00+02:00" },
    event: "发言记录（合成甲）：已交付23台，余下8台待核。", decision: "pending", generatedByAi: false,
    source: { kind: "correspondence", path: batch.originals[0].path, sha256: batch.originals[0].sha256, entryIndex: 0, page: null, recordId: batch.records[0].id,
      transcript: { path: batch.transcriptPath }, quote: batch.records[0].text, extraction: "structured" } });
  expect(first.note).toContain("消息时间不证明");
  expect(unknown.date).toEqual({ precision: "day", start: "2026-10-17", end: null, text: "2026-10-17 09:30" });
  expect(unknown.note).toContain("未作时区换算");
  expect(unknown.note).toContain("未注明时区");
  expect(result.record.events.every(event => !/生成时间|解析时间|原文时间：/u.test(event.event))).toBe(true);
  expect(result.record.documents[0]).toMatchObject({ status: "partial", eventCount: 2 });
  expect(result.record.documents[0].notes.join(" ")).toContain("2 条原图记录");
  expect(result.sources.find(source => source.path === first.source.path)?.currentSha256).toBe(first.source.sha256);
  expect(chronologySourceLabel(first.source)).toContain("原文件第 1 条");
});

test("text and screenshot transcription retain truthful line/page locators and their original versions", async () => {
  const f = await fixture();
  const batch = await importWechat(f.workspace, { text: "合成甲 2026-10-16 10:15 +02:00: 文字记录",
    files: [{ name: "screen.png", base64: screenshot.toString("base64"), ocrText: "合成乙 2026-10-17 09:30 +02:00: 人工转写待核" }] });
  const result = await f.extract([batch.transcriptPath], 0);
  expect(result.record.events).toHaveLength(2);
  expect(result.record.events[0].source).toMatchObject({ kind: "correspondence", lineStart: 1, lineEnd: 1, extraction: "text" });
  const source = result.record.events[1].source;
  expect(source).toMatchObject({ kind: "correspondence", page: 1, imageBundlePage: 1, lineStart: 1, lineEnd: 1, extraction: "user-transcription" });
  expect("start" in source).toBe(false);
  expect(chronologySourceLabel(source)).toContain("用户转写");
  expect(chronologySourceLabel(source)).toContain("原图合订第 1 页");
});

test("repeating extraction through Markdown and HTML retains decisions, prior events and exact old Word receipts", async () => {
  const f = await fixture(), batch = await mixedBatch(f.workspace);
  await writeFile(join(f.workspace.contentPath, "native.txt"), "2026年10月：合成约定。\n次日：日期未核。");
  const old = await f.extract(["native.txt"], 0);
  const first = await f.extract([batch.transcriptPath], old.record.revision);
  const event = first.record.events.find(item => "kind" in item.source);
  if (!event) throw new Error("Missing communication event");
  const reviewed = await reviewChronologyEvent(f.workspace, event.id, { revision: first.record.revision, decision: "included", event: "合成律师复核：这只是发言记录", note: "保留判断" });
  const receipt = await exportChronologyWord(f.workspace, { revision: reviewed.record.revision, selection: "included" });
  const bytes = await readFile(join(f.workspace.contentPath, receipt.relativePath));
  const repeated = await f.extract([batch.transcriptPath, batch.htmlPath], reviewed.record.revision);
  expect(repeated.record.events).toHaveLength(old.record.events.length + 2);
  expect(repeated.record.events.find(item => item.id === event.id)).toEqual(reviewed.record.events.find(item => item.id === event.id));
  for (const previous of old.record.events) expect(repeated.record.events.find(item => item.id === previous.id)).toEqual(previous);
  expect(await verifyChronologyExport(f.workspace, receipt.id)).toEqual(receipt);
  expect(sha256(await readFile(join(f.workspace.contentPath, receipt.relativePath)))).toBe(sha256(bytes));
  const xml = strFromU8(unzipSync(bytes)["word/document.xml"]);
  expect(xml).toContain("合成律师复核");
  expect(xml).not.toContain(event.source.sha256);
  expect(xml).not.toContain(batch.importId);
  expect(xml).not.toContain("整理稿摘要");
  if (!("kind" in event.source)) throw new Error("Missing communication source identity");
  expect(xml).not.toContain(event.source.recordId);
  expect(xml).toContain(event.source.transcript.path);
  expect(xml).not.toContain(event.source.transcript.sha256);
  const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const document = new DOMParser().parseFromString(xml, "application/xml");
  const metadata = Array.from(document.getElementsByTagNameNS(word, "p"))
    .filter(paragraph => paragraph.textContent?.startsWith("来源身份:"));
  expect(metadata).toHaveLength(2);
  for (const paragraph of metadata) {
    expect(paragraph.getElementsByTagNameNS(word, "jc").item(0)?.getAttributeNS(word, "val")).toBe("left");
    expect(paragraph.textContent).not.toContain(event.source.sha256);
    expect(paragraph.textContent).not.toContain(event.source.recordId);
    expect(paragraph.textContent).toContain(event.source.transcript.path);
  }
});

test("an OCR retry version adds only newly transcribed records and keeps prior communication decisions", async () => {
  const f = await fixture(), batch = await mixedBatch(f.workspace);
  const previous = await f.extract([batch.transcriptPath], 0);
  const kept = previous.record.events[0];
  const reviewed = await reviewChronologyEvent(f.workspace, kept.id, { revision: previous.record.revision, decision: "excluded", note: "已经核对的发言不采用" });
  const engine: OcrEngine = { info: { id: "synthetic", label: "Synthetic OCR", model: "synthetic", execution: "local", languages: ["de"], regions: false, warnings: [] },
    async recognize() { return { text: "合成丙 2026-10-18 08:00 +01:00: 新识别发言", regions: [], truncated: false }; } };
  const next = await reextractWechat(f.workspace, { importId: batch.importId, requestId: "31f62343-9ecd-470f-986c-f3378bdf5420", languages: ["de"] }, { ocr: new OcrService([engine], "synthetic") });
  const result = await f.extract([next.transcriptPath], reviewed.record.revision);
  expect(result.record.events).toHaveLength(4);
  expect(result.record.events.find(event => event.id === kept.id)).toEqual(reviewed.record.events.find(event => event.id === kept.id));
  const added = result.record.events.filter(event => !previous.record.events.some(old => old.id === event.id));
  expect(added).toHaveLength(2);
  expect(added.every(event => event.source.extraction === "ocr" && event.decision === "pending" && event.source.path.startsWith(batch.folder + "/原件/"))).toBe(true);
});

test.each(["original-changed", "original-missing", "transcript-changed", "index-missing"])("%s marks the selected batch unreadable without scanning metadata or resetting old events", async mode => {
  const f = await fixture(), batch = await mixedBatch(f.workspace);
  const first = await f.extract([batch.transcriptPath], 0);
  if (mode === "original-changed") {
    const file = join(f.workspace.contentPath, batch.originals[0].path);
    await writeFile(file, (await readFile(file, "utf8")).replace("23", "24"));
  } else if (mode === "original-missing") await rm(join(f.workspace.contentPath, batch.originals[0].path));
  else if (mode === "transcript-changed") await writeFile(join(f.workspace.contentPath, batch.transcriptPath), "2026年12月8日：人工改稿。\n");
  else await rm(join(f.workspace.path, ".legalwork", "lexorder", "correspondence", batch.importId + ".json"));
  const repeated = await f.extract([batch.transcriptPath], first.record.revision);
  expect(repeated.record.events).toEqual(first.record.events);
  expect(repeated.record.documents[0]).toMatchObject({ status: "unreadable", eventCount: 0, sha256: null });
  expect(repeated.record.documents[0].notes[0]).toMatch(/版本|缺失|找不到/u);
});

test("an ordinary same-named Markdown file still uses native date extraction and another case cannot borrow an import index", async () => {
  const f = await fixture(), batch = await mixedBatch(f.workspace);
  await writeFile(join(f.workspace.contentPath, "整理稿（草稿）.md"), "2026年10月：合成原文。");
  const native = await f.extract(["整理稿（草稿）.md"], 0);
  expect(native.record.events[0].date).toMatchObject({ precision: "month", start: "2026-10" });
  expect("kind" in native.record.events[0].source).toBe(false);
  const other = await fixture();
  await mkdir(join(other.workspace.contentPath, batch.folder), { recursive: true });
  await writeFile(join(other.workspace.contentPath, batch.transcriptPath), await readFile(join(f.workspace.contentPath, batch.transcriptPath)));
  const blocked = await other.extract([batch.transcriptPath], 0);
  expect(blocked.record.events).toEqual([]);
  expect(blocked.record.documents[0].status).toBe("unreadable");
});

test("mail timestamps remain mail-record times in their original offset, with original EML provenance", async () => {
  const f = await fixture();
  const raw = Buffer.from("From: sender@example.invalid\r\nTo: recipient@example.invalid\r\nSubject: Synthetic\r\nDate: Fri, 16 Oct 2026 23:30:00 -0700\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nSynthetic statement about 23 devices.\r\n");
  const batch = await importMail(f.workspace, { rawBase64: raw.toString("base64") });
  const result = await f.extract([batch.transcriptPath], 0);
  expect(result.record.events).toHaveLength(1);
  expect(result.record.events[0]).toMatchObject({ date: { precision: "day", start: "2026-10-16" },
    event: expect.stringContaining("邮件记录"), source: { kind: "correspondence", path: batch.originals[0].path, sha256: sha256(raw), extraction: "mail" } });
  expect((await readChronology(f.workspace)).record).toEqual(result.record);
});
