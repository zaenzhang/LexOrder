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
/** Catch up on reminders missed while the local runtime was closed. Idempotent per occurrence. */
export async function collectCalendarReminders(config: ServerConfig, now = Date.now()) {
  const store = await calendarStore(config), today = new Date(now).toISOString().slice(0, 10);
  for (const workspace of config.workspaces) {
    if (!(await calendarVisible(config, workspace))) continue;
    for (const item of store.list(workspace.id)) {
      if (item.status !== "active") continue;
      for (const occurrence of occurrences(item, workspace.name || workspace.id, addDays(today, -30), addDays(today, 366))) {
        const instant = Date.parse(reminderInstant(occurrence.start, occurrence.timeZone, occurrence.recurring, item.provenance.kind === "calculated" ? item.provenance.calculation : undefined));
        for (const minutes of item.reminders) {
          const at = instant - minutes * 60000;
          if (at > now || at < now - 30 * 86400000) continue;
          const key = `${occurrence.id}:${minutes}:${occurrence.start}`;
          store.enqueueReminder(key, { id: key, itemId: item.id, projectId: workspace.id, title: item.title, deadline: occurrence.start, kind: item.kind, dueAt: new Date(at).toISOString() });
        }
      }
    }
  }
}
