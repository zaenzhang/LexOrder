import { strToU8, zipSync } from "fflate";
import type { CiteCheckReport, CiteCheckRow } from "@legalwork/types/lexorder-cite-check";

const workSheetNamespace = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relationshipNamespace = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageNamespace = "http://schemas.openxmlformats.org/package/2006";
const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const reportStatus = { unchecked: "还没核对", no_references: "核对过但没找到引用", checked: "核对过并有结果" };
const lawStatus = { found: "已收录", law_not_found: "库中未收录", unresolved: "法规待确认", not_applicable: "不适用" };
const articleStatus = { found: "已找到", article_not_found: "该版本中未找到", unresolved: "条号待确认", not_applicable: "不适用" };
const quoteStatus = { not_quoted: "未发现引文", matches: "一致", differs: "有差异", unavailable: "无法比对", not_applicable: "不适用" };
const validity = { current: "有效", historical: "已失效", not_yet_effective: "尚未施行", unknown: "待确认" };

function xmlText(value: string): string {
  // Excel limits cell text to 32,767 UTF-16 code units. Invalid XML characters
  // and a surrogate split at that limit are removed before encoding.
  const cell = value.length > 32_767 ? value.slice(0, 32_766) + "…" : value;
  return cell.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
    .replace(/_x[\da-f]{4}_/giu, token => "_x005F_" + token.slice(1))
    .replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/\r/gu, "&#13;");
}

function sheet(rows: string[][], widths: number[], filter: boolean): Uint8Array {
  const columns = widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("");
  // Each worksheet fits within columns A through Z.
  const lastColumn = String.fromCharCode(64 + widths.length);
  const data = rows.map((row, index) => {
    const number = index + 1;
    // Inline strings preserve leading zeros in case numbers and keep citations
    // and quotations literal even when they start with Excel formula characters.
    const cells = row.map((text, column) => `<c r="${String.fromCharCode(65 + column)}${number}" t="inlineStr"><is><t xml:space="preserve">${xmlText(text)}</t></is></c>`);
    return `<row r="${number}">${cells.join("")}</row>`;
  }).join("");
  const views = filter ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : "";
  const autoFilter = filter && rows.length > 1 ? `<autoFilter ref="A1:${lastColumn}${rows.length}"/>` : "";
  return strToU8(`${xmlDeclaration}<worksheet xmlns="${workSheetNamespace}">${views}<cols>${columns}</cols><sheetData>${data}</sheetData>${autoFilter}</worksheet>`);
}

function citationRow({ citation, verification, misidentified }: CiteCheckRow): string[] {
  const { location, raw } = citation;
  const { version, quote } = verification;
  const part = location.part === "footnotes" ? "脚注" : location.part === "endnotes" ? "尾注" : "正文";
  const article = citation.kind === "statute" && citation.article !== undefined
    ? `第${citation.article}条${citation.articleSuffix ? `之${citation.articleSuffix}` : ""}` +
      (citation.paragraph ? `第${citation.paragraph}款` : "") + (citation.item ? `第${citation.item}项` : "")
    : "";
  return [
    citation.kind === "statute" ? "法条" : citation.caseType === "guiding" ? "指导案例" : "案号",
    part,
    location.page === undefined ? "" : String(location.page),
    String(location.paragraph),
    raw,
    citation.kind === "statute" ? citation.law ?? "" : citation.caseNumber,
    article,
    citation.kind === "statute" ? citation.edition ?? "" : "",
    lawStatus[verification.lawStatus],
    articleStatus[verification.articleStatus],
    quoteStatus[quote.status],
    citation.kind === "statute" ? citation.quote ?? "" : "",
    quote.expected ?? "",
    quote.differences?.map(diff => `库内：${diff.expected || "（空）"}\n引文：${diff.actual || "（空）"}`).join("\n\n") ?? "",
    version?.title ?? "",
    version?.id ?? "",
    version?.publishedOn ?? "",
    version?.effectiveFrom ?? "",
    version?.effectiveTo ?? "",
    version ? validity[version.status] : "",
    version ? validity[version.asOfStatus] : "",
    version?.draft ? "草稿" : "",
    version?.sourceUrl ?? "",
    verification.relevance,
    misidentified ? "识别错了" : "",
    verification.notes.join("\n"),
  ];
}

export function exportCiteCheckWorkbook(report: CiteCheckReport): Uint8Array {
  const summary = [["项目", "值"], ["核对状态", reportStatus[report.status]], ["引用数量", String(report.rows.length)]];
  if (report.status !== "unchecked") {
    summary.push(["核对时间（UTC）", report.checkedAt], ["版本核对日（北京时间）", report.asOf], ["输入类型", report.source === "docx" ? "Word 文档" : "文本"]);
  }
  const headings = ["类型", "位置区域", "页码", "段落", "识别内容", "法规名或案号", "条款项", "标注版本",
    "法规库", "条号", "引文核对", "文稿引文", "库内原文或片段", "差异", "库内法规名", "版本 ID", "公布日期", "施行日期",
    "施行区间截止日（不含）", "核对时现行状态", "所选日期有效状态", "数据标记", "官方来源", "论点支持", "律师标记", "说明"];
  return zipSync({
    "[Content_Types].xml": strToU8(`${xmlDeclaration}<Types xmlns="${packageNamespace}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    "_rels/.rels": strToU8(`${xmlDeclaration}<Relationships xmlns="${packageNamespace}/relationships"><Relationship Id="rId1" Type="${relationshipNamespace}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`${xmlDeclaration}<workbook xmlns="${workSheetNamespace}" xmlns:r="${relationshipNamespace}"><bookViews><workbookView/></bookViews><sheets><sheet name="核对状态" sheetId="1" r:id="rId1"/><sheet name="引用" sheetId="2" r:id="rId2"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`${xmlDeclaration}<Relationships xmlns="${packageNamespace}/relationships"><Relationship Id="rId1" Type="${relationshipNamespace}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${relationshipNamespace}/worksheet" Target="worksheets/sheet2.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml": sheet(summary, [32, 30], false),
    "xl/worksheets/sheet2.xml": sheet([headings, ...report.rows.map(citationRow)],
      [12, 12, 8, 8, 44, 32, 20, 20, 16, 20, 16, 42, 42, 42, 40, 35, 16, 16, 28, 22, 24, 16, 50, 16, 16, 44], true),
  });
}
