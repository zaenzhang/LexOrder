import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { DOMParser } from "@xmldom/xmldom";
import { createHash, randomUUID } from "node:crypto";
import type { CiteCheckLawyerMarkInput, CiteWorkbenchInput } from "@legalwork/types/lexorder-cite-workbench";
import * as pdfReader from "../../document-preparation/render.js";
import { ApiError } from "../../errors.js";
import { writeLegalContext } from "../legal-context-store.js";
import { CITE_CHECK_MAX_TEXT } from "../schema.js";
import * as profiles from "./multi-jurisdiction.js";
import * as statutes from "./verify.js";
import { readCiteWorkbenchDocument } from "./workbench-document.js";
import { CITE_WORKBENCH_MAX_FILE_BYTES } from "./workbench-schema.js";
import { exportCiteWorkbench, markCiteWorkbenchRow, readCiteWorkbench, runCiteWorkbench } from "./workbench-service.js";
import { listWorkbenchHistory, readWorkbenchArchiveFile, workbenchHeadPath, workbenchResearchPath, workbenchReportPath } from "./workbench-store.js";
import { attachWorkbenchSource, getWorkbenchResearch, getWorkbenchSource } from "./workbench-research.js";
import { readTauriCitation, readTauriHistory, readTauriExport, saveTauriEntry, tauriCitationId, registerTauriCitations } from "./tauri/service.js";
import { writeCiteReport } from "./tauri/export.js";
import { saveCiteExport, listCiteSavedExports, readCiteSavedExport } from "./tauri/export-store.js";

const rawCitation = "《合成程序法》第一条";
const original = "第一条 本条只用于合成测试，不代表任何真实法律。";
const sessionId = "synthetic-session";
const wordNs = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const sheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const cleanups: (() => void)[] = [];
let root: string;
let workspace: { id: string; path: string };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lexorder-tests-b-workbench-"));
  workspace = { id: "synthetic-case", path: root };
  await writeLegalContext(root, "cn-mainland");
  type Statute = Awaited<ReturnType<statutes.CiteCheckLibrary["readVersion"]>>;
  const metadata: Omit<Statute, "schemaVersion" | "articles"> = {
    id: "synthetic-statute", title: "合成程序法", shortName: "合成程序法", citationTitle: "《合成程序法》",
    sourceUrl: "https://example.test/synthetic-statute", publishedOn: "2026-01-01",
    effectiveFrom: "2026-01-01", versionId: "synthetic-version", status: "draft", validity: "current",
  };
  const statute: Statute = { schemaVersion: 1, ...metadata,
    articles: [{ number: 1, label: "第一条", text: original, versionId: "synthetic-article" }] };
  const library: statutes.CiteCheckLibrary = {
    lawNames: [metadata.title],
    versionsFor: law => law === metadata.title ? [{ ...metadata, file: "synthetic.json", articleCount: 1 }] : [],
    readVersion: async () => statute,
  };
  const loadLibrary = spyOn(statutes, "loadCiteCheckLibrary").mockResolvedValue(library);
  const loadProfiles = spyOn(profiles, "loadCitationProfiles").mockResolvedValue([]);
  cleanups.push(() => loadLibrary.mockRestore(), () => loadProfiles.mockRestore());
});

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
  await rm(root, { recursive: true, force: true });
});

function textInput(text = rawCitation, expectedReportId: string | null = null): Extract<CiteWorkbenchInput, { kind: "text" }> {
  return { kind: "text", title: "合成文书.txt", text, expectedReportId, asOf: "2026-12-07" };
}

function pdfInput(): Extract<CiteWorkbenchInput, { kind: "pdf" }> {
  return { kind: "pdf", title: "合成文书.pdf", base64: Buffer.from("%PDF-synthetic-fixture").toString("base64"),
    expectedReportId: null, asOf: "2026-12-07" };
}

function zipPart(base64: string, name: string): string {
  const part = unzipSync(Buffer.from(base64, "base64"))[name];
  if (!part) throw new Error(`Missing exported part: ${name}`);
  return strFromU8(part);
}

test("ten citations retain exact offsets and individual marks after reopening and in both export formats", async () => {
  const text = Array.from({ length: 10 }, (_, index) => `合成段落 ${index + 1}：${rawCitation}。`).join("\n");
  const view = await runCiteWorkbench(workspace, sessionId, textInput(text));
  if (!view.result || view.result.report.status !== "checked") throw new Error("Expected a checked synthetic report");
  const result = view.result;
  expect(result.source).toBe("ts");
  expect(result.report.rows).toHaveLength(10);
  expect(view.marks?.marks).toEqual([]);
  const statuses: CiteCheckLawyerMarkInput["status"][] = ["confirmed", "needs_change", "uncertain"];
  const labels = ["确认无误", "需修改", "存疑"];
  for (const [index, row] of result.report.rows.entries()) {
    const block = result.document.blocks[row.citation.location.paragraph - 1];
    expect(block.text.slice(row.citation.location.start, row.citation.location.end)).toBe(row.citation.raw);
    expect(result.originals[row.id]).toBe(original);
    await markCiteWorkbenchRow(workspace, sessionId, row.id, {
      documentId: result.document.id, reportId: result.report.id, expectedRevision: 0,
      status: statuses[index % statuses.length], note: `=合成备注 ${index + 1} <&>`,
    }, index % 2 ? "assistant" : "lawyer");
  }
  const reopened = await readCiteWorkbench(workspace, sessionId);
  expect(reopened.result).toEqual(result);
  expect(reopened.marks?.marks).toHaveLength(10);
  expect(reopened.marks?.revisions).toHaveLength(10);

  const query = { documentId: result.document.id, reportId: result.report.id };
  const word = await exportCiteWorkbench(workspace, sessionId, { ...query, format: "docx" });
  const excel = await exportCiteWorkbench(workspace, sessionId, { ...query, format: "xlsx" });
  expect(word.fileName).toBe("合成文书-核引清单-2026-12-07.docx");
  expect(excel.fileName).toBe("合成文书-核引清单-2026-12-07.xlsx");
  const doc = new DOMParser().parseFromString(zipPart(word.base64, "word/document.xml"), "application/xml");
  const wordRows = Array.from(doc.getElementsByTagNameNS(wordNs, "tr"));
  const sheet = new DOMParser().parseFromString(zipPart(excel.base64, "xl/worksheets/sheet2.xml"), "application/xml");
  const excelRows = Array.from(sheet.getElementsByTagNameNS(sheetNs, "row"));
  expect(doc.getElementsByTagNameNS(wordNs, "bookmarkStart").length).toBeGreaterThanOrEqual(11);
  expect(excelRows).toHaveLength(11);
  expect(sheet.getElementsByTagNameNS(sheetNs, "f").length).toBe(0);
  for (let index = 0; index < 10; index++) {
    expect(doc.documentElement?.textContent).toContain(`=合成备注 ${index + 1} <&>`);
    const spreadsheetCells = excelRows[index + 1].getElementsByTagNameNS(sheetNs, "c");
    expect(spreadsheetCells[25].textContent).toBe(labels[index % labels.length]);
    expect(spreadsheetCells[26].textContent).toBe(`=合成备注 ${index + 1} <&>`);
    expect(spreadsheetCells[26].getAttribute("t")).toBe("inlineStr");
  }
});

const exportFormats: ("docx" | "xlsx")[] = ["docx", "xlsx"];
test.each(exportFormats)("a %s workbench export binds the exact retained input bytes and scopes later edits", async format => {
  const view = await runCiteWorkbench(workspace, sessionId, textInput());
  if (!view.result) throw new Error("Expected a saved report");
  const { document, report } = view.result;
  expect(report.inputSnapshot).toBeUndefined();
  const exported = await exportCiteWorkbench(workspace, sessionId, { documentId: document.id, reportId: report.id, format });
  const part = format === "docx" ? "word/document.xml" : "xl/worksheets/sheet1.xml";
  const element = new DOMParser().parseFromString(zipPart(exported.base64, part), "application/xml").documentElement;
  if (!element) throw new Error("Expected an exported XML document");
  const summary = element.textContent;
  expect(summary).toContain("不代表后来修改的文书已经核对");
  expect(summary).toContain(report.id);
  expect(summary).toContain("输入 SHA-256");
  expect(summary).toContain(createHash("sha256").update(rawCitation).digest("hex"));
});

test("a stale rerun is rejected while historical marks and exports remain scoped to their original report", async () => {
  const first = await runCiteWorkbench(workspace, sessionId, textInput());
  if (!first.result) throw new Error("Expected a saved report");
  const identity = { documentId: first.result.document.id, reportId: first.result.report.id };
  const next = await runCiteWorkbench(workspace, sessionId, textInput("合成材料，无任何法条引用。", first.result.report.id));
  expect(next.result?.report.status).toBe("no_references");
  await expect(runCiteWorkbench(workspace, sessionId, textInput(rawCitation, first.result.report.id)))
    .rejects.toMatchObject({ status: 409, code: "lexorder_cite_workbench_changed" });
  const marked = await markCiteWorkbenchRow(workspace, sessionId, "1", { ...identity, expectedRevision: 0, status: "confirmed", note: "仅旧报告" }, "lawyer");
  expect(marked.reportId).toBe(identity.reportId);
  const oldExport = await exportCiteWorkbench(workspace, sessionId, { ...identity, format: "xlsx" });
  expect(zipPart(oldExport.base64, "xl/worksheets/sheet1.xml")).toContain(identity.reportId);
  expect(await readCiteWorkbench(workspace, sessionId)).toEqual(next);
});

test("each run keeps its exact original bytes and historical scope, including the same text twice", async () => {
  const raw = "\uFEFF合成😀\r\n\r\n" + rawCitation + "\r\n";
  const first = await runCiteWorkbench(workspace, sessionId, textInput(raw));
  if (!first.result?.inputArchive) throw new Error("Missing retained input");
  const second = await runCiteWorkbench(workspace, sessionId, textInput(raw, first.result.report.id));
  if (!second.result) throw new Error("Missing second saved report");
  expect(second.result?.report.id).not.toBe(first.result.report.id);
  expect(second.result?.inputArchive?.id).not.toBe(first.result.inputArchive.id);
  expect(second.result?.document.id).toBe(first.result.document.id);
  const original = await readWorkbenchArchiveFile(workspace, sessionId, first.result.report.id, first.result.inputArchive);
  expect(Buffer.from(original.base64, "base64")).toEqual(Buffer.from(raw));
  expect(original.sha256).toBe(createHash("sha256").update(Buffer.from(raw)).digest("hex"));
  expect((await listWorkbenchHistory(workspace, sessionId)).items.map(item => item.reportId)).toEqual([second.result.report.id, first.result.report.id]);
  await expect(readWorkbenchArchiveFile({ ...workspace, id: "other-case" }, sessionId, first.result.report.id, first.result.inputArchive)).rejects.toMatchObject({ status: 409 });
  await expect(readWorkbenchArchiveFile(workspace, "other-session", first.result.report.id, first.result.inputArchive)).rejects.toMatchObject({ status: 409 });
});

test("a legacy head and its lawyer note reopen in Tauri history without inventing original bytes", async () => {
  const first = await runCiteWorkbench(workspace, sessionId, textInput());
  if (!first.result) throw new Error("Missing saved result");
  const legacyDocumentId = createHash("sha256").update("text\0" + rawCitation).digest("hex");
  const legacy = { ...first.result, document: { ...first.result.document, id: legacyDocumentId }, inputArchive: undefined };
  await writeFile(await workbenchHeadPath(root, sessionId), JSON.stringify(legacy));
  await rm(await workbenchReportPath(root, sessionId, legacy.report.id), { force: true });
  await rm(await workbenchResearchPath(root, sessionId, legacy.report.id), { force: true });
  await markCiteWorkbenchRow(workspace, sessionId, "1", { documentId: legacyDocumentId, reportId: legacy.report.id, expectedRevision: 0, status: "uncertain", note: "旧版人工备注保留" }, "lawyer");
  const next = await runCiteWorkbench(workspace, sessionId, textInput("另一份合成稿", legacy.report.id));
  if (!next.result) throw new Error("Missing next saved report");
  expect((await readTauriHistory(workspace, sessionId)).records.map(record => record.document.id)).toEqual([next.result.report.id, legacy.report.id]);
  const detail = await readTauriCitation(workspace, sessionId, legacy.report.id, { citation: tauriCitationId(legacy.report.id, "1") });
  if (!("entry" in detail) || !detail.entry) throw new Error("Missing legacy citation detail");
  expect(detail.entry.decision).toEqual({ state: "QUERY", note: "旧版人工备注保留" });
  expect(detail.legacyMarkHistory?.[0]?.after.note).toBe("旧版人工备注保留");
  const word = await exportCiteWorkbench(workspace, sessionId, { documentId: legacyDocumentId, reportId: legacy.report.id, format: "docx" });
  const xml = zipPart(word.base64, "word/document.xml");
  expect(xml).toContain("未记录输入版本，不能据此认定当前文书已经核对。");
  expect(xml).not.toContain("输入 SHA-256：" + legacyDocumentId);
  expect(xml).toContain("旧版人工备注保留");
});

test("Tauri source investigation fixes real text, retains revisions and rejects stale or fabricated conclusions", async () => {
  const quote = "本条只用于合成测试，不代表任何真实法律。";
  const checked = await runCiteWorkbench(workspace, sessionId, textInput(rawCitation + "规定：“" + quote + "”"));
  if (!checked.result) throw new Error("Missing checked report");
  const reportId = checked.result.report.id, id = tauriCitationId(reportId, "1"), sourceId = randomUUID();
  await attachWorkbenchSource(workspace, sessionId, { kind: "text", documentId: checked.result.document.id, reportId, rowId: "1", sourceId,
    title: "合成法源原件", text: original, publisher: "合成机构", version: "synthetic-v1", versionDate: "2026-01-01", partial: true }, "lawyer");
  const source = await getWorkbenchSource(workspace, sessionId, reportId, sourceId), block = source.document.blocks[0];
  const read = await readTauriCitation(workspace, sessionId, reportId, { citation: id });
  if (!("entry" in read) || !read.entry) throw new Error("Missing citation");
  const listed = await readTauriCitation(workspace, sessionId, reportId, {});
  if (!("items" in listed) || !listed.items) throw new Error("Missing citation list");
  expect(listed.items[0]).toMatchObject({ checked: { verification: { lawStatus: "found", articleStatus: "found" } }, original });
  const entry = { ...read.entry, quotedText: quote, claimedPin: "第一条", lookup: { state: "FIXED", identity: { kind: "STATUTE", publisher: "合成机构", jurisdiction: "合成测试", url: "https://example.test/synthetic", basis: "已逐字对照本测试实际固定原件及其身份；只用于合成流程验收。" }, range: { documentId: sourceId, parseRunId: source.document.id, anchorId: block.id, start: 0, end: block.text.length } },
    pin: { state: "MATCH", observed: "第一条", note: "已对照固定法源第一段条号。" }, support: { state: "SUPPORTED", note: "合成依据逐字支持此合成待核主张，仅为人工测试判断。" }, decision: { state: "KEEP", note: "=人工保留理由 <&>" } };
  const input = { id, requestId: randomUUID(), expectedRevision: read.revision, entry };
  const identity = { type: "remote", clientId: "synthetic-reviewer", scope: "collaborator" } satisfies Parameters<typeof saveTauriEntry>[5];
  const saved = await saveTauriEntry(workspace, sessionId, reportId, input, "lawyer", identity);
  expect(await saveTauriEntry(workspace, sessionId, reportId, input, "lawyer", identity)).toEqual(saved);
  await expect(saveTauriEntry(workspace, sessionId, reportId, { ...input, entry: { ...entry, claim: "请求键不能用于另一内容" } }, "lawyer", identity)).rejects.toMatchObject({ status: 409, code: "lexorder_cite_entry_request" });
  await expect(saveTauriEntry(workspace, sessionId, reportId, { ...input, requestId: randomUUID() }, "lawyer", identity)).rejects.toMatchObject({ status: 409, code: "lexorder_cite_entry_revision" });
  const reopened = await readTauriCitation(workspace, sessionId, reportId, { citation: id });
  if (!("entry" in reopened) || !reopened.entry) throw new Error("Missing saved citation");
  expect(reopened.entry.decision.note).toBe(entry.decision.note);
  expect(reopened.source?.text).toBe(original);
  expect(reopened.history).toContain(read.revision);
  const before = await readTauriCitation(workspace, sessionId, reportId, { citation: id, revision: String(read.revision) });
  if (!("entry" in before) || !before.entry) throw new Error("Missing original revision");
  expect(before.current).toBe(false); expect(before.entry.support.state).toBe("UNREVIEWED");
  const research = await getWorkbenchResearch(workspace, sessionId, reportId);
  expect(research.reviews[0].value.evidence?.sha256).toBe(source.source.archive.sha256);
  expect(research.entries.at(-1)?.actorIdentity?.clientId).toBe("synthetic-reviewer");
  const snapshot = await readTauriExport(workspace, sessionId, reportId);
  const word = await writeCiteReport(snapshot.snapshot, "docx", snapshot), csv = await writeCiteReport(snapshot.snapshot, "csv", snapshot);
  const xml = strFromU8(unzipSync(word)["word/document.xml"]);
  expect(xml).toContain("文书核引报告"); expect(xml).toContain("法源版本与修订留存"); expect(xml).toContain("cite_overview");
  expect(xml).toContain(source.source.archive.sha256); expect(xml).toContain("synthetic-reviewer"); expect(xml).toContain("人工保留理由");
  expect(csv.toString()).toContain("'=人工保留理由 <&>");
  const excel = await exportCiteWorkbench(workspace, sessionId, { documentId: checked.result.document.id, reportId, format: "xlsx" });
  expect(zipPart(excel.base64, "xl/workbook.xml")).toContain("核引登记");
  await markCiteWorkbenchRow(workspace, sessionId, "1", { documentId: checked.result.document.id, reportId, expectedRevision: 0, status: "uncertain", note: "另一处新备注" }, "lawyer");
  await expect(saveTauriEntry(workspace, sessionId, reportId, { ...input, expectedRevision: saved.revision }, "lawyer")).rejects.toMatchObject({ status: 409 });
});

test("the original index keeps repeated citation occurrences and preexisting lawyer notes", async () => {
  const text = rawCitation + "；另处再引" + rawCitation;
  const view = await runCiteWorkbench(workspace, sessionId, textInput(text));
  if (!view.result) throw new Error("Missing report");
  const { report, document } = view.result;
  expect(report.rows).toHaveLength(2);
  await markCiteWorkbenchRow(workspace, sessionId, "2", { documentId: document.id, reportId: report.id, expectedRevision: 0, status: "uncertain", note: "第二处既有备注" }, "lawyer");
  const citations = report.rows.map((row, index) => {
    const loc = row.citation.location, block = document.blocks.find(block => block.paragraph === loc.paragraph);
    if (!block) throw new Error("Missing block");
    const range = { anchorId: block.id, page: null, start: loc.start, end: loc.end, text: row.citation.raw };
    return { ...range, id: "original-index-" + index, authorityKey: "statute:synthetic", authorityLabel: rawCitation, pin: "1", ranges: [range], context: { text: block.text, ranges: [{ ...range, start: 0, end: block.text.length, text: block.text }] }, quote: null };
  });
  const saved = await registerTauriCitations(workspace, sessionId, report.id, { documentId: report.id, parseRunId: document.id, citations }, "lawyer");
  expect(saved.failed).toEqual([]); expect(new Set(saved.items.map(item => item.id)).size).toBe(2);
  const last = await readTauriCitation(workspace, sessionId, report.id, { citation: saved.items[1].id });
  if (!("entry" in last) || !last.entry) throw new Error("Missing registered entry");
  expect(last.entry.extraction?.id).toBe("original-index-1"); expect(last.entry.decision.note).toBe("第二处既有备注");
  expect((await registerTauriCitations(workspace, sessionId, report.id, { documentId: report.id, parseRunId: document.id, citations }, "lawyer")).existing).toBe(2);
});

test("original context ranges retain quotations continuing into another fixed passage", async () => {
  const checked = await runCiteWorkbench(workspace, sessionId, textInput(rawCitation + ' says "The synthetic quotation' + '\ncontinues in this passage."'));
  if (!checked.result) throw new Error("Missing report");
  const { report, document } = checked.result;
  const ranges = document.blocks.map(block => ({ anchorId: block.id, page: null, start: 0, end: block.text.length, text: block.text }));
  const indexed = await registerTauriCitations(workspace, sessionId, report.id, { documentId: report.id, parseRunId: document.id,
    citations: [{ ...ranges[0], id: "two-passages", authorityKey: "synthetic", authorityLabel: rawCitation, pin: null, quote: "The synthetic quotation continues in this passage.", context: { text: ranges.map(range => range.text).join(" "), ranges } }] }, "lawyer");
  expect(indexed.failed).toEqual([]);
  const current = await readTauriCitation(workspace, sessionId, report.id, { citation: indexed.items[0].id });
  if (!("entry" in current) || !current.entry) throw new Error("Missing citation");
  const saved = await saveTauriEntry(workspace, sessionId, report.id, { id: current.id, requestId: randomUUID(), expectedRevision: current.revision,
    entry: { ...current.entry, decision: { state: "QUERY", note: "逐段核对跨段原文" } } }, "lawyer");
  const reopened = await readTauriCitation(workspace, sessionId, report.id, { citation: saved.id });
  if (!("entry" in reopened) || !reopened.entry) throw new Error("Missing reopened citation");
  expect(reopened.entry.quotedText).toBe("The synthetic quotation continues in this passage.");
  expect(reopened.entry.extraction?.contextRanges).toHaveLength(2);
});
test("original intake persists font and wording advisories, canonical fields and revisions without replacing lawyer decisions", async () => {
  const cite = "Synthetic v. Sample, 1 U.S. 2, at 3", text = cite + " clearly supports the synthetic proposition.";
  const extract = spyOn(pdfReader, "extractPdfText").mockResolvedValue({ pageCount: 1, pages: [{ page: 1, text }] });
  cleanups.push(() => extract.mockRestore());
  const checked = await runCiteWorkbench(workspace, sessionId, pdfInput());
  if (!checked.result) throw new Error("Missing report");
  const { report, document } = checked.result, block = document.blocks[0];
  const range = { anchorId: block.id, page: 1, start: 0, end: cite.length, text: cite, locationLabel: "forged label", textOffset: 9999 };
  const font = { ...range, end: "Synthetic v. Sample".length, text: "Synthetic v. Sample" }, degree = { ...range, start: text.indexOf("clearly"), end: text.indexOf("clearly") + 7, text: "clearly" };
  const advisories = [{ code: "typeface-case-roman", ranges: [font], fontEvidence: { italicNames: 3, romanNames: 1, fontNames: ["Times-Roman"] } }, { code: "overstatement-words", ranges: [degree] }];
  const citation = { ...range, id: "original-font-occurrence", authorityKey: "case:synthetic", authorityLabel: cite, pin: "3", ranges: [range], context: { text: "CLIENT CLAIM MUST NOT REPLACE ORIGINAL", ranges: [{ ...range, end: text.length, text }] }, advisories };
  const payload = { documentId: report.id, parseRunId: document.id, citations: [citation] };
  const registered = await registerTauriCitations(workspace, sessionId, report.id, payload, "lawyer");
  expect(registered.failed).toEqual([]);
  const current = await readTauriCitation(workspace, sessionId, report.id, { citation: registered.items[0].id });
  if (!("entry" in current) || !current.entry) throw new Error("Missing citation");
  expect(current.entry.claim).toBe(text); expect(current.entry.manuscript.end).toBe(cite.length);
  expect(current.entry.extraction?.formFindings?.[0].code).toBe("at-in-full-cite"); expect(current.entry.extraction?.needsSource).toBe(true);
  expect(current.advisories?.map(item => item.code).sort()).toEqual(["overstatement-words", "typeface-case-roman"]);
  expect(current.entry.extraction?.ranges[0]).toMatchObject({ locationLabel: "第 1 页" }); expect(current.entry.extraction?.ranges[0].textOffset).toBeUndefined();
  expect(current.entry.extraction?.advisories?.[0].ranges[0].textOffset).toBeUndefined();
  const stored = await getWorkbenchResearch(workspace, sessionId, report.id); expect(stored.entries.at(-1)?.entry.extraction?.advisories).toHaveLength(2);
  const saved = await saveTauriEntry(workspace, sessionId, report.id, { id: current.id, requestId: randomUUID(), expectedRevision: current.revision,
    entry: { ...current.entry, decision: { state: "QUERY", note: "人工理由在重新提取后保留" } } }, "lawyer");
  const refreshed = await registerTauriCitations(workspace, sessionId, report.id, { ...payload, citations: [{ ...citation, advisories: [] }] }, "lawyer");
  expect(refreshed.annotated).toBe(1); expect(refreshed.items[0].revision).toBe(saved.revision + 1);
  const reopened = await readTauriCitation(workspace, sessionId, report.id, { citation: current.id });
  if (!("entry" in reopened) || !reopened.entry) throw new Error("Missing current citation");
  expect(reopened.entry.decision.note).toBe("人工理由在重新提取后保留"); expect(reopened.advisories).toEqual([]);
  const old = await readTauriCitation(workspace, sessionId, report.id, { citation: current.id, revision: String(current.revision) });
  if (!("entry" in old) || !old.entry) throw new Error("Missing historical citation");
  expect(old.advisories).toHaveLength(2); expect(old.current).toBe(false);
});
test("original intake rejects forged advisory evidence, unordered fragments, mismatched primary ranges and absent quotations", async () => {
  const checked = await runCiteWorkbench(workspace, sessionId, textInput("Synthetic v. Sample clearly applies.\nIntermediate passage.\nLast passage."));
  if (!checked.result) throw new Error("Missing report");
  const { report, document } = checked.result;
  const all = document.blocks.map(block => ({ anchorId: block.id, page: null, start: 0, end: block.text.length, text: block.text }));
  const first = all[0], citation = { ...first, id: "guard", authorityKey: "case:synthetic", authorityLabel: "Synthetic v. Sample", pin: null, ranges: [first], context: { text: first.text, ranges: [first] } };
  const degree = { code: "overstatement-words", ranges: [first] };
  const invalid = [
    { ...citation, text: "wrong primary text" },
    { ...citation, context: { text: "wrong ordered context", ranges: [all[1], all[0]] } },
    { ...citation, context: { text: "nonadjacent", ranges: [all[0], all[2]] } },
    { ...citation, quote: "not present in the context" },
    { ...citation, advisories: [degree, degree] },
    { ...citation, advisories: [{ code: "typeface-case-roman", ranges: [first], fontEvidence: { italicNames: 3, romanNames: 1, fontNames: ["Times-Roman"] } }] },
    { ...citation, advisories: [{ ...degree, fontEvidence: { italicNames: 3, romanNames: 1, fontNames: ["Times-Roman"] } }] },
    { ...citation, advisories: [{ code: "overstatement-words", ranges: [all[2]] }] },
  ];
  const rejected = await registerTauriCitations(workspace, sessionId, report.id, { documentId: report.id, parseRunId: document.id, citations: invalid }, "lawyer");
  expect(rejected.items).toEqual([]); expect(rejected.failed).toHaveLength(invalid.length); expect((await getWorkbenchResearch(workspace, sessionId, report.id)).entries).toEqual([]);
});
test("original procedural-source classification and inherited short-form locator survive registration and manual revision", async () => {
  const text = "Plaintiff filed a motion under Fed. R. Civ. P. 12(b)(6).\nId.";
  const checked = await runCiteWorkbench(workspace, sessionId, textInput(text));
  if (!checked.result) throw new Error("Missing report");
  const { report, document } = checked.result, rule = document.blocks[0], short = document.blocks[1];
  const ruleText = "Fed. R. Civ. P. 12(b)(6)", start = rule.text.indexOf(ruleText);
  const range = { anchorId: rule.id, page: null, start, end: start + ruleText.length, text: ruleText };
  const shortRange = { anchorId: short.id, page: null, start: 0, end: short.text.length, text: short.text };
  const registered = await registerTauriCitations(workspace, sessionId, report.id, { documentId: report.id, parseRunId: document.id, citations: [
    { ...range, id: "rule", authorityKey: "rule:frcp", authorityLabel: ruleText, pin: "12(b)(6)", ranges: [range], context: { text: rule.text, ranges: [{ ...range, start: 0, end: rule.text.length, text: rule.text }] } },
    { ...shortRange, id: "bare-id", authorityKey: "case:synthetic", authorityLabel: "Synthetic case", pin: "32", context: { text: short.text, ranges: [shortRange] } },
  ] }, "lawyer");
  expect(registered.failed).toEqual([]);
  const procedural = await readTauriCitation(workspace, sessionId, report.id, { citation: registered.items[0].id });
  if (!("entry" in procedural) || !procedural.entry) throw new Error("Missing procedural citation");
  expect(procedural.needsSource).toBe(false); expect(procedural.entry.extraction?.needsSource).toBe(false);
  const id = registered.items[1].id, current = await readTauriCitation(workspace, sessionId, report.id, { citation: id });
  if (!("entry" in current) || !current.entry) throw new Error("Missing short-form citation");
  expect(current.citationLocator).toMatchObject({ kind: "INHERITED", inherited: "32" });
  await saveTauriEntry(workspace, sessionId, report.id, { id, requestId: randomUUID(), expectedRevision: current.revision, entry: { ...current.entry, claimedPin: "35", decision: { state: "QUERY", note: "人工另记定位，保留实际承前页码" } } }, "lawyer");
  const changed = await readTauriCitation(workspace, sessionId, report.id, { citation: id });
  if (!("entry" in changed) || !changed.entry) throw new Error("Missing revised short form");
  expect(changed.citationLocator).toMatchObject({ kind: "RECORDED", inherited: "32", recorded: "35" });
});

test("changed archives block original opening and new confirmation while retaining excerpts and history", async () => {
  const saved = await runCiteWorkbench(workspace, sessionId, textInput());
  if (!saved.result?.inputArchive) throw new Error("Missing archive");
  const { report, inputArchive } = saved.result;
  const path = join(root, inputArchive.path);
  await chmod(path, 0o600); await writeFile(path, "changed synthetic bytes");
  await expect(readWorkbenchArchiveFile(workspace, sessionId, report.id, inputArchive)).rejects.toMatchObject({ status: 409 });
  expect((await readTauriHistory(workspace, sessionId)).records[0].document.id).toBe(report.id);
  const read = await readTauriCitation(workspace, sessionId, report.id, { citation: tauriCitationId(report.id, "1") });
  if (!("entry" in read) || !read.entry) throw new Error("Missing saved excerpt");
  expect(read.manuscript?.text).toBe(rawCitation);
  await expect(saveTauriEntry(workspace, sessionId, report.id, { id: read.id, requestId: randomUUID(), expectedRevision: read.revision, entry: { ...read.entry, decision: { state: "QUERY", note: "不能以变动原件确认" } } }, "lawyer")).rejects.toMatchObject({ status: 409 });
});

test("saved project inputs freeze the selected version and cannot read support archives as matter files", async () => {
  const text = "\uFEFF" + rawCitation + "\r\n";
  await writeFile(join(root, "synthetic.md"), text);
  const sha256 = createHash("sha256").update(text).digest("hex");
  const first = await runCiteWorkbench(workspace, sessionId, { kind: "project_file", title: "synthetic.md", path: "synthetic.md", expectedSha256: sha256, expectedReportId: null });
  expect(first.result?.inputArchive?.source).toEqual({ kind: "project_file", path: "synthetic.md", expectedSha256: sha256 });
  await writeFile(join(root, "synthetic.md"), text + "changed");
  await expect(runCiteWorkbench(workspace, sessionId, { kind: "project_file", title: "synthetic.md", path: "synthetic.md", expectedSha256: sha256, expectedReportId: first.result?.report.id ?? null })).rejects.toMatchObject({ status: 409 });
  await expect(runCiteWorkbench(workspace, sessionId, { kind: "project_file", title: "secret.txt", path: first.result?.inputArchive?.path ?? ".legalwork/secret.txt", expectedSha256: sha256, expectedReportId: first.result?.report.id ?? null })).rejects.toMatchObject({ status: 403 });
});

test("export history reopens the exact published files after later decisions, and rejects changed or missing outputs", async () => {
  const saved = await runCiteWorkbench(workspace, sessionId, textInput());
  if (!saved.result?.inputArchive) throw new Error("Missing archived report");
  const { report, document } = saved.result;
  await markCiteWorkbenchRow(workspace, sessionId, "1", { documentId: document.id, reportId: report.id, expectedRevision: 0, status: "uncertain", note: "导出时第一版理由" }, "lawyer");
  const first = await saveCiteExport(workspace, sessionId, report.id, "docx");
  expect(await readFile(join(root, first.receipt.relativePath))).toEqual(Buffer.from(first.base64, "base64"));
  expect(first.receipt.sha256).toBe(createHash("sha256").update(Buffer.from(first.base64, "base64")).digest("hex"));
  expect(first.receipt.inputSha256).toBe(saved.result.inputArchive.sha256);
  await markCiteWorkbenchRow(workspace, sessionId, "1", { documentId: document.id, reportId: report.id, expectedRevision: 1, status: "needs_change", note: "导出后修改第二版理由" }, "lawyer");
  const second = await saveCiteExport(workspace, sessionId, report.id, "docx");
  expect(second.receipt.relativePath).not.toBe(first.receipt.relativePath);
  expect(second.receipt.snapshotSha256).not.toBe(first.receipt.snapshotSha256);
  expect((await readCiteSavedExport(workspace, sessionId, first.receipt.id)).base64).toBe(first.base64);
  const original = zipPart(first.base64, "word/document.xml");
  expect(original).toContain("导出时第一版理由"); expect(original).not.toContain("导出后修改第二版理由");
  expect(zipPart(second.base64, "word/document.xml")).toContain("导出后修改第二版理由");
  const csv = await saveCiteExport(workspace, sessionId, report.id, "csv"), excel = await saveCiteExport(workspace, sessionId, report.id, "xlsx");
  expect((await readCiteSavedExport(workspace, sessionId, csv.receipt.id)).base64).toBe(csv.base64);
  expect((await readCiteSavedExport(workspace, sessionId, excel.receipt.id)).base64).toBe(excel.base64);
  expect(await listCiteSavedExports(workspace, "other-session")).toEqual([]);
  await writeFile(join(root, first.receipt.relativePath), "changed synthetic output");
  await expect(readCiteSavedExport(workspace, sessionId, first.receipt.id)).rejects.toMatchObject({ status: 409, code: "lexorder_cite_export_changed" });
  await rm(join(root, second.receipt.relativePath));
  await expect(readCiteSavedExport(workspace, sessionId, second.receipt.id)).rejects.toMatchObject({ status: 404, code: "lexorder_cite_export_missing" });
  expect(await listCiteSavedExports(workspace, sessionId)).toHaveLength(4);
});

test("same session ids in different cases and different sessions in one case do not share reports", async () => {
  const saved = await runCiteWorkbench(workspace, sessionId, textInput());
  if (!saved.result) throw new Error("Expected a saved report");
  const otherCase = join(root, "synthetic-case-b");
  const query = { documentId: saved.result.document.id, reportId: saved.result.report.id };
  for (const [caseRoot, session] of [[otherCase, sessionId], [root, "synthetic-session-b"]]) {
    expect(await readCiteWorkbench({ id: caseRoot === root ? workspace.id : "synthetic-other-case", path: caseRoot }, session)).toEqual({ result: null, marks: null });
    await expect(exportCiteWorkbench({ id: caseRoot === root ? workspace.id : "synthetic-other-case", path: caseRoot }, session, { ...query, format: "docx" }))
      .rejects.toMatchObject({ status: 404, code: "lexorder_cite_workbench_report" });
  }
  expect(await readCiteWorkbench(workspace, sessionId)).toEqual(saved);
});

test("cancellation before work starts or after extraction preserves the visible report", async () => {
  const saved = await runCiteWorkbench(workspace, sessionId, textInput());
  if (!saved.result) throw new Error("Expected a saved report");
  const stopped = new AbortController();
  const reason = new DOMException("Synthetic cancellation", "AbortError");
  stopped.abort(reason);
  await expect(runCiteWorkbench(workspace, sessionId, textInput(rawCitation, saved.result.report.id), stopped.signal)).rejects.toBe(reason);
  const duringPdf = new AbortController();
  const extract = spyOn(pdfReader, "extractPdfText").mockImplementation(async () => {
    duringPdf.abort(reason);
    return { pageCount: 1, pages: [{ page: 1, text: rawCitation }] };
  });
  cleanups.push(() => extract.mockRestore());
  await expect(runCiteWorkbench(workspace, sessionId, { ...pdfInput(), expectedReportId: saved.result.report.id }, duringPdf.signal)).rejects.toBe(reason);
  expect(await readCiteWorkbench(workspace, sessionId)).toEqual(saved);
});

test("a damaged mark store prevents report replacement rather than losing the previous snapshot", async () => {
  const saved = await runCiteWorkbench(workspace, sessionId, textInput());
  if (!saved.result) throw new Error("Expected a saved report");
  const marksPath = join(root, ".legalwork", "lexorder", "cite-check-marks.json");
  await writeFile(marksPath, "{synthetic-corruption");
  await expect(runCiteWorkbench(workspace, sessionId, textInput("合成新文稿。", saved.result.report.id)))
    .rejects.toMatchObject({ status: 503, code: "lexorder_cite_marks_unreadable" });
  expect(await readFile(marksPath, "utf8")).toBe("{synthetic-corruption");
  await rm(marksPath);
  expect(await readCiteWorkbench(workspace, sessionId)).toEqual(saved);
});

test("text keeps empty paragraphs, form-feed pages and UTF-16 offsets without trimming", async () => {
  const input = textInput(`  合成🙂\r\n\r\n${rawCitation}\f末页\n`);
  const read = await readCiteWorkbenchDocument(input);
  expect(read.document.blocks.map(block => [block.paragraph, block.page, block.text])).toEqual([
    [1, 1, "  合成🙂"], [2, 1, ""], [3, 1, rawCitation], [4, 2, "末页"], [5, 2, ""],
  ]);
  expect(read.document.pageCount).toBe(2);
  expect(read.extractionInput).toEqual({ text: `  合成🙂\r\n\r\n${rawCitation}\f末页\n` });
  expect((await readCiteWorkbenchDocument({ ...input, title: "另一个标题.txt" })).document.id).toBe(read.document.id);
  expect((await readCiteWorkbenchDocument(textInput(rawCitation + "修改"))).document.id).not.toBe(read.document.id);
});

test("DOCX locations retain visible revisions, empty paragraphs, tables and real footnotes", async () => {
  const bytes = zipSync({
    "word/document.xml": strToU8(`<w:document xmlns:w="${wordNs}"><w:body><w:p><w:r><w:t>合成正文</w:t></w:r><w:del><w:r><w:delText>已删除</w:delText></w:r></w:del><w:ins><w:r><w:t>${rawCitation}</w:t><w:tab/><w:t>附记</w:t><w:br/><w:t>续行</w:t></w:r></w:ins></w:p><w:p/><w:tbl><w:tr><w:tc><w:p><w:r><w:t>合成表格</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`),
    "word/footnotes.xml": strToU8(`<w:footnotes xmlns:w="${wordNs}"><w:footnote w:type="separator"><w:p><w:r><w:t>分隔符</w:t></w:r></w:p></w:footnote><w:footnote w:id="1"><w:p><w:r><w:t>合成脚注</w:t></w:r></w:p></w:footnote></w:footnotes>`),
  });
  const read = await readCiteWorkbenchDocument({ kind: "docx", title: "合成.docx", base64: Buffer.from(bytes).toString("base64"), expectedReportId: null });
  expect(read.document.blocks.map(block => [block.paragraph, block.section, block.part, block.text])).toEqual([
    [1, 0, undefined, `合成正文${rawCitation}\t附记\n续行`], [2, 0, undefined, ""],
    [3, 0, undefined, "合成表格"], [4, 1, "footnotes", "合成脚注"],
  ]);
  expect(read.document.pageCount).toBeUndefined();
  expect(read.document.blocks.every(block => block.page === undefined)).toBe(true);
});

test("PDF physical pages survive empty pages and embedded form-feed characters", async () => {
  const extract = spyOn(pdfReader, "extractPdfText").mockResolvedValue({ pageCount: 3,
    pages: [{ page: 1, text: "首页\f页内换行" }, { page: 2, text: "" }, { page: 3, text: rawCitation }] });
  cleanups.push(() => extract.mockRestore());
  const view = await runCiteWorkbench(workspace, sessionId, pdfInput());
  if (!view.result || view.result.report.status !== "checked") throw new Error("Expected a checked PDF report");
  expect(view.result.document.pageCount).toBe(3);
  expect(view.result.document.blocks.map(block => [block.page, block.text])).toEqual([
    [1, "首页"], [1, "页内换行"], [2, ""], [3, rawCitation],
  ]);
  expect(view.result.report.rows[0].citation.location.page).toBe(3);
  expect(view.result.document.notes.join("\n")).toContain("第 2 页未提取到可读文字");
});

test("a single-page PDF still supplies physical page one to the citation", async () => {
  const extract = spyOn(pdfReader, "extractPdfText").mockResolvedValue({ pageCount: 1, pages: [{ page: 1, text: rawCitation }] });
  cleanups.push(() => extract.mockRestore());
  const view = await runCiteWorkbench(workspace, sessionId, pdfInput());
  expect(view.result?.document.pageCount).toBe(1);
  expect(view.result?.report.rows[0]?.citation.location.page).toBe(1);
});

test("PDF text limits and extraction failures remain distinct from caller timeout or cancellation", async () => {
  const extract = spyOn(pdfReader, "extractPdfText").mockRejectedValue(new ApiError(400, "pdf_text_size", "synthetic size limit"));
  cleanups.push(() => extract.mockRestore());
  await expect(readCiteWorkbenchDocument(pdfInput())).rejects.toMatchObject({ status: 413, code: "lexorder_cite_workbench_pdf_text_size" });
  extract.mockRejectedValue(new Error("synthetic damaged PDF"));
  await expect(readCiteWorkbenchDocument(pdfInput())).rejects.toMatchObject({ status: 400, code: "lexorder_cite_workbench_pdf" });
  const controller = new AbortController();
  const reason = new DOMException("Synthetic caller deadline", "TimeoutError");
  extract.mockImplementation(async () => { controller.abort(reason); throw new Error("reader stopped"); });
  await expect(readCiteWorkbenchDocument(pdfInput(), controller.signal)).rejects.toBe(reason);
});

test("empty text and invalid file formats fail without producing a saved report", async () => {
  await expect(readCiteWorkbenchDocument(textInput(" \n\t")))
    .rejects.toMatchObject({ status: 400, code: "lexorder_cite_workbench_text_empty" });
  await expect(runCiteWorkbench(workspace, sessionId, { kind: "docx", title: "合成.docx", base64: Buffer.from("not a zip").toString("base64"), expectedReportId: null }))
    .rejects.toMatchObject({ status: 400, code: "lexorder_cite_workbench_docx" });
  await expect(runCiteWorkbench(workspace, sessionId, { ...pdfInput(), base64: Buffer.from("not a PDF").toString("base64") }))
    .rejects.toMatchObject({ status: 400, code: "lexorder_cite_workbench_pdf" });
  expect(await readCiteWorkbench(workspace, sessionId)).toEqual({ result: null, marks: null });
});

test("text and file byte limits accept the exact boundary and reject one additional unit", async () => {
  const text = "字".repeat(CITE_CHECK_MAX_TEXT);
  expect((await readCiteWorkbenchDocument(textInput(text))).document.blocks[0].text).toBe(text);
  await expect(readCiteWorkbenchDocument(textInput(text + "字")))
    .rejects.toMatchObject({ status: 413, code: "lexorder_cite_workbench_text_size" });
  const extract = spyOn(pdfReader, "extractPdfText").mockResolvedValue({ pageCount: 1, pages: [{ page: 1, text: "合成边界" }] });
  cleanups.push(() => extract.mockRestore());
  const bytes = Buffer.alloc(CITE_WORKBENCH_MAX_FILE_BYTES);
  bytes.write("%PDF-synthetic-boundary");
  expect((await readCiteWorkbenchDocument({ ...pdfInput(), base64: bytes.toString("base64") })).document.pageCount).toBe(1);
  await expect(readCiteWorkbenchDocument({ ...pdfInput(), base64: Buffer.concat([bytes, Buffer.from([0])]).toString("base64") }))
    .rejects.toMatchObject({ status: 413, code: "lexorder_cite_workbench_file_size" });
  expect(extract).toHaveBeenCalledTimes(1);
});

test("a report exceeding the citation limit cannot replace its predecessor", async () => {
  const saved = await runCiteWorkbench(workspace, sessionId, textInput());
  if (!saved.result) throw new Error("Expected a saved report");
  await expect(runCiteWorkbench(workspace, sessionId, textInput(Array.from({ length: 1501 }, () => rawCitation).join("\n"), saved.result.report.id)))
    .rejects.toMatchObject({ status: 413, code: "lexorder_cite_check_count" });
  expect(await readCiteWorkbench(workspace, sessionId)).toEqual(saved);
});
