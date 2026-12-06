import { stat } from "node:fs/promises";
import { MatterFactsSchema } from "@legalwork/types/lexorder-matter";
import {
  MatterLedgerFieldsSchema,
  type MatterLedgerDeadline,
  type MatterLedgerFilters,
  type MatterLedgerIssue,
  type MatterLedgerResponse,
  type MatterLedgerRow,
} from "@legalwork/types/lexorder-matter-ledger";
import { dayInZone, zonedInstant } from "../../calendar/dates.js";
import { calendarVisible } from "../../calendar/service.js";
import { calendarStore } from "../../calendar/store.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { isMissingFile, projectLexorderPath, readJson } from "../json-store.js";
import { readMatterFacts } from "../matter/store.js";

export const LedgerMatterFactsSchema = MatterFactsSchema.extend(MatterLedgerFieldsSchema.shape);
export type LedgerMatterFacts = ReturnType<typeof LedgerMatterFactsSchema.parse>;

export function ledgerMatterFactsPath(root: string) {
  return projectLexorderPath(root, "lexorder", "matter-facts.json");
}

export async function readLedgerMatterFacts(root: string): Promise<LedgerMatterFacts> {
  const saved = await readJson(await ledgerMatterFactsPath(root));
  return saved === undefined ? readMatterFacts(root) : LedgerMatterFactsSchema.parse(saved);
}

const caches = new WeakMap<ServerConfig, Map<string, { fingerprint: string; facts: LedgerMatterFacts }>>();

async function cachedFacts(cache: Map<string, { fingerprint: string; facts: LedgerMatterFacts }>, root: string) {
  const path = await ledgerMatterFactsPath(root);
  const info = await stat(path, { bigint: true }).catch((error: unknown) => {
    if (!isMissingFile(error)) throw error;
    return null;
  });
  const fingerprint = info ? `${info.ino}:${info.size}:${info.mtimeNs}:${info.ctimeNs}` : "missing";
  const previous = cache.get(root);
  if (previous?.fingerprint === fingerprint) return previous.facts;
  const facts = await readLedgerMatterFacts(root);
  cache.set(root, { fingerprint, facts });
  return facts;
}

const calendarZone = "Asia/Shanghai";

async function nearestDeadline(config: ServerConfig, workspace: WorkspaceInfo, today: string): Promise<MatterLedgerDeadline | null> {
  if (!await calendarVisible(config, workspace)) return null;
  const items = (await calendarStore(config)).list(workspace.id);
  const active = items.flatMap(({ id, title, start, kind, status, timeZone }) => {
    if (kind !== "deadline" || status !== "active" || !start) return [];
    const date = start.length === 10 ? start : dayInZone(zonedInstant(start, timeZone), calendarZone);
    return [{ id, title, date, overdue: date < today }];
  });
  active.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return active.find(deadline => !deadline.overdue) ?? active.at(-1) ?? null;
}

const textKey = (value: string) => value.normalize("NFKC").trim().toLowerCase();
export const ledgerCaseNumberKey = (value: string) => textKey(value).replace(/[〔【\[]/g, "(").replace(/[〕】\]]/g, ")").replace(/\s+/gu, "");
export const ledgerInternalNumberKey = textKey;

function matchesFilters(row: MatterLedgerRow, filters: MatterLedgerFilters): boolean {
  if (filters.stage && textKey(row.stage) !== textKey(filters.stage)) return false;
  if (filters.assignee && textKey(row.assignee) !== textKey(filters.assignee)) return false;
  const query = textKey(filters.query ?? "");
  if (!query) return true;
  const searchable = textKey([
    row.name, row.caseNumber, ledgerCaseNumberKey(row.caseNumber), row.court, row.cause,
    row.stage, row.assignee, row.internalNumber, row.archiveNumber, row.partyText,
    ...row.parties.map(party => party.type === "person" ? party.name : party.organizationName),
  ].join("\n"));
  return searchable.includes(query) || (row.caseNumber !== "" && ledgerCaseNumberKey(row.caseNumber).includes(ledgerCaseNumberKey(query)));
}

export async function listMatterLedger(
  config: ServerConfig,
  workspaces: readonly WorkspaceInfo[],
  filters: MatterLedgerFilters = {},
): Promise<MatterLedgerResponse> {
  const cache = caches.get(config) ?? new Map<string, { fingerprint: string; facts: LedgerMatterFacts }>();
  caches.set(config, cache);
  const configuredRoots = new Set(config.workspaces.map(workspace => workspace.path));
  for (const root of cache.keys()) if (!configuredRoots.has(root)) cache.delete(root);
  const today = dayInZone(new Date().toISOString(), calendarZone);
  const issues: MatterLedgerIssue[] = [];
  const rows = await Promise.all(workspaces.map(async workspace => {
    const { id: workspaceId, path } = workspace;
    const name = workspace.displayName?.trim() || workspace.name;
    const facts = await cachedFacts(cache, path).catch(() => {
      issues.push({ workspaceId, name, message: "无法读取案件信息，请检查案件目录和案情文件。" });
      return null;
    });
    const nextDeadline = await nearestDeadline(config, workspace, today).catch(() => {
      issues.push({ workspaceId, name, message: "无法读取案件日历，请检查日历后重试。" });
      return null;
    });
    const sources = facts?.ledgerImport ?? [];
    const sourceUrls = [`/lexorder/workspaces/${encodeURIComponent(workspaceId)}/matter-facts`];
    if (nextDeadline) sourceUrls.push(`/workspace/${encodeURIComponent(workspaceId)}/calendar`);
    const row: MatterLedgerRow = {
      workspaceId, name, nextDeadline, sourceUrls,
      caseNumber: facts?.caseNumber ?? "", cause: facts?.cause ?? "", court: facts?.court ?? "", parties: facts?.parties ?? [],
      stage: facts?.stage ?? "", assignee: facts?.assignee ?? "",
      receivedDate: facts?.receivedDate || null, internalNumber: facts?.internalNumber ?? "", archiveNumber: facts?.archiveNumber ?? "",
      partyText: [...new Set(sources.flatMap(source => source.partyText ? [source.partyText] : []))].join("；"),
      status: "draft",
      basis: facts ? ["案件信息", ...sources.map(source =>
        `${source.fileName}${source.sheet ? ` · ${source.sheet}` : ""}第 ${source.row} 行`)].join("；") : "已登记的案件目录",
      notes: [...new Set(sources.flatMap(source => source.notes))],
    };
    if (!row.stage && facts?.instance) row.notes.push(`案件信息仅填写了审级（${facts.instance}），阶段待补充。`);
    if (!row.assignee && facts?.lawyer) row.notes.push("案件信息已填写代理律师，承办人待补充。");
    return row;
  }));
  return {
    rows: rows.filter(row => matchesFilters(row, filters)).sort((a, b) => a.name.localeCompare(b.name, "zh-CN") || a.workspaceId.localeCompare(b.workspaceId)),
    issues: issues.sort((a, b) => a.workspaceId.localeCompare(b.workspaceId) || a.message.localeCompare(b.message)),
  };
}
