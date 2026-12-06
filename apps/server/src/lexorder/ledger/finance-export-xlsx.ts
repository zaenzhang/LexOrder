import { strToU8, zipSync } from "fflate";
import { dayDate } from "../../calendar/dates.js";
import { yuanToFen } from "../calc/cn-amount.js";
import type { BillingFileDownload, FinanceLedgerResponse, FinanceLedgerRow } from "../billing/schema.js";

type Cell = { kind: "text"; value: string } | { kind: "money"; value: string } | { kind: "number"; value: number | null };
type Column<T> = { title: string; width: number; read: (row: T) => Cell };
type ExportIssue = FinanceLedgerResponse["issues"][number];
const text = (value: string): Cell => ({ kind: "text", value });
const money = (value: string): Cell => ({ kind: "money", value });
const xmlStart = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const sheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const officeRelNs = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelNs = "http://schemas.openxmlformats.org/package/2006/relationships";

function xmlText(value: string): string {
  return value
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("\r", "&#13;");
}

function columnName(index: number): string {
  let value = index + 1;
  let name = "";
  while (value > 0) {
    value -= 1;
    name = String.fromCharCode(65 + value % 26) + name;
    value = Math.floor(value / 26);
  }
  return name;
}

function renderCell(cell: Cell, ref: string, sheetName: string, warnings: ExportIssue[], header = false): string {
  if (cell.kind === "money") {
    if (!/^-?(?:0|[1-9]\d*)\.\d{2}$/.test(cell.value)) throw new Error("台账金额格式无效。");
    const fen = yuanToFen(cell.value);
    const absolute = fen < 0n ? -fen : fen;
    // Excel preserves 15 significant decimal digits. Keep cents exact by emitting
    // decimal numeric literals only while the whole minor-unit integer fits that limit.
    if (absolute <= 999_999_999_999_999n)
      return `<c r="${ref}" s="2" t="n"><v>${cell.value}</v></c>`;
    warnings.push({ workspaceId: "", name: `${sheetName}!${ref}`, message: "金额超过Excel的15位有效数字范围，已按文本保留完整金额，未四舍五入或截断。" });
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlText(cell.value)}</t></is></c>`;
  }
  if (cell.kind === "number") {
    if (cell.value === null) return `<c r="${ref}" t="inlineStr"><is><t/></is></c>`;
    if (!Number.isSafeInteger(cell.value)) throw new Error("台账天数须为安全范围内的整数。");
    return `<c r="${ref}" t="n"><v>${cell.value}</v></c>`;
  }
  if (cell.value.length > 32767)
    warnings.push({ workspaceId: "", name: `${sheetName}!${ref}`, message: "文字超过Excel单元格长度上限，单元格保留前32767个字符；完整内容请回案件中查看。" });
  // User text, including =, +, -, @ and links, is always inlineStr: never a formula.
  return `<c r="${ref}"${header ? ' s="1"' : ""} t="inlineStr"><is><t xml:space="preserve">${xmlText(cell.value.slice(0, 32767))}</t></is></c>`;
}

function worksheet<T>(name: string, columns: readonly Column<T>[], rows: readonly T[], warnings: ExportIssue[]): string {
  const row = (cells: Cell[], number: number, header = false) => `<row r="${number}">` +
    cells.map((cell, index) => renderCell(cell, `${columnName(index)}${number}`, name, warnings, header)).join("") + "</row>";
  const range = `A1:${columnName(columns.length - 1)}${rows.length + 1}`;
  const widths = columns.map((column, index) => `<col min="${index + 1}" max="${index + 1}" width="${column.width}" customWidth="1"/>`).join("");
  return xmlStart + `<worksheet xmlns="${sheetNs}"><dimension ref="${range}"/>` +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${widths}</cols><sheetData>${row(columns.map(column => text(column.title)), 1, true)}` +
    rows.map((item, index) => row(columns.map(column => column.read(item)), index + 2)).join("") +
    `</sheetData><autoFilter ref="${range}"/></worksheet>`;
}

const ledgerColumns: Column<FinanceLedgerRow>[] = [
  { title: "案件名称", width: 30, read: row => text(row.name) },
  { title: "案号", width: 30, read: row => text(row.caseNumber) },
  { title: "委托人", width: 32, read: row => text(row.clientNames.join("；")) },
  { title: "币种", width: 10, read: row => text(row.currency) },
  { title: "应收", width: 19, read: row => money(row.receivable) },
  { title: "净已开票", width: 19, read: row => money(row.invoiced) },
  { title: "净实收", width: 19, read: row => money(row.received) },
  { title: "应收净核销", width: 19, read: row => money(row.allocated) },
  { title: "未收", width: 19, read: row => money(row.outstanding) },
  { title: "未分配实收", width: 19, read: row => money(row.unallocated) },
  { title: "最长逾期天数", width: 18, read: row => ({ kind: "number", value: row.overdueDays }) },
  { title: "无到期日", width: 19, read: row => money(row.aging.undated) },
  { title: "未到期或到期日当天", width: 22, read: row => money(row.aging.notDue) },
  { title: "逾期1—30天", width: 19, read: row => money(row.aging.days1to30) },
  { title: "逾期31—60天", width: 19, read: row => money(row.aging.days31to60) },
  { title: "逾期61—90天", width: 19, read: row => money(row.aging.days61to90) },
  { title: "逾期90天以上", width: 19, read: row => money(row.aging.over90) },
  { title: "备注", width: 65, read: row => text(row.notes.join("\n")) },
  { title: "案件工作区编号", width: 38, read: row => text(row.workspaceId) },
];

const totalColumns: Column<FinanceLedgerResponse["totals"][number]>[] = [
  { title: "币种", width: 10, read: row => text(row.currency) },
  { title: "应收", width: 21, read: row => money(row.receivable) },
  { title: "净已开票", width: 21, read: row => money(row.invoiced) },
  { title: "净实收", width: 21, read: row => money(row.received) },
  { title: "应收净核销", width: 21, read: row => money(row.allocated) },
  { title: "未收", width: 21, read: row => money(row.outstanding) },
  { title: "未分配实收", width: 21, read: row => money(row.unallocated) },
  { title: "无到期日", width: 21, read: row => money(row.aging.undated) },
  { title: "未到期或到期日当天", width: 24, read: row => money(row.aging.notDue) },
  { title: "逾期1—30天", width: 21, read: row => money(row.aging.days1to30) },
  { title: "逾期31—60天", width: 21, read: row => money(row.aging.days31to60) },
  { title: "逾期61—90天", width: 21, read: row => money(row.aging.days61to90) },
  { title: "逾期90天以上", width: 21, read: row => money(row.aging.over90) },
];

const issueColumns: Column<ExportIssue>[] = [
  { title: "案件或位置", width: 35, read: row => text(row.name) },
  { title: "工作区编号", width: 38, read: row => text(row.workspaceId) },
  { title: "问题或口径说明", width: 100, read: row => text(row.message) },
];

export function exportFinanceLedgerXlsx(report: FinanceLedgerResponse): BillingFileDownload {
  dayDate(report.asOf);
  const warnings: ExportIssue[] = [];
  const ledger = worksheet("收费台账", ledgerColumns, report.rows, warnings);
  const totals = worksheet("按币种汇总", totalColumns, report.totals, warnings);
  const issues: ExportIssue[] = [
    { workspaceId: "", name: "截至日期", message: report.asOf },
    { workspaceId: "", name: "统计口径", message: "每案每币种分别汇总，不换汇；未收逐项应收扣净核销，未分配实收单列；红冲扣减净开票，退款扣减净实收。" },
    { workspaceId: "", name: "历史范围", message: "按应收、开票、红冲、收退款业务日期筛选；后续核销调整按当前记录回算，不是历史操作日志。无任何账务币种的案件不生成金额行。" },
    { workspaceId: "", name: "读取结果", message: report.issues.length
      ? `${report.issues.length}项读取或汇总问题，相关案件未计入合计，不能据本文件认定全量余额。`
      : "本次所选案件范围未报告读取或汇总错误。" },
    ...report.issues, ...warnings,
  ];
  const issueSheet = worksheet("读取问题与说明", issueColumns, issues, []);
  const sheets = [
    { name: "收费台账", xml: ledger }, { name: "按币种汇总", xml: totals }, { name: "读取问题与说明", xml: issueSheet },
  ];
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(xmlStart + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map((_sheet, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") + '</Types>'),
    "_rels/.rels": strToU8(xmlStart + `<Relationships xmlns="${packageRelNs}"><Relationship Id="rId1" Type="${officeRelNs}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(xmlStart + `<workbook xmlns="${sheetNs}" xmlns:r="${officeRelNs}"><sheets>` +
      sheets.map((sheet, index) => `<sheet name="${xmlText(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("") + '</sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8(xmlStart + `<Relationships xmlns="${packageRelNs}">` +
      sheets.map((_sheet, index) => `<Relationship Id="rId${index + 1}" Type="${officeRelNs}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("") +
      `<Relationship Id="rId4" Type="${officeRelNs}/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(xmlStart + `<styleSheet xmlns="${sheetNs}">` +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]-#,##0.00"/></numFmts>' +
      '<fonts count="2"><font><sz val="11"/><name val="等线"/></font><font><b/><sz val="11"/><name val="等线"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'),
  };
  sheets.forEach((sheet, index) => { files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(sheet.xml); });
  return {
    filename: `收费台账-${report.asOf}.xlsx`,
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    base64: Buffer.from(zipSync(files)).toString("base64"),
  };
}
