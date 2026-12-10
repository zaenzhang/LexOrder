import { createHash, randomUUID } from "node:crypto";
import type { CalendarItem, CalendarOccurrence } from "@legalwork/types/calendar";
import type { NotifyPlatform } from "@legalwork/types/lexorder-notify";
import type {
  AppEventInput, AppMatterSyncInput, AppMatterSyncResult, AppResult, AppSyncItemResult,
  AppSyncResolutionInput, AppTodoInput,
  AppItemSyncInput, AppMatterSyncPreview, AppSyncTarget,
} from "@legalwork/types/lexorder-im-apps";
import { addDays, dayInZone, zonedInstant } from "../../../calendar/dates.js";
import { calendarStore } from "../../../calendar/store.js";
import { occurrences } from "../../../calendar/ical.js";
import { ApiError } from "../../../errors.js";
import { withFileWriteLock } from "../../../file-write-lock.js";
import type { ServerConfig, WorkspaceInfo } from "../../../types.js";
import { projectLexorderPath, readJson, writeJson } from "../../json-store.js";
import { listCourtSmsCandidates } from "../../sms/suggestions.js";
import { readWatchDeadlines, refreshWatchTimeZone, watchTimeZone } from "../../watch/feed.js";
import type { AppCredentials } from "./contracts.js";
import { createAppConnector } from "./index.js";
import { appSyncStateSchema, type AppSyncRecord, type StoredAppChannel } from "./schema.js";
import { appSettingsLock, requireAppChannel } from "./store.js";
import { AppApiError } from "./transport.js";

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const statePath = (workspace: WorkspaceInfo) => projectLexorderPath(workspace.path, "lexorder", "notify", "apps-sync.json");
type SyncSource = {
  sourceId: string; sourceVersion: string; itemId: string; itemRevision: number; occurrenceId: string | null;
  title: string; description: string; dueAt: string; event: Omit<AppEventInput, "requestId">;
};

/** Identity excludes secrets: rotating a secret cannot duplicate all remote records. */
function targetKey(credentials: AppCredentials, channel: StoredAppChannel, operation: "todo" | "event") {
  const identity = credentials.platform === "wecom"
    ? { platform: credentials.platform, corpId: credentials.corpId, agentId: credentials.agentId }
    : { platform: credentials.platform, appId: credentials.appId };
  return hash({ identity, operation, operatorId: channel.operatorId,
    ...(operation === "event" ? { calendarId: channel.calendarId || (credentials.platform === "dingtalk" ? "primary" : "") }
      : { assigneeIds: [...channel.assigneeIds].sort() }) });
}
async function readState(path: string) {
  let saved: unknown;
  try { saved = await readJson(path); }
  catch { throw new ApiError(503, "lexorder_im_sync_state", "应用同步记录无法读取，请恢复案件同步记录后再操作。"); }
  if (saved === undefined) return appSyncStateSchema.parse({ version: 1, records: [] });
  const parsed = appSyncStateSchema.safeParse(saved);
  if (!parsed.success) throw new ApiError(503, "lexorder_im_sync_state", "应用同步记录格式不正确，未重建或覆盖现有记录。");
  return parsed.data;
}
function source(workspace: WorkspaceInfo, item: CalendarItem, occurrence: CalendarOccurrence, kind: "期限" | "开庭"): SyncSource {
  const zone = occurrence.timeZone || watchTimeZone();
  const startAt = zonedInstant(occurrence.start, zone);
  let endAt = occurrence.end ? zonedInstant(occurrence.end, zone) : undefined;
  const notes: string[] = [];
  if (occurrence.allDay) {
    endAt ??= zonedInstant(addDays(occurrence.start.slice(0, 10), 1), zone);
    notes.push("原记录仅包含日期，平台按该时区00:00至次日00:00显示提醒区间；提醒时间不作为法律期间结论。");
  }
  if (!endAt || Date.parse(endAt) <= Date.parse(startAt)) {
    endAt = new Date(Date.parse(startAt) + 3600000).toISOString();
    notes.push("原记录未提供有效结束时间，平台暂显示一小时提醒，不代表庭审时长或期限长度。");
  }
  if (!occurrence.verified) notes.push("原生日历记录尚未标记已核实。");
  const title = `${workspace.displayName || workspace.name} · ${kind} · ${occurrence.title || "未命名事项"}`;
  if (Array.from(title).length > 200) throw new ApiError(400, "lexorder_im_title", "案件名称与事项标题合计过长，请缩短后同步（不自动截断事项标题）。");
  const description = [`律迹已登记${kind}：${occurrence.start}`, `时区：${zone}`, ...notes,
    "请以律迹原始记录及案件材料为准。本连接不改写或重新计算法律期限。"].join("\n");
  // Use the existing calculation's explicit cutoff only when it still belongs to this registered date.
  const calculation = item.provenance.kind === "calculated" ? item.provenance.calculation : undefined;
  const dueAt = calculation && !occurrence.recurring && calculation.deadlineDay === occurrence.start.slice(0, 10)
    ? zonedInstant(calculation.cutoff, calculation.timeZone)
    : occurrence.allDay ? new Date(Date.parse(zonedInstant(addDays(occurrence.start.slice(0, 10), 1), zone)) - 1000).toISOString() : startAt;
  const occurrenceId = occurrence.recurring ? occurrence.id : null;
  const value = { sourceId: hash({ workspace: workspace.id, itemId: item.id, occurrence: occurrenceId }),
    itemId: item.id, itemRevision: item.revision, occurrenceId,
    title, description, dueAt, event: { title, description, startAt, endAt, timeZone: zone } };
  return { ...value, sourceVersion: hash(value) };
}

function syncTargets(credentials: AppCredentials, channel: StoredAppChannel): AppSyncTarget[] {
  const connector = createAppConnector(credentials);
  const operations: ("todo" | "event")[] = [];
  if (channel.content.todos && connector.capabilities.sendTodo.supported) operations.push("todo");
  if (channel.content.events && connector.capabilities.syncEvent.supported) operations.push("event");
  return operations.map(operation => ({ operation, targetKey: targetKey(credentials, channel, operation),
    calendarId: channel.calendarId, operatorId: channel.operatorId, assigneeIds: [...channel.assigneeIds] }));
}

export async function previewAppMatterSync(
  config: ServerConfig, workspace: WorkspaceInfo, input: AppMatterSyncInput,
): Promise<AppMatterSyncPreview> {
  const { channel, credentials } = await requireAppChannel(config, input.platform, input.expectedRevision);
  if (!channel.enabled) throw new ApiError(400, "lexorder_im_disabled", "请先在自建应用设置中启用此连接。");
  const from = dayInZone(new Date().toISOString(), await refreshWatchTimeZone(config)), through = addDays(from, 30);
  const sources = await collectSources(config, workspace, channel, from, through);
  return { platform: input.platform, workspaceId: workspace.id, expectedRevision: input.expectedRevision, from, through,
    targets: syncTargets(credentials, channel),
    items: sources.map(item => ({ sourceId: item.sourceId, sourceVersion: item.sourceVersion,
      itemId: item.itemId, itemRevision: item.itemRevision, occurrenceId: item.occurrenceId,
      title: item.title, startAt: item.event.startAt, endAt: item.event.endAt, dueAt: item.dueAt, timeZone: item.event.timeZone })),
    notes: ["只展示本案未来三十天已登记的期限和开庭。确认单条事项、平台目标和写入类型后才会外写。"],
  };
}

export async function syncAppItem(
  config: ServerConfig, workspace: WorkspaceInfo, input: AppItemSyncInput, signal?: AbortSignal,
) {
  return runAppSync(config, workspace, input, signal, input);
}

async function collectSources(config: ServerConfig, workspace: WorkspaceInfo, channel: StoredAppChannel, from: string, through: string) {
  const calendar = await readWatchDeadlines(config, workspace, from, through);
  if (!calendar.store) throw new ApiError(403, "lexorder_im_calendar", "当前案件日历不可访问，请检查案件连接和日历共享范围。");
  const hearingIds = new Set((await listCourtSmsCandidates(workspace)).filter(item => item.kind === "hearing" && item.calendarItemId).map(item => item.calendarItemId));
  const sources: SyncSource[] = [];
  for (const item of calendar.items) {
    if (item.deletedAt || item.status !== "active") continue;
    if (item.kind !== "deadline" && item.kind !== "event") continue;
    if (item.kind === "deadline" && !channel.content.deadlines || item.kind === "event" && !channel.content.hearings) continue;
    for (const entry of occurrences(item, workspace.name, addDays(from, -1), addDays(through, 2))) {
      const date = entry.allDay ? entry.start.slice(0, 10) : dayInZone(entry.start, watchTimeZone());
      if (date < from || date > through) continue;
      if (item.kind === "event" && !hearingIds.has(item.id) && !/开庭|庭审|听证|\bhearing\b/iu.test(entry.title)) continue;
      sources.push(source(workspace, item, entry, item.kind === "deadline" ? "期限" : "开庭"));
      if (sources.length > 500) throw new ApiError(413, "lexorder_im_sync_limit", "未来三十天事项超过五百项，请缩小案件日历中的同步范围。");
    }
  }
  return sources.sort((a, b) => a.event.startAt.localeCompare(b.event.startAt) || a.sourceId.localeCompare(b.sourceId));
}

/** Manual, one-way sync. The native calendar is read-only and candidate registration is never implied. */
export async function syncAppMatter(config: ServerConfig, workspace: WorkspaceInfo, input: AppMatterSyncInput, signal?: AbortSignal): Promise<AppMatterSyncResult> {
  return runAppSync(config, workspace, input, signal);
}

async function runAppSync(config: ServerConfig, workspace: WorkspaceInfo, input: AppMatterSyncInput,
  signal?: AbortSignal, selection?: AppItemSyncInput): Promise<AppMatterSyncResult> {
  const from = dayInZone(new Date().toISOString(), await refreshWatchTimeZone(config)), through = addDays(from, 30);
  const budget = AbortSignal.timeout(240000);
  const overall = signal ? AbortSignal.any([signal, budget]) : budget;
  const { channel, credentials } = await requireAppChannel(config, input.platform, input.expectedRevision);
  if (!channel.enabled) throw new ApiError(400, "lexorder_im_disabled", "请先在自建应用设置中启用此连接。");
  const connector = createAppConnector(credentials);
  const targets = { todo: targetKey(credentials, channel, "todo"), event: targetKey(credentials, channel, "event") };
  let sources = await collectSources(config, workspace, channel, from, through);
  if (selection) {
    const selected = sources.find(item => item.sourceId === selection.sourceId);
    if (!selected || selected.sourceVersion !== selection.sourceVersion) throw new ApiError(409,
      "lexorder_im_item_changed", "所选事项已更改或不在可同步范围，请重新预览并确认。本次未向平台写入。");
    const supported = selection.operation === "todo" ? channel.content.todos && connector.capabilities.sendTodo.supported
      : channel.content.events && connector.capabilities.syncEvent.supported;
    if (!supported || targets[selection.operation] !== selection.targetKey) throw new ApiError(409,
      "lexorder_im_target_changed", "同步目标或写入类型已更改，请重新预览并确认。本次未向平台写入。");
    sources = [selected];
  }
  const selectedCalendar = selection ? await calendarStore(config) : null;
  const result: AppMatterSyncResult = { platform: input.platform, workspaceId: workspace.id, from, through, items: [], notes: [
    "仅同步已登记且仍有效的期限、开庭事项；不自动删除远端已取消或已移出日期范围的记录。请在平台处理这些记录。",
    "待办是发送时的快照；后续变更不会重建待办。日程可按关联编号更新。",
  ] };
  const path = await statePath(workspace);
  // Serialize one case's sync and recovery, including HTTP calls, so two requests cannot claim the same source.
  return withFileWriteLock(path, async () => {
    const state = await readState(path);
    for (const item of sources) {
      const operations: ("todo" | "event")[] = [];
      if (selection) operations.push(selection.operation);
      else {
        if (channel.content.todos) operations.push("todo");
        if (channel.content.events) operations.push("event");
      }
      for (const operation of operations) {
        if (overall.aborted) { result.notes.push("本次连接中断或达到四分钟处理时限；已记录成功项。再次同步会继续未完成项。"); return result; }
        const common = { sourceId: item.sourceId, title: item.title, operation };
        const capability = operation === "todo" ? connector.capabilities.sendTodo : connector.capabilities.syncEvent;
        if (!capability.supported) { result.items.push({ ...common, status: "unsupported", message: capability.detail }); continue; }
        const target = targets[operation];
        let record = state.records.find(value => value.sourceId === item.sourceId && value.operation === operation && value.targetKey === target);
        const todo: Omit<AppTodoInput, "requestId"> = {
          title: item.title, description: item.description, dueAt: item.dueAt, assigneeIds: channel.assigneeIds,
          creatorId: channel.operatorId || undefined,
          detailUrl: channel.detailUrl ? { appUrl: channel.detailUrl, pcUrl: channel.detailUrl } : undefined,
        };
        const event: Omit<AppEventInput, "requestId"> = {
          ...item.event, calendarId: channel.calendarId || undefined, organizerId: channel.operatorId || undefined,
          ...(input.platform === "wecom" && channel.assigneeIds.length ? { attendeeIds: channel.assigneeIds } : {}),
        };
        const payloadHash = hash(operation === "todo" ? todo : event);
        if (record?.status === "pending" || record?.status === "uncertain") {
          result.items.push({ ...common, status: "uncertain", remoteId: record.remoteId,
            message: "上次写入结果不确定。请到平台核对，关联已有记录或标记平台无此记录后再同步。" }); continue;
        }
        if (operation === "event" && record?.status === "failed" && record.remoteMissing && record.remoteId) {
          // A confirmed absent event must not keep retrying its old ID. Preserve
          // the association as evidence until the existing recovery action resolves it.
          result.items.push({ ...common, status: "failed", remoteId: record.remoteId, message: record.message });
          continue;
        }
        if (record?.status === "sent" && (record.payloadHash === payloadHash || operation === "todo")) {
          result.items.push({ ...common, status: "unchanged", remoteId: record.remoteId,
            message: record.payloadHash === payloadHash ? "已同步相同内容，本次未重复写入。" : "原待办已发送，案件记录已变化；请到平台修改原待办。本次未重复创建。" }); continue;
        }
        if (!record) {
          if (state.records.length >= 10000) {
            result.items.push({ ...common, status: "failed", message: "本案同步记录已达一万条，此新项未发送；请保留已有记录并联系维护人员处理。" });
            continue;
          }
          record = { sourceId: item.sourceId, operation, targetKey: target, payloadHash, requestId: randomUUID(),
            status: "pending", message: "准备提交平台。", attemptedAt: new Date().toISOString() };
          state.records.push(record);
        } else {
          // Keep the same request ID only for a retry of the same logical write. Updates need a new one.
          if (record.payloadHash !== payloadHash || record.status === "sent") record.requestId = randomUUID();
          record.payloadHash = payloadHash;
          record.status = "pending";
          record.attemptedAt = new Date().toISOString();
          record.message = "准备提交平台。";
        }
        const claimed = record;
        const wasUpdate = Boolean(claimed.remoteId);
        let receipt: AppResult<{ id: string }>;
        try {
          receipt = await withFileWriteLock(appSettingsLock(config), async () => {
            // Credential/settings edits cannot redirect an in-flight batch to a different destination.
            await requireAppChannel(config, input.platform, input.expectedRevision);
            if (selectedCalendar) {
              const latest = selectedCalendar.get(workspace.id, item.itemId);
              if (latest.deletedAt || latest.status !== "active" || latest.revision !== item.itemRevision) throw new ApiError(409,
                "lexorder_im_item_changed", "所选事项已更改，请重新预览并确认。本次未向平台写入。");
            }
            if (overall.aborted) throw new AppApiError("cancelled", "本次操作已取消，尚未向平台提交。", false);
            await writeJson(path, state);
            return operation === "todo"
              ? connector.sendTodo({ ...todo, requestId: claimed.requestId }, overall)
              : connector.syncEvent({ ...event, externalId: claimed.remoteId, requestId: claimed.requestId }, overall);
          });
        } catch (error) {
          const uncertain = error instanceof AppApiError ? error.uncertain : !(error instanceof ApiError);
          claimed.status = uncertain ? "uncertain" : "failed";
          claimed.message = error instanceof AppApiError ? error.message
            : error instanceof ApiError ? error.code === "lexorder_im_item_changed" ? error.message
              : "应用设置或同步记录已变化，未继续发送，请重新加载。" : "本次写入结果无法确认，请到平台核对。";
          if (operation === "event" && wasUpdate && error instanceof AppApiError && error.code === "remote_missing") {
            claimed.remoteMissing = true;
            claimed.message += "旧关联已标记为待恢复，不再重复更新此编号。请关联现有记录，或标记平台无此记录后再次同步。";
          }
          await writeJson(path, state);
          result.items.push({ ...common, status: uncertain ? "uncertain" : "failed", remoteId: claimed.remoteId, message: claimed.message });
          if (error instanceof ApiError && error.status === 409) { result.notes.push("设置在同步期间已更新，已停止后续写入。"); return result; }
          continue;
        }
        if (receipt.status === "unsupported") {
          claimed.status = "failed";
          claimed.message = receipt.message;
          await writeJson(path, state);
          result.items.push({ ...common, status: "unsupported", message: receipt.message });
          continue;
        }
        claimed.status = "sent";
        claimed.remoteId = receipt.value.id;
        delete claimed.remoteMissing;
        claimed.message = receipt.message;
        // If this write fails after the remote receipt, the prior durable pending record prevents duplication.
        await writeJson(path, state);
        result.items.push({ ...common, status: wasUpdate ? "updated" : "created", remoteId: claimed.remoteId, message: receipt.message });
      }
    }
    if (!sources.length) result.notes.push("所选范围内没有可同步的已登记事项。");
    if (!channel.content.todos && !channel.content.events) result.notes.push("尚未选择待办或日历输出，请在应用设置中选择。");
    return result;
  });
}

/** Recover uncertain writes or failed existing events using the same scoped association action. */
export async function resolveAppSync(config: ServerConfig, workspace: WorkspaceInfo, input: AppSyncResolutionInput): Promise<{ message: string }> {
  const path = await statePath(workspace);
  return withFileWriteLock(path, () => withFileWriteLock(appSettingsLock(config), async () => {
    const { channel, credentials } = await requireAppChannel(config, input.platform, input.expectedRevision);
    const state = await readState(path);
    const target = targetKey(credentials, channel, input.operation);
    const record = state.records.find(value => value.sourceId === input.sourceId && value.operation === input.operation && value.targetKey === target);
    const failedExistingEvent = record?.status === "failed" && input.operation === "event" && Boolean(record.remoteId);
    if (!record || record.status !== "uncertain" && record.status !== "pending" && !failedExistingEvent) {
      throw new ApiError(409, "lexorder_im_sync_resolution", "当前事项没有可恢复的同步记录，请重新同步读取状态。");
    }
    if (input.remoteId) {
      record.remoteId = input.remoteId;
      record.status = "sent";
      // Reapply current local event content on the next sync; linking alone does not assert remote content equality.
      if (input.operation === "event") record.payloadHash = "";
      record.message = "已关联用户核对的平台记录。";
    } else {
      record.status = "failed";
      delete record.remoteId;
      record.requestId = randomUUID();
      record.message = "已清除用户核对为不存在的平台关联，下次手动同步将创建新记录。";
    }
    delete record.remoteMissing;
    record.resolvedAt = new Date().toISOString();
    await writeJson(path, state);
    return { message: record.message };
  }));
}
