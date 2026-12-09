import { execFile } from "node:child_process";
import { posix } from "node:path";
import { promisify } from "node:util";
import { DOMParser, XMLSerializer, type Document, type Element, type Node } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync, type Unzipped } from "fflate";
import { z } from "zod";

export const DEFAULT_DOCX_STYLE_ID = "court-common";
export const documentResourceId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);

const fontRoles = ["body", "title", "heading1", "heading2", "letterhead", "signature", "pageNumber"] as const;
export type DocxFontRole = (typeof fontRoles)[number];
const alignment = z.enum(["left", "right", "center", "both"]);
const positiveSize = z.number().positive();
const paragraphSchema = z.object({
  sizePt: positiveSize,
  linePt: positiveSize,
  align: alignment,
  firstLineChars: z.number().nonnegative().optional(),
  beforePt: z.number().nonnegative().optional(),
  afterPt: z.number().nonnegative().optional(),
  bold: z.boolean().optional(),
  keepNext: z.boolean().optional(),
  keepLines: z.boolean().optional(),
});
const paragraphs = {
  title: paragraphSchema,
  body: paragraphSchema,
  heading1: paragraphSchema,
  heading2: paragraphSchema,
  subtitle: paragraphSchema,
  table: paragraphSchema,
  letterhead: paragraphSchema,
  signature: paragraphSchema,
};

export const docxStyleSchema = z.object({
  id: documentResourceId,
  name: z.string().min(1),
  status: z.literal("draft"),
  sources: z.array(z.object({ basis: z.string().min(1), url: z.url() })).min(1),
  notes: z.array(z.string()),
  paper: z.object({
    widthMm: positiveSize,
    heightMm: positiveSize,
    topMm: positiveSize,
    bottomMm: positiveSize,
    leftMm: positiveSize,
    rightMm: positiveSize,
    footerMm: positiveSize,
  }),
  fonts: z.record(z.enum(fontRoles), z.array(z.string().min(1)).min(1)),
  paragraphs: z.object(paragraphs),
  pageNumber: z.object({
    sizePt: positiveSize,
    position: z.enum(["center", "outer"]),
    prefix: z.string(),
    suffix: z.string(),
  }),
});

export type DocxStyle = z.infer<typeof docxStyleSchema>;
export type AppliedDocxFonts = Record<DocxFontRole, string> & {
  /** Source of installed-family lookup. Word/WPS may substitute fonts on a different device. */
  source: "provided" | "server" | "unverified";
  unverified: DocxFontRole[];
};

type ParagraphRole = keyof DocxStyle["paragraphs"];
type ParagraphLayout = z.infer<typeof paragraphSchema>;
type FooterType = "default" | "first" | "even";
const footerTypes: readonly FooterType[] = ["default", "even", "first"];
const styleIds: Record<ParagraphRole, string> = {
  body: "LexorderBody",
  title: "LexorderTitle",
  heading1: "LexorderHeading1",
  heading2: "LexorderHeading2",
  subtitle: "LexorderSubtitle",
  table: "LexorderTable",
  letterhead: "LexorderLetterhead",
  signature: "LexorderSignature",
};
const styleAliases = new Map<string, ParagraphRole>([
  ["normal", "body"], ["bodytext", "body"], ["bodytext2", "body"], ["正文", "body"],
  ["title", "title"], ["标题", "title"], ["subtitle", "subtitle"], ["副标题", "subtitle"],
  ["heading1", "heading1"], ["标题1", "heading1"], ["heading2", "heading2"], ["标题2", "heading2"],
]);
for (const role of Object.keys(styleIds) as ParagraphRole[]) {
  styleAliases.set(styleIds[role].toLowerCase(), role);
}

const fontAliases: Record<string, readonly string[]> = {
  仿宋_GB2312: ["FangSong_GB2312", "FangSong GB2312"],
  仿宋: ["FangSong", "STFangsong", "华文仿宋"],
  宋体: ["SimSun", "Songti SC"],
  黑体: ["SimHei", "Heiti SC", "STHeiti"],
  楷体_GB2312: ["KaiTi_GB2312", "KaiTi GB2312"],
  楷体: ["KaiTi", "Kaiti SC", "STKaiti"],
  方正小标宋简体: ["FZXiaoBiaoSong-B05S", "FZXiaoBiaoSong-B05"],
};
const execute = promisify(execFile);

async function installedFonts(): Promise<string[]> {
  try {
    if (process.platform === "win32") {
      const keys = ["HKLM", "HKCU"].map((hive) => `${hive}\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts`);
      const reports = await Promise.all(keys.map((key) =>
        execute("reg.exe", ["query", key], { timeout: 3000, maxBuffer: 2 * 1024 * 1024 })
          .then(({ stdout }) => stdout).catch(() => ""),
      ));
      return reports.flatMap((report) => report.split(/\r?\n/).flatMap((line) => {
        const name = /^\s*(.*?)\s+REG_(?:EXPAND_)?SZ\s+/.exec(line)?.[1];
        return name?.replace(/\s*\([^()]+\)$/, "").split(/\s*&\s*/) ?? [];
      }));
    }
    if (process.platform === "darwin") {
      const { stdout } = await execute("system_profiler", ["SPFontsDataType", "-json"], { timeout: 5000, maxBuffer: 16 * 1024 * 1024 });
      const entries = Array.from(stdout.matchAll(/"family"\s*:\s*("(?:[^"\\]|\\.)*")/g));
      return entries.flatMap((entry) => {
        const value: unknown = JSON.parse(entry[1]);
        return typeof value === "string" ? [value] : [];
      });
    }
    const { stdout } = await execute("fc-list", ["--format", "%{family}\n"], { timeout: 3000, maxBuffer: 2 * 1024 * 1024 });
    return stdout.split(/[\r\n,]+/);
  } catch {
    return [];
  }
}

const fontKey = (font: string) => font.normalize("NFKC").trim().toLowerCase();

function chooseFonts(style: DocxStyle, inventory: readonly string[], supplied: boolean): AppliedDocxFonts {
  const available = new Map(inventory.filter((font) => font.trim()).map((font) => [fontKey(font), font.trim()]));
  const unverified: DocxFontRole[] = [];
  function select(role: DocxFontRole): string {
    const candidates = style.fonts[role];
    for (const candidate of candidates) {
      for (const name of [candidate, ...(fontAliases[candidate] ?? [])]) {
        const installed = available.get(fontKey(name));
        if (installed) return installed;
      }
    }
    unverified.push(role);
    // With no matching local family, retain the portable OOXML fallback name.
    return candidates.at(-1) ?? "宋体";
  }
  return {
    body: select("body"), title: select("title"), heading1: select("heading1"), heading2: select("heading2"),
    letterhead: select("letterhead"), signature: select("signature"), pageNumber: select("pageNumber"),
    source: supplied ? "provided" : available.size > 0 ? "server" : "unverified",
    unverified,
  };
}

const normalWord = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const strictWord = "http://purl.oclc.org/ooxml/wordprocessingml/main";
const officeRels = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const strictRels = "http://purl.oclc.org/ooxml/officeDocument/relationships";
const packageRels = "http://schemas.openxmlformats.org/package/2006/relationships";
const packageTypes = "http://schemas.openxmlformats.org/package/2006/content-types";
const xmlNs = "http://www.w3.org/XML/1998/namespace";
const documentRelsPath = "word/_rels/document.xml.rels";
const contentTypePrefix = "application/vnd.openxmlformats-officedocument.wordprocessingml.";
const serializer = new XMLSerializer();
const pt = (value: number) => Math.round(value * 20);
const mm = (value: number) => pt(value * 72 / 25.4);

const paragraphOrder = "pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange".split(" ");
const runOrder = "rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange".split(" ");
const rowOrder = "cnfStyle divId gridBefore gridAfter wBefore wAfter cantSplit trHeight tblHeader tblCellSpacing jc hidden ins del trPrChange".split(" ");
const sectionOrder = "headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg textDirection bidi rtlGutter docGrid printerSettings sectPrChange".split(" ");
const settingsAfterParity = "bookFoldRevPrinting bookFoldPrinting bookFoldPrintingSheets drawingGridHorizontalSpacing drawingGridVerticalSpacing displayHorizontalDrawingGridEvery displayVerticalDrawingGridEvery doNotUseMarginsForDrawingGridOrigin drawingGridHorizontalOrigin drawingGridVerticalOrigin doNotShadeFormData noPunctuationKerning characterSpacingControl printTwoOnOne strictFirstAndLastChars noLineBreaksAfter noLineBreaksBefore savePreviewPicture doNotValidateAgainstSchema saveInvalidXml ignoreMixedContent alwaysShowPlaceholderText doNotDemarcateInvalidXml saveXmlDataOnly useXSLTWhenSaving saveThroughXslt showXMLTags alwaysMergeEmptyNamespace updateFields hdrShapeDefaults footnotePr endnotePr compat docVars rsids mathPr uiCompat97To2003 attachedSchema themeFontLang clrSchemeMapping doNotIncludeSubdocsInStats doNotAutoCompressPictures forceUpgrade captions readModeInkLockDown smartTagType schemaLibrary shapeDefaults doNotEmbedSmartTags decimalSymbol listSeparator".split(" ");

const childElements = (node: Node) => Array.from(node.childNodes).filter((child): child is Element => child.nodeType === 1);
const wordChildren = (node: Element, name: string) => childElements(node).filter((child) => child.namespaceURI === node.namespaceURI && child.localName === name);
const child = (node: Element, name: string) => wordChildren(node, name)[0];
const descendants = (node: Element, name: string) => Array.from(node.getElementsByTagNameNS(node.namespaceURI, name));
const attr = (node: Element, name: string) => node.getAttributeNS(node.namespaceURI, name);

function element(parent: Element, name: string): Element {
  if (!parent.ownerDocument) throw new Error("Word XML 部件未连接到文档");
  return parent.ownerDocument.createElementNS(parent.namespaceURI, `w:${name}`);
}

function insertOrdered(parent: Element, node: Element, order: readonly string[]) {
  const index = order.indexOf(node.localName ?? "");
  const next = childElements(parent).find((candidate) =>
    candidate.namespaceURI === parent.namespaceURI && order.indexOf(candidate.localName ?? "") > index,
  );
  parent.insertBefore(node, next ?? null);
}

function ensureChild(parent: Element, name: string, order: readonly string[] = []) {
  const existing = child(parent, name);
  if (existing) return existing;
  const node = element(parent, name);
  insertOrdered(parent, node, order);
  return node;
}

function ensureFirst(parent: Element, name: string) {
  const existing = child(parent, name);
  if (existing) return existing;
  const node = element(parent, name);
  parent.insertBefore(node, parent.firstChild);
  return node;
}

function setAttributes(node: Element, values: Readonly<Record<string, string | number>>) {
  for (const [name, value] of Object.entries(values)) node.setAttributeNS(node.namespaceURI, `w:${name}`, String(value));
}

function removeAttributes(node: Element, names: readonly string[]) {
  for (const name of names) node.removeAttributeNS(node.namespaceURI, name);
}

function setParagraphProperties(properties: Element, style: ParagraphLayout, preserveIndent = false) {
  const alignment = ensureChild(properties, "jc", paragraphOrder);
  setAttributes(alignment, { val: style.align });
  const spacing = ensureChild(properties, "spacing", paragraphOrder);
  removeAttributes(spacing, ["beforeLines", "afterLines", "beforeAutospacing", "afterAutospacing"]);
  setAttributes(spacing, { before: pt(style.beforePt ?? 0), after: pt(style.afterPt ?? 0), line: pt(style.linePt), lineRule: "exact" });
  if (!preserveIndent) {
    const indent = ensureChild(properties, "ind", paragraphOrder);
    const chars = style.firstLineChars ?? 0;
    removeAttributes(indent, ["hanging", "hangingChars"]);
    setAttributes(indent, { firstLine: pt(chars * style.sizePt), firstLineChars: chars * 100 });
  }
  setAttributes(ensureChild(properties, "snapToGrid", paragraphOrder), { val: 0 });
  if (style.keepNext !== undefined) setAttributes(ensureChild(properties, "keepNext", paragraphOrder), { val: style.keepNext ? 1 : 0 });
  if (style.keepLines !== undefined) setAttributes(ensureChild(properties, "keepLines", paragraphOrder), { val: style.keepLines ? 1 : 0 });
}

function setRunProperties(properties: Element, font: string, size: number, bold?: boolean) {
  const names = ensureChild(properties, "rFonts", runOrder);
  removeAttributes(names, ["asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme", "csTheme"]);
  setAttributes(names, { ascii: font, hAnsi: font, eastAsia: font, cs: font, hint: "eastAsia" });
  setAttributes(ensureChild(properties, "sz", runOrder), { val: Math.round(size * 2) });
  setAttributes(ensureChild(properties, "szCs", runOrder), { val: Math.round(size * 2) });
  if (bold !== undefined) setAttributes(ensureChild(properties, "b", runOrder), { val: bold ? 1 : 0 });
}

function parseXml(bytes: Uint8Array, description: string) {
  const xml = strFromU8(bytes);
  if (/<!DOCTYPE/i.test(xml)) throw new Error(`${description}包含不支持的文档类型声明`);
  return new DOMParser({ onError: (level) => {
    if (level !== "warning") throw new Error(`${description}无法解析`);
  } }).parseFromString(xml, "application/xml");
}

function xmlRoot(document: Document, namespace: string, localName: string): Element {
  const root = document.documentElement;
  if (root?.namespaceURI !== namespace || root.localName !== localName) throw new Error(`无效的 Word 部件 ${localName}`);
  return root;
}

function newXml(namespace: string, name: string, prefix = "") {
  return new DOMParser().parseFromString(
    prefix ? `<${prefix}:${name} xmlns:${prefix}="${namespace}"/>` : `<${name} xmlns="${namespace}"/>`,
    "application/xml",
  );
}

function saveXml(parts: Unzipped, path: string, document: Document | Element) {
  parts[path] = strToU8(serializer.serializeToString(document));
}

function unpackDocx(bytes: Uint8Array): Unzipped {
  let expanded = 0;
  let count = 0;
  return unzipSync(bytes, { filter: (entry) => {
    expanded += entry.originalSize;
    if (++count > 3000 || expanded > 128 * 1024 * 1024 ||
      (/\.(?:xml|rels)$/i.test(entry.name) && entry.originalSize > 24 * 1024 * 1024)) {
      throw new Error("Word 文件解压后的部件数或大小超出排版范围");
    }
    return true;
  } });
}

type WordPackage = {
  parts: Unzipped;
  word: string;
  office: string;
  relations: Element;
  types: Element;
};

function ensureType(pkg: WordPackage, path: string, contentType: string) {
  const partName = `/${path}`;
  let match = wordChildren(pkg.types, "Override").find((item) => item.getAttribute("PartName") === partName);
  if (!match) {
    const doc = pkg.types.ownerDocument;
    if (!doc) throw new Error("Word 内容类型部件无效");
    match = doc.createElementNS(packageTypes, "Override");
    match.setAttribute("PartName", partName);
    pkg.types.appendChild(match);
  }
  match.setAttribute("ContentType", contentType);
}

function relationPath(relationship: Element): string | undefined {
  const target = relationship.getAttribute("Target");
  if (!target || relationship.getAttribute("TargetMode") === "External") return undefined;
  return posix.normalize(target.startsWith("/") ? target.slice(1) : `word/${target}`);
}

function addRelation(pkg: WordPackage, kind: string, path: string): string {
  const doc = pkg.relations.ownerDocument;
  if (!doc) throw new Error("Word 文档关系部件无效");
  const relationships = wordChildren(pkg.relations, "Relationship");
  const ids = new Set(relationships.map((relationship) => relationship.getAttribute("Id")));
  let number = 1;
  while (ids.has(`rId${number}`)) number++;
  const id = `rId${number}`;
  const relation = doc.createElementNS(packageRels, "Relationship");
  relation.setAttribute("Id", id);
  relation.setAttribute("Type", `${pkg.office}/${kind}`);
  relation.setAttribute("Target", posix.relative("word", path));
  pkg.relations.appendChild(relation);
  return id;
}

function associatedPart(pkg: WordPackage, kind: "styles" | "settings", rootName: string): { root: Element; path: string } {
  const rel = wordChildren(pkg.relations, "Relationship").find((relationship) => relationship.getAttribute("Type") === `${pkg.office}/${kind}`);
  const linkedPath = rel && relationPath(rel);
  if (rel && !linkedPath) throw new Error(`Word ${kind} 部件关系无效`);
  const path = linkedPath ?? `word/${kind}.xml`;
  const doc = pkg.parts[path] ? parseXml(pkg.parts[path], `Word ${kind} 部件`) : newXml(pkg.word, rootName, "w");
  if (!rel) addRelation(pkg, kind, path);
  ensureType(pkg, path, `${contentTypePrefix}${kind}+xml`);
  return { root: xmlRoot(doc, pkg.word, rootName), path };
}

function styleRole(id: string | null | undefined): ParagraphRole | undefined {
  return styleAliases.get(id?.replace(/[\s_-]/g, "").toLowerCase() ?? "");
}

function fontRole(role: ParagraphRole): DocxFontRole {
  return role === "subtitle" || role === "table" ? "body" : role;
}

function prepareStyles(styles: Element, layout: DocxStyle, fonts: AppliedDocxFonts) {
  const definitions = new Map(wordChildren(styles, "style")
    .filter((definition) => attr(definition, "type") === "paragraph")
    .map((definition) => [attr(definition, "styleId") ?? "", definition]));
  for (const [role, id] of Object.entries(styleIds)) {
    if (definitions.has(id)) continue;
    const definition = element(styles, "style");
    setAttributes(definition, { type: "paragraph", styleId: id, customStyle: 1 });
    setAttributes(ensureChild(definition, "name"), { val: `Lexorder ${role}` });
    styles.appendChild(definition);
    definitions.set(id, definition);
  }
  for (const [id, definition] of definitions) {
    const label = child(definition, "name");
    const role = styleRole(id) ?? styleRole(label && attr(label, "val"));
    if (!role) continue;
    const properties = ensureChild(definition, "pPr", ["pPr", "rPr", "tblPr", "trPr", "tcPr", "tblStylePr"]);
    const run = ensureChild(definition, "rPr", ["pPr", "rPr", "tblPr", "trPr", "tcPr", "tblStylePr"]);
    setParagraphProperties(properties, layout.paragraphs[role], Boolean(child(properties, "numPr")));
    setRunProperties(run, fonts[fontRole(role)], layout.paragraphs[role].sizePt, layout.paragraphs[role].bold);
    if (role === "heading1" || role === "heading2") {
      setAttributes(ensureChild(properties, "outlineLvl", paragraphOrder), { val: role === "heading1" ? 0 : 1 });
    }
  }
  return definitions;
}

function insideCell(paragraph: Element): boolean {
  for (let cursor = paragraph.parentElement; cursor; cursor = cursor.parentElement) {
    if (cursor.namespaceURI === paragraph.namespaceURI && cursor.localName === "tc") return true;
  }
  return false;
}

function applyBodyStyles(body: Element, styles: Map<string, Element>, layout: DocxStyle, fonts: AppliedDocxFonts) {
  const signatures = new Map<Node, Element>();
  for (const paragraph of descendants(body, "p")) {
    const properties = ensureFirst(paragraph, "pPr");
    const styleElement = child(properties, "pStyle");
    const styleId = styleElement && attr(styleElement, "val");
    const definition = styleId ? styles.get(styleId) : undefined;
    const definitionName = definition && child(definition, "name");
    const definedRole = styleRole(styleId) ?? styleRole(definitionName && attr(definitionName, "val"));
    const outline = child(properties, "outlineLvl");
    const level = outline && attr(outline, "val");
    const align = child(properties, "jc");
    const oldAlignment = align && attr(align, "val");
    const role = definedRole && definedRole !== "body" ? definedRole
      : insideCell(paragraph) ? "table"
      : level === "0" ? "heading1"
      : level === "1" ? "heading2"
      : oldAlignment === "center" ? "subtitle"
      : oldAlignment === "right" ? "signature"
      : "body";
    const format = layout.paragraphs[role];
    if (!styleId) {
      setAttributes(ensureChild(properties, "pStyle", paragraphOrder), { val: styleIds[role] });
    }
    const definitionProps = definition && child(definition, "pPr");
    const indent = child(properties, "ind");
    const maintainIndent = Boolean(child(properties, "numPr") || (definitionProps && child(definitionProps, "numPr")) ||
      (indent && (attr(indent, "hanging") || attr(indent, "hangingChars"))));
    setParagraphProperties(properties, format, maintainIndent);
    if (role === "signature") signatures.set(paragraph, properties);
    if (descendants(paragraph, "drawing").length || descendants(paragraph, "pict").length || descendants(paragraph, "object").length) {
      // An inline logo, signature or object may need a taller line than a text paragraph.
      setAttributes(ensureChild(properties, "spacing", paragraphOrder), { lineRule: "atLeast" });
    }
    const mark = ensureChild(properties, "rPr", paragraphOrder);
    setRunProperties(mark, fonts[fontRole(role)], format.sizePt, format.bold);
    for (const run of descendants(paragraph, "r")) {
      // A drawing can contain its own paragraphs. They are styled as separate paragraphs.
      let owner = run.parentElement;
      while (owner && owner.localName !== "p") owner = owner.parentElement;
      if (owner !== paragraph || child(run, "drawing") || child(run, "pict")) continue;
      const props = ensureFirst(run, "rPr");
      setRunProperties(props, fonts[fontRole(role)], format.sizePt, child(props, "b") ? undefined : format.bold);
    }
  }
  // Keep each signer paragraph intact and adjacent closing paragraphs together.
  // The final signature/date must not pull a later attachment or body onto its page.
  for (const [paragraph, properties] of signatures) {
    let next = paragraph.nextSibling;
    while (next && next.nodeType !== 1) next = next.nextSibling;
    setAttributes(ensureChild(properties, "keepNext", paragraphOrder), { val: next && signatures.has(next) ? 1 : 0 });
  }
}

function relationId(node: Element, office: string): string | undefined {
  return node.getAttributeNS(office, "id") || undefined;
}

function readSectionRefs(section: Element, name: "headerReference" | "footerReference") {
  return new Map(wordChildren(section, name).map((reference) => [attr(reference, "type"), reference]));
}

function setSectionRef(section: Element, previous: Element | undefined, kind: "headerReference" | "footerReference", type: FooterType, id: string, office: string) {
  const reference = previous ?? element(section, kind);
  setAttributes(reference, { type });
  reference.setAttributeNS(office, "r:id", id);
  if (!previous) insertOrdered(section, reference, sectionOrder);
}

function isEnabled(node: Element | undefined): boolean {
  return Boolean(node && !["false", "off", "0"].includes(attr(node, "val") ?? ""));
}

function applyPageGeometry(section: Element, paper: DocxStyle["paper"]) {
  const size = ensureChild(section, "pgSz", sectionOrder);
  setAttributes(size, { w: mm(paper.widthMm), h: mm(paper.heightMm), orient: paper.widthMm > paper.heightMm ? "landscape" : "portrait" });
  const margins = ensureChild(section, "pgMar", sectionOrder);
  setAttributes(margins, {
    top: mm(paper.topMm), bottom: mm(paper.bottomMm), left: mm(paper.leftMm), right: mm(paper.rightMm),
    header: attr(margins, "header") || mm(12.7), footer: mm(paper.footerMm), gutter: 0,
  });
  const numbers = ensureChild(section, "pgNumType", sectionOrder);
  setAttributes(numbers, { fmt: "decimal" });
}

function addText(run: Element, value: string) {
  const text = ensureChild(run, "t");
  text.setAttributeNS(xmlNs, "xml:space", "preserve");
  text.textContent = value;
}

function pageNumberParagraph(footer: Element, prefix: string, suffix: string): Element {
  const paragraph = element(footer, "p");
  function addRun() {
    const run = element(paragraph, "r");
    paragraph.appendChild(run);
    return run;
  }
  function addFieldChar(type: string) {
    const field = ensureChild(addRun(), "fldChar");
    setAttributes(field, { fldCharType: type });
    if (type === "begin") setAttributes(field, { dirty: 1 });
  }
  addText(addRun(), prefix);
  addFieldChar("begin");
  const instruction = ensureChild(addRun(), "instrText");
  instruction.setAttributeNS(xmlNs, "xml:space", "preserve");
  instruction.textContent = " PAGE ";
  addFieldChar("separate");
  addText(addRun(), "1");
  addFieldChar("end");
  addText(addRun(), suffix);
  return paragraph;
}

function formatFooter(footer: Element, style: DocxStyle, font: string, align: "left" | "center" | "right") {
  const paragraphs = descendants(footer, "p");
  const page = /^\s*PAGE(?:\s|$)/i;
  let target = paragraphs.find((paragraph) =>
    descendants(paragraph, "fldSimple").some((field) => page.test(attr(field, "instr") ?? "")) ||
    page.test(descendants(paragraph, "instrText").map((token) => token.textContent ?? "").join("")),
  );
  const { sizePt, prefix, suffix } = style.pageNumber;
  if (!target) {
    target = pageNumberParagraph(footer, prefix, suffix);
    footer.appendChild(target);
  } else {
    const visible = descendants(target, "t").map((text) => text.textContent ?? "").join("");
    const fieldCount = descendants(target, "fldSimple").length +
      descendants(target, "fldChar").filter((field) => attr(field, "fldCharType") === "begin").length;
    if (fieldCount === 1 && /^[\s\d―—–－-]*$/.test(visible) &&
      !descendants(target, "drawing").length && !descendants(target, "pict").length) {
      const replacement = pageNumberParagraph(footer, prefix, suffix);
      target.parentNode?.replaceChild(replacement, target);
      target = replacement;
    }
  }
  const properties = ensureFirst(target, "pPr");
  setParagraphProperties(properties, { sizePt, linePt: sizePt, align });
  const indent = ensureChild(properties, "ind", paragraphOrder);
  removeAttributes(indent, ["start", "startChars", "end", "endChars", "leftChars", "rightChars"]);
  setAttributes(indent, { left: align === "left" ? pt(sizePt) : 0, right: align === "right" ? pt(sizePt) : 0 });
  setRunProperties(ensureChild(properties, "rPr", paragraphOrder), font, sizePt, false);
  for (const run of descendants(target, "r")) {
    const first = ensureFirst(run, "rPr");
    setRunProperties(first, font, sizePt, false);
  }
}

function partRelsPath(path: string) {
  return posix.join(posix.dirname(path), "_rels", `${posix.basename(path)}.rels`);
}

function applyFooters(pkg: WordPackage, sections: Element[], style: DocxStyle, font: string, settings: Element) {
  const parity = child(settings, "evenAndOddHeaders");
  const previouslyEven = isEnabled(parity);
  const alternates = style.pageNumber.position === "outer";
  if (alternates && !previouslyEven) {
    const flag = parity ?? element(settings, "evenAndOddHeaders");
    setAttributes(flag, { val: 1 });
    if (!parity) settings.insertBefore(flag, childElements(settings).find((item) => settingsAfterParity.includes(item.localName ?? "")) ?? null);
  }
  const originalParts = new Map<string, Uint8Array>();
  const formattedIds = new Map<string, string>();
  const storedParts = new Set<string>();
  const relationships = new Map(wordChildren(pkg.relations, "Relationship").map((rel) => [rel.getAttribute("Id"), rel]));

  function format(sourceId: string | undefined, type: FooterType): string {
    const align = alternates ? (type === "even" ? "left" : "right") : "center";
    const relationship = sourceId ? relationships.get(sourceId) : undefined;
    const inputPath = relationship && relationPath(relationship);
    if (sourceId && (!inputPath || !pkg.parts[inputPath] || relationship?.getAttribute("Type") !== `${pkg.office}/footer`)) {
      throw new Error("原 Word 页脚的文件关系无效");
    }
    const key = `${sourceId ?? ""}:${align}`;
    const existing = formattedIds.get(key);
    if (existing) return existing;

    const input = inputPath && (originalParts.get(inputPath) ?? pkg.parts[inputPath]);
    const doc = input ? parseXml(input, "Word 页脚") : newXml(pkg.word, "ftr", "w");
    if (inputPath && input) originalParts.set(inputPath, input);
    let path: string;
    let id: string;
    if (sourceId && inputPath && !storedParts.has(inputPath)) {
      path = inputPath;
      id = sourceId;
    } else {
      const directory = inputPath ? posix.dirname(inputPath) : "word";
      let slot = 1;
      do {
        path = posix.join(directory, `footerLexorder${slot++}.xml`);
      } while (pkg.parts[path] || pkg.parts[partRelsPath(path)]);
      if (inputPath && pkg.parts[partRelsPath(inputPath)]) pkg.parts[partRelsPath(path)] = pkg.parts[partRelsPath(inputPath)];
      id = addRelation(pkg, "footer", path);
    }
    formatFooter(xmlRoot(doc, pkg.word, "ftr"), style, font, align);
    saveXml(pkg.parts, path, doc);
    ensureType(pkg, path, `${contentTypePrefix}footer+xml`);
    formattedIds.set(key, id);
    storedParts.add(path);
    return id;
  }

  const inherited = new Map<FooterType, string>();
  let defaultHeader: string | undefined;
  for (const section of sections) {
    const headers = readSectionRefs(section, "headerReference");
    const localDefault = headers.get("default");
    if (localDefault) defaultHeader = relationId(localDefault, pkg.office);
    if (alternates && !previouslyEven && defaultHeader) {
      // Turning on even pages also enables even headers. Carry over the old visible header.
      setSectionRef(section, headers.get("even"), "headerReference", "even", defaultHeader, pkg.office);
    }
    const footers = readSectionRefs(section, "footerReference");
    for (const type of footerTypes) {
      const existing = footers.get(type);
      const id = existing && relationId(existing, pkg.office);
      if (id) inherited.set(type, id);
      if (type === "first" && !isEnabled(child(section, "titlePg"))) continue;
      if (type === "even" && !alternates && !previouslyEven) continue;
      const source = type === "even" && !previouslyEven ? inherited.get("default") : inherited.get(type);
      setSectionRef(section, existing, "footerReference", type, format(source, type), pkg.office);
    }
  }
}

export async function applyDocxStyle(
  bytes: Uint8Array,
  style: DocxStyle,
  options: { availableFonts?: readonly string[]; keepTableRowsTogether?: boolean } = {},
): Promise<{ bytes: Uint8Array; fonts: AppliedDocxFonts }> {
  const parts = unpackDocx(bytes);
  if (!parts["word/document.xml"] || !parts["[Content_Types].xml"]) throw new Error("文件缺少 Word 文档部件");
  const doc = parseXml(parts["word/document.xml"], "Word 正文");
  const namespace = doc.documentElement?.namespaceURI;
  if (namespace !== normalWord && namespace !== strictWord) throw new Error("Word 正文 XML 命名空间无效");
  const office = namespace === strictWord ? strictRels : officeRels;
  const relations = parts[documentRelsPath]
    ? parseXml(parts[documentRelsPath], "Word 文档关系")
    : newXml(packageRels, "Relationships");
  const types = parseXml(parts["[Content_Types].xml"], "Word 内容类型");
  const pkg: WordPackage = {
    parts, word: namespace, office,
    relations: xmlRoot(relations, packageRels, "Relationships"),
    types: xmlRoot(types, packageTypes, "Types"),
  };
  const body = child(xmlRoot(doc, namespace, "document"), "body");
  if (!body) throw new Error("文件缺少 Word 正文");
  const fonts = chooseFonts(style, options.availableFonts ?? await installedFonts(), options.availableFonts !== undefined);
  const wordStyles = associatedPart(pkg, "styles", "styles");
  const settings = associatedPart(pkg, "settings", "settings");
  const definitions = prepareStyles(wordStyles.root, style, fonts);
  applyBodyStyles(body, definitions, style, fonts);
  if (options.keepTableRowsTogether) {
    for (const row of descendants(body, "tr")) {
      setAttributes(ensureChild(ensureFirst(row, "trPr"), "cantSplit", rowOrder), { val: 1 });
    }
  }
  ensureChild(body, "sectPr");
  const sections = descendants(body, "sectPr").filter((section) => section.parentElement === body ||
    section.parentElement?.localName === "pPr" && section.parentElement.parentElement?.localName === "p");
  for (const section of sections) applyPageGeometry(section, style.paper);
  applyFooters(pkg, sections, style, fonts.pageNumber, settings.root);
  saveXml(parts, "word/document.xml", doc);
  saveXml(parts, wordStyles.path, wordStyles.root);
  saveXml(parts, settings.path, settings.root);
  saveXml(parts, documentRelsPath, relations);
  saveXml(parts, "[Content_Types].xml", types);
  return { bytes: zipSync(parts, { mtime: new Date(1980, 0, 1) }), fonts };
}
