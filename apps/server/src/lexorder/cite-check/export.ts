import { strToU8, zipSync } from "fflate";
import type { CiteCheckRow } from "@legalwork/types/lexorder-cite-check";
import type { MultiJurisdictionCiteCheckReport as CiteCheckReport } from "@legalwork/types/lexorder-multi-cite-check";
import type { CiteCheckLawyerMark } from "@legalwork/types/lexorder-cite-workbench";

const workSheetNamespace = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relationshipNamespace = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageNamespace = "http://schemas.openxmlformats.org/package/2006";
const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const reportStatus = { unchecked: "还没核对", no_references: "所选档案范围内未识别到引用", checked: "核对过并有结果" };
const lawStatus = { found: "已收录", law_not_found: "库中未收录", unresolved: "法规待确认", not_applicable: "不适用" };
const articleStatus = { found: "已找到", article_not_found: "该版本中未找到", unresolved: "条号待确认", not_applicable: "不适用" };
const quoteStatus = { not_quoted: "未发现引文", matches: "一致", differs: "有差异", unavailable: "无法比对", not_applicable: "不适用" };
const validity = { current: "有效", historical: "已失效", not_yet_effective: "尚未施行", unknown: "待确认" };
const lawyerStatus = { confirmed: "确认无误", needs_change: "需修改", uncertain: "存疑" };
const inputKind = { text: "文本", docx: "Word 文档", pdf: "PDF 文档（按页转文本）" };

export type CiteCheckExportOptions = {
  marks?: readonly CiteCheckLawyerMark[];
  originals?: Readonly<Record<string, string>>;
  documentTitle?: string;
  inputKind?: "text" | "docx" | "pdf";
  source?: "ts" | "engine";
  includeInputVersion?: boolean;
};

function markedStatus(mark: CiteCheckLawyerMark | undefined): string {
  return mark?.status ? lawyerStatus[mark.status] : "未标记";
}

function columnName(index: number): string {
  let name = "";
  for (let column = index + 1; column > 0; column = Math.floor((column - 1) / 26)) {
    name = String.fromCharCode(65 + (column - 1) % 26) + name;
  }
  return name;
}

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
  const lastColumn = columnName(widths.length - 1);
  const data = rows.map((row, index) => {
    const number = index + 1;
    // Inline strings preserve leading zeros in case numbers and keep citations
    // and quotations literal even when they start with Excel formula characters.
    const cells = row.map((text, column) => `<c r="${columnName(column)}${number}" t="inlineStr"><is><t xml:space="preserve">${xmlText(text)}</t></is></c>`);
    return `<row r="${number}">${cells.join("")}</row>`;
  }).join("");
  const views = filter ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : "";
  const autoFilter = filter && rows.length > 1 ? `<autoFilter ref="A1:${lastColumn}${rows.length}"/>` : "";
  return strToU8(`${xmlDeclaration}<worksheet xmlns="${workSheetNamespace}">${views}<cols>${columns}</cols><sheetData>${data}</sheetData>${autoFilter}</worksheet>`);
}

function citationRow(
  { id, citation, verification, misidentified }: CiteCheckRow,
  options: CiteCheckExportOptions,
  mark: CiteCheckLawyerMark | undefined,
): string[] {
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
    options.originals?.[id] ?? quote.expected ?? "",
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
    markedStatus(mark),
    mark?.note ?? "",
    verification.notes.join("\n"),
  ];
}

function reportSummary(report: CiteCheckReport, options: CiteCheckExportOptions): string[][] {
  const summary = [["项目", "值"], ["核对状态", reportStatus[report.status]], ["引用数量", String(report.rows.length)]];
  const coverage = report.jurisdictionCoverage;
  if (coverage) {
    if (report.status === "no_references" && coverage.profiles.length === 0) {
      summary[1][1] = "没有可用引注档案，尚无法核对";
    }
    summary.push(
      ["法院地", coverage.context.forum ?? "未设置"],
      ["准据法", coverage.context.governingLaw.join("、") || "未设置"],
      ["比较法", coverage.context.comparative.join("、") || "未设置"],
      ["已读取档案", coverage.profiles.map(item => `${item.profileId}@${item.version}`).join("、") || "无"],
      ["尚无档案", coverage.unsupported.join("、") || "无"],
      ["占位法域", coverage.placeholders.join("、") || "无"],
      ["覆盖说明", coverage.notes.join("\n")],
    );
  } else {
    summary.push(["覆盖说明", "旧版报告未记录多法域覆盖范围，重新核对后可查看。"]);
  }
  if (report.status !== "unchecked") {
    summary.push(["报告 ID", report.id], ["核对时间（UTC）", report.checkedAt], ["版本核对日（北京时间）", report.asOf],
      ["输入类型", inputKind[options.inputKind ?? report.source]]);
    const snapshot = report.inputSnapshot;
    if (snapshot) {
      const source = snapshot.source;
      summary.push(["案件 ID", snapshot.workspaceId], ["对话 ID", snapshot.sessionId],
        ["输入 SHA-256", snapshot.sha256], ["输入字节数", String(snapshot.byteLength)],
        ["输入来源", source.kind === "project_file" ? "服务端读取的本案保存文件"
          : source.kind === "host_body" ? `${source.host === "wps" ? "WPS" : "Word"} 提交的正文快照（未核实保存版本）`
          : source.kind === "uploaded_docx" ? "上传的 DOCX" : "提交的文字"]);
      if (source.kind === "project_file") summary.push(["本案文件", source.path]);
      if (source.kind === "uploaded_docx" && source.fileName) summary.push(["上传文件名", source.fileName]);
      if (source.kind === "host_body") {
        summary.push(["宿主文档标识（客户端提供）", source.documentKey]);
        if (source.documentPath) summary.push(["宿主文档地址（未验证保存版）", source.documentPath]);
      }
    } else if (options.includeInputVersion) summary.push(["输入版本", "旧报告未记录输入版本，不能据此认定当前文书已经核对。"]);
  }
  if (options.documentTitle) summary.push(["文书", options.documentTitle]);
  if (options.source) summary.push(["核对实现", options.source === "engine" ? "引擎" : "TypeScript 确定性核对"]);
  if (options.marks) {
    const ids = new Set(report.rows.map(row => row.id));
    summary.push(["已标记引用", String(options.marks.filter(mark => ids.has(mark.rowId) && mark.status !== null).length)],
      ["律师标记说明", "律师标记与机器核对结果分别列示；未标记表示尚未记录判断。"]);
  }
  return summary;
}

export function exportCiteCheckWorkbook(report: CiteCheckReport, options: CiteCheckExportOptions = {}): Uint8Array {
  const summary = reportSummary(report, options);
  const marks = new Map(options.marks?.map(mark => [mark.rowId, mark]));
  const headings = ["类型", "位置区域", "页码", "段落", "识别内容", "法规名或案号", "条款项", "标注版本",
    "法规库", "条号", "引文核对", "文稿引文", "库内原文或片段", "差异", "库内法规名", "版本 ID", "公布日期", "施行日期",
    "施行区间截止日（不含）", "核对时现行状态", "所选日期有效状态", "数据标记", "官方来源", "论点支持", "识别标记", "律师标记", "备注", "说明"];
  return zipSync({
    "[Content_Types].xml": strToU8(`${xmlDeclaration}<Types xmlns="${packageNamespace}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    "_rels/.rels": strToU8(`${xmlDeclaration}<Relationships xmlns="${packageNamespace}/relationships"><Relationship Id="rId1" Type="${relationshipNamespace}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`${xmlDeclaration}<workbook xmlns="${workSheetNamespace}" xmlns:r="${relationshipNamespace}"><bookViews><workbookView/></bookViews><sheets><sheet name="核对状态" sheetId="1" r:id="rId1"/><sheet name="引用" sheetId="2" r:id="rId2"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`${xmlDeclaration}<Relationships xmlns="${packageNamespace}/relationships"><Relationship Id="rId1" Type="${relationshipNamespace}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${relationshipNamespace}/worksheet" Target="worksheets/sheet2.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml": sheet(summary, [32, 30], false),
    "xl/worksheets/sheet2.xml": sheet([headings, ...report.rows.map(row => citationRow(row, options, marks.get(row.id)))],
      [12, 12, 8, 8, 44, 32, 20, 20, 16, 20, 16, 42, 42, 42, 40, 35, 16, 16, 28, 22, 24, 16, 50, 16, 16, 16, 44, 44], true),
  });
}

const wordNamespace = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function wordText(value: string): string {
  return value.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function wordParagraph(value: string, bold = false): string {
  const runs = value.split(/\r\n?|\n/u).map(line =>
    line.split("\t").map(text => `<w:t xml:space="preserve">${wordText(text)}</w:t>`).join("<w:tab/>"),
  ).join("<w:br/>");
  return `<w:p><w:pPr><w:spacing w:after="80"/></w:pPr><w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}${runs}</w:r></w:p>`;
}

function wordLocation(row: CiteCheckRow): string {
  const { location } = row.citation;
  const part = location.part === "footnotes" ? "脚注" : location.part === "endnotes" ? "尾注" : "正文";
  return `${part} · 第 ${location.paragraph} 段${location.page === undefined ? "" : ` · 第 ${location.page} 页`}`;
}

function wordVerification({ citation, verification, misidentified }: CiteCheckRow): string {
  const { version, quote } = verification;
  const details = [
    `法规库：${lawStatus[verification.lawStatus]}`,
    `条号：${articleStatus[verification.articleStatus]}`,
    `引文核对：${quoteStatus[quote.status]}`,
    `论点支持：${verification.relevance}`,
  ];
  if (citation.kind === "statute" && citation.quote) details.push(`文稿引文：${citation.quote}`);
  if (quote.differences?.length) details.push("差异：" + quote.differences
    .map(diff => `库内：${diff.expected || "（空）"}\n引文：${diff.actual || "（空）"}`).join("\n"));
  if (version) details.push(
    `版本：${version.title}（${version.id}）`,
    `施行：${version.effectiveFrom}${version.effectiveTo ? ` 至 ${version.effectiveTo}（不含）` : ""}`,
    `核对时状态：${validity[version.status]}；所选日期状态：${validity[version.asOfStatus]}`,
    `数据标记：${version.draft ? "草稿" : "未标记为草稿"}`,
    `官方来源：${version.sourceUrl}`,
  );
  if (misidentified) details.push("识别标记：识别错了");
  details.push(...verification.notes);
  return details.join("\n");
}

/** A deterministic OOXML checklist; lawyer notes remain literal text, never field codes. */
export function exportCiteCheckWord(report: CiteCheckReport, options: CiteCheckExportOptions = {}): Uint8Array {
  const marks = new Map(options.marks?.map(mark => [mark.rowId, mark]));
  const widths = [650, 3100, 3600, 3400, 1400, 2420];
  const tableRow = (cells: string[], header = false) => `<w:tr>${header ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${cells.map((cell, index) =>
    `<w:tc><w:tcPr><w:tcW w:w="${widths[index]}" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>${wordParagraph(cell, header)}</w:tc>`,
  ).join("")}</w:tr>`;
  const rows = report.rows.map((row, index) => {
    const mark = marks.get(row.id);
    return tableRow([
      String(index + 1), `${wordLocation(row)}\n${row.citation.raw}`,
      wordVerification(row), options.originals?.[row.id] ?? row.verification.quote.expected ?? "未取得库内原文，请结合核对说明查看。",
      markedStatus(mark), mark?.note ?? "",
    ]);
  });
  const table = `<w:tbl><w:tblPr><w:tblW w:w="14570" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"]
    .map(edge => `<w:${edge} w:val="single" w:sz="4" w:color="808080"/>`).join("")}</w:tblBorders></w:tblPr><w:tblGrid>${widths
    .map(width => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>${tableRow(["序号", "文稿引用与位置", "确定性核对结果", "库内原文或片段", "律师标记", "备注"], true)}${rows.join("")}</w:tbl>`;
  const body = [
    wordParagraph("引文核对清单", true),
    ...reportSummary(report, options).slice(1).map(([label, value]) => wordParagraph(`${label}：${value}`)),
    table,
    '<w:p/>',
    '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr>',
  ].join("");
  return zipSync({
    "[Content_Types].xml": strToU8(`${xmlDeclaration}<Types xmlns="${packageNamespace}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`),
    "_rels/.rels": strToU8(`${xmlDeclaration}<Relationships xmlns="${packageNamespace}/relationships"><Relationship Id="rDocument" Type="${relationshipNamespace}/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/document.xml": strToU8(`${xmlDeclaration}<w:document xmlns:w="${wordNamespace}"><w:body>${body}</w:body></w:document>`),
    "word/_rels/document.xml.rels": strToU8(`${xmlDeclaration}<Relationships xmlns="${packageNamespace}/relationships"><Relationship Id="rStyles" Type="${relationshipNamespace}/styles" Target="styles.xml"/></Relationships>`),
    "word/styles.xml": strToU8(`${xmlDeclaration}<w:styles xmlns:w="${wordNamespace}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="宋体"/><w:sz w:val="20"/><w:lang w:val="zh-CN" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`),
  });
}
