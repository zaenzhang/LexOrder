import type { NotifyDeliveryView, NotifyPlatform, NotifyTopics } from "@legalwork/types/lexorder-notify";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../errors.js";
import { withFileWriteLock, withFileWriteLocks } from "../../file-write-lock.js";
import { wallTime } from "../../scheduled-tasks/schedule.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { refreshWatchTimeZone } from "../watch/feed.js";
import { collectNotificationDigest, formatNotificationDigest } from "./digest.js";
import { sendDingtalkNotification } from "./dingtalk.js";
import { sendFeishuNotification } from "./feishu.js";
import {
  notifyPlatforms, notifySettingsPath, notifyStatePath, readNotifySettings, readNotifySettingsLocked, readNotifyState,
  writeNotifyState, type NotifyChannel,
} from "./store.js";
import { NotifyDeliveryError } from "./transport.js";
import { sendWecomNotification } from "./wecom.js";

export { getNotifySettings, patchNotifySettings } from "./store.js";

const senders = { feishu: sendFeishuNotification, dingtalk: sendDingtalkNotification, wecom: sendWecomNotification };
const hasTopics = (topics: NotifyTopics) => topics.deadlines || topics.hearings || topics.matterUpdates;
const pendingIsLive = (delivery: NotifyDeliveryView | null, now: number) => delivery?.status === "pending"
  && now - Date.parse(delivery.attemptedAt) < 15_000;

async function finishDelivery(
  config: ServerConfig, platform: NotifyPlatform, attemptId: string, result: NotifyDeliveryView,
  completeCutoffAt?: string,
) {
  return withFileWriteLock(notifyStatePath(config), async () => {
    const state = await readNotifyState(config);
    const progress = state.channels[platform];
    // A late response cannot overwrite a more recent manual attempt.
    if (progress.attemptId !== attemptId) return;
    progress.lastDelivery = result;
    if (completeCutoffAt && result.status === "sent") progress.dailyCutoffAt = completeCutoffAt;
    await writeNotifyState(config, state);
  });
}

async function deliver(
  platform: NotifyPlatform, channel: NotifyChannel, text: string,
  kind: NotifyDeliveryView["kind"], signal?: AbortSignal,
): Promise<NotifyDeliveryView> {
  const attemptedAt = new Date().toISOString();
  try {
    await senders[platform]({ webhookUrl: channel.webhookUrl, signingSecret: channel.signingSecret, text, signal });
    return { kind, status: "sent", attemptedAt, message: kind === "test" ? "测试消息已发送，请到群中查看。" : "今日提醒摘要已发送。" };
  } catch (error) {
    return {
      kind, status: "failed", attemptedAt,
      message: error instanceof NotifyDeliveryError ? error.message : "推送未完成，请检查群消息与服务器连接。",
    };
  }
}

/** Explicit settings action. A test contains no case data and works while automatic push is off. */
export async function sendNotifyTest(
  config: ServerConfig, platform: NotifyPlatform, expectedRevision: number, signal?: AbortSignal,
): Promise<NotifyDeliveryView> {
  const timeout = AbortSignal.timeout(9000);
  const overall = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const attemptId = randomUUID();
  const claimed = await withFileWriteLocks([notifySettingsPath(config), notifyStatePath(config)], async () => {
    if (overall.aborted) throw new ApiError(408, "lexorder_notify_timeout", "本次测试尚未发送，请稍后重试。");
    const settings = await readNotifySettingsLocked(config);
    if (settings.revision !== expectedRevision) {
      throw new ApiError(409, "lexorder_notify_revision", "设置已被更新，本次测试未发送，请重新加载后重试。");
    }
    const channel = settings.channels[platform];
    if (!channel.webhookUrl) throw new ApiError(400, "lexorder_notify_unconfigured", "请先保存群机器人 Webhook 地址。");
    const state = await readNotifyState(config);
    if (overall.aborted) throw new ApiError(408, "lexorder_notify_timeout", "本次测试尚未发送，请稍后重试。");
    if (pendingIsLive(state.channels[platform].lastDelivery, Date.now())) return null;
    state.channels[platform].attemptId = attemptId;
    state.channels[platform].lastDelivery = {
      kind: "test", status: "pending", attemptedAt: new Date().toISOString(),
      message: "测试推送已开始；如果应用中断，请到群中核对是否已收到。",
    };
    await writeNotifyState(config, state);
    return channel;
  });
  if (!claimed) return {
    kind: "test", status: "skipped", attemptedAt: new Date().toISOString(),
    message: "此通道正在发送消息，请稍后重新加载记录；本次测试未发送。",
  };
  // Release the settings/state locks before the network call so saves and other channels do not queue behind it.
  const result = await deliver(platform, claimed, "律迹 · 群机器人测试消息\n连接成功。本条消息不包含任何案件信息。", "test", overall);
  await finishDelivery(config, platform, attemptId, result);
  return result;
}

/**
 * Run after the P6 daily check on the existing minute heartbeat. One durable attempt per
 * platform / Shanghai date, including across restart. A timeout is not silently retried:
 * the platform may already have accepted the message. There is no additional timer.
 */
export function createLexorderDailyNotifier(config: ServerConfig, options: {
  listWorkspaces: () => WorkspaceInfo[] | Promise<WorkspaceInfo[]>;
}) {
  let running = false;
  return async (signal: AbortSignal): Promise<void> => {
    if (signal.aborted || config.readOnly || config.projectStorageMigrating || running) return;
    const now = Date.now();
    const local = wallTime(new Date(now).toISOString(), await refreshWatchTimeZone(config));
    const today = local.slice(0, 10);
    if (local.slice(11, 16) < "09:00") return;
    running = true;
    try {
      const [settings, state] = await Promise.all([readNotifySettings(config), readNotifyState(config)]);
      const due = notifyPlatforms.filter(platform => {
        const channel = settings.channels[platform];
        const day = state.channels[platform].dailyDay;
        return channel.enabled && channel.webhookUrl && hasTopics(channel.topics) && (!day || day < today);
      });
      if (!due.length) return;
      const topics: NotifyTopics = {
        deadlines: due.some(platform => settings.channels[platform].topics.deadlines),
        hearings: due.some(platform => settings.channels[platform].topics.hearings),
        matterUpdates: due.some(platform => settings.channels[platform].topics.matterUpdates),
      };
      const digest = await collectNotificationDigest(config, await options.listWorkspaces(), topics, now, signal);
      for (const platform of due) {
        signal.throwIfAborted();
        const claimed = await withFileWriteLocks([notifySettingsPath(config), notifyStatePath(config)], async () => {
          signal.throwIfAborted();
          const latest = await readNotifySettingsLocked(config);
          // Do not deliver a stale snapshot after its content options, endpoint or secret changed.
          if (latest.revision !== settings.revision) return;
          const current = await readNotifyState(config);
          const progress = current.channels[platform];
          if (progress.dailyDay && progress.dailyDay >= today) return;
          if (pendingIsLive(progress.lastDelivery, Date.now())) return;
          const channel = latest.channels[platform];
          if (!channel.enabled || !channel.webhookUrl || !hasTopics(channel.topics)) return;
          const message = formatNotificationDigest(digest, {
            topics: channel.topics, includeMatterName: channel.includeMatterName,
            previousCutoffAt: progress.dailyCutoffAt, now,
          });
          const cutoffAt = new Date(now).toISOString();
          const attemptedAt = new Date().toISOString();
          // Claim the day before any network call. Keep only status, not message content or credentials.
          progress.dailyDay = today;
          // Failed or partial attempts must not discard unread updates. Preserve the first 24-hour baseline.
          progress.dailyCutoffAt ??= new Date(now - 86_400_000).toISOString();
          progress.attemptId = randomUUID();
          progress.lastDelivery = {
            kind: "daily", status: message.count ? "pending" : digest.unreadableCases ? "failed" : "skipped", attemptedAt,
            message: message.count ? "今日推送已开始；如应用中断，请到群中核对，系统不会重复发送。"
              : digest.unreadableCases ? "部分案件未能读取，今日未发送摘要，请在律迹检查。" : "今日没有所选类别的提醒，已跳过发送。",
          };
          if (!message.count && !digest.unreadableCases) progress.dailyCutoffAt = cutoffAt;
          signal.throwIfAborted();
          await writeNotifyState(config, current);
          if (!message.count) return;
          return { channel, text: message.text, attemptId: progress.attemptId, cutoffAt };
        });
        if (claimed) {
          const result = await deliver(platform, claimed.channel, claimed.text, "daily", signal);
          await finishDelivery(config, platform, claimed.attemptId, result,
            digest.unreadableCases ? undefined : claimed.cutoffAt);
        }
      }
    } catch {
      // Do not let a webhook or a corrupt local file stop the upstream reminder runner.
      if (!signal.aborted) console.warn("[lexorder/notify] 群机器人每日摘要未完成，请检查推送设置和案件记录。");
    } finally {
      running = false;
    }
  };
}
