import { strToU8, zipSync } from "fflate";
import type { MatterParty } from "@legalwork/types/lexorder-matter";
import type { MatterLedgerRow } from "@legalwork/types/lexorder-matter-ledger";
import { dayInZone } from "../../calendar/dates.js";

export const matterLedgerPartyRoles = {
  plaintiff: "原告", defendant: "被告", "third-party": "第三人", appellant: "上诉人",
  appellee: "被上诉人", applicant: "申请人", respondent: "被申请人",
} satisfies Record<MatterParty["role"], string>;

const xmlStart = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const sheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const officeRelNs = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelNs = "http://schemas.openxmlformats.org/package/2006/relationships";
const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function xmlText(value: string) {
  return value
    // XML 1.0 excludes these code points even when escaped.
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r", "&#13;");
}

function partyDisplay(party: MatterParty) {
  const label = matterLedgerPartyRoles[party.role];
  return party.type === "person" ? `${label}（个人）：${party.name}` : `${label}（机构）：${party.organizationName}`;
}

const columns = [
  { title: "案件名称", width: 30, value: (row: MatterLedgerRow) => row.name },
  { title: "案号", width: 30, value: (row: MatterLedgerRow) => row.caseNumber },
  { title: "案由", width: 22, value: (row: MatterLedgerRow) => row.cause },
  { title: "法院", width: 30, value: (row: MatterLedgerRow) => row.court },
  { title: "当事人", width: 45, value: (row: MatterLedgerRow) => row.parties.map(partyDisplay).join("\n") },
  { title: "阶段", width: 14, value: (row: MatterLedgerRow) => row.stage },
  { title: "承办人", width: 16, value: (row: MatterLedgerRow) => row.assignee },
  { title: "收案日期", width: 14, value: (row: MatterLedgerRow) => row.receivedDate ?? "" },
  { title: "内部编号", width: 20, value: (row: MatterLedgerRow) => row.internalNumber },
  { title: "归档号", width: 20, value: (row: MatterLedgerRow) => row.archiveNumber },
  { title: "最近期限", width: 14, value: (row: MatterLedgerRow) => row.nextDeadline?.date ?? "" },
  { title: "期限事项", width: 24, value: (row: MatterLedgerRow) => row.nextDeadline?.title ?? "" },
  { title: "工作区编号", width: 27, value: (row: MatterLedgerRow) => row.workspaceId },
  { title: "当事人原文", width: 38, value: (row: MatterLedgerRow) => row.partyText },
  { title: "状态", width: 12, value: (row: MatterLedgerRow) => row.status },
  { title: "依据", width: 35, value: (row: MatterLedgerRow) => row.basis },
  { title: "来源链接", width: 36, value: (row: MatterLedgerRow) => row.sourceUrls.join("\n") },
  { title: "备注", width: 40, value: (row: MatterLedgerRow) => row.notes.join("\n") },
];

function worksheetRow(values: string[], number: number): string {
  const cells = values.map((value, index) => {
    if (!value) return "";
    const ref = `${String.fromCharCode(65 + index)}${number}`;
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
  }).join("");
  return `<row r="${number}">${cells}</row>`;
}

export function exportMatterLedgerXlsx(rows: readonly MatterLedgerRow[]): { filename: string; contentType: string; base64: string } {
  const range = `A1:${String.fromCharCode(64 + columns.length)}${rows.length + 1}`;
  const widths = columns.map(({ width }, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("");
  const content = [
    worksheetRow(columns.map(column => column.title), 1),
    ...rows.map((row, index) => worksheetRow(columns.map(column => column.value(row)), index + 2)),
  ].join("");
  const archive = zipSync({
    "[Content_Types].xml": strToU8(xmlStart + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '</Types>'),
    "_rels/.rels": strToU8(xmlStart + `<Relationships xmlns="${packageRelNs}"><Relationship Id="rId1" Type="${officeRelNs}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(xmlStart + `<workbook xmlns="${sheetNs}" xmlns:r="${officeRelNs}"><sheets><sheet name="案件台账" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(xmlStart + `<Relationships xmlns="${packageRelNs}"><Relationship Id="rId1" Type="${officeRelNs}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml": strToU8(xmlStart + `<worksheet xmlns="${sheetNs}"><dimension ref="${range}"/>` +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      `<cols>${widths}</cols><sheetData>${content}</sheetData><autoFilter ref="${range}"/></worksheet>`),
  });
  return {
    filename: `案件台账-${dayInZone(new Date().toISOString(), "Asia/Shanghai")}.xlsx`,
    contentType: mime,
    base64: Buffer.from(archive).toString("base64"),
  };
}
