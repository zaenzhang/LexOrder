import type { CalendarItem, CalendarOccurrence } from "@legalwork/types/calendar";
import { calendarDefaultTimeZone } from "./time-zone.js";
import { ApiError } from "../errors.js";
import type { ServerConfig, WorkspaceInfo } from "../types.js";
import { taskStore } from "../task-store.js";
import { projectSyncStore } from "../project-sync-store.js";
import { readEigenweltConnection } from "../eigenwelt-connection-store.js";
import { connectedTaskOrgId } from "../tasks-api.js";
import { calendarStore } from "./store.js";
import { addDays, dayInZone } from "./dates.js";
import { reminderInstant } from "./reminder-dates.js";
import { occurrences, exportCalendar, itemCalendar, type CalendarWorker } from "./ical.js";

export async function calendarVisible(config: ServerConfig, workspace: WorkspaceInfo) {
  const link = (await projectSyncStore(config)).linkByWorkspace(workspace.id);
  if (!link || link.role === "owner") return true;
  const connection = await readEigenweltConnection(config);
  return connectedTaskOrgId(connection) === link.orgId && link.state === "active" && link.settings.scope.calendar !== false;
}
/** Reject an unreadable matter context instead of assigning its tasks a different time zone. */
async function requiredTaskTimeZone(workspace?: WorkspaceInfo): Promise<string> {
  try { return await calendarDefaultTimeZone(workspace); }
  catch {
    throw new ApiError(422, "calendar_task_timezone_unavailable", "This project's legal context could not be read. Repair it before exporting or subscribing to its task dates.", { projectId: workspace?.id });
  }
}
async function availableTaskTimeZone(workspace: WorkspaceInfo, unavailable?: string[]): Promise<string | null> {
  try { return await requiredTaskTimeZone(workspace); }
  catch {
    unavailable?.push(workspace.id);
    console.warn("[calendar] Task dates unavailable", { projectId: workspace.id, code: "calendar_task_timezone_unavailable" });
    return null;
  }
}
function taskDateMayOccur(dueDate: string, from: string, to: string): boolean {
  if (dueDate.length === 10) return dueDate >= from && dueDate < to;
  // Absolute timestamps can move onto an adjacent day in the matter's time zone.
  const utcDay = dayInZone(dueDate, "UTC");
  return utcDay >= addDays(from, -1) && utcDay < addDays(to, 1);
}
export async function calendarOccurrences(config: ServerConfig, workspace: WorkspaceInfo, from: string, to: string, unavailable?: string[]): Promise<CalendarOccurrence[]> {
  if (to <= from || to > addDays(from, 366)) throw new ApiError(400, "calendar_range", "Choose a date range of at most one year.");
  if (!(await calendarVisible(config, workspace))) return [];
  const store = await calendarStore(config), name = workspace.name || workspace.id;
  const result = store.list(workspace.id).flatMap(item => occurrences(item, name, from, to));
  const tasks = await datedTasks(config, workspace.id);
  let timeZone: string | null | undefined;
  for (const task of tasks) {
    if (!task.dueDate || task.deletedAt || task.status === "cancelled" || !taskDateMayOccur(task.dueDate, from, to)) continue;
    if (timeZone === undefined) timeZone = await availableTaskTimeZone(workspace, unavailable);
    if (timeZone === null) continue;
    const allDay = task.dueDate.length === 10, day = allDay ? task.dueDate : dayInZone(task.dueDate, timeZone);
    if (day < from || day >= to) continue;
    result.push({ id: `task:${task.id}`, itemId: task.id, uid: `task-${task.id}@legalwork`, projectId: workspace.id, projectName: name,
      kind: "task", title: task.title, start: task.dueDate, end: null, allDay, timeZone, status: task.status,
      assigneeUserId: task.assigneeUserId, provenance: null, verified: true, recurring: false });
  }
  return result.sort((a, b) => a.start.localeCompare(b.start));
}
/** The same aggregate used by the global Calendar view and the Assistant, including inbox tasks. */
export async function globalCalendarOccurrences(config: ServerConfig, from: string, to: string, workspaces = config.workspaces, sources: { calendar: boolean; tasks: boolean; worker?: CalendarWorker; unavailable?: string[] } = { calendar: true, tasks: true }): Promise<CalendarOccurrence[]> {
  if (to <= from || to > addDays(from, 366)) throw new ApiError(400, "calendar_range", "Choose a date range of at most one year.");
  const store = sources.calendar ? await calendarStore(config) : null, links = await projectSyncStore(config);
  const visible = (await Promise.all(workspaces.map(async workspace => await calendarVisible(config, workspace) ? workspace : null)))
    .filter((workspace): workspace is WorkspaceInfo => workspace !== null);
  const names = new Map(visible.map(workspace => [workspace.id, workspace.displayName || workspace.name || workspace.id]));
  const visibleWorkspaces = new Map(visible.map(workspace => [workspace.id, workspace]));
  const taskTimeZones = new Map<string, string | null>();
  const inboxTimeZone = await calendarDefaultTimeZone();
  const result = store ? visible.flatMap(workspace => store.list(workspace.id).flatMap(item => occurrences(item, names.get(workspace.id)!, from, to, sources.worker))) : [];
  // Load tasks once for the global view, rather than once per project.
  for (const task of sources.tasks ? await datedTasks(config) : []) {
    if (!task.dueDate || task.deletedAt || task.status === "cancelled" || !taskDateMayOccur(task.dueDate, from, to)) continue;
    if (task.projectId) {
      const link = links.linkByWorkspace(task.projectId);
      if (!names.has(task.projectId) || (link?.role === "member" && !link.settings.scope.tasks)) continue;
    }
    let timeZone = inboxTimeZone;
    if (task.projectId) {
      let projectTimeZone = taskTimeZones.get(task.projectId);
      if (projectTimeZone === undefined) {
        const workspace = visibleWorkspaces.get(task.projectId);
        if (!workspace) continue;
        projectTimeZone = await availableTaskTimeZone(workspace, sources.unavailable);
        taskTimeZones.set(task.projectId, projectTimeZone);
      }
      if (projectTimeZone === null) continue;
      timeZone = projectTimeZone;
    }
    const day = task.dueDate.length === 10 ? task.dueDate : dayInZone(task.dueDate, timeZone);
    if (day < from || day >= to) continue;
    result.push({ id: `task:${task.id}`, itemId: task.id, uid: `task-${task.id}@legalwork`, projectId: task.projectId ?? null,
      projectName: task.projectId ? names.get(task.projectId)! : "Inbox", kind: "task", title: task.title,
      start: task.dueDate, end: null, allDay: task.dueDate.length === 10, timeZone, status: task.status,
      assigneeUserId: task.assigneeUserId, provenance: null, verified: true, recurring: false });
  }
  return result.sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
}
export async function datedTasks(config: ServerConfig, projectId?: string) {
  if (projectId) {
    const link = (await projectSyncStore(config)).linkByWorkspace(projectId);
    if (link?.role === "member" && (link.state !== "active" || !link.settings.scope.tasks)) return [];
  }
  const connection = await readEigenweltConnection(config), orgId = connectedTaskOrgId(connection), store = await taskStore(config);
  const tasks = []; let cursor: string | undefined;
  do { const page = store.listTasks({ projectId, limit: 200, cursor }, orgId); tasks.push(...page.tasks); cursor = page.nextCursor ?? undefined; } while (cursor);
  return tasks;
}
export async function calendarExportItems(config: ServerConfig, workspace?: WorkspaceInfo, privateTasksOnly = false) {
  if (workspace && !(await calendarVisible(config, workspace))) return [];
  const items = workspace ? (await calendarStore(config)).list(workspace.id) : [];
  let timeZone: string | undefined;
  for (const task of await datedTasks(config, workspace?.id)) {
    if (!workspace && task.projectId) continue;
    if (privateTasksOnly && task.sync.orgId !== null) continue;
    if (!task.dueDate || task.deletedAt || task.status === "cancelled") continue;
    if (timeZone === undefined) timeZone = await requiredTaskTimeZone(workspace);
    const item: CalendarItem = { id: task.id, uid: `task-${task.id}@legalwork`, projectId: workspace?.id ?? "inbox", title: task.title, description: task.description,
      kind: "deadline", start: task.dueDate, end: null, timeZone, status: task.status === "done" ? "completed" : "active", verified: true,
      assigneeUserId: task.assigneeUserId, taskIds: [], attachmentPaths: [], sessionIds: [], reminders: [], provenance: { kind: "manual", source: "Task due date", reason: "" },
      revision: 0, createdAt: task.createdAt, updatedAt: task.updatedAt, deletedAt: null, ical: "" };
    item.ical = itemCalendar(item); items.push(item);
  }
  return items;
}
export async function calendarExport(config: ServerConfig, workspace: WorkspaceInfo, profile: "native" | "calendar") {
  return exportCalendar(await calendarExportItems(config, workspace), profile);
}
/**
 * The last day whose occurrences can have a reminder due by now: the longest reminder lead time ahead
 * (plus a calculated deadline's shift from its day to its cutoff and a margin for time zones). Later
 * occurrences cannot be due yet, so expanding them up to a year ahead only cost time.
 */
const maxDay = (a: string, b: string) => a > b ? a : b;
export function reminderHorizon(item: CalendarItem, today: string) {
  const lead = Math.ceil(Math.max(...item.reminders) / 1440);
  const calculation = item.provenance.kind === "calculated" ? item.provenance.calculation : null;
  const shift = calculation ? Math.max(0, Math.round((Date.parse(calculation.deadlineDay) - Date.parse(calculation.cutoff.slice(0, 10))) / 86400000)) + 2 : 0;
  // A calculated one-off fires at its cutoff whatever its date: keep the full window for it.
  const horizon = calculation && !/^(RRULE|RDATE)[:;]/m.test(item.ical) ? 366 : lead + shift + 3;
  return addDays(today, Math.min(366, horizon));
}
/** Catch up on reminders missed while the local runtime was closed. Idempotent per occurrence. */
// When each entry was last scanned for due reminders, with the stored text it was scanned from. Queuing is
// idempotent, so a later claim only has to look at reminders that became due since then (with a margin),
// not at the whole 30-day catch-up window again. Lost on restart: the first claim catches up fully.
const reminderScans = new Map<string, { ical: string; reminders: string; at: number }>();
export async function collectCalendarReminders(config: ServerConfig, now = Date.now()) {
  const store = await calendarStore(config), today = new Date(now).toISOString().slice(0, 10), due: { key: string; data: unknown }[] = [];
  const scans: [string, { ical: string; reminders: string; at: number }][] = [];
  for (const workspace of config.workspaces) {
    if (!(await calendarVisible(config, workspace))) continue;
    for (const item of store.listWithReminders(workspace.id)) {
      const scan = reminderScans.get(item.id), reminders = item.reminders.join(",");
      // A calculated deadline fires at its cutoff, which can lie days away from its date: always the full window.
      const scanned = scan && scan.ical === item.ical && scan.reminders === reminders && item.provenance.kind !== "calculated" && scan.at <= now ? scan.at : null;
      const from = scanned === null ? addDays(today, -30) : maxDay(addDays(today, -30), addDays(new Date(scanned).toISOString().slice(0, 10), -2));
      for (const occurrence of occurrences(item, workspace.name || workspace.id, from, reminderHorizon(item, today))) {
        const instant = Date.parse(reminderInstant(occurrence.start, occurrence.timeZone, occurrence.recurring, item.provenance.kind === "calculated" ? item.provenance.calculation : undefined));
        for (const minutes of item.reminders) {
          const at = instant - minutes * 60000;
          if (at > now || at < now - 30 * 86400000) continue;
          const key = `${occurrence.id}:${minutes}:${occurrence.start}`;
          due.push({ key, data: { id: key, itemId: item.id, projectId: workspace.id, title: item.title, deadline: occurrence.start, kind: item.kind, dueAt: new Date(at).toISOString() } });
        }
      }
      scans.push([item.id, { ical: item.ical, reminders, at: now }]);
    }
  }
  store.enqueueReminders(due);
  if (reminderScans.size + scans.length > 20000) reminderScans.clear();
  for (const [id, scan] of scans) reminderScans.set(id, scan);
}
