import { strToU8, zipSync } from "fflate";
import type { CiteCheckRow } from "@legalwork/types/lexorder-cite-check";
import type { MultiJurisdictionCiteCheckReport as CiteCheckReport } from "@legalwork/types/lexorder-multi-cite-check";
import type { CiteCheckLawyerMark, CiteCheckMarkRevision, CiteWorkbenchArchive, CiteWorkbenchResearch, CiteCheckActorIdentity } from "@legalwork/types/lexorder-cite-workbench";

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
  inputArchive?: CiteWorkbenchArchive;
  research?: CiteWorkbenchResearch;
  markRevisions?: readonly CiteCheckMarkRevision[];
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
    } else if (options.inputArchive) {
      const archive = options.inputArchive;
      summary.push(["案件 ID", archive.workspaceId], ["对话 ID", archive.sessionId], ["输入 SHA-256", archive.sha256],
        ["输入字节数", String(archive.byteLength)], ["留存原件", archive.path], ["留存时间（UTC）", archive.createdAt],
        ["输入版本说明", "本清单只对应以上留存字节；不代表后来修改的文书已经核对。"]);
      if (archive.source) summary.push(["本案保存稿", archive.source.path]);
    } else if (options.includeInputVersion) summary.push(["输入版本", "未记录输入版本，不能据此认定当前文书已经核对。"]);
  }
  if (options.documentTitle) summary.push(["文书", options.documentTitle]);
  if (options.source) summary.push(["核对实现", options.source === "engine" ? "引擎" : "TypeScript 确定性核对"]);
  if (options.marks) {
    const ids = new Set(report.rows.map(row => row.id));
    summary.push(["已标记引用", String(options.marks.filter(mark => ids.has(mark.rowId) && mark.status !== null).length)],
      ["律师标记说明", "律师标记与机器核对结果分别列示；未标记表示尚未记录判断。"]);
  }
  if (options.research) summary.push(["来源调查说明", "来源真实性、引文、页码和实质支持分别记录；未判断或无法核验不表示支持。外部查找记录为人工记录，打开目录不代表检索成功。"],
    ["固定法源版本", String(options.research.sources.length)], ["人工调查结论", String(options.research.reviews.length)]);
  return summary;
}

const authenticityLabels = { unreviewed: "尚未判断", verified: "已核实", mismatch: "身份不符", not_found: "未找到", unavailable: "无法获取" };
const quotationLabels = { unreviewed: "尚未判断", not_quoted: "未直接引述", matches: "一致", differs: "有差异", unavailable: "无法核验" };
const pinpointLabels = { unreviewed: "尚未判断", not_provided: "未标页码", matches: "页码正确", wrong_page: "页码有误", unavailable: "无法核验" };
const supportLabels = { unreviewed: "尚未判断", supports_directly: "直接支持", supports_with_inference: "推论支持", supports_by_analogy: "类比支持", supports_partly: "部分支持", background_only: "仅为背景", contradicts: "与论点冲突", wrong_pincite: "引页不符", does_not_support: "不支持", cannot_verify: "无法核验" };
function actorLabel(actor: string, identity?: CiteCheckActorIdentity): string {
  return [actor, identity?.type, identity?.clientId, identity?.sessionId, identity?.scope].filter(Boolean).join(" · ");
}
function researchTables(options: CiteCheckExportOptions): { name: string; rows: string[][] }[] {
  const research = options.research;
  if (!research) return [];
  const reviewCells = (value: CiteWorkbenchResearch["reviews"][number]["value"]): string[] => {
    const evidence = value.evidence;
    return [value.sourceId ?? "", value.proposition, value.manuscriptQuote, value.claimedPin, value.observedPin,
      authenticityLabels[value.authenticity], quotationLabels[value.quotation], pinpointLabels[value.pinpoint], supportLabels[value.support],
      value.issues.join("、"), value.reason, evidence?.sha256 ?? "", evidence?.blockId ?? "",
      evidence?.page === null || evidence?.page === undefined ? "" : String(evidence.page),
      evidence ? String(evidence.paragraph) : "", evidence ? `${evidence.start}–${evidence.end}` : "", evidence?.quote ?? ""];
  };
  return [
    { name: "核引登记", rows: [["核引 ID", "修订", "时间", "记录者", "文书选区", "被引法源", "文稿主张", "直接引文", "查找状态", "法源身份与定位", "定位判断", "定位依据", "主张支持", "支持理由", "人工决定", "处理理由"],
      ...[...new Map(research.entries.map(entry => [entry.id, entry])).values()].map(record => [record.id, String(record.revision), record.at, actorLabel(record.actor, record.actorIdentity), JSON.stringify(record.entry.manuscript), record.entry.authority, record.entry.claim, record.entry.quotedText, record.entry.lookup.state,
        JSON.stringify(record.entry.lookup), record.entry.pin.state, record.entry.pin.note, record.entry.support.state, record.entry.support.note, record.entry.decision.state, record.entry.decision.note])] },
    { name: "法源版本", rows: [["来源 ID", "对应条目", "标题", "来源类型", "网址", "发布者", "版本", "版本日期", "范围", "可读原文", "SHA-256", "字节数", "留存原件", "留存时间", "记录者"],
      ...research.sources.map(source => [source.id, source.rowIds.join("、"), source.title, source.origin, source.url ?? "", source.publisher, source.version, source.versionDate,
        source.partial ? "部分原文" : "所提供全文", source.readable ? "有可读原文" : "没有可读文字", source.archive.sha256, String(source.archive.byteLength), source.archive.path, source.createdAt, actorLabel(source.actor, source.actorIdentity)])] },
    { name: "人工调查", rows: [["条目 ID", "修订", "时间", "记录者", "来源 ID", "待核论点", "文稿引文", "文稿标页", "实际页码", "真实性", "引文", "精确页码", "实质支持", "问题类别", "判断依据", "依据 SHA-256", "原文块", "物理页", "段落", "UTF-16 范围", "逐字依据"],
      ...research.reviews.map(review => [review.rowId, String(review.revision), review.at, actorLabel(review.actor, review.actorIdentity), ...reviewCells(review.value)])] },
    { name: "查找记录", rows: [["条目 ID", "查询", "来源入口", "网址", "实际结果", "经过及限制", "方式", "时间", "记录者"],
      ...research.lookups.map(lookup => [lookup.rowId, lookup.query, lookup.provider, lookup.url ?? "", lookup.outcome, lookup.note, lookup.method, lookup.at, actorLabel(lookup.actor, lookup.actorIdentity)])] },
    { name: "修订历史", rows: [["类型", "条目 ID", "修订", "时间", "记录者", "修改前", "修改后"],
      ...research.revisions.map(revision => ["来源调查", revision.rowId, String(revision.revision), revision.at, actorLabel(revision.actor, revision.actorIdentity), JSON.stringify(revision.before), JSON.stringify(revision.value)]),
      ...research.entries.map(entry => ["原版核引登记", entry.id, String(entry.revision), entry.at, actorLabel(entry.actor, entry.actorIdentity), "", JSON.stringify(entry.entry)]),
      ...(options.markRevisions ?? []).map(revision => ["律师标记", revision.rowId, String(revision.revision), revision.at, actorLabel(revision.actor, revision.actorIdentity), JSON.stringify(revision.before), JSON.stringify(revision.after)])] },
  ];
}

export function exportCiteCheckWorkbook(report: CiteCheckReport, options: CiteCheckExportOptions = {}): Uint8Array {
  const summary = reportSummary(report, options);
  const marks = new Map(options.marks?.map(mark => [mark.rowId, mark]));
  const headings = ["类型", "位置区域", "页码", "段落", "识别内容", "法规名或案号", "条款项", "标注版本",
    "法规库", "条号", "引文核对", "文稿引文", "库内原文或片段", "差异", "库内法规名", "版本 ID", "公布日期", "施行日期",
    "施行区间截止日（不含）", "核对时现行状态", "所选日期有效状态", "数据标记", "官方来源", "论点支持", "识别标记", "律师标记", "备注", "说明"];
  const tables = [{ name: "核对状态", rows: summary, widths: [32, 60], filter: false },
    { name: "引用", rows: [headings, ...report.rows.map(row => citationRow(row, options, marks.get(row.id)))], widths: [12, 12, 8, 8, 44, 32, 20, 20, 16, 20, 16, 42, 42, 42, 40, 35, 16, 16, 28, 22, 24, 16, 50, 16, 16, 16, 44, 44], filter: true },
    ...researchTables(options).map(table => ({ ...table, widths: table.rows[0].map(() => 32), filter: true }))];
  return zipSync({
    "[Content_Types].xml": strToU8(`${xmlDeclaration}<Types xmlns="${packageNamespace}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${tables.map((_table, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`),
    "_rels/.rels": strToU8(`${xmlDeclaration}<Relationships xmlns="${packageNamespace}/relationships"><Relationship Id="rId1" Type="${relationshipNamespace}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`${xmlDeclaration}<workbook xmlns="${workSheetNamespace}" xmlns:r="${relationshipNamespace}"><bookViews><workbookView/></bookViews><sheets>${tables.map((table, index) => `<sheet name="${table.name}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`${xmlDeclaration}<Relationships xmlns="${packageNamespace}/relationships">${tables.map((_table, index) => `<Relationship Id="rId${index + 1}" Type="${relationshipNamespace}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("")}</Relationships>`),
    ...Object.fromEntries(tables.map((table, index) => [`xl/worksheets/sheet${index + 1}.xml`, sheet(table.rows, table.widths, table.filter)])),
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
    ...researchTables(options).flatMap(section => [wordParagraph(section.name, true), ...section.rows.slice(1).map(row => wordParagraph(section.rows[0].map((label, index) => `${label}：${row[index] ?? ""}`).join("\n")))]),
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
