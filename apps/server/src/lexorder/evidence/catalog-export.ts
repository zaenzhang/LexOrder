import type { EvidenceBundleMap } from "@legalwork/types/lexorder-evidence";
import type { MatterParty } from "@legalwork/types/lexorder-matter";
import { strToU8, zipSync } from "fflate";
import { markGeneratedDocx } from "../drafting/service.js";
import { assertEvidenceCatalogBudget, assertEvidenceOutputBytes } from "./export-budget.js";
import { formatLocalDateTime } from "../local-time.js";

const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const relationship = "http://schemas.openxmlformats.org/package/2006/relationships";
const officeRelationship = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const roleLabels: Record<MatterParty["role"], string> = {
  plaintiff: "原告", defendant: "被告", "third-party": "第三人", appellant: "上诉人",
  appellee: "被上诉人", applicant: "申请人", respondent: "被申请人",
};

function xml(value: string) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function run(value: string, heading = false) {
  const contents = value.replace(/\r\n?/g, "\n").split("\n")
    .map(line => `<w:t xml:space="preserve">${xml(line)}</w:t>`).join("<w:br/>");
  return `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="${heading ? "黑体" : "宋体"}" w:cs="Times New Roman"/>${heading ? "<w:b/>" : ""}<w:lang w:val="zh-CN" w:eastAsia="zh-CN"/></w:rPr>${contents}</w:r>`;
}

function paragraph(value: string, style = "Normal", heading = false) {
  return `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${run(value, heading)}</w:p>`;
}

function row(values: string[], widths: number[], header = false) {
  return `<w:tr><w:trPr><w:cantSplit/>${header ? "<w:tblHeader/>" : ""}</w:trPr>${values.map((value, index) =>
    `<w:tc><w:tcPr><w:tcW w:w="${widths[index]}" w:type="dxa"/>${header ? '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>' : ""}<w:vAlign w:val="center"/></w:tcPr>${paragraph(value, "TableText", header)}</w:tc>`,
  ).join("")}</w:tr>`;
}

export const evidenceCatalogHeadings = ["序号", "证据名称", "来源", "证明目的", "页码范围", "页数", "是否原件"];

export function evidenceCatalogSummary(map: EvidenceBundleMap): string {
  const coverage = map.entries[0]?.separatorPage === undefined ? "页码与本次合订本逐项对应。" : "合订本总页数含隔页，目录仅列证据正文页。";
  return `共 ${map.entries.length} 份证据，合订本共 ${map.pageCount} 页。${coverage}`;
}

/** Shared by Word and Excel: every value belongs to the same frozen export. */
export function evidenceCatalogRows(map: EvidenceBundleMap): string[][] {
  return map.entries.map((entry, index) => [
    String(index + 1), entry.group ? `${entry.name}\n分组：${entry.group}` : entry.name,
    entry.source, entry.purpose,
    entry.startPage === entry.endPage ? String(entry.startPage) : `${entry.startPage}—${entry.endPage}`,
    String(entry.pageCount), entry.isOriginal === null ? "未核实" : entry.isOriginal ? "是" : "否",
  ]);
}

export function evidenceMatterLines(map: EvidenceBundleMap): string[] {
  const facts = map.matter;
  const parties = facts.parties.map(party => `${roleLabels[party.role]}：${party.type === "person" ? party.name : party.organizationName}`).join("；");
  return [
    `案号：${facts.caseNumber || "未填写"}　　法院：${facts.court || "未填写"}`,
    `当事人：${parties || "未填写"}`,
    `案由：${facts.cause || "未填写"}　　审级：${facts.instance || "未填写"}`,
    `承办法官：${facts.judge || "未填写"}　　代理律师：${facts.lawyer || "未填写"}`,
  ];
}

/** All evidence text, ordering and page ranges come from the completed bundle map. */
export function renderEvidenceCatalog(map: EvidenceBundleMap) {
  assertEvidenceCatalogBudget(map);
  const widths = [700, 1800, 1200, 2900, 1200, 700, 1100];
  const table = `<w:tbl><w:tblPr><w:tblW w:w="9600" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(edge => `<w:${edge} w:val="single" w:sz="4" w:color="808080"/>`).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(width => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>${row(evidenceCatalogHeadings, widths, true)}${evidenceCatalogRows(map).map(values => row(values, widths)).join("")}</w:tbl>`;
  const document = `${declaration}<w:document xmlns:w="${w}"><w:body>${[
    paragraph("证据目录（草稿）", "Title", true),
    ...evidenceMatterLines(map).map(value => paragraph(value)),
    paragraph(evidenceCatalogSummary(map)),
    table,
    paragraph(`草稿，供律师复核。导出时间：${formatLocalDateTime(map.createdAt)}`, "Caption"),
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567"/><w:cols w:space="425"/></w:sectPr>',
  ].join("")}</w:body></w:document>`;
  const styles = `${declaration}<w:styles xmlns:w="${w}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="宋体" w:cs="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="zh-CN" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="120" w:after="240"/><w:jc w:val="center"/></w:pPr><w:rPr><w:rFonts w:eastAsia="黑体"/><w:b/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="280" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="21"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="Caption"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="160" w:after="0"/></w:pPr><w:rPr><w:color w:val="666666"/><w:sz w:val="18"/></w:rPr></w:style></w:styles>`;
  const parts: Record<string, Uint8Array> = {};
  const add = (name: string, value: string) => { parts[name] = strToU8(value); };
  add("[Content_Types].xml", `${declaration}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
  add("_rels/.rels", `${declaration}<Relationships xmlns="${relationship}"><Relationship Id="rId1" Type="${officeRelationship}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${officeRelationship}/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  add("word/document.xml", document);
  add("word/styles.xml", styles);
  add("word/fontTable.xml", `${declaration}<w:fonts xmlns:w="${w}"><w:font w:name="宋体"><w:altName w:val="SimSun"/><w:family w:val="roman"/></w:font><w:font w:name="黑体"><w:altName w:val="SimHei"/><w:family w:val="swiss"/></w:font><w:font w:name="Times New Roman"><w:family w:val="roman"/></w:font></w:fonts>`);
  add("word/settings.xml", `${declaration}<w:settings xmlns:w="${w}"><w:defaultTabStop w:val="420"/><w:themeFontLang w:val="zh-CN" w:eastAsia="zh-CN"/></w:settings>`);
  add("word/_rels/document.xml.rels", `${declaration}<Relationships xmlns="${relationship}"><Relationship Id="rIdStyles" Type="${officeRelationship}/styles" Target="styles.xml"/><Relationship Id="rIdFonts" Type="${officeRelationship}/fontTable" Target="fontTable.xml"/><Relationship Id="rIdSettings" Type="${officeRelationship}/settings" Target="settings.xml"/></Relationships>`);
  add("docProps/core.xml", `${declaration}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>证据目录（草稿）</dc:title><dc:creator>律迹</dc:creator><dc:description>${xml(`草稿；导出 ${map.exportId}；清单修订 ${map.listRevision}；与本次 PDF 共用材料版本及页码映射。`)}</dc:description><cp:lastModifiedBy>律迹</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${map.createdAt}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${map.createdAt}</dcterms:modified></cp:coreProperties>`);
  add("docProps/app.xml", `${declaration}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>律迹</Application></Properties>`);
  const contentId = map.entries.some(entry => entry.generatedByAi) ? map.exportId : null;
  const { bytes, labelStatus } = markGeneratedDocx(zipSync(parts), contentId);
  assertEvidenceOutputBytes(bytes.byteLength);
  return { bytes, warnings: labelStatus === "not-written" ? ["标识未写入"] : [] };
}
