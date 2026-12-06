import { posix } from "node:path";
import { DOMParser, XMLSerializer, type Document, type Element, type Node } from "@xmldom/xmldom";
import { strToU8, unzipSync, zipSync } from "fflate";
import type { RedactionEdit, RedactionSegment } from "@legalwork/types/lexorder-redaction";
import { readAigcLabelFromDocx, writeAigcLabelToDocx } from "../aigc-label/docx.js";
import type { AigcLabel } from "../aigc-label/contract.js";

const WORD = new Set(["http://schemas.openxmlformats.org/wordprocessingml/2006/main", "http://purl.oclc.org/ooxml/wordprocessingml/main"]);
const MATH = new Set(["http://schemas.openxmlformats.org/officeDocument/2006/math", "http://purl.oclc.org/ooxml/officeDocument/math"]);
const XML_NS = "http://www.w3.org/XML/1998/namespace";
const REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const TYPE_NS = "http://schemas.openxmlformats.org/package/2006/content-types";
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_TEXT = 2_000_000;
const CONTROL = /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;
const AIGC_FIELDS = ["ContentProducer", "ProduceID", "ReservedCode1", "ContentPropagator", "PropagateID", "ReservedCode2"] satisfies Array<keyof AigcLabel>;
type Parts = Record<string, Uint8Array>;
type Token = { node: Element; text: string; kind: "text" | "tab" | "break" | "character" };
type Paragraph = { part: string; index: number; tokens: Token[]; text: string };
type AttributeText = { part: string; index: number; node: Element; text: string; namespace: string };
type PreparedDocx = { parts: Parts; documents: Map<string, Document>; paragraphs: Paragraph[]; attributes: AttributeText[]; label: AigcLabel | null; warnings: string[] };

function element(node: Node): node is Element { return node.nodeType === 1; }
function word(node: Node, name?: string): boolean {
  return element(node) && WORD.has(node.namespaceURI ?? "") && (!name || node.localName === name);
}
function children(node: Node): Element[] { return Array.from(node.childNodes).filter(element); }
function descendants(node: Element, name: string): Element[] {
  return Array.from(node.getElementsByTagNameNS(node.namespaceURI, name));
}
function wordAttribute(node: Element, name: string): string | null {
  for (const ns of WORD) { const value = node.getAttributeNS(ns, name); if (value !== null) return value; }
  return null;
}
function parseXml(bytes: Uint8Array): Document {
  let encoding = "utf-8";
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0x3c && bytes[1] === 0)) encoding = "utf-16le";
  if ((bytes[0] === 0xfe && bytes[1] === 0xff) || (bytes[0] === 0 && bytes[1] === 0x3c)) encoding = "utf-16be";
  const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("DOCX 包含不支持的 XML 文档类型或实体声明。");
  const document = new DOMParser({ onError(level) { if (level !== "warning") throw new Error("DOCX XML 无法解析。"); } })
    .parseFromString(text, "application/xml");
  if (!document.documentElement) throw new Error("DOCX XML 缺少根元素。");
  return document;
}
function serialize(document: Document): Uint8Array {
  const root = document.documentElement;
  if (!root) throw new Error("DOCX XML 缺少根元素。");
  return strToU8('<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(root));
}
function unpack(bytes: Uint8Array): Parts {
  if (!bytes.length || bytes.length > MAX_BYTES) throw new Error("DOCX 须为非空文件且不超过 64 MiB。");
  const names = new Set<string>(); let expanded = 0;
  const parts = unzipSync(bytes, { filter(entry) {
    expanded += entry.originalSize;
    if (names.has(entry.name) || names.size >= 3000 || expanded > MAX_BYTES ||
      !Number.isSafeInteger(entry.originalSize) || entry.originalSize < 0 ||
      entry.name.includes("\\") || entry.name.includes(":") || entry.name.startsWith("/") ||
      entry.name.split("/").some(component => component === ".." || component === ".") ||
      /(?:^|\/)(?:__proto__|prototype|constructor)(?:\/|$)/.test(entry.name))
      throw new Error("DOCX 部件重复、路径无效或解压后超过处理范围。");
    names.add(entry.name);
    if (/\.(?:xml|rels)$/i.test(entry.name) && entry.originalSize > 24 * 1024 * 1024)
      throw new Error("DOCX 的单个 XML 部件过大。");
    return !entry.name.endsWith("/");
  } });
  if (!parts["word/document.xml"] || !parts["[Content_Types].xml"] || !parts["_rels/.rels"])
    throw new Error("文件缺少 DOCX 正文或部件声明。");
  return parts;
}
function unwrap(node: Element, keep = Array.from(node.childNodes)) {
  const parent = node.parentNode;
  if (!parent) return;
  for (const child of keep) parent.insertBefore(child, node);
  parent.removeChild(node);
}
function remove(node: Node) { node.parentNode?.removeChild(node); }
function enabled(node: Element): boolean { return !["false", "0", "off"].includes(wordAttribute(node, "val") ?? "true"); }

/** Old revisions and opaque objects must not survive as recoverable ZIP parts. */
function sanitizeTree(root: Element, hiddenStyles: ReadonlySet<string>) {
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === 7 || child.nodeType === 8) { remove(child); continue; }
    if (!element(child)) continue;
    if (child.localName === "AlternateContent") {
      const branches = children(child), branch = branches.find(item => item.localName === "Fallback") ?? branches[0];
      if (branch) { sanitizeTree(branch, hiddenStyles); unwrap(child, Array.from(branch.childNodes)); }
      else remove(child);
      continue;
    }
    if (word(child)) {
      const name = child.localName;
      if (["del", "moveFrom", "delText", "instrText", "delInstrText", "fldChar", "commentRangeStart", "commentRangeEnd", "commentReference",
        "bookmarkStart", "bookmarkEnd", "permStart", "permEnd", "proofErr", "altChunk", "object", "subDoc",
        "dataBinding", "docVars", "mailMerge", "attachedTemplate", "trackRevisions", "removePersonalInformation",
        "smartTagPr", "customXmlPr", "sdtPr", "sdtEndPr", "background", "binData", "movie", "control",
        "moveFromRangeStart", "moveFromRangeEnd", "moveToRangeStart", "moveToRangeEnd"].includes(name ?? "") || name?.endsWith("PrChange") || name === "tblGridChange") {
        remove(child); continue;
      }
      if (name === "r") {
        const hidden = [...descendants(child, "vanish"), ...descendants(child, "webHidden"), ...descendants(child, "specVanish")].some(enabled);
        const styles = descendants(child, "rStyle").map(item => wordAttribute(item, "val"));
        let parent = child.parentNode;
        while (parent && !word(parent, "p")) parent = parent.parentNode;
        if (parent && element(parent) && word(parent, "p")) styles.push(...children(parent).filter(item => word(item, "pPr"))
          .flatMap(item => descendants(item, "pStyle").map(style => wordAttribute(style, "val"))));
        if (hidden || styles.some(style => style !== null && hiddenStyles.has(style))) { remove(child); continue; }
      }
      if (name === "drawing" || name === "pict") {
        // Text boxes become editable text. Images/objects themselves are never copied.
        sanitizeTree(child, hiddenStyles);
        const textboxes = Array.from(child.getElementsByTagNameNS("*", "txbxContent")).filter(item => word(item));
        const text = textboxes.flatMap(box => descendants(box, "p").map(paragraph => paragraphTokens(paragraph).map(token => token.text).join(""))).join(" ");
        if (text && child.ownerDocument) {
          const replacement = child.ownerDocument.createElementNS(child.namespaceURI, `${child.prefix ?? "w"}:t`);
          replacement.setAttributeNS(XML_NS, "xml:space", "preserve"); replacement.textContent = text;
          child.parentNode?.replaceChild(replacement, child);
        } else remove(child);
        continue;
      }
      if (name === "sdt") {
        const content = children(child).find(item => word(item, "sdtContent"));
        if (content) { sanitizeTree(content, hiddenStyles); unwrap(child, Array.from(content.childNodes)); }
        else remove(child);
        continue;
      }
    }
    sanitizeTree(child, hiddenStyles);
    if (word(child) && ["ins", "moveTo", "fldSimple", "hyperlink", "smartTag", "customXml"].includes(child.localName ?? "")) unwrap(child);
  }
  for (const attribute of Array.from(root.attributes)) {
    if (["author", "initials", "date", "dateUtc", "insAuthor", "delAuthor"].includes(attribute.localName ?? "") ||
      attribute.localName?.startsWith("rsid")) root.removeAttributeNode(attribute);
  }
}
function hiddenStyleIds(styles: Document | undefined): Set<string> {
  const hidden = new Set<string>(), based = new Map<string, string>();
  if (!styles?.documentElement) return hidden;
  for (const style of Array.from(styles.getElementsByTagNameNS("*", "style")).filter(item => word(item))) {
    const id = wordAttribute(style, "styleId"); if (!id) continue;
    if ([...descendants(style, "vanish"), ...descendants(style, "webHidden")].some(enabled)) hidden.add(id);
    const parent = descendants(style, "basedOn")[0], base = parent && wordAttribute(parent, "val");
    if (base) based.set(id, base);
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const [id, base] of based) if (!hidden.has(id) && hidden.has(base)) { hidden.add(id); changed = true; }
  }
  return hidden;
}
function paragraphTokens(paragraph: Element): Token[] {
  const tokens: Token[] = [];
  function visit(parent: Element) {
    for (const child of children(parent)) {
      if (word(child, "p")) continue;
      if (word(child, "t") || (MATH.has(child.namespaceURI ?? "") && child.localName === "t"))
        tokens.push({ node: child, text: child.textContent ?? "", kind: "text" });
      else if (word(child, "tab")) tokens.push({ node: child, text: "\t", kind: "tab" });
      else if (word(child, "br") || word(child, "cr")) tokens.push({ node: child, text: "\n", kind: "break" });
      else if (word(child, "noBreakHyphen") || word(child, "softHyphen")) tokens.push({ node: child, text: "-", kind: "character" });
      else visit(child);
    }
  }
  visit(paragraph); return tokens;
}
function neutralStyleMetadata(documents: ReadonlyMap<string, Document>) {
  const styles = new Map<string, string>();
  for (const document of documents.values()) for (const node of Array.from(document.getElementsByTagNameNS("*", "style")).filter(item => word(item))) {
    const id = wordAttribute(node, "styleId"); if (id && !styles.has(id)) styles.set(id, `redaction_style_${styles.size + 1}`);
  }
  for (const document of documents.values()) for (const node of Array.from(document.getElementsByTagName("*"))) {
    if (word(node, "style")) {
      const id = wordAttribute(node, "styleId"), replacement = id && styles.get(id);
      if (replacement && node.namespaceURI) node.setAttributeNS(node.namespaceURI, `${node.prefix ?? "w"}:styleId`, replacement);
      for (const child of children(node)) if (word(child, "name") || word(child, "aliases")) remove(child);
    }
    if (word(node) && ["pStyle", "rStyle", "basedOn", "next", "link", "numStyleLink", "styleLink"].includes(node.localName ?? "")) {
      const id = wordAttribute(node, "val"), replacement = id && styles.get(id);
      if (replacement && node.namespaceURI) node.setAttributeNS(node.namespaceURI, `${node.prefix ?? "w"}:val`, replacement);
    }
    if (word(node, "latentStyles")) remove(node);
    if (["theme", "themeElements", "clrScheme", "fontScheme", "fmtScheme"].includes(node.localName ?? "") && node.hasAttribute("name"))
      node.setAttribute("name", "脱敏样式");
  }
}
function partLabel(part: string) {
  if (part === "word/document.xml") return "正文";
  if (part.startsWith("word/header")) return "页眉";
  if (part.startsWith("word/footer")) return "页脚";
  if (part === "word/footnotes.xml") return "脚注";
  if (part === "word/endnotes.xml") return "尾注";
  if (part === "word/numbering.xml") return "自动编号";
  return "文书文字";
}
function safePart(path: string): boolean {
  return path === "[Content_Types].xml" || path === "_rels/.rels" ||
    /^word\/(?:document|styles|stylesWithEffects|numbering|fontTable|footnotes|endnotes|header\d*|footer\d*)\.xml$/.test(path) ||
    /^word\/theme\/theme\d*\.xml$/.test(path) || /^word\/_rels\/[^/]+\.xml\.rels$/.test(path);
}
function cleanRegistrations(parts: Parts, documents: Map<string, Document>) {
  for (const [path, document] of documents) {
    const root = document.documentElement; if (!root) continue;
    if (path.endsWith(".rels")) {
      if (root.namespaceURI !== REL_NS || root.localName !== "Relationships") throw new Error("DOCX 关系部件格式无效。");
      const base = path === "_rels/.rels" ? "" : posix.dirname(posix.dirname(path));
      for (const relation of children(root)) {
        const target = relation.getAttribute("Target"), type = relation.getAttribute("Type");
        const destination = target ? posix.resolve("/", base, target).slice(1) : "";
        if (relation.namespaceURI !== REL_NS || relation.localName !== "Relationship" ||
          relation.getAttribute("TargetMode") === "External" || !target ||
          !Object.hasOwn(parts, destination) || !type ||
          !/(?:\/)(?:officeDocument|styles|stylesWithEffects|numbering|settings|webSettings|fontTable|footnotes|endnotes|header|footer|theme)$/.test(type)) remove(relation);
      }
    } else if (path === "[Content_Types].xml") {
      if (root.namespaceURI !== TYPE_NS || root.localName !== "Types") throw new Error("DOCX 内容类型声明无效。");
      for (const entry of children(root)) {
        if (entry.localName === "Override") {
          const name = entry.getAttribute("PartName");
          if (!name?.startsWith("/") || !Object.hasOwn(parts, name.slice(1))) remove(entry);
        } else if (entry.localName === "Default") {
          if (!["xml", "rels"].includes(entry.getAttribute("Extension") ?? "")) remove(entry);
        } else remove(entry);
      }
      const main = children(root).find(item => item.getAttribute("PartName") === "/word/document.xml");
      if (main?.getAttribute("ContentType") !== "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml")
        throw new Error("仅支持普通 DOCX；不支持含宏或加密的 Word 文件。");
    }
  }
  const rootRelations = documents.get("_rels/.rels")?.documentElement;
  if (!rootRelations || !children(rootRelations).some(item => item.getAttribute("Type")?.endsWith("/officeDocument") &&
    posix.resolve("/", item.getAttribute("Target") ?? "").slice(1) === "word/document.xml"))
    throw new Error("DOCX 正文关系无效。");
}
function prepare(bytes: Uint8Array): PreparedDocx {
  const originalParts = unpack(bytes);
  const label = readAigcLabelFromDocx(bytes);
  const custom = originalParts["docProps/custom.xml"];
  if (custom && !label && Array.from(parseXml(custom).getElementsByTagNameNS("*", "property")).some(item => item.getAttribute("name") === "AIGC"))
    throw new Error("原 DOCX 的 AIGC 隐式标识无效，请先修复标识；不能静默移除。");
  const parts: Parts = {}, documents = new Map<string, Document>();
  for (const [path, part] of Object.entries(originalParts)) if (safePart(path)) { parts[path] = part; documents.set(path, parseXml(part)); }
  const mainRoot = documents.get("word/document.xml")?.documentElement;
  if (!mainRoot || !word(mainRoot, "document") || !children(mainRoot).some(item => word(item, "body")))
    throw new Error("DOCX 缺少有效正文。");
  for (const path of documents.keys()) if (path !== "_rels/.rels" && path.endsWith(".rels")) {
    const owner = posix.join(posix.dirname(posix.dirname(path)), posix.basename(path, ".rels"));
    if (!Object.hasOwn(parts, owner)) { delete parts[path]; documents.delete(path); }
  }
  const hidden = hiddenStyleIds(documents.get("word/styles.xml"));
  for (const document of documents.values()) if (document.documentElement) sanitizeTree(document.documentElement, hidden);
  neutralStyleMetadata(documents);
  cleanRegistrations(parts, documents);
  const paragraphs: Paragraph[] = [], attributes: AttributeText[] = []; let length = 0;
  for (const [part, document] of [...documents].sort(([a], [b]) => a.localeCompare(b))) {
    if (part === "word/numbering.xml") for (const [index, node] of Array.from(document.getElementsByTagNameNS("*", "lvlText")).filter(item => word(item)).entries()) {
      const text = wordAttribute(node, "val");
      if (text && node.namespaceURI) { attributes.push({ part, index, node, text, namespace: node.namespaceURI }); length += text.length; }
    }
    if (!/^word\/(?:document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(part)) continue;
    for (const [index, paragraph] of Array.from(document.getElementsByTagNameNS("*", "p")).filter(item => word(item)).entries()) {
      const tokens = paragraphTokens(paragraph), text = tokens.map(token => token.text).join("");
      length += text.length;
      if (length > MAX_TEXT || paragraphs.length >= 30_000) throw new Error("DOCX 文字或段落数量超过处理范围，请拆分材料。");
      paragraphs.push({ part, index, tokens, text });
    }
  }
  if (length > MAX_TEXT || attributes.length > 10_000) throw new Error("DOCX 文字数量超过处理范围，请拆分材料。");
  return { parts, documents, paragraphs, attributes, label, warnings: [
    "DOCX 副本保留可编辑文字和基础排版；移除嵌入图片、对象、缩略图、批注、旧修订、隐藏文字、外链及其他私有附加部件。文本框转为普通文字。",
    "需要保留图片或复杂版面的材料，请先另存为 PDF 后再脱敏。",
    ...(label ? ["已保留原文件经校验的 AIGC 隐式标识；其他文档属性已清除。"] : []),
  ] };
}

export function readRedactionDocx(bytes: Uint8Array, documentId: string): { segments: RedactionSegment[]; warnings: string[] } {
  const prepared = prepare(bytes);
  const segments: RedactionSegment[] = prepared.paragraphs.filter(paragraph => paragraph.text.length > 0).map(paragraph => ({
    id: `${documentId}:docx:${paragraph.part}:${paragraph.index}`, documentId, text: paragraph.text,
    label: `${partLabel(paragraph.part)} · 第 ${paragraph.index + 1} 段`, part: paragraph.part, source: "docx",
  }));
  for (const attribute of prepared.attributes) segments.push({ id: `${documentId}:docx:attribute:${attribute.part}:${attribute.index}`,
    documentId, text: attribute.text, label: `${partLabel(attribute.part)} · 第 ${attribute.index + 1} 项`, part: attribute.part, source: "docx" });
  if (prepared.label) for (const field of AIGC_FIELDS) if (prepared.label[field]) segments.push({
    id: `${documentId}:docx:aigc:${field}`, documentId, text: prepared.label[field],
    label: `AIGC 标识 · ${field}`, part: "docProps/custom.xml", source: "metadata",
  });
  return { segments, warnings: prepared.warnings };
}

function checkedEdits(text: string, edits: readonly RedactionEdit[]): RedactionEdit[] {
  const sorted = [...edits].sort((a, b) => a.start - b.start || a.end - b.end); let end = -1;
  for (const edit of sorted) {
    if (!Number.isInteger(edit.start) || !Number.isInteger(edit.end) || edit.start < 0 || edit.end <= edit.start ||
      edit.end > text.length || edit.start < end || text.slice(edit.start, edit.end) !== edit.original ||
      !edit.replacement || CONTROL.test(edit.replacement) || /[\r\n\t]/.test(edit.replacement))
      throw new Error("DOCX 脱敏位置或代称无效，请重新预览；同一位置不能重复或交叠替换。");
    end = edit.end;
  }
  return sorted;
}
function replaceText(text: string, edits: readonly RedactionEdit[]) {
  let output = text;
  for (const edit of checkedEdits(text, edits).reverse()) output = output.slice(0, edit.start) + edit.replacement + output.slice(edit.end);
  return output;
}
function replaceParagraph(paragraph: Paragraph, edits: readonly RedactionEdit[]) {
  const sorted = checkedEdits(paragraph.text, edits).reverse();
  const values = paragraph.tokens.map(token => token.text); let offset = 0;
  const starts = paragraph.tokens.map(token => { const start = offset; offset += token.text.length; return start; });
  for (const edit of sorted) for (let i = 0; i < paragraph.tokens.length; i++) {
    const token = paragraph.tokens[i], start = starts[i];
    const left = Math.max(0, edit.start - start), right = Math.min(token.text.length, edit.end - start);
    if (left >= right) continue;
    values[i] = values[i].slice(0, left) + (start <= edit.start ? edit.replacement : "") + values[i].slice(right);
  }
  for (let i = 0; i < paragraph.tokens.length; i++) {
    const { node, kind, text } = paragraph.tokens[i], value = values[i];
    if (value === text) continue;
    if (kind === "text") { node.textContent = value; node.setAttributeNS(XML_NS, "xml:space", "preserve"); }
    else if (!value) remove(node);
    else if (node.ownerDocument) {
      const replacement = node.ownerDocument.createElementNS(node.namespaceURI, `${node.prefix ?? "w"}:t`);
      replacement.setAttributeNS(XML_NS, "xml:space", "preserve"); replacement.textContent = value;
      node.parentNode?.replaceChild(replacement, node);
    }
  }
}

/** Returns new bytes only. The caller owns source snapshots, authorization and atomic writes. */
export function applyRedactionDocx(bytes: Uint8Array, edits: readonly RedactionEdit[]): { bytes: Uint8Array; warnings: string[] } {
  const prepared = prepare(bytes), byLocation = new Map<string, RedactionEdit[]>();
  for (const edit of edits) {
    const marker = edit.segmentId.lastIndexOf(":docx:");
    if (marker < 1) throw new Error("DOCX 脱敏片段标识无效。");
    const location = edit.segmentId.slice(marker + ":docx:".length);
    const list = byLocation.get(location) ?? []; list.push(edit); byLocation.set(location, list);
  }
  for (const paragraph of prepared.paragraphs) {
    const location = `${paragraph.part}:${paragraph.index}`, selected = byLocation.get(location);
    if (selected) { replaceParagraph(paragraph, selected); byLocation.delete(location); }
  }
  for (const attribute of prepared.attributes) {
    const location = `attribute:${attribute.part}:${attribute.index}`, selected = byLocation.get(location);
    if (selected) {
      attribute.node.setAttributeNS(attribute.namespace, `${attribute.node.prefix ?? "w"}:val`, replaceText(attribute.text, selected));
      byLocation.delete(location);
    }
  }
  let label = prepared.label;
  if (label) {
    const current = label;
    const value = (field: keyof AigcLabel) => {
      const selected = byLocation.get(`aigc:${field}`); byLocation.delete(`aigc:${field}`);
      return selected ? replaceText(current[field], selected) : current[field];
    };
    label = { ...label, ContentProducer: value("ContentProducer"), ProduceID: value("ProduceID"), ReservedCode1: value("ReservedCode1"),
      ContentPropagator: value("ContentPropagator"), PropagateID: value("PropagateID"), ReservedCode2: value("ReservedCode2") };
  }
  if (byLocation.size) throw new Error("DOCX 脱敏片段已变化，请重新预览。");
  for (const [path, document] of prepared.documents) prepared.parts[path] = serialize(document);
  let output: Uint8Array = zipSync(prepared.parts, { mtime: new Date(1980, 0, 1) });
  if (label) output = writeAigcLabelToDocx(output, label);
  return { bytes: output, warnings: prepared.warnings };
}
