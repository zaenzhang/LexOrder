import type { EvidenceBundleMap } from "@legalwork/types/lexorder-evidence";
import { strToU8, zipSync } from "fflate";
import { evidenceCatalogHeadings, evidenceCatalogRows, evidenceCatalogSummary, evidenceMatterLines } from "./catalog-export.js";
import { assertEvidenceCatalogBudget, assertEvidenceOutputBytes } from "./export-budget.js";
import { formatLocalDateTime } from "../local-time.js";

const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const officeRelationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function xml(value: string): string {
  const text = value.length > 32_767 ? value.slice(0, 32_740) + "…（完整内容见页码映射）" : value;
  return text.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
    .replace(/_x[\da-f]{4}_/giu, token => "_x005F_" + token.slice(1))
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r/g, "&#13;");
}

function row(values: string[], number: number, style = 0): string {
  // User text is always an inline string, including leading =, +, - and @.
  return `<row r="${number}">${values.map((text, column) =>
    `<c r="${String.fromCharCode(65 + column)}${number}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xml(text)}</t></is></c>`,
  ).join("")}</row>`;
}

function columns(widths: number[]): string {
  return `<cols>${widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("")}</cols>`;
}

/** Both sheets only read the completed map; no source files or pagination libraries. */
export function renderEvidenceCatalogXlsx(map: EvidenceBundleMap): Uint8Array {
  assertEvidenceCatalogBudget(map);
  const last = map.entries.length + 8;
  const rows = [
    row(["证据目录（草稿）"], 1, 2),
    ...evidenceMatterLines(map).map((value, index) => row([value], index + 2)),
    row([evidenceCatalogSummary(map)], 6),
    row([`草稿，供律师复核。合订时间：${formatLocalDateTime(map.createdAt)}；清单修订：${map.listRevision}；导出编号：${map.exportId}`], 7, 3),
    row(evidenceCatalogHeadings, 8, 1),
    ...evidenceCatalogRows(map).map((values, index) => row(values, index + 9)),
  ];
  const detailRows = [row(["序号", "证据名称", "来源文件", "SHA-256", "原文件页码", "合订本页码"], 1, 1)];
  for (const [index, entry] of map.entries.entries()) {
    for (const page of entry.pages) detailRows.push(row([
      String(index + 1), entry.name, entry.path, entry.sha256, String(page.sourcePage), String(page.bundlePage),
    ], detailRows.length + 1));
  }
  const parts: Record<string, Uint8Array> = {};
  const add = (name: string, value: string) => { parts[name] = strToU8(declaration + value); };
  add("[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
  add("_rels/.rels", `<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${officeRelationships}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  add("xl/workbook.xml", `<workbook xmlns="${spreadsheet}" xmlns:r="${officeRelationships}"><bookViews><workbookView/></bookViews><sheets><sheet name="证据目录" sheetId="1" r:id="rId1"/><sheet name="逐页映射" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">'证据目录'!$1:$8</definedName></definedNames></workbook>`);
  add("xl/_rels/workbook.xml.rels", `<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${officeRelationships}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${officeRelationships}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${officeRelationships}/styles" Target="styles.xml"/></Relationships>`);
  add("xl/styles.xml", `<styleSheet xmlns="${spreadsheet}"><fonts count="3"><font><sz val="11"/><name val="宋体"/></font><font><b/><sz val="11"/><name val="黑体"/></font><font><b/><sz val="16"/><name val="黑体"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  add("xl/worksheets/sheet1.xml", `<worksheet xmlns="${spreadsheet}"><dimension ref="A1:G${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="8" topLeftCell="A9" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="24"/>${columns([8, 30, 26, 56, 16, 8, 12])}<sheetData>${rows.join("")}</sheetData><autoFilter ref="A8:G${last}"/><mergeCells count="7">${Array.from({ length: 7 }, (_, index) => `<mergeCell ref="A${index + 1}:G${index + 1}"/>`).join("")}</mergeCells><pageMargins left="0.35" right="0.35" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`);
  add("xl/worksheets/sheet2.xml", `<worksheet xmlns="${spreadsheet}"><dimension ref="A1:F${detailRows.length}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${columns([8, 30, 50, 68, 16, 16])}<sheetData>${detailRows.join("")}</sheetData><autoFilter ref="A1:F${detailRows.length}"/></worksheet>`);
  const bytes = zipSync(parts);
  assertEvidenceOutputBytes(bytes.byteLength);
  return bytes;
}
