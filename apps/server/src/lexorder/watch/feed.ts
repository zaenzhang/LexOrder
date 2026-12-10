import type { CalendarItem } from "@legalwork/types/calendar";
import { MatterFeedEventSchema as eventSchema } from "../schema.js";
import type { MatterFeedEvent, MatterFeedResponse } from "@legalwork/types/lexorder-watch";
import { z } from "zod";
import { addDays, dayInZone, zonedInstant } from "../../calendar/dates.js";
import { occurrences } from "../../calendar/ical.js";
import { calendarVisible, datedTasks } from "../../calendar/service.js";
import { calendarStore, type CalendarStore } from "../../calendar/store.js";
import { calendarDefaultTimeZone } from "../../calendar/time-zone.js";
import { projectSyncStore } from "../../project-sync-store.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { listCaseDates } from "../deadlines/candidates.js";
import { effectiveJurisdictionProfile } from "../effective-jurisdiction.js";
import { DEFAULT_TIME_ZONE, isUsableTimeZone } from "../local-time.js";
import { readLegalContext } from "../legal-context-store.js";
import { jurisdictionLabel } from "../multi-jurisdiction-schema.js";
import { projectLexorderPath, readJson } from "../json-store.js";
import { listServiceRecords } from "../service-records/store.js";
import { listCourtSms, listCourtSmsCandidates } from "../sms/suggestions.js";

let zone = DEFAULT_TIME_ZONE;
/**
 * The zone "today" and the daily reminder run in: the practice region of this computer's owner, else the firm's
 * default region, else Beijing time. Reminder flows refresh it before they read the clock.
 */
export const watchTimeZone = () => zone;
export async function refreshWatchTimeZone(config: ServerConfig): Promise<string> {
  const { timeZone } = await effectiveJurisdictionProfile(config, { type: "host", scope: "owner" });
  zone = timeZone && isUsableTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  return zone;
}
export const upcomingDays = 7;
const recentDays = 30;
const dayMs = 86_400_000;

export type { MatterFeedEvent, MatterFeedResponse } from "@legalwork/types/lexorder-watch";
export type TodayEntry = {
  id: string;
  workspaceId: string | null;
  workspaceName: string;
  title: string;
  date: string | null;
  sourceId?: string;
  dedupeKey?: string;
  candidateKind?: "hearing" | "deadline";
  status?: "draft";
  basis?: string[];
  sourceLinks?: string[];
  notes: string[];
};
export type TodayResponse = {
  today: string;
  through: string;
  registeredDeadlines: TodayEntry[];
  taskDates: TodayEntry[];
  candidates: TodayEntry[];
  events: MatterFeedEvent[];
  notes: string[];
};

const watchStateSchema = z.object({
  version: z.literal(1),
  claimedDay: z.iso.date().nullable(),
  lastCheckedAt: z.iso.datetime().nullable(),
  events: z.array(eventSchema),
  seenExternalIds: z.array(z.string()),
  notes: z.array(z.string()),
});
export type WatchState = z.infer<typeof watchStateSchema>;

export function watchStatePath(root: string) {
  return projectLexorderPath(root, "lexorder", "watch.json");
}

export async function readWatchState(path: string): Promise<WatchState> {
  const saved = await readJson(path);
  return saved === undefined
    ? { version: 1, claimedDay: null, lastCheckedAt: null, events: [], seenExternalIds: [], notes: [] }
    : watchStateSchema.parse(saved);
}

export function draftFeedEvent(event: Omit<MatterFeedEvent, "status" | "notes" | "sourceLinks"> & {
  notes?: string[];
  sourceLinks?: string[];
}): MatterFeedEvent {
  const links = (event.sourceLinks ?? []).filter(link => {
    try {
      const url = new URL(link);
      return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
    } catch { return false; }
  });
  return { ...event, status: "draft", notes: event.notes ?? [], sourceLinks: [...new Set(links)] };
}

export function recentWatchEvents(events: MatterFeedEvent[], now: number): MatterFeedEvent[] {
  const cutoff = now - recentDays * dayMs;
  return [...new Map(events.map(event => [event.id, event])).values()]
    .filter(event => {
      const at = Date.parse(event.occurredAt);
      return at >= cutoff && at <= now;
    })
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || a.id.localeCompare(b.id));
}

function workspaceName(workspace: WorkspaceInfo) {
  return workspace.displayName?.trim() || workspace.name || workspace.id;
}

export function watchDateKey(value: string) {
  return value.length === 10 ? value : dayInZone(value, watchTimeZone());
}

function compareEntries(a: TodayEntry, b: TodayEntry) {
  if (!a.date || !b.date) return Number(!a.date) - Number(!b.date) || a.title.localeCompare(b.title, "zh-CN");
  return watchDateKey(a.date).localeCompare(watchDateKey(b.date))
    || Date.parse(zonedInstant(a.date, watchTimeZone())) - Date.parse(zonedInstant(b.date, watchTimeZone()))
    || a.id.localeCompare(b.id);
}

function calendarSourceLinks(item: CalendarItem) {
  return item.provenance.kind === "calculated" ? item.provenance.calculation.sources : [item.provenance.source];
}

export async function readWatchDeadlines(config: ServerConfig, workspace: WorkspaceInfo, today: string, through: string) {
  if (!(await calendarVisible(config, workspace))) return { entries: [], items: [], store: null };
  const store = await calendarStore(config);
  const items = store.list(workspace.id, true);
  const name = workspaceName(workspace);
  const from = addDays(today, -recentDays - 1);
  const to = addDays(through, 2);
  const entries = items.filter(item => item.kind === "deadline" && item.status === "active" && !item.deletedAt).flatMap(item => {
    const rows = occurrences(item, name, from, to);
    // Keep an overdue one-off visible even when its date predates the recent recurring window.
    const first = item.start && (item.start.length === 10 ? item.start
      : dayInZone(zonedInstant(item.start, item.timeZone), item.timeZone));
    if (first && first < from && rows.length === 0) {
      rows.push(...occurrences(item, name, first, addDays(first, 1)).filter(occurrence => !occurrence.recurring));
    }
    return rows.filter(occurrence => watchDateKey(occurrence.start) <= through).map(occurrence => ({
      id: occurrence.recurring ? occurrence.id : occurrence.itemId,
      workspaceId: workspace.id,
      workspaceName: name,
      title: occurrence.title || "未命名期限",
      date: occurrence.start,
      notes: occurrence.verified ? [] : ["原生日历中的期限尚未标记为已核实。"],
      item,
    }));
  });
  return { entries, items, store };
}

export function deadlineWatchEvent(entry: Awaited<ReturnType<typeof readWatchDeadlines>>["entries"][number], occurredAt: string) {
  return draftFeedEvent({
    id: `deadline:${entry.workspaceId}:${entry.id}`,
    workspaceId: entry.workspaceId,
    kind: "deadline",
    title: entry.title,
    occurredAt,
    detail: `期限 ${entry.date}`,
    basis: ["原生日历中的临近或逾期期限"],
    sourceLinks: calendarSourceLinks(entry.item),
    source: { kind: "calendar", workspaceId: entry.workspaceId, calendarItemId: entry.item.id,
      start: entry.date, timeZone: entry.item.timeZone },
    notes: entry.notes,
  });
}

type StoredSms = Awaited<ReturnType<typeof listCourtSms>>[number];
function smsWatchEvent(workspaceId: string | null, { sms, receivedAt, notes }: StoredSms,
  candidates: Awaited<ReturnType<typeof listCourtSmsCandidates>> = []): MatterFeedEvent {
  return draftFeedEvent({
    id: `sms:${sms.sourceId}`,
    workspaceId,
    kind: "sms",
    title: sms.hearing?.isRescheduled ? "收到开庭改期短信"
      : sms.hearing ? "收到开庭短信" : sms.delivery ? "收到送达短信" : "收到法院短信",
    detail: [sms.court, sms.caseNumber].filter(Boolean).join(" · ") || undefined,
    occurredAt: receivedAt,
    basis: sms.basis,
    ...(workspaceId ? { source: { kind: "sms", workspaceId, sourceId: sms.sourceId,
      candidates: candidates.filter(item => item.workspaceId === workspaceId && item.sourceIds.includes(sms.sourceId))
        .map(item => ({ id: item.id, kind: item.kind })) } satisfies MatterFeedEvent["source"] } : {}),
    sourceLinks: sms.sourceLinks,
    notes: [...new Set([...notes, ...sms.notes])],
  });
}

type RecordSnapshot = Awaited<ReturnType<typeof listServiceRecords>>[number];

export function trackingWatchEvent(workspaceId: string, record: RecordSnapshot) {
  const tracking = record.tracking;
  if (!tracking) return undefined;
  return draftFeedEvent({
    id: `service-tracking:${workspaceId}:${record.id}:${record.updatedAt}`,
    workspaceId,
    kind: "service",
    occurredAt: record.updatedAt,
    title: `邮寄轨迹变化 · ${record.documentName}`,
    detail: tracking.tracks[0]?.description ?? tracking.message,
    basis: ["快递查询结果", tracking.basis],
    sourceLinks: [tracking.sourceUrl],
    source: { kind: "service", workspaceId, recordId: record.id },
    notes: tracking.deliveryStatus === "signed" ? ["物流显示已签收，送达记录中的签收日仍需依据送达材料核对。"] : [],
  });
}

function serviceWatchEvents(workspaceId: string, record: RecordSnapshot) {
  const common: Pick<MatterFeedEvent, "workspaceId" | "kind" | "detail" | "basis" | "sourceLinks" | "notes" | "source"> = {
    workspaceId,
    kind: "service",
    detail: [record.serviceDate && `送达 ${record.serviceDate}`, record.signedDate && `签收 ${record.signedDate}`]
      .filter(Boolean).join(" · ") || undefined,
    basis: ["案件送达记录", record.basis],
    sourceLinks: record.sourceUrl ? [record.sourceUrl] : [],
    notes: record.notes ? [record.notes] : [],
    source: { kind: "service", workspaceId, recordId: record.id },
  };
  const created = draftFeedEvent({
    ...common, id: `service:${workspaceId}:${record.id}:created`,
    title: `新增送达记录 · ${record.documentName}`, occurredAt: record.createdAt,
    detail: record.serviceUpdatedAt === record.createdAt ? common.detail : undefined,
  });
  const events = [created];
  if (record.serviceUpdatedAt !== record.createdAt) {
    events.push(draftFeedEvent({
      ...common, id: `service:${workspaceId}:${record.id}:${record.serviceUpdatedAt}`,
      title: `更新送达记录 · ${record.documentName}`, occurredAt: record.serviceUpdatedAt,
    }));
  }
  const tracking = record.updatedAt > record.serviceUpdatedAt ? trackingWatchEvent(workspaceId, record) : undefined;
  if (tracking) events.push(tracking);
  return events;
}

function calendarWatchEvents(store: Awaited<ReturnType<typeof calendarStore>>, workspaceId: string, items: CalendarItem[], now: number) {
  const cutoff = now - recentDays * dayMs;
  return items.filter(item => Date.parse(item.updatedAt) >= cutoff).flatMap(item => {
    const revisions = store.history(workspaceId, item.id);
    return revisions.flatMap((revision, index) => {
      if (Date.parse(revision.updatedAt) < cutoff) return [];
      const prior = revisions[index + 1];
      const changed = revision.deletedAt ? "删除日历事项"
        : prior?.deletedAt ? "恢复日历事项"
        : revision.status === "cancelled" ? "取消日历事项"
        : !prior && revision.revision === 1 ? "新增日历事项" : "变更日历事项";
      const detail = prior?.start && revision.start && prior.start !== revision.start
        ? `${prior.start} → ${revision.start}` : revision.start ?? undefined;
      return [draftFeedEvent({
        id: `calendar:${workspaceId}:${revision.id}:${revision.revision}`,
        workspaceId,
        kind: "calendar",
        title: `${changed} · ${revision.title || "未命名事项"}`,
        occurredAt: revision.updatedAt,
        detail,
        basis: [],
        ...(!item.deletedAt ? { source: { kind: "calendar", workspaceId, calendarItemId: item.id,
          start: revision.start, previousStart: prior?.start, timeZone: revision.timeZone } satisfies MatterFeedEvent["source"] } : {}),
        sourceLinks: calendarSourceLinks(revision),
      })];
    });
  });
}

async function readTodayCandidates(workspace: WorkspaceInfo, through: string, store: CalendarStore): Promise<TodayEntry[]> {
  const [sms, dates] = await Promise.all([
    listCourtSmsCandidates(workspace),
    listCaseDates(workspace.path, workspace.id, store),
  ]);
  const registeredKeys = new Set(dates.registered.flatMap(item => item.candidate ? [item.candidate.dedupeKey] : []));
  const pending = dates.candidates.filter(item => !registeredKeys.has(item.dedupeKey));
  const byId = new Map(pending.map(item => [item.id, item]));
  const seen = new Set<string>();
  const entries: TodayEntry[] = [];
  const scope = { workspaceId: workspace.id, workspaceName: workspaceName(workspace), status: "draft" } satisfies Partial<TodayEntry>;
  for (const item of sms) {
    if (item.state !== "pending") continue;
    const linked = item.deadlineCandidate && byId.get(item.deadlineCandidate.id);
    if (item.deadlineCandidate && !linked) continue;
    const date = linked?.due ?? item.date;
    const dedupeKey = linked?.dedupeKey ?? item.dedupeKey;
    if (seen.has(dedupeKey) || (date && watchDateKey(date) > through)) continue;
    seen.add(dedupeKey);
    entries.push({
      ...scope, id: item.id, title: linked?.title ?? item.title, date, sourceId: item.sourceId, dedupeKey,
      candidateKind: item.kind, basis: item.basis, sourceLinks: item.sourceLinks, notes: item.notes,
    });
  }
  for (const item of pending) {
    if (seen.has(item.dedupeKey) || item.due > through) continue;
    seen.add(item.dedupeKey);
    const basis = item.details?.basis ?? [];
    entries.push({
      ...scope, id: item.id, title: item.title, date: item.due, sourceId: item.sourceId, dedupeKey: item.dedupeKey,
      basis: basis.map(reference => reference.law + reference.article),
      sourceLinks: [...new Set(basis.map(reference => reference.url))],
      notes: [
        ...(item.details && !item.details.covered ? ["期限所涉年份的日历尚未覆盖，请核对后登记。"] : []),
        "打开案件的期限面板登记此候选。",
      ],
    });
  }
  return entries;
}

async function readContextEvents(workspace: WorkspaceInfo) {
  try {
    const context = await readLegalContext(workspace.path);
    const label = (value: string | null) => value ? jurisdictionLabel(value) : "未设置";
    return {
      events: context.history.map((change, index) => draftFeedEvent({
        id: `legal-context:${workspace.id}:${change.at}`,
        workspaceId: workspace.id,
        kind: "legal-context",
        // The first setting of a new matter changes nothing that already exists.
        title: index === 0 && change.from === null ? "已设定案件法域" : "案件法域设置已更新",
        occurredAt: change.at,
        detail: index === 0 && change.from === null ? `已设定法院地：「${label(change.to)}」。`
          : change.from === change.to
          ? "法院地未变，准据法、参考法域、受理机关或法律基准日等设置已更新。请打开案件法域查看当前设置。"
          : `法院地由「${label(change.from)}」改为「${label(change.to)}」。既有期限和文书保留，请核对受影响的记录。`,
        basis: [],
        source: { kind: "legal-context", workspaceId: workspace.id },
      })),
      notes: [],
    };
  } catch {
    return { events: [], notes: ["案件法域变更记录暂时无法读取，其他动态仍可查看。请检查案件法域设置后刷新。"] };
  }
}

async function matterOverview(
  config: ServerConfig, workspace: WorkspaceInfo, now: number, today: string, through: string, includeCandidates = false,
) {
  const [sms, records, state, calendar, legalContext, smsCandidates, timeZone] = await Promise.all([
    listCourtSms(workspace),
    listServiceRecords(workspace.path),
    watchStatePath(workspace.path).then(readWatchState),
    readWatchDeadlines(config, workspace, today, through),
    readContextEvents(workspace),
    listCourtSmsCandidates(workspace),
    // A feed must not guess a court zone when this case has no unique configured zone.
    calendarDefaultTimeZone(workspace, "deadline").catch(() => null),
  ]);
  const reminders = new Map(state.events.filter(event => event.kind === "deadline").map(event => [event.id, event]));
  const active = calendar.entries.filter(entry => watchDateKey(entry.date) >= addDays(today, -recentDays)).map(entry => {
    const prior = reminders.get(`deadline:${workspace.id}:${entry.id}`);
    const earnedOn = addDays(watchDateKey(entry.date), -upcomingDays);
    const since = Math.max(Date.parse(zonedInstant(earnedOn, watchTimeZone())), Date.parse(entry.item.updatedAt));
    const current = deadlineWatchEvent(entry, new Date(Math.min(since, now)).toISOString());
    return prior && prior.detail === current.detail && prior.title === current.title
      ? { ...current, occurredAt: prior.occurredAt } : current;
  });
  const calendarEvents = calendar.store ? calendarWatchEvents(calendar.store, workspace.id, calendar.items, now) : [];
  const serviceEvents = records.flatMap(record => serviceWatchEvents(workspace.id, record));
  return {
    feed: {
      events: recentWatchEvents([
        ...state.events.filter(event => event.kind !== "deadline"), ...active, ...calendarEvents,
        ...sms.map(record => smsWatchEvent(workspace.id, record, smsCandidates)), ...serviceEvents, ...legalContext.events,
      ], now),
      lastCheckedAt: state.lastCheckedAt,
      notes: [...state.notes, ...legalContext.notes],
      timeZone,
    },
    deadlines: calendar.entries.map(({ item: _item, ...entry }): TodayEntry => entry),
    candidates: includeCandidates && calendar.store ? await readTodayCandidates(workspace, through, calendar.store) : [],
  };
}

export async function readMatterFeed(config: ServerConfig, workspace: WorkspaceInfo, now = Date.now()): Promise<MatterFeedResponse> {
  const today = dayInZone(new Date(now).toISOString(), await refreshWatchTimeZone(config));
  return (await matterOverview(config, workspace, now, today, addDays(today, upcomingDays))).feed;
}

export async function readLexorderToday(
  config: ServerConfig,
  workspaces: WorkspaceInfo[],
  now = Date.now(),
  options: { unassignedSms?: StoredSms[]; includeInboxTasks?: boolean } = {},
): Promise<TodayResponse> {
  const today = dayInZone(new Date(now).toISOString(), await refreshWatchTimeZone(config));
  const through = addDays(today, upcomingDays);
  const unique = [...new Map(workspaces.map(workspace => [workspace.id, workspace])).values()];
  const names = new Map(unique.map(workspace => [workspace.id, workspaceName(workspace)]));
  const links = await projectSyncStore(config);
  const dated = datedTasks(config).then(tasks => tasks.flatMap(task => {
    if (!task.dueDate || task.deletedAt || task.status === "done" || task.status === "cancelled" || watchDateKey(task.dueDate) > through) return [];
    const id = task.projectId ?? null;
    if (id) {
      if (!names.has(id)) return [];
      const link = links.linkByWorkspace(id);
      if (link?.role === "member" && (link.state !== "active" || !link.settings.scope.tasks)) return [];
    } else if (!options.includeInboxTasks) return [];
    return [{
      id: task.id, workspaceId: id, workspaceName: id ? names.get(id) ?? id : "收件箱",
      title: task.title, date: task.dueDate, notes: [],
    }];
  }));
  const [matters, taskDates] = await Promise.all([
    Promise.all(unique.map(workspace => matterOverview(config, workspace, now, today, through, true))),
    dated,
  ]);
  return {
    today,
    through,
    registeredDeadlines: matters.flatMap(matter => matter.deadlines).sort(compareEntries),
    taskDates: taskDates.sort(compareEntries),
    candidates: matters.flatMap(matter => matter.candidates).sort(compareEntries),
    events: recentWatchEvents([
      ...matters.flatMap(matter => matter.feed.events),
      ...(options.unassignedSms ?? []).map(record => smsWatchEvent(null, record)),
    ], now),
    notes: [...new Set(matters.flatMap(matter => matter.feed.notes))],
  };
}
