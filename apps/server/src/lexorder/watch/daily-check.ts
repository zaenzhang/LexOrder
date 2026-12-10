import { addDays } from "../../calendar/dates.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { wallTime } from "../../scheduled-tasks/schedule.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { trackExpress, type TrackExpressOptions } from "../express/track.js";
import { writeJson } from "../json-store.js";
import { readMatterFacts } from "../matter/store.js";
import { listServiceRecords, updateServiceTracking } from "../service-records/store.js";
import {
  deadlineWatchEvent, draftFeedEvent, readWatchDeadlines, readWatchState, recentWatchEvents,
  trackingWatchEvent, upcomingDays, watchDateKey, watchStatePath, refreshWatchTimeZone, type MatterFeedEvent,
} from "./feed.js";
import { yuandianWatchClient } from "./yuandian.js";
import { readWatchAuthorization } from "./authorization.js";

type TrackRequest = Parameters<typeof trackExpress>[0];
type TrackOnce = (request: TrackRequest) => ReturnType<typeof trackExpress>;
type ExpressSettings = Pick<TrackExpressOptions, "kdniao" | "kuaidi100">;

async function checkDeliveries(workspace: WorkspaceInfo, track: TrackOnce, signal: AbortSignal) {
  const records = await listServiceRecords(workspace.path);
  const notes = new Set<string>();
  const events: MatterFeedEvent[] = [];
  for (const record of records) {
    signal.throwIfAborted();
    if (record.method !== "postal" || record.signedDate || !record.trackingNumber) continue;
    const request = { trackingNumber: record.trackingNumber, companyCode: record.companyCode, phoneLastFour: record.phoneLastFour };
    try {
      const result = await track(request);
      signal.throwIfAborted();
      if (result.status !== "ok") {
        notes.add(result.message);
        continue;
      }
      const saved = await updateServiceTracking(workspace.path, record.id, result, request);
      const event = saved?.changed ? trackingWatchEvent(workspace.id, saved.record) : undefined;
      if (event) events.push(event);
    } catch {
      signal.throwIfAborted();
      notes.add("有一条邮寄送达的物流查询未完成。");
    }
  }
  return { events, notes: [...notes] };
}

async function checkMatter(
  config: ServerConfig, workspace: WorkspaceInfo, today: string,
  track: TrackOnce, yuandian: ReturnType<typeof yuandianWatchClient>, signal: AbortSignal,
) {
  signal.throwIfAborted();
  const startedAt = new Date().toISOString();
  const { grants } = await readWatchAuthorization(config);
  const deliveryAllowed = grants.kdniao.includes(workspace.id), litigationAllowed = grants.yuandian.includes(workspace.id);
  const path = await watchStatePath(workspace.path);
  const initial = await withFileWriteLock(path, async () => {
    const state = await readWatchState(path);
    if (state.claimedDay && state.claimedDay >= today) return null;
    const claimed = { ...state, claimedDay: today, notes: ["今日案件检查尚未完成。"] };
    // Persist the day before external calls so an app restart cannot repeat a billed check.
    await writeJson(path, claimed);
    return claimed;
  });
  if (!initial) return;

  const [calendar, logistics, external] = await Promise.allSettled([
    readWatchDeadlines(config, workspace, today, addDays(today, upcomingDays)),
    deliveryAllowed ? checkDeliveries(workspace, track, signal)
      : Promise.resolve({ events: [], notes: ["本案尚未授权自动物流查询，可在集成中的快递查询选择案件范围。"] }),
    yuandian.enabled && litigationAllowed
      ? readMatterFacts(workspace.path).then(facts => yuandian.query(facts, addDays(today, -30)))
      : Promise.resolve({ findings: [], notes: yuandian.enabled ? ["本案尚未授权元典涉诉监测，保存凭据不会自动授权案件。"] : [] }),
  ]);
  signal.throwIfAborted();
  const events: MatterFeedEvent[] = [];
  const notes: string[] = [];
  const seenExternalIds = new Set(initial.seenExternalIds);
  if (calendar.status === "fulfilled") {
    const previous = new Map(initial.events.filter(event => event.kind === "deadline").map(event => [event.id, event]));
    for (const entry of calendar.value.entries) {
      if (watchDateKey(entry.date) < addDays(today, -30)) continue;
      const event = deadlineWatchEvent(entry, startedAt);
      const prior = previous.get(event.id);
      if (prior?.title === event.title && prior.detail === event.detail) event.occurredAt = prior.occurredAt;
      events.push(event);
    }
  } else notes.push("今日未能检查临近的日历期限。");
  if (logistics.status === "fulfilled") {
    events.push(...logistics.value.events);
    notes.push(...logistics.value.notes);
  } else notes.push("今日未能检查邮寄送达记录。");
  if (external.status === "fulfilled") {
    for (const item of external.value.findings) {
      const documentId = item.id.replace(/^(?:judgment|enterprise-litigation):/, "");
      if (seenExternalIds.has(documentId)) continue;
      seenExternalIds.add(documentId);
      events.push(draftFeedEvent({
        id: `external:${workspace.id}:${documentId}`,
        workspaceId: workspace.id,
        kind: "external",
        title: `${item.kind === "judgment" ? "元典新发现裁判文书" : "元典新发现企业涉诉"} · ${item.title}`,
        detail: [item.caseNumber, item.court, item.decisionDate].filter(Boolean).join(" · ") || undefined,
        occurredAt: startedAt,
        basis: item.basis,
        sourceLinks: item.sourceLinks,
        notes: item.notes,
      }));
    }
    notes.push(...external.value.notes);
  } else notes.push("今日未能查询元典外部案件信息。");

  await withFileWriteLock(path, async () => {
    const state = await readWatchState(path);
    if (state.claimedDay !== today) return;
    const finishedAt = Date.now();
    const retained = calendar.status === "fulfilled" ? state.events.filter(event => event.kind !== "deadline") : state.events;
    await writeJson(path, {
      ...state,
      events: recentWatchEvents([...retained, ...events], finishedAt),
      seenExternalIds: [...seenExternalIds],
      lastCheckedAt: new Date(finishedAt).toISOString(),
      notes: [...new Set(notes.filter(Boolean))],
    });
  });
}

export function createLexorderDailyCheck(config: ServerConfig, options: {
  /** Resolve the accessible case workspaces using the server's existing workspace access checks. */
  listWorkspaces: () => WorkspaceInfo[] | Promise<WorkspaceInfo[]>;
  yuandianApiKey?: () => string | undefined | Promise<string | undefined>;
  expressOptions?: () => ExpressSettings | Promise<ExpressSettings>;
}) {
  let running = false;
  let completedDay: string | null = null;
  return async (signal: AbortSignal): Promise<void> => {
    if (signal.aborted || config.readOnly || config.projectStorageMigrating || running) return;
    const startedAt = new Date().toISOString();
    const local = wallTime(startedAt, await refreshWatchTimeZone(config));
    const today = local.slice(0, 10);
    // ScheduledTaskRunner supplies one heartbeat per minute, including after reopening the app.
    if (local.slice(11, 16) < "09:00" || (completedDay && completedDay >= today)) return;
    running = true;
    try {
      const [listed, apiKey, expressOptions] = await Promise.all([
        options.listWorkspaces(), options.yuandianApiKey?.(), options.expressOptions?.(),
      ]);
      const workspaces = [...new Map(listed.map(workspace => [workspace.path, workspace])).values()];
      const yuandian = yuandianWatchClient({ apiKey, signal });
      const shipmentQueries = new Map<string, ReturnType<TrackOnce>>();
      const track: TrackOnce = request => {
        const key = JSON.stringify([request.trackingNumber, request.companyCode ?? "", request.phoneLastFour ?? ""]);
        let query = shipmentQueries.get(key);
        if (!query) {
          query = trackExpress(request, { ...expressOptions, mode: "scheduled", signal });
          shipmentQueries.set(key, query);
        }
        return query;
      };
      let failed = false;
      // Limit simultaneous provider calls while keeping slow responses in one case from delaying all others.
      for (let index = 0; index < workspaces.length && !signal.aborted; index += 3) {
        const batch = await Promise.allSettled(workspaces.slice(index, index + 3).map(workspace =>
          checkMatter(config, workspace, today, track, yuandian, signal)));
        failed ||= batch.some(result => result.status === "rejected");
      }
      if (!signal.aborted) {
        completedDay = today;
        if (failed) console.warn("[lexorder/watch] 未能读写部分案件的每日检查记录。");
      }
    } finally {
      running = false;
    }
  };
}
