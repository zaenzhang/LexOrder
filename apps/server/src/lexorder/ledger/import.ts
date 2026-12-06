import { createHash } from "node:crypto";
import { posix } from "node:path";
import { DOMParser, type Document, type Element } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { z } from "zod";
import { MatterPartySchema, type MatterParty } from "@legalwork/types/lexorder-matter";
import type { MatterLedgerImportResult, MatterLedgerImportRow } from "@legalwork/types/lexorder-matter-ledger";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { projectHome } from "../../project-storage.js";
import { createLocalProjectFolder, registerLocalProject } from "../../routes/workspaces.js";
import { runtimeDbPath } from "../../runtime-db.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { writeJson } from "../json-store.js";
import { matterLedgerPartyRoles } from "./export-xlsx.js";
import {
  LedgerMatterFactsSchema, ledgerCaseNumberKey, ledgerInternalNumberKey, ledgerMatterFactsPath,
  readLedgerMatterFacts, type LedgerMatterFacts,
} from "./matters.js";

export const matterLedgerImportMaxBytes = 5 * 1024 * 1024;
const maxExpandedBytes = 32 * 1024 * 1024;
const maxRecords = 2000;
const dayMs = 86_400_000;

export const MatterLedgerImportInputSchema = z.strictObject({
  fileName: z.string().trim().min(1).max(255),
  contentBase64: z.string().min(1).max(4 * Math.ceil(matterLedgerImportMaxBytes / 3)),
});
type ImportInput = z.infer<typeof MatterLedgerImportInputSchema>;
type InputRow = { row: number; cells: string[] };
type Table = { sheet?: string; rows: InputRow[]; excelEpoch?: "1900" | "1904" };
type ScalarFields = Pick<LedgerMatterFacts, "caseNumber" | "cause" | "court" | "receivedDate" | "stage" | "assignee" | "internalNumber" | "archiveNumber" | "instance" | "judge" | "lawyer">;
type ImportSource = NonNullable<LedgerMatterFacts["ledgerImport"]>[number];
type ImportedCase = { name: string; workspaceId: string; fields: Partial<ScalarFields>; parties: MatterParty[]; source: ImportSource };
type ExistingCase = { workspace: WorkspaceInfo; facts: LedgerMatterFacts | null };

function invalid(message: string): never {
  throw new ApiError(400, "lexorder_ledger_import", message);
}

function readUpload(input: ImportInput) {
  const fileName = input.fileName.split(/[\\/]/).at(-1)?.trim() ?? "";
  const extension = posix.extname(fileName).toLowerCase();
  if (extension !== ".csv" && extension !== ".xlsx") invalid("请选择 CSV 或 Excel（.xlsx）文件。");
  if (input.contentBase64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(input.contentBase64)) invalid("文件编码无效，请重新选择。");
  const data = Buffer.from(input.contentBase64, "base64");
  if (!data.length || data.length > matterLedgerImportMaxBytes) invalid("文件为空或超过 5 MB。");
  return { fileName, extension, data };
}

function csvText(data: Uint8Array): string {
  try {
    if (data[0] === 255 && data[1] === 254) return new TextDecoder("utf-16le", { fatal: true }).decode(data);
    if (data[0] === 254 && data[1] === 255) return new TextDecoder("utf-16be", { fatal: true }).decode(data);
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    try { return new TextDecoder("gb18030", { fatal: true }).decode(data); }
    catch { return invalid("无法读取 CSV 编码，请另存为 UTF-8 后重试。"); }
  }
}

function csvTable(data: Uint8Array): Table {
  const input = csvText(data);
  const firstLine = input.trimStart().split(/\r?\n/, 1)[0];
  const delimiter = firstLine.includes(",") ? "," : firstLine.includes("\t") ? "\t" : firstLine.includes(";") ? ";" : ",";
  const rows: InputRow[] = [];
  let row = 0;
  let cells: string[] = [];
  let field = "";
  let quoted = false;
  let afterQuote = false;
  const nextCell = () => {
    if (cells.length === 16_384) invalid("CSV 的列数超过 Excel 支持的范围。");
    cells.push(field);
    field = "";
    afterQuote = false;
  };
  const nextRow = () => {
    nextCell();
    row += 1;
    if (cells.some(cell => cell.trim())) rows.push({ row, cells });
    if (rows.length > maxRecords + 1) invalid("CSV 每次最多可导入 2000 条案件。");
    cells = [];
  };
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character !== '"') field += character;
      else if (input[index + 1] === '"') { field += '"'; index += 1; }
      else { quoted = false; afterQuote = true; }
    } else if (character === delimiter) nextCell();
    else if (character === "\r" || character === "\n") {
      if (character === "\r" && input[index + 1] === "\n") index += 1;
      nextRow();
    } else if (character === '"' && !field && !afterQuote) quoted = true;
    else if (afterQuote || character === '"') invalid(`CSV 第 ${row + 1} 行的引号格式无效。`);
    else field += character;
  }
  if (quoted) invalid(`CSV 第 ${row + 1} 行的引号未闭合。`);
  if (field || cells.length || afterQuote) nextRow();
  return { rows };
}

function parseXml(data: Uint8Array | undefined): Document {
  if (!data) return invalid("Excel 工作簿缺少必要的文件。");
  const xml = strFromU8(data);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return invalid("Excel 中包含无法导入的 XML 声明。");
  return new DOMParser({ onError(severity) {
    if (severity !== "warning") invalid("Excel 工作簿的 XML 格式无效。");
  } }).parseFromString(xml, "application/xml");
}

function elements(node: Document | Element, name: string): Element[] {
  return Array.from(node.getElementsByTagName("*")).filter(element => element.localName === name);
}

function spreadsheetText(node: Element): string {
  return elements(node, "t").filter(element =>
    !element.parentNode || !("localName" in element.parentNode) || element.parentNode.localName !== "rPh")
    .map(element => element.textContent ?? "").join("");
}

function excelColumn(reference: string): number {
  const letters = /^([A-Z]{1,3})[1-9]\d*$/.exec(reference)?.[1];
  return letters ? [...letters].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0) - 1 : -1;
}

function excelRows(xml: Document, strings: string[]): InputRow[] {
  const rows: InputRow[] = [];
  elements(xml, "row").forEach((element, index) => {
    const cells: string[] = [];
    for (const cell of elements(element, "c")) {
      const ref = cell.getAttribute("r");
      const column = ref ? excelColumn(ref) : cells.length;
      if (column < 0 || column >= 16_384) invalid("Excel 有无效的单元格列地址。");
      const type = cell.getAttribute("t");
      const value = elements(cell, "v")[0]?.textContent ?? "";
      if (type === "s" && !/^\d+$/.test(value)) invalid("Excel 的共享文本引用无效。");
      const text = type === "s" ? strings[Number(value)] : type === "inlineStr" ? spreadsheetText(cell) : value;
      if (text === undefined) invalid("Excel 的共享文本缺失。");
      cells[column] = text;
    }
    if (cells.some(cell => cell.trim())) {
      const row = Number(element.getAttribute("r") || index + 1);
      if (!Number.isInteger(row) || row < 1 || row > 1_048_576) invalid("Excel 有无效的单元格行地址。");
      rows.push({ row, cells });
      if (rows.length > maxRecords + 1) invalid("Excel 每次最多可导入 2000 条案件。");
    }
  });
  return rows;
}

function excelTables(data: Uint8Array): Table[] {
  try {
    let expanded = 0;
    const files = unzipSync(data, { filter(entry) {
      if (!/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[\w.-]+\.xml)$/.test(entry.name)) return false;
      expanded += entry.originalSize;
      if (expanded > maxExpandedBytes) invalid("Excel 解压后的工作表过大，请拆分为较小的文件。");
      return true;
    } });
    const workbook = parseXml(files["xl/workbook.xml"]);
    const relationships = parseXml(files["xl/_rels/workbook.xml.rels"]);
    const excelEpoch = ["1", "true"].includes(elements(workbook, "workbookPr")[0]?.getAttribute("date1904") ?? "") ? "1904" : "1900";
    const paths = new Map<string, string>();
    for (const relation of elements(relationships, "Relationship")) {
      if (!relation.getAttribute("Type")?.endsWith("/worksheet") || relation.getAttribute("TargetMode") === "External") continue;
      const target = relation.getAttribute("Target") ?? "";
      const path = target.startsWith("/") ? posix.normalize(target).slice(1) : posix.join("xl", target);
      if (/^xl\/worksheets\/[\w.-]+\.xml$/.test(path)) paths.set(relation.getAttribute("Id") ?? "", path);
    }
    const shared = files["xl/sharedStrings.xml"];
    const strings = shared ? elements(parseXml(shared), "si").map(spreadsheetText) : [];
    return elements(workbook, "sheet").flatMap(sheet => {
      const state = sheet.getAttribute("state");
      if (state === "hidden" || state === "veryHidden") return [];
      const id = sheet.getAttribute("r:id") || Array.from(sheet.attributes).find(attribute => attribute.localName === "id")?.value;
      const path = id && paths.get(id);
      if (!path) return [];
      return [{ sheet: (sheet.getAttribute("name") ?? "").slice(0, 100), rows: excelRows(parseXml(files[path]), strings), excelEpoch }];
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    return invalid("无法打开 Excel 工作簿，请检查文件是否损坏或重新另存为 .xlsx。");
  }
}

const aliases = {
  name: ["案件名称", "项目名称", "name"],
  workspaceId: ["工作区编号", "工作区id", "workspaceid"],
  caseNumber: ["案号", "案件编号", "casenumber"],
  cause: ["案由", "cause"],
  court: ["法院", "审理法院", "court"],
  parties: ["当事人", "parties"],
  partyText: ["当事人原文", "partytext"],
  stage: ["阶段", "案件阶段", "程序阶段", "stage"],
  assignee: ["承办人", "承办律师", "assignee"],
  receivedDate: ["收案日期", "收案时间", "收案日", "receiveddate"],
  internalNumber: ["内部编号", "内部案号", "internalnumber"],
  archiveNumber: ["归档号", "归档编号", "archivenumber"],
  instance: ["审级", "instance"],
  judge: ["法官", "judge"],
  lawyer: ["代理律师", "lawyer"],
};
const scalarFields: (keyof ScalarFields)[] = [
  "caseNumber", "cause", "court", "receivedDate", "stage", "assignee", "internalNumber", "archiveNumber", "instance", "judge", "lawyer",
];
const roleLabels = Object.entries(matterLedgerPartyRoles);
const normalizedHeader = (text: string) => text.normalize("NFKC").replace(/\s+/gu, "").toLowerCase();

function receiptDate(value: string, excelEpoch: Table["excelEpoch"]): string {
  const parts = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/.exec(value);
  if (parts) {
    const date = `${parts[1]}-${parts[2].padStart(2, "0")}-${parts[3].padStart(2, "0")}`;
    if (z.iso.date().safeParse(date).success) return date;
  }
  if (excelEpoch && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value)) &&
    z.iso.date().safeParse(value.slice(0, 10)).success) return value.slice(0, 10);
  if (excelEpoch && /^\d{1,7}(?:\.\d+)?$/.test(value)) {
    const days = Math.floor(Number(value));
    if (excelEpoch === "1904" || (days > 0 && days !== 60)) {
      const origin = excelEpoch === "1904" ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, days < 60 ? 31 : 30);
      const date = new Date(origin + days * dayMs).toISOString().slice(0, 10);
      if (z.iso.date().safeParse(date).success) return date;
    }
  }
  return invalid("收案日期无效，请填写真实的 YYYY-MM-DD 日期。");
}

function parsePartyText(value: string): { parties: MatterParty[]; unclassified: string[] } {
  const parties: MatterParty[] = [];
  const unclassified: string[] = [];
  for (const item of value.split(/[\r\n；;]+/).map(entry => entry.trim()).filter(Boolean)) {
    const explicit = /^(.*?)\s*[（(](个人|自然人|机构|法人|组织)[）)]\s*[:：]\s*(.+)$/.exec(item);
    const role = roleLabels.find(([key, label]) => key === explicit?.[1] || label === explicit?.[1])?.[0];
    if (!explicit || !role) { unclassified.push(item); continue; }
    const [, , type, name] = explicit;
    const parsed = MatterPartySchema.safeParse(type === "个人" || type === "自然人"
      ? { type: "person", role, name } : { type: "organization", role, organizationName: name });
    if (parsed.success) parties.push(parsed.data);
    else unclassified.push(item);
  }
  return { parties, unclassified };
}

function records(tables: Table[], upload: ReturnType<typeof readUpload>) {
  const fingerprint = createHash("sha256").update(upload.data).digest("hex");
  const result: { reference: Pick<MatterLedgerImportRow, "row" | "sheet" | "caseNumber">; data?: ImportedCase; message?: string }[] = [];
  let foundTable = false;
  for (const { sheet, rows, excelEpoch } of tables) {
    const [header, ...body] = rows;
    if (!header) continue;
    const headings = header.cells.map(normalizedHeader);
    const indices = new Map(Object.entries(aliases).map(([field, names]) => [field, headings.findIndex(name => names.includes(name))]));
    if (["caseNumber", "internalNumber", "workspaceId"].every(key => indices.get(key) === -1)) continue;
    foundTable = true;
    for (const { row, cells } of body) {
      if (result.length >= maxRecords) invalid("每次最多可导入 2000 条案件。");
      const value = (key: string) => (cells[indices.get(key) ?? -1] ?? "").trim();
      const reference = { row, ...(sheet ? { sheet } : {}), ...(value("caseNumber") ? { caseNumber: value("caseNumber").slice(0, 500) } : {}) };
      try {
        const fields: Partial<ScalarFields> = {};
        for (const key of scalarFields) {
          const field = value(key);
          if (field.length > 500) invalid(`「${header.cells[indices.get(key) ?? -1]}」超过 500 字符。`);
          if (field) fields[key] = key === "receivedDate" ? receiptDate(field.normalize("NFKC"), excelEpoch) : field;
        }
        const workspaceId = value("workspaceId");
        if (!workspaceId && !fields.caseNumber && !fields.internalNumber) invalid("请填写案号、内部编号或已有工作区编号。");
        const { parties, unclassified } = parsePartyText(value("parties"));
        for (const [, label] of roleLabels) {
          const text = cells[headings.indexOf(normalizedHeader(label))]?.trim();
          if (text) unclassified.push(`${label}：${text}`);
        }
        if (value("partyText")) unclassified.push(value("partyText"));
        const partyText = [...new Set(unclassified)].join("；");
        if (partyText.length > 5000) invalid("当事人原文超过 5000 字符。");
        const sourceId = createHash("sha256").update(JSON.stringify([fingerprint, sheet ?? "", row])).digest("hex");
        const source: ImportSource = {
          status: "draft", sourceId, fileName: upload.fileName, sheet, row,
          partyText: partyText || undefined,
          notes: partyText ? ["部分当事人缺少明确的角色或类型，已保留原文。"] : [],
        };
        result.push({ reference, data: { name: value("name"), workspaceId, fields, parties, source } });
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        result.push({ reference, message: error.message });
      }
    }
  }
  if (!foundTable) invalid("表头至少需要「案号」「内部编号」或「工作区编号」中的一列。");
  if (!result.length) invalid("表格只有表头，没有可导入的案件数据。");
  return result;
}

function existingMatch(cases: ExistingCase[], input: ImportedCase): ExistingCase | undefined {
  const caseNumber = ledgerCaseNumberKey(input.fields.caseNumber ?? "");
  const internalNumber = ledgerInternalNumberKey(input.fields.internalNumber ?? "");
  const matches = [
    input.workspaceId ? cases.filter(item => item.workspace.id === input.workspaceId) : [],
    caseNumber ? cases.filter(item => item.facts && ledgerCaseNumberKey(item.facts.caseNumber) === caseNumber) : [],
    internalNumber ? cases.filter(item => item.facts && ledgerInternalNumberKey(item.facts.internalNumber ?? "") === internalNumber) : [],
  ].filter(group => group.length > 0);
  if (!matches.length) return undefined;
  const common = matches[0].filter(item => matches.every(group => group.includes(item)));
  if (common.length !== 1) invalid("编号对应多个案件或互相冲突，请核对后重试。");
  return common[0];
}

function supplement(
  current: LedgerMatterFacts,
  input: ImportedCase,
): { facts: LedgerMatterFacts; changed: boolean; message?: string } {
  if (input.fields.caseNumber && current.caseNumber && ledgerCaseNumberKey(input.fields.caseNumber) !== ledgerCaseNumberKey(current.caseNumber))
    invalid("现有案件的案号与导入行不一致。");
  if (input.fields.internalNumber && current.internalNumber && ledgerInternalNumberKey(input.fields.internalNumber) !== ledgerInternalNumberKey(current.internalNumber))
    invalid("现有案件的内部编号与导入行不一致。");
  const history = current.ledgerImport ?? [];
  if (history.some(source => source.sourceId === input.source.sourceId)) return { facts: current, changed: false, message: "该行已导入。" };
  const fields: Partial<ScalarFields> = {};
  for (const key of scalarFields) if (!current[key] && input.fields[key]) fields[key] = input.fields[key];
  const parties = current.parties.length ? current.parties : input.parties;
  const partyText = input.source.partyText && !history.some(source => source.partyText) ? input.source.partyText : undefined;
  if (!Object.keys(fields).length && parties === current.parties && !partyText)
    return { facts: current, changed: false, message: "现有案件没有可补充的字段。" };
  const source = { ...input.source, partyText, notes: partyText ? input.source.notes : [] };
  return { facts: LedgerMatterFactsSchema.parse({ ...current, ...fields, parties, ledgerImport: [...history, source].slice(-50) }), changed: true };
}

async function makeCase(config: ServerConfig, input: ImportedCase) {
  if (!input.fields.caseNumber && !input.fields.internalNumber) invalid("找不到工作区。新建案件需要案号或内部编号。");
  const name = (input.name || input.fields.caseNumber || input.fields.internalNumber || "").slice(0, 120);
  const folder = await createLocalProjectFolder(config, name);
  // Managed projects keep case metadata above their document folder.
  const root = folder.id ? projectHome(config, folder.id) : folder.folderPath;
  const current = await readLedgerMatterFacts(root);
  const { facts } = supplement(current, input);
  await writeJson(await ledgerMatterFactsPath(root), facts);
  try {
    const { workspace } = await registerLocalProject(config, { ...folder, name, preset: "starter", position: "last" });
    return { workspace, facts };
  } catch (error) {
    const workspace = config.workspaces.find(item => item.path === root);
    if (workspace && error instanceof ApiError && error.code === "project_engine_setup_failed") {
      return { workspace, facts, message: "案件已保存，助手配置暂未发布。" };
    }
    throw error;
  }
}

export async function importMatterLedger(
  config: ServerConfig,
  workspaces: readonly WorkspaceInfo[] | (() => Promise<readonly WorkspaceInfo[]>),
  input: ImportInput,
  onWorkspacesChanged?: () => void,
): Promise<MatterLedgerImportResult> {
  if (config.readOnly) throw new ApiError(403, "lexorder_ledger_read_only", "当前服务器只读，无法导入案件。");
  const upload = readUpload(MatterLedgerImportInputSchema.parse(input));
  const rows = records(upload.extension === ".csv" ? [csvTable(upload.data)] : excelTables(upload.data), upload);
  return withFileWriteLock(`${runtimeDbPath(config)}.lexorder-ledger-import`, async () => {
    const permitted = typeof workspaces === "function" ? await workspaces() : workspaces;
    const cases: ExistingCase[] = await Promise.all(permitted
      .map(async workspace => ({ workspace, facts: await readLedgerMatterFacts(workspace.path).catch(() => null) })));
    const result: MatterLedgerImportResult = { total: rows.length, created: 0, updated: 0, skipped: 0, failed: 0, rows: [] };
    for (const { data, reference, message } of rows) {
      try {
        if (!data) invalid(message ?? "无法读取该行。");
        if (data.workspaceId && config.workspaces.some(item => item.id === data.workspaceId) &&
          !cases.some(item => item.workspace.id === data.workspaceId)) invalid("该工作区不可用于本次导入。");
        const existing = existingMatch(cases, data);
        if (existing) {
          const path = await ledgerMatterFactsPath(existing.workspace.path);
          const change = await withFileWriteLock(path, async () => {
            const change = supplement(await readLedgerMatterFacts(existing.workspace.path), data);
            if (change.changed) await writeJson(path, change.facts);
            return change;
          });
          existing.facts = change.facts;
          const status = change.changed ? "updated" : "skipped";
          result[status] += 1;
          result.rows.push({ ...reference, status, workspaceId: existing.workspace.id, message: change.message });
        } else {
          const created = await makeCase(config, data);
          cases.push(created);
          result.created += 1;
          result.rows.push({ ...reference, status: "created", workspaceId: created.workspace.id, message: created.message });
        }
      } catch (error) {
        result.failed += 1;
        result.rows.push({ ...reference, status: "error", message: error instanceof ApiError && error.code === "lexorder_ledger_import"
          ? error.message : "无法保存案情，请检查案件目录或工作区配置后重试。" });
      }
    }
    if (result.created || result.updated) onWorkspacesChanged?.();
    return result;
  });
}
