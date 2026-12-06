import { createHash } from "node:crypto";
import { DOMParser, type Element } from "@xmldom/xmldom";
import { unzipSync } from "fflate";
import type { CiteWorkbenchDocument, CiteWorkbenchInput } from "@legalwork/types/lexorder-cite-workbench";
import { extractPdfText } from "../../document-preparation/render.js";
import { ApiError } from "../../errors.js";
import { CITE_CHECK_MAX_TEXT } from "../schema.js";
import { CiteCheckExtractError } from "./extract.js";
import type { CitationParagraph } from "./multi-jurisdiction.js";
import { CITE_WORKBENCH_MAX_DOCUMENT_TEXT, CITE_WORKBENCH_MAX_FILE_BYTES } from "./workbench-schema.js";

const MAX_DOCX_XML_BYTES = 16 * 1024 * 1024;
const WORD_NAMESPACES = new Set([
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  "http://purl.oclc.org/ooxml/wordprocessingml/main",
]);
const MARKUP_COMPATIBILITY = "http://schemas.openxmlformats.org/markup-compatibility/2006";

// Keep this view identical to extract.ts's paragraph reader until its public
// readCitationParagraphs integration lands. Empty paragraphs and soft breaks
// are significant: citation offsets index these exact UTF-16 strings.
function plainParagraphs(text: string): CitationParagraph[] {
  let page = 1;
  const paginated = text.includes("\f");
  const paragraphs: CitationParagraph[] = [];
  for (const chunk of text.split(/(\f)|\r\n|\r|\n/u)) {
    if (chunk === "\f") page++;
    else if (chunk !== undefined) {
      paragraphs.push({ text: chunk, number: paragraphs.length + 1, section: 0, page: paginated ? page : undefined });
    }
  }
  return paragraphs;
}

function parseWordXml(bytes: Uint8Array, rootName: string): { root: Element; ns: string } {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le"
    : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  const xml = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new CiteCheckExtractError("Word 文档含有不支持的 XML 声明。");
  const root = new DOMParser({ onError: (level, message) => {
    if (level !== "warning") throw new Error(message);
  } }).parseFromString(xml, "application/xml").documentElement;
  if (!root?.namespaceURI || !WORD_NAMESPACES.has(root.namespaceURI) || root.localName !== rootName) {
    throw new CiteCheckExtractError("Word 文档正文或注释结构无法读取。");
  }
  return { root, ns: root.namespaceURI };
}

function wordParagraphs(root: Element, ns: string): string[] {
  const paragraphs: string[][] = [];
  const pending: Array<{ element: Element; lines?: string[] }> = [{ element: root }];
  while (pending.length) {
    const node = pending.pop();
    if (!node) break;
    const { element } = node;
    let lines = node.lines;
    if (element.namespaceURI === ns) {
      switch (element.localName) {
        case "del":
        case "moveFrom":
          continue;
        case "p":
          lines = [];
          paragraphs.push(lines);
          break;
        case "t":
          lines?.push(element.textContent ?? "");
          continue;
        case "tab":
          lines?.push("\t");
          continue;
        case "br":
        case "cr":
          lines?.push("\n");
          continue;
        case "noBreakHyphen":
          lines?.push("\u2011");
          continue;
      }
    }
    const children = Array.from(element.children);
    if (element.namespaceURI === MARKUP_COMPATIBILITY && element.localName === "AlternateContent") {
      const branch = children.find(child => child.localName === "Choice") ?? children.find(child => child.localName === "Fallback");
      if (branch) pending.push({ element: branch, lines });
    } else {
      for (const child of children.reverse()) pending.push({ element: child, lines });
    }
  }
  return paragraphs.map(parts => parts.join(""));
}

function docxParagraphs(bytes: Uint8Array): CitationParagraph[] {
  try {
    let expanded = 0;
    const parts = unzipSync(bytes, { filter: entry => {
      if (!/^word\/(document|footnotes|endnotes)\.xml$/u.test(entry.name)) return false;
      expanded += entry.originalSize;
      if (expanded > MAX_DOCX_XML_BYTES) throw new CiteCheckExtractError("Word 正文和脚注、尾注解压后须在 16 MiB 以内。");
      return true;
    } });
    const document = parts["word/document.xml"];
    if (!document) throw new CiteCheckExtractError("Word 文档缺少正文，请选择 DOCX 文件。");
    const { root, ns } = parseWordXml(document, "document");
    const body = Array.from(root.children).find(element => element.namespaceURI === ns && element.localName === "body");
    if (!body) throw new CiteCheckExtractError("Word 文档缺少正文，请选择 DOCX 文件。");
    const paragraphs: CitationParagraph[] = [];
    let length = 0;
    let section = 0;
    function append(texts: string[], part?: CitationParagraph["part"]) {
      for (const text of texts) {
        length += text.length + 1;
        if (length > CITE_WORKBENCH_MAX_DOCUMENT_TEXT) throw new CiteCheckExtractError("Word 正文和脚注、尾注须在 200 万字符以内。");
        paragraphs.push({ text, number: paragraphs.length + 1, section, part });
      }
      section++;
    }
    append(wordParagraphs(body, ns));
    const noteParts: NonNullable<CitationParagraph["part"]>[] = ["footnotes", "endnotes"];
    for (const part of noteParts) {
      const noteBytes = parts[`word/${part}.xml`];
      if (!noteBytes) continue;
      const notes = parseWordXml(noteBytes, part);
      for (const note of Array.from(notes.root.children)) {
        if (note.namespaceURI !== notes.ns || note.localName !== part.slice(0, -1)) continue;
        const type = note.getAttributeNS(notes.ns, "type");
        if (type && type !== "normal") continue;
        append(wordParagraphs(note, notes.ns), part);
      }
    }
    return paragraphs;
  } catch (error) {
    if (error instanceof CiteCheckExtractError) throw error;
    throw new CiteCheckExtractError("Word 文档无法读取，请选择有效的 DOCX 文件。", { cause: error });
  }
}

export type CiteWorkbenchDocumentRead = {
  document: CiteWorkbenchDocument;
  extractionInput: { text: string } | { docx: Uint8Array };
  paragraphs: CitationParagraph[];
};

/** Read an uploaded document without creating paths from its name or contents. */
export async function readCiteWorkbenchDocument(
  input: CiteWorkbenchInput,
  signal: AbortSignal = new AbortController().signal,
): Promise<CiteWorkbenchDocumentRead> {
  signal.throwIfAborted();
  const notes: string[] = [];
  let paragraphs: CitationParagraph[];
  let extractionInput: CiteWorkbenchDocumentRead["extractionInput"];
  let pageCount: number | undefined;
  const hash = createHash("sha256").update(input.kind + "\0");
  if (input.kind === "text") {
    if (input.text.length > CITE_CHECK_MAX_TEXT) {
      throw new ApiError(413, "lexorder_cite_workbench_text_size", "每次最多核对 20 万个文本字符。");
    }
    if (!input.text.trim()) throw new ApiError(400, "lexorder_cite_workbench_text_empty", "请输入要核对的文字。");
    hash.update(input.text);
    paragraphs = plainParagraphs(input.text);
    extractionInput = { text: input.text };
    if (input.text.includes("\f")) pageCount = paragraphs[paragraphs.length - 1]?.page;
  } else {
    const bytes = Buffer.from(input.base64, "base64");
    if (!bytes.length) throw new ApiError(400, "lexorder_cite_workbench_file_empty", "请选择有内容的文书。");
    if (bytes.length > CITE_WORKBENCH_MAX_FILE_BYTES) {
      throw new ApiError(413, "lexorder_cite_workbench_file_size", "Word 或 PDF 文件须在 8 MiB 以内。");
    }
    hash.update(bytes);
    if (input.kind === "docx") {
      try { paragraphs = docxParagraphs(bytes); }
      catch (error) {
        if (!(error instanceof CiteCheckExtractError)) throw error;
        throw new ApiError(400, "lexorder_cite_workbench_docx", error.message);
      }
      extractionInput = { docx: bytes };
      notes.push("Word 按正文、脚注和尾注提取可见文字；段落编号包含表格与空段，未推算排版页码。图片中的文字须先识别后再核对。");
    } else {
      if (!bytes.subarray(0, 1024).includes(Buffer.from("%PDF-"))) {
        throw new ApiError(400, "lexorder_cite_workbench_pdf", "请选择有效的 PDF 文件。");
      }
      let pdf: Awaited<ReturnType<typeof extractPdfText>>;
      try {
        pdf = await extractPdfText(bytes, signal);
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof ApiError && error.code === "pdf_text_size") {
          throw new ApiError(413, "lexorder_cite_workbench_pdf_text_size", "PDF 提取文字须在 200 万字符以内，请分份核对。");
        }
        throw new ApiError(400, "lexorder_cite_workbench_pdf", "PDF 文字无法读取，请检查文件是否损坏、设置了密码或超过 1000 页；较大的文书可分份核对。");
      }
      pageCount = pdf.pageCount;
      if (pageCount < 1) throw new ApiError(400, "lexorder_cite_workbench_pdf_empty", "PDF 没有可读取的页面。");
      // Only PDF page boundaries create form feeds. An embedded form-feed
      // character inside one page must not invent another physical page.
      const text = pdf.pages.map(page => page.text.replaceAll("\f", "\n")).join("\f");
      if (text.length > CITE_WORKBENCH_MAX_DOCUMENT_TEXT) {
        throw new ApiError(413, "lexorder_cite_workbench_pdf_text_size", "PDF 提取文字须在 200 万字符以内，请分份核对。");
      }
      paragraphs = plainParagraphs(text).map(paragraph => ({ ...paragraph, page: paragraph.page ?? 1 }));
      extractionInput = { text };
      notes.push("PDF 按原文件页序提取文字；页码为文件物理页码，可能与文书印刷页码不同。图片、手写批注及扫描内容需要先识别后再核对。");
      const emptyPages = pdf.pages.filter(page => !page.text.trim()).map(page => page.page);
      if (emptyPages.length) {
        notes.push(`第 ${emptyPages.join("、")} 页未提取到可读文字。请查看原件，确认是空白页还是需要文字识别的扫描页；这些页不能据此认定没有引用。`);
      }
    }
  }
  signal.throwIfAborted();
  return {
    document: {
      id: hash.digest("hex"),
      title: input.title,
      kind: input.kind,
      blocks: paragraphs.map(({ number, section, page, part, text }) => ({
        id: `paragraph-${number}`, paragraph: number, section, page, part, text,
      })),
      pageCount,
      notes,
    },
    extractionInput,
    paragraphs,
  };
}
