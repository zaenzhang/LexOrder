import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { DOMParser } from "@xmldom/xmldom";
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

const rawCitation = "《合成程序法》第一条";
const original = "第一条 本条只用于合成测试，不代表任何真实法律。";
const sessionId = "synthetic-session";
const wordNs = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const sheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const cleanups: (() => void)[] = [];
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lexorder-tests-b-workbench-"));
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
  const view = await runCiteWorkbench(root, sessionId, textInput(text));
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
    await markCiteWorkbenchRow(root, sessionId, row.id, {
      documentId: result.document.id, reportId: result.report.id, expectedRevision: 0,
      status: statuses[index % statuses.length], note: `=合成备注 ${index + 1} <&>`,
    }, index % 2 ? "assistant" : "lawyer");
  }
  const reopened = await readCiteWorkbench(root, sessionId);
  expect(reopened.result).toEqual(result);
  expect(reopened.marks?.marks).toHaveLength(10);
  expect(reopened.marks?.revisions).toHaveLength(10);

  const query = { documentId: result.document.id, reportId: result.report.id };
  const word = await exportCiteWorkbench(root, sessionId, { ...query, format: "docx" });
  const excel = await exportCiteWorkbench(root, sessionId, { ...query, format: "xlsx" });
  expect(word.fileName).toBe("合成文书-核引清单-2026-12-07.docx");
  expect(excel.fileName).toBe("合成文书-核引清单-2026-12-07.xlsx");
  const doc = new DOMParser().parseFromString(zipPart(word.base64, "word/document.xml"), "application/xml");
  const wordRows = Array.from(doc.getElementsByTagNameNS(wordNs, "tr"));
  const sheet = new DOMParser().parseFromString(zipPart(excel.base64, "xl/worksheets/sheet2.xml"), "application/xml");
  const excelRows = Array.from(sheet.getElementsByTagNameNS(sheetNs, "row"));
  expect(wordRows).toHaveLength(11);
  expect(excelRows).toHaveLength(11);
  expect(sheet.getElementsByTagNameNS(sheetNs, "f").length).toBe(0);
  for (let index = 0; index < 10; index++) {
    const cells = wordRows[index + 1].getElementsByTagNameNS(wordNs, "tc");
    expect(cells[4].textContent).toBe(labels[index % labels.length]);
    expect(cells[5].textContent).toBe(`=合成备注 ${index + 1} <&>`);
    const spreadsheetCells = excelRows[index + 1].getElementsByTagNameNS(sheetNs, "c");
    expect(spreadsheetCells[25].textContent).toBe(labels[index % labels.length]);
    expect(spreadsheetCells[26].textContent).toBe(`=合成备注 ${index + 1} <&>`);
    expect(spreadsheetCells[26].getAttribute("t")).toBe("inlineStr");
  }
});

const exportFormats: ("docx" | "xlsx")[] = ["docx", "xlsx"];
test.each(exportFormats)("a %s workbench export discloses the missing input version without inventing a fingerprint", async format => {
  const view = await runCiteWorkbench(root, sessionId, textInput());
  if (!view.result) throw new Error("Expected a saved report");
  const { document, report } = view.result;
  expect(report.inputSnapshot).toBeUndefined();
  const exported = await exportCiteWorkbench(root, sessionId, { documentId: document.id, reportId: report.id, format });
  const part = format === "docx" ? "word/document.xml" : "xl/worksheets/sheet1.xml";
  const element = new DOMParser().parseFromString(zipPart(exported.base64, part), "application/xml").documentElement;
  if (!element) throw new Error("Expected an exported XML document");
  const summary = element.textContent;
  expect(summary).toContain("未记录输入版本，不能据此认定当前文书已经核对。");
  expect(summary).toContain(report.id);
  expect(summary).not.toContain("输入 SHA-256");
  expect(summary).not.toContain(document.id);
});

test("a stale rerun, mark or export cannot affect a newer report", async () => {
  const first = await runCiteWorkbench(root, sessionId, textInput());
  if (!first.result) throw new Error("Expected a saved report");
  const identity = { documentId: first.result.document.id, reportId: first.result.report.id };
  const next = await runCiteWorkbench(root, sessionId, textInput("合成材料，无任何法条引用。", first.result.report.id));
  expect(next.result?.report.status).toBe("no_references");
  await expect(runCiteWorkbench(root, sessionId, textInput(rawCitation, first.result.report.id)))
    .rejects.toMatchObject({ status: 409, code: "lexorder_cite_workbench_changed" });
  await expect(markCiteWorkbenchRow(root, sessionId, "1", { ...identity, expectedRevision: 0, status: "confirmed", note: "" }, "lawyer"))
    .rejects.toMatchObject({ status: 409, code: "lexorder_cite_workbench_changed" });
  await expect(exportCiteWorkbench(root, sessionId, { ...identity, format: "xlsx" }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_cite_workbench_changed" });
  expect(await readCiteWorkbench(root, sessionId)).toEqual(next);
});

test("same session ids in different cases and different sessions in one case do not share reports", async () => {
  const saved = await runCiteWorkbench(root, sessionId, textInput());
  if (!saved.result) throw new Error("Expected a saved report");
  const otherCase = join(root, "synthetic-case-b");
  const query = { documentId: saved.result.document.id, reportId: saved.result.report.id };
  for (const [caseRoot, session] of [[otherCase, sessionId], [root, "synthetic-session-b"]]) {
    expect(await readCiteWorkbench(caseRoot, session)).toEqual({ result: null, marks: null });
    await expect(exportCiteWorkbench(caseRoot, session, { ...query, format: "docx" }))
      .rejects.toMatchObject({ status: 409, code: "lexorder_cite_workbench_changed" });
  }
  expect(await readCiteWorkbench(root, sessionId)).toEqual(saved);
});

test("cancellation before work starts or after extraction preserves the visible report", async () => {
  const saved = await runCiteWorkbench(root, sessionId, textInput());
  if (!saved.result) throw new Error("Expected a saved report");
  const stopped = new AbortController();
  const reason = new DOMException("Synthetic cancellation", "AbortError");
  stopped.abort(reason);
  await expect(runCiteWorkbench(root, sessionId, textInput(rawCitation, saved.result.report.id), stopped.signal)).rejects.toBe(reason);
  const duringPdf = new AbortController();
  const extract = spyOn(pdfReader, "extractPdfText").mockImplementation(async () => {
    duringPdf.abort(reason);
    return { pageCount: 1, pages: [{ page: 1, text: rawCitation }] };
  });
  cleanups.push(() => extract.mockRestore());
  await expect(runCiteWorkbench(root, sessionId, { ...pdfInput(), expectedReportId: saved.result.report.id }, duringPdf.signal)).rejects.toBe(reason);
  expect(await readCiteWorkbench(root, sessionId)).toEqual(saved);
});

test("a damaged mark store prevents report replacement rather than losing the previous snapshot", async () => {
  const saved = await runCiteWorkbench(root, sessionId, textInput());
  if (!saved.result) throw new Error("Expected a saved report");
  const marksPath = join(root, ".legalwork", "lexorder", "cite-check-marks.json");
  await writeFile(marksPath, "{synthetic-corruption");
  await expect(runCiteWorkbench(root, sessionId, textInput("合成新文稿。", saved.result.report.id)))
    .rejects.toMatchObject({ status: 503, code: "lexorder_cite_marks_unreadable" });
  expect(await readFile(marksPath, "utf8")).toBe("{synthetic-corruption");
  await rm(marksPath);
  expect(await readCiteWorkbench(root, sessionId)).toEqual(saved);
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
  const view = await runCiteWorkbench(root, sessionId, pdfInput());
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
  const view = await runCiteWorkbench(root, sessionId, pdfInput());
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
  await expect(runCiteWorkbench(root, sessionId, { kind: "docx", title: "合成.docx", base64: Buffer.from("not a zip").toString("base64"), expectedReportId: null }))
    .rejects.toMatchObject({ status: 400, code: "lexorder_cite_workbench_docx" });
  await expect(runCiteWorkbench(root, sessionId, { ...pdfInput(), base64: Buffer.from("not a PDF").toString("base64") }))
    .rejects.toMatchObject({ status: 400, code: "lexorder_cite_workbench_pdf" });
  expect(await readCiteWorkbench(root, sessionId)).toEqual({ result: null, marks: null });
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
  const saved = await runCiteWorkbench(root, sessionId, textInput());
  if (!saved.result) throw new Error("Expected a saved report");
  await expect(runCiteWorkbench(root, sessionId, textInput(Array.from({ length: 1501 }, () => rawCitation).join("\n"), saved.result.report.id)))
    .rejects.toMatchObject({ status: 413, code: "lexorder_cite_check_count" });
  expect(await readCiteWorkbench(root, sessionId)).toEqual(saved);
});
