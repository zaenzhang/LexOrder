import { createHash } from "node:crypto";
import { z } from "zod";
import type { CalendarItem } from "@legalwork/types/calendar";
import { announceSyncChange } from "../../app-sync-events.js";
import { calendarVisible } from "../../calendar/service.js";
import { calendarStore, type CalendarStore } from "../../calendar/store.js";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { scheduleProjectSync } from "../../project-sync.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { chronologyDetails } from "../chronology/schema.js";
import { readChronologyRecord } from "../chronology/store.js";
import { createDateCandidate, deleteDateCandidate, listCaseDates, registerDateCandidate } from "../deadlines/candidates.js";
import { calculateMatterCnDeadline } from "../deadlines/matter-service.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { CN_DEADLINE_TIME_ZONE } from "../schema.js";
import {
  listCourtSms, listCourtSmsCandidates, registerCourtSmsCandidate, unassignCourtSms, UNASSIGN_REGISTERED_MESSAGE, unregisterCourtSmsCandidate,
  type SmsCandidate, type SmsMessageView,
} from "../sms/suggestions.js";

/**
 * Dates found in a matter but not on its calendar. The list is derived from what the court SMS,
 * deadline calculation and chronology pipelines already store; only the lawyer's "忽略" choices and
 * the automatic hearing entries are kept here, in the matter's pending-dates.json.
 */
export type PendingDateKind = "hearing" | "evidence" | "defence" | "appeal" | "fee" | "review";
export type PendingDate = {
  key: string; workspaceId: string; workspaceName: string;
  source: "sms" | "calculation" | "chronology"; kind: PendingDateKind;
  title: string; date: string | null; quote: string; note: string | null;
  state: "pending" | "auto-added"; canAdd: boolean;
  /** Set on a stated period whose due date is unknown: the lawyer enters the received date in the row. */
  calc: PendingDateCalc | null;
};
export type PendingDateCalc = { options: { ruleId: string; label: string; amount?: number }[]; hint: string | null };
export type PendingDates = { items: PendingDate[]; count: number; ignored: number; unavailable: string[] };
export const PendingDateActionSchema = z.enum(["add", "ignore", "undo", "keep", "calculate", "restore"]);
export type PendingDateAction = z.infer<typeof PendingDateActionSchema>;

/** Shown at the end of an automatically added hearing's title until the lawyer keeps it. */
export const AUTO_ADDED_MARK = "（自动加入，请核对）";
/**
 * The one decided exception to propose-only: a hearing whose date and clock time a court SMS states
 * is put on the calendar at once, marked for review, and stays in the list so it can be undone.
 * Set to false to switch it off.
 */
export const AUTO_ADD_STATED_HEARINGS = true;

export function autoAddsHearing(candidate: SmsCandidate) {
  return AUTO_ADD_STATED_HEARINGS && candidate.kind === "hearing" && candidate.state === "pending"
    && candidate.registeredVersion === undefined && !candidate.calendarItemId && /T\d{2}:\d{2}/u.test(candidate.date ?? "");
}

const StoreSchema = z.object({
  version: z.literal(1),
  ignored: z.array(z.object({ key: z.string(), date: z.string().nullable(), title: z.string(), ignoredAt: z.iso.datetime() })),
  autoAdded: z.array(z.object({ key: z.string(), calendarItemId: z.string(), addedAt: z.iso.datetime() })),
  // A row whose due date was calculated in the list is replaced by that calculation while it exists.
  calculated: z.array(z.object({ key: z.string(), candidateId: z.string() })).default([]),
});
type Store = z.infer<typeof StoreSchema>;
type Matter = Pick<WorkspaceInfo, "id" | "path" | "name" | "displayName">;

const storePath = (workspace: Pick<WorkspaceInfo, "path">) => projectLexorderPath(workspace.path, "lexorder", "pending-dates.json");

async function readStore(workspace: Pick<WorkspaceInfo, "path">): Promise<Store> {
  const saved = await readJson(await storePath(workspace));
  return saved === undefined ? { version: 1, ignored: [], autoAdded: [], calculated: [] } : StoreSchema.parse(saved);
}

async function changeStore(workspace: Pick<WorkspaceInfo, "path">, change: (store: Store) => void) {
  const path = await storePath(workspace);
  await withFileWriteLock(path, async () => {
    const store = await readStore(workspace);
    change(store);
    await writeJson(path, store);
  });
}

const forget = (store: Store, key: string) => {
  store.ignored = store.ignored.filter(entry => entry.key !== key);
  store.autoAdded = store.autoAdded.filter(entry => entry.key !== key);
};

const HEARING = /开庭|庭审|庭期|庭前会议/u;
// Order matters: "收到上诉状副本之日起十五日内提交答辩状" is a defence period, "预交上诉费" a fee.
const PERIODS: [Exclude<PendingDateKind, "hearing" | "review">, RegExp][] = [
  ["fee", /缴纳|交纳|预交|缴费|交费|诉讼费|受理费|上诉费/u],
  ["evidence", /举证/u],
  ["defence", /答辩/u],
  ["appeal", /上诉/u],
];
const DAYS = /(?:\d{1,3}|[一二两三四五六七八九十]{1,3})\s*个?(?:工作)?[日天](?:之内|以内|内)/u;
const PERIOD_SIGNAL = new RegExp(`期限|期间|届满|截止|最迟|${DAYS.source}`, "u");
const KIND_TITLES: Record<PendingDateKind, string> = {
  hearing: "开庭", evidence: "举证期限", defence: "答辩期", appeal: "上诉期", fee: "缴费期限", review: "核对期限",
};

/** Anything that looks like a period but fits no known kind is shown as "核对期限", never dropped. */
function periodKind(...texts: string[]): PendingDateKind {
  for (const text of texts) for (const [kind, pattern] of PERIODS) if (pattern.test(text)) return kind;
  return "review";
}

function statedDays(text: string): number | undefined {
  const count = "(\\d{1,3}|[一二两三四五六七八九十]{1,3})\\s*个?(工作)?[日天]";
  const match = new RegExp(`${count}(?:之内|以内|内)`, "u").exec(text) ?? new RegExp(`(?:期限|期间)为\\s*${count}`, "u").exec(text);
  if (!match || match[2]) return undefined;
  const raw = match[1].replace("两", "二");
  if (/^\d+$/u.test(raw)) return Number(raw);
  const digit = (value: string) => "一二三四五六七八九".indexOf(value) + 1;
  if (!raw.includes("十")) return raw.length === 1 ? digit(raw) : undefined;
  const [tens, ones] = raw.split("十");
  return (tens ? digit(tens) : 1) * 10 + (ones ? digit(ones) : 0);
}

/** The rules a row may be calculated with; the lawyer still supplies the day the period starts from. */
function calcFor(kind: PendingDateKind, text: string, hint: string): PendingDateCalc | null {
  const days = statedDays(text);
  const options = [
    ...(kind === "defence" ? [{ ruleId: "civil-defense-15d", label: "民事一审答辩期（十五日）" }] : []),
    ...(kind === "appeal" ? [
      { ruleId: "civil-judgment-appeal-15d", label: "民事一审判决上诉期（十五日）" },
      { ruleId: "civil-order-appeal-10d", label: "民事一审裁定上诉期（十日）" },
    ] : []),
    ...(days && days <= 365 ? [{ ruleId: "court-designated-period", label: `法院指定期限（${days} 日）`, amount: days }] : []),
  ];
  return options.length ? { options, hint } : null;
}

const clip = (text: string, length = 200) => text.length > length ? text.slice(0, length) + "…" : text;

function sentence(text: string, needles: (string | RegExp)[]) {
  const parts = text.split(/(?<=[。；;！!？?\n])/u).map(part => part.trim()).filter(Boolean);
  for (const needle of needles) {
    const found = parts.find(part => typeof needle === "string" ? needle !== "" && part.includes(needle) : needle.test(part));
    if (found) return clip(found);
  }
  return clip(text.trim());
}

function stableId(workspaceId: string, key: string) {
  const hex = createHash("sha256").update("lexorder-pending-date\0").update(workspaceId).update("\0").update(key).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const smsKey = (candidate: Pick<SmsCandidate, "dedupeKey">) => `sms:${candidate.dedupeKey}`;
const isHearingItem = (item: CalendarItem) => item.kind === "event" && item.provenance.kind === "manual"
  && /^(?:court-sms:|hearing:)/u.test(item.provenance.source);

function shanghaiToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: CN_DEADLINE_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

async function collect(workspace: Matter, store: CalendarStore): Promise<{ items: PendingDate[]; ignored: number }> {
  const saved = await readStore(workspace);
  const ignoredByKey = new Map(saved.ignored.map(entry => [entry.key, entry]));
  const autoAdded = new Set(saved.autoAdded.map(entry => entry.key));
  const base = { workspaceId: workspace.id, workspaceName: workspace.displayName?.trim() || workspace.name };
  const items: PendingDate[] = [];
  let ignored = 0;
  // An ignored row stays hidden for the same date; a later SMS that changes the date shows it again.
  const push = (item: Omit<PendingDate, "workspaceId" | "workspaceName">) => {
    if (existing.has(calculated.get(item.key) ?? "")) return;
    if (item.state === "pending" && ignoredByKey.get(item.key)?.date === item.date) ignored += 1;
    else items.push({ ...base, ...item });
  };
  const dates = await listCaseDates(workspace.path, workspace.id, store);
  const calculated = new Map(saved.calculated.map(entry => [entry.key, entry.candidateId]));
  const existing = new Set([...dates.candidates, ...dates.registered.flatMap(row => row.candidate ? [row.candidate] : [])].map(row => row.id));
  const calendar = store.list(workspace.id, true);
  const byId = new Map(calendar.map(item => [item.id, item]));
  const taken = new Set(calendar.filter(item => !item.deletedAt && item.start)
    .map(item => `${isHearingItem(item) ? "hearing" : item.kind}:${item.start?.slice(0, 10)}`));

  const [messages, candidates] = await Promise.all([listCourtSms(workspace), listCourtSmsCandidates(workspace)]);
  const rawText = new Map(messages.map(message => [message.sms.sourceId, message.sms.rawText]));
  for (const candidate of candidates) {
    if (candidate.date) taken.add(`${candidate.kind}:${candidate.date.slice(0, 10)}`);
    const key = smsKey(candidate);
    const entry = candidate.calendarItemId ? byId.get(candidate.calendarItemId) : undefined;
    const automatic = candidate.state === "registered" && autoAdded.has(key) && entry !== undefined && !entry.deletedAt;
    if (candidate.state === "registered" && !automatic) continue;
    const text = rawText.get(candidate.sourceId) ?? "";
    const core = candidate.title.startsWith("核对期限 · ") ? candidate.title.slice("核对期限 · ".length).replace(/…$/u, "") : "";
    // A stated period keeps its own wording in the note; a long SMS without full stops must not lend its other topics to the kind.
    const stated = candidate.notes.map(line => /短信原文：(.+?)。/u.exec(line)?.[1]).find(Boolean) ?? "";
    const quote = candidate.kind === "hearing" ? sentence(text, [HEARING]) : stated || sentence(text, [core, PERIOD_SIGNAL, /送达/u]);
    const canAdd = candidate.date !== null && (candidate.kind === "hearing" || candidate.deadlineCandidate !== undefined);
    const note = automatic ? null
      : !canAdd ? candidate.notes.at(-1) ?? "日期待核对，请在“整理法院短信”中核对原文。"
        : candidate.calendarItemId && candidate.history.length ? "法院短信载明的日期已变化，加入日历会更新原日历条目。" : null;
    const kind = candidate.kind === "hearing" ? "hearing" : periodKind(candidate.title, stated);
    const calc = kind === "hearing" || candidate.date !== null || candidate.deadlineCandidate ? null
      : calcFor(kind, stated || quote, "短信收到的时间不等于送达日，请按实际收到或送达之日填写。");
    push({
      key, source: "sms", kind, title: candidate.title, date: candidate.date, quote, note: calc ? null : note,
      state: automatic ? "auto-added" : "pending", canAdd, calc,
    });
  }

  for (const candidate of dates.candidates) {
    taken.add(`deadline:${candidate.due}`);
    if (candidate.sourceKind !== "calculation") continue;
    push({
      key: `deadline:${candidate.id}`, source: "calculation", kind: periodKind(candidate.title), title: candidate.title,
      date: candidate.due, quote: `计算期限的结果：起算日 ${candidate.triggerDate}，到期日 ${candidate.due}。`,
      note: candidate.reviewRequired ? candidate.reviewReason ?? "请在“案件期限”中核对后重新计算。"
        : candidate.details?.basis.length ? `依据：${candidate.details.basis.map(basis => basis.law + basis.article).join("；")}` : null,
      state: "pending", canAdd: !candidate.reviewRequired, calc: null,
    });
  }

  const today = shanghaiToday();
  // A period's own date is where it starts, so a recent past one may still be running.
  const earliest = new Date(Date.parse(today) - 90 * 86_400_000).toISOString().slice(0, 10);
  for (const event of (await readChronologyRecord(workspace)).events) {
    if (event.decision === "excluded" || chronologyDetails(event).replacementIds.length) continue;
    const text = `${event.event}\n${event.source.quote}`;
    const hearing = HEARING.test(text);
    if (!hearing && !PERIOD_SIGNAL.test(text) && !PERIODS.some(([, pattern]) => pattern.test(text))) continue;
    const day = event.date.precision === "day" ? event.date.start : null;
    // "自某日起十五日内" names the start: the due date comes from the deadline rules, never from that date.
    const period = !hearing && DAYS.test(text);
    if (day ? day < (period ? earliest : today) : !DAYS.test(text) || event.date.start !== null && event.date.start < today.slice(0, event.date.start.length)) continue;
    const kind = hearing ? "hearing" : periodKind(text);
    const key = `chronology:${event.id}`;
    if (!period && day && taken.has(`${hearing ? "hearing" : "deadline"}:${day}`) || byId.has(stableId(workspace.id, key))) continue;
    const calc = period ? calcFor(kind, text, day ? `原文日期 ${day} 可能是起算日，请按实际收到或送达之日填写。` : "请按实际收到或送达之日填写。") : null;
    push({
      key, source: "chronology", kind, title: clip(event.event, 60), date: period ? null : day, quote: clip(event.source.quote),
      note: calc || !period && day ? null : "材料载明了期限，起算日或到期日待核对。请在“计算期限”中计算后登记。",
      state: "pending", canAdd: !period && day !== null, calc,
    });
  }
  return { items, ignored };
}

const byDate = (a: PendingDate, b: PendingDate) => (a.date === null ? 1 : 0) - (b.date === null ? 1 : 0) || (a.date ?? "").localeCompare(b.date ?? "");
const summary = (items: PendingDate[], ignored: number, unavailable: string[] = []): PendingDates =>
  ({ items: items.sort(byDate), count: items.length, ignored, unavailable });

export async function listPendingDates(config: ServerConfig, workspace: WorkspaceInfo): Promise<PendingDates> {
  if (!await calendarVisible(config, workspace)) return summary([], 0);
  const { items, ignored } = await collect(workspace, await calendarStore(config));
  return summary(items, ignored);
}

export async function listAllPendingDates(config: ServerConfig, workspaces: readonly WorkspaceInfo[]): Promise<PendingDates> {
  const store = await calendarStore(config);
  const visible = (await Promise.all(workspaces.map(async workspace => await calendarVisible(config, workspace) ? [workspace] : []))).flat();
  const results = await Promise.allSettled(visible.map(workspace => collect(workspace, store)));
  const unavailable = visible.filter((_, index) => results[index].status === "rejected").map(workspace => workspace.displayName?.trim() || workspace.name);
  const fulfilled = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  return summary(fulfilled.flatMap(result => result.items), fulfilled.reduce((sum, result) => sum + result.ignored, 0), unavailable);
}

function stripMark(store: CalendarStore, workspaceId: string, id: string) {
  const item = store.list(workspaceId, true).find(row => row.id === id);
  if (item && !item.deletedAt && item.title.endsWith(AUTO_ADDED_MARK)) {
    store.patch(workspaceId, id, { revision: item.revision, title: item.title.slice(0, -AUTO_ADDED_MARK.length) });
  }
}

async function actOnSms(config: ServerConfig, workspace: WorkspaceInfo, store: CalendarStore, key: string, action: PendingDateAction) {
  const candidate = (await listCourtSmsCandidates(workspace)).find(row => smsKey(row) === key);
  if (!candidate) throw new ApiError(404, "lexorder_pending_date_missing", "找不到这条待核对的日期，请刷新后重试。");
  const entry = candidate.calendarItemId ? store.list(workspace.id, true).find(item => item.id === candidate.calendarItemId) : undefined;
  if (action === "ignore") {
    if (candidate.state === "registered") throw new ApiError(409, "lexorder_pending_date_registered", "这条日期已在日历上，请用“撤销”移出日历。");
    await changeStore(workspace, saved => {
      forget(saved, key);
      saved.ignored.push({ key, date: candidate.date, title: candidate.title, ignoredAt: new Date().toISOString() });
    });
    return;
  }
  if (action === "undo") {
    const automatic = (await readStore(workspace)).autoAdded.some(row => row.key === key);
    if (!automatic || !entry || entry.deletedAt) throw new ApiError(409, "lexorder_pending_date_not_automatic", "只有自动加入且仍在日历上的开庭可以撤销。");
    store.remove(workspace.id, entry.id, entry.revision);
    await unregisterCourtSmsCandidate(workspace, candidate.id);
  } else if (action === "add") {
    // An undone automatic entry is in the trash under the same identity: restore it, then register.
    if (entry?.deletedAt && candidate.state === "pending") store.remove(workspace.id, entry.id, entry.revision, true);
    if (candidate.state === "pending") await registerCourtSmsCandidate(config, workspace, candidate.id);
  }
  if (candidate.calendarItemId && action !== "undo") stripMark(store, workspace.id, candidate.calendarItemId);
  await changeStore(workspace, saved => forget(saved, key));
}

async function actOnChronology(workspace: WorkspaceInfo, store: CalendarStore, key: string, action: PendingDateAction) {
  const event = (await readChronologyRecord(workspace)).events.find(row => `chronology:${row.id}` === key);
  if (!event) throw new ApiError(404, "lexorder_pending_date_missing", "找不到这条大事记，请刷新后重试。");
  const text = `${event.event}\n${event.source.quote}`;
  const hearing = HEARING.test(text);
  const day = hearing || !DAYS.test(text) ? event.date.precision === "day" ? event.date.start : null : null;
  if (action === "ignore") {
    await changeStore(workspace, saved => {
      forget(saved, key);
      saved.ignored.push({ key, date: day, title: clip(event.event, 60), ignoredAt: new Date().toISOString() });
    });
    return;
  }
  if (action !== "add") throw new ApiError(400, "lexorder_pending_date_action", "这条日期不能撤销。");
  if (!day) throw new ApiError(400, "lexorder_pending_date_undated", "到期日待核对，请先在这一行填写收到日期。");
  store.create(workspace.id, {
    kind: hearing ? "event" : "deadline", title: `${KIND_TITLES[hearing ? "hearing" : periodKind(text)]} · ${clip(event.event, 60)}`,
    start: day, timeZone: CN_DEADLINE_TIME_ZONE, description: `来自本案大事记。原文：“${clip(event.source.quote, 2000)}”`,
    source: `${hearing ? "hearing:" : ""}chronology:${event.id}`, reason: "律师从“待核对”登记，请核对原文。",
  }, undefined, undefined, stableId(workspace.id, key));
  await changeStore(workspace, saved => forget(saved, key));
}

async function calculate(workspace: WorkspaceInfo, store: CalendarStore, key: string, input: PendingDateCalcInput) {
  const row = (await collect(workspace, store)).items.find(item => item.key === key);
  const option = row?.calc?.options.find(item => item.ruleId === input.ruleId);
  if (!option || !input.receivedDate) throw new ApiError(400, "lexorder_pending_date_calculation", "这条日期不能在此计算，请刷新后重试。");
  const result = await calculateMatterCnDeadline(workspace, {
    ruleId: option.ruleId, triggerDate: input.receivedDate, ...(option.amount ? { options: { amount: option.amount } } : {}),
  }, store);
  if (result.status !== "calculated") {
    throw new ApiError(422, "lexorder_pending_date_calculation", [result.message, ...result.missingFacts].join(" "), { missingFacts: result.missingFacts });
  }
  const candidate = await createDateCandidate(workspace.path, {
    workspaceId: workspace.id, ruleId: result.rule.id, triggerDate: result.triggerDate,
    ...(result.rule.parameters?.designatedAmount ? { amount: result.rule.amount } : {}),
    title: result.rule.name, due: result.due, sourceKind: "calculation",
    sourceId: result.receipt.id, calculationId: result.receipt.id, matterSnapshot: result.receipt.matterSnapshot,
    calculatedAt: result.receipt.createdAt, details: result.details,
  });
  await changeStore(workspace, saved => {
    saved.calculated = [...saved.calculated.filter(entry => entry.key !== key), { key, candidateId: candidate.id }];
  });
}

export type PendingDateCalcInput = { receivedDate?: string; ruleId?: string };

export async function actOnPendingDate(
  config: ServerConfig, workspace: WorkspaceInfo, key: string, action: PendingDateAction, input: PendingDateCalcInput = {},
): Promise<PendingDates> {
  if (!await calendarVisible(config, workspace)) throw new ApiError(403, "calendar_not_shared", "此案件的日历未共享。");
  const store = await calendarStore(config);
  if (action === "restore") await changeStore(workspace, saved => { saved.ignored = []; });
  else if (action === "calculate") await calculate(workspace, store, key, input);
  else if (key.startsWith("sms:")) await actOnSms(config, workspace, store, key, action);
  else if (key.startsWith("chronology:")) await actOnChronology(workspace, store, key, action);
  else if (key.startsWith("deadline:")) {
    const id = key.slice("deadline:".length);
    if (action === "add") await registerDateCandidate(workspace.path, workspace.id, id, store);
    // A calculated proposal is the lawyer's own; ignoring it uses the existing delete.
    else if (action === "ignore") await deleteDateCandidate(workspace.path, workspace.id, id, store);
    else throw new ApiError(400, "lexorder_pending_date_action", "这条日期不能撤销。");
  } else throw new ApiError(400, "lexorder_pending_date_key", "无法识别这条日期，请刷新后重试。");
  announceSyncChange(config, "projects");
  scheduleProjectSync(config, 500);
  return listPendingDates(config, workspace);
}

/**
 * "撤销归案": an untouched automatic hearing leaves the calendar through the usual undo; a date the lawyer
 * added, kept or registered blocks it, and the calendar entry the lawyer confirmed is never removed.
 */
export async function unassignCourtSmsMessage(
  config: ServerConfig, workspaces: readonly WorkspaceInfo[], workspace: WorkspaceInfo, sourceId: string, account: string,
) {
  const store = await calendarStore(config);
  return unassignCourtSms(config, workspaces, workspace, sourceId, account, async candidates => {
    const automatic = new Set((await readStore(workspace)).autoAdded.map(entry => entry.key));
    const dates = await listCaseDates(workspace.path, workspace.id, store);
    const registered = new Set(dates.registered.flatMap(row => row.candidate ? [row.candidate.id] : []));
    const calendar = store.list(workspace.id, true);
    const untouched = candidates.filter(candidate => automatic.has(smsKey(candidate)) && calendar.some(item => item.id === candidate.calendarItemId
      && !item.deletedAt && item.title.endsWith(AUTO_ADDED_MARK)));
    if (candidates.some(candidate => candidate.registeredVersion !== undefined && !untouched.includes(candidate)
      || candidate.deadlineCandidate && registered.has(candidate.deadlineCandidate.id))) {
      throw new ApiError(409, "lexorder_sms_unassign_registered", UNASSIGN_REGISTERED_MESSAGE);
    }
    for (const candidate of untouched) await actOnSms(config, workspace, store, smsKey(candidate), "undo");
  });
}

/** Runs after a court SMS is saved. A failure leaves the hearing in the list as a proposal. */
export async function addStatedHearings(config: ServerConfig, workspaces: readonly WorkspaceInfo[], messages: SmsMessageView[]): Promise<SmsMessageView[]> {
  const result: SmsMessageView[] = [];
  for (const message of messages) {
    const workspace = workspaces.find(item => item.id === message.workspaceId);
    if (!workspace || !message.candidates.some(autoAddsHearing)) { result.push(message); continue; }
    const ignored = (await readStore(workspace)).ignored;
    const candidates: SmsCandidate[] = [];
    for (const candidate of message.candidates) {
      const key = smsKey(candidate);
      if (!autoAddsHearing(candidate) || ignored.some(entry => entry.key === key && entry.date === candidate.date)) { candidates.push(candidate); continue; }
      try {
        const registered = await registerCourtSmsCandidate(config, workspace, candidate.id, {
          titleSuffix: AUTO_ADDED_MARK, reason: "法院短信载明开庭日期和时间，已自动加入日历，待律师核对。",
        });
        // An identical entry the lawyer made earlier is reused, not marked: undo must never remove it.
        if (registered.calendarItemId === candidate.id) await changeStore(workspace, saved => {
          forget(saved, key);
          saved.autoAdded.push({ key, calendarItemId: registered.calendarItemId, addedAt: new Date().toISOString() });
        });
        candidates.push({ ...registered.candidate, reviewRequired: candidate.reviewRequired, reviewReason: candidate.reviewReason });
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        candidates.push(candidate);
      }
    }
    result.push({ ...message, candidates });
  }
  return result;
}
