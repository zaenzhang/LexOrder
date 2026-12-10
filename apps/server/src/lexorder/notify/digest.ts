import type { NotifyTopics } from "@legalwork/types/lexorder-notify";
import { addDays, dayInZone } from "../../calendar/dates.js";
import { occurrences } from "../../calendar/ical.js";
import { wallTime } from "../../scheduled-tasks/schedule.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { DEFAULT_TIME_ZONE } from "../local-time.js";
import { listCourtSmsCandidates } from "../sms/suggestions.js";
import {
  readMatterFeed, readWatchDeadlines, upcomingDays, watchDateKey, watchTimeZone, refreshWatchTimeZone,
  type MatterFeedEvent,
} from "../watch/feed.js";

type Reminder = {
  kind: "deadlines" | "hearings";
  matterName: string;
  title: string;
  date: string;
  needsReview: boolean;
};
type MatterUpdate = { matterName: string; event: MatterFeedEvent };
export type NotificationDigest = {
  today: string;
  through: string;
  reminders: Reminder[];
  updates: MatterUpdate[];
  unreadableCases: number;
};

const textByteBudget = 1800;
const fallbackHistoryMs = 24 * 60 * 60 * 1000;
const retainedHistoryMs = 30 * fallbackHistoryMs;

/** Read the registered native calendar and P6 feed; never recalculate or register a candidate. */
export async function collectNotificationDigest(
  config: ServerConfig, workspaces: readonly WorkspaceInfo[], topics: NotifyTopics,
  now: number, signal: AbortSignal,
): Promise<NotificationDigest> {
  const today = dayInZone(new Date(now).toISOString(), await refreshWatchTimeZone(config));
  const through = addDays(today, upcomingDays);
  const digest: NotificationDigest = { today, through, reminders: [], updates: [], unreadableCases: 0 };
  const unique = [...new Map(workspaces.map(workspace => [workspace.path, workspace])).values()];
  for (const workspace of unique) {
    signal.throwIfAborted();
    const matterName = workspace.displayName?.trim() || workspace.name || "未命名案件";
    let incomplete = false;
    if (topics.deadlines || topics.hearings) {
      try {
        const calendar = await readWatchDeadlines(config, workspace, today, through);
        if (topics.deadlines) {
          for (const entry of calendar.entries) {
            if (watchDateKey(entry.date) < today || watchDateKey(entry.date) > through) continue;
            digest.reminders.push({
              kind: "deadlines", matterName, title: entry.title, date: entry.date,
              needsReview: !entry.item.verified,
            });
          }
        }
        if (topics.hearings && calendar.store) {
          // A linked SMS keeps its hearing identity when the native calendar title is edited.
          // Pending reschedules keep the currently registered time and carry a review reminder.
          const hearingCandidates = (await listCourtSmsCandidates(workspace)).filter(item => item.kind === "hearing" && item.calendarItemId);
          const linked = new Map(hearingCandidates.map(item => [item.calendarItemId, item]));
          for (const item of calendar.items) {
            if (item.kind !== "event" || item.deletedAt || item.status !== "active") continue;
            const candidate = linked.get(item.id);
            for (const entry of occurrences(item, matterName, addDays(today, -1), addDays(through, 2))) {
              if (!candidate && !/开庭|庭审|听证|\bhearing\b/iu.test(entry.title)) continue;
              const date = watchDateKey(entry.start);
              if (date < today || date > through) continue;
              digest.reminders.push({
                kind: "hearings", matterName, title: entry.title, date: entry.start,
                needsReview: !candidate || !entry.verified || candidate.state === "pending",
              });
            }
          }
        }
      } catch {
        signal.throwIfAborted();
        incomplete = true;
      }
    }
    if (topics.matterUpdates) {
      try {
        const feed = await readMatterFeed(config, workspace, now);
        digest.updates.push(...feed.events.filter(event => event.kind !== "deadline").map(event => ({ matterName, event })));
      } catch {
        signal.throwIfAborted();
        incomplete = true;
      }
    }
    if (incomplete) digest.unreadableCases += 1;
  }
  digest.reminders.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || a.matterName.localeCompare(b.matterName, "zh-CN"));
  digest.updates.sort((a, b) => b.event.occurredAt.localeCompare(a.event.occurredAt));
  return digest;
}

function shortText(value: string, characters: number) {
  // Keep each item on one line and do not let an imported title masquerade as another message.
  const plain = value.replace(/[\u0000-\u001f\u007f\u2028\u2029]/gu, " ")
    .replace(/<(?=(?:at\b|@))/giu, "＜").replace(/\s+/gu, " ").trim();
  const codepoints = Array.from(plain);
  return codepoints.length > characters ? codepoints.slice(0, characters).join("") + "…" : plain;
}

function reminderDate(value: string) {
  return value.length === 10 ? `${value}（全天）` : wallTime(value, watchTimeZone()).slice(0, 16).replace("T", " ");
}

function updateKind(event: MatterFeedEvent): string {
  switch (event.kind) {
    case "sms": return "法院短信";
    case "service": return "送达动态";
    case "calendar": return "日历变动";
    case "external": return "外部案件信息";
    case "deadline": return "期限提示";
    case "legal-context": return "法域变更";
  }
}

/** Do not attempt to redact arbitrary case text: anonymous mode never includes it at all. */
export function formatNotificationDigest(
  digest: NotificationDigest,
  options: { topics: NotifyTopics; includeMatterName: boolean; previousCutoffAt: string | null; now: number },
): { text: string; count: number } {
  const since = Math.max(options.previousCutoffAt ? Date.parse(options.previousCutoffAt) : options.now - fallbackHistoryMs,
    options.now - retainedHistoryMs);
  const reminders = digest.reminders.filter(item => options.topics[item.kind]);
  const updates = options.topics.matterUpdates ? digest.updates.filter(({ event }) =>
    Date.parse(event.occurredAt) > since && Date.parse(event.occurredAt) <= options.now) : [];
  const count = reminders.length + updates.length;
  const headline = [
    `律迹 · ${digest.today} 案件提醒`,
    `已登记日期：${digest.today} 至 ${digest.through}；时间为${watchTimeZone() === DEFAULT_TIME_ZONE ? "北京时间" : watchTimeZone()}，全天日期不换算。`,
    `期限 ${reminders.filter(item => item.kind === "deadlines").length} 项 · 开庭 ${reminders.filter(item => item.kind === "hearings").length} 项 · 新动态 ${updates.length} 条`,
  ];
  const lines: string[] = [];
  if (options.includeMatterName) {
    lines.push(...reminders.map(item => `${item.kind === "hearings" ? "开庭" : "期限"} ${reminderDate(item.date)} · ${shortText(item.matterName, 28)} · ${shortText(item.title, 44)}${item.needsReview ? "（待核对）" : ""}`));
    lines.push(...updates.map(({ matterName, event }) => `${updateKind(event)} ${reminderDate(event.occurredAt)} · ${shortText(matterName, 28)} · ${shortText(event.title, 44)}${event.detail ? " · " + shortText(event.detail, 48) : ""}（草案）`));
  } else {
    const counts = new Map<string, number>();
    for (const item of reminders) {
      const key = `${item.kind === "hearings" ? "开庭" : "期限"} ${reminderDate(item.date)}${item.needsReview ? "（待核对）" : ""}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const { event } of updates) {
      const key = `${updateKind(event)} ${watchDateKey(event.occurredAt)}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    lines.push(...[...counts].map(([label, total]) => `${label}：${total} 项`));
  }
  const footer = [
    ...(digest.unreadableCases ? [`另有 ${digest.unreadableCases} 个案件未能完整读取，请在律迹检查。`] : []),
    "提醒摘要供核对；完整日期、来源及待登记改期请回到律迹查看。",
  ];
  const selected: string[] = [];
  for (const line of lines) {
    const remainder = `其余 ${lines.length - selected.length} 条摘要请在律迹查看。`;
    if (Buffer.byteLength([...headline, ...selected, line, remainder, ...footer].join("\n"), "utf8") > textByteBudget) break;
    selected.push(line);
  }
  if (selected.length < lines.length) selected.push(`其余 ${lines.length - selected.length} 条摘要请在律迹查看。`);
  return { text: [...headline, ...selected, ...footer].join("\n"), count };
}
