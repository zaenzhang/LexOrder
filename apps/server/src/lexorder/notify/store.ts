import type {
  NotifyDeliveryView, NotifyPlatform, NotifySettingsPatch, NotifySettingsView,
} from "@legalwork/types/lexorder-notify";
import { unlink } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { OAuthVault, oauthVaultPath } from "../../file-storage/oauth/vault.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import type { ServerConfig } from "../../types.js";
import { isMissingFile, readJson, writeJson } from "../json-store.js";
import { lexorderSettingsPath } from "../settings-path.js";
import { upcomingDays, watchTimeZone } from "../watch/feed.js";

type SettingsConfig = Pick<ServerConfig, "configPath">;
export const notifyPlatforms: readonly NotifyPlatform[] = ["feishu", "dingtalk", "wecom"];
export const NotifyPlatformSchema = z.enum(["feishu", "dingtalk", "wecom"]);
const topicsSchema = z.strictObject({ deadlines: z.boolean(), hearings: z.boolean(), matterUpdates: z.boolean() });
const credential = z.string().trim().max(4096);
const secret = z.string().trim().max(512);
const channelSchema = z.strictObject({
  enabled: z.boolean(), topics: topicsSchema, includeMatterName: z.boolean(),
  webhookUrl: credential, signingSecret: secret,
});
export type NotifyChannel = z.infer<typeof channelSchema>;
const settingsSchema = z.strictObject({
  version: z.literal(1), revision: z.number().int().nonnegative(),
  channels: z.strictObject({ feishu: channelSchema, dingtalk: channelSchema, wecom: channelSchema }),
});
export type NotifySettings = z.infer<typeof settingsSchema>;

export const NotifySettingsPatchSchema = z.strictObject({
  expectedRevision: z.number().int().nonnegative(),
  channel: z.strictObject({
    platform: NotifyPlatformSchema, enabled: z.boolean().optional(), topics: topicsSchema.optional(),
    includeMatterName: z.boolean().optional(), webhookUrl: credential.optional(), signingSecret: secret.optional(),
  }),
});
export const NotifyTestInputSchema = z.strictObject({ platform: NotifyPlatformSchema, expectedRevision: z.number().int().nonnegative() });

const deliverySchema = z.strictObject({
  kind: z.enum(["test", "daily"]), status: z.enum(["sent", "failed", "pending", "skipped"]),
  attemptedAt: z.iso.datetime(), message: z.string().max(1000),
});
const channelStateSchema = z.strictObject({
  dailyDay: z.iso.date().nullable(), dailyCutoffAt: z.iso.datetime().nullable(),
  attemptId: z.uuid().nullable(), lastDelivery: deliverySchema.nullable(),
});
const stateSchema = z.strictObject({
  version: z.literal(1),
  channels: z.strictObject({ feishu: channelStateSchema, dingtalk: channelStateSchema, wecom: channelStateSchema }),
});
export type NotifyState = z.infer<typeof stateSchema>;

export const notifySettingsPath = (config: SettingsConfig) => lexorderSettingsPath(config, "notify-settings.json");
export const notifyStatePath = (config: SettingsConfig) => lexorderSettingsPath(config, "notify-delivery-state.json");
const notifySettingsEntry = "lexorder.notify.settings.v1";
const settingsUnreadable = () => new ApiError(500, "lexorder_notify_settings",
  "群机器人设置无法读取或迁移，请检查服务器保管库与原有加密密钥；原设置不会被重置。");

function emptyChannel(): NotifyChannel {
  return {
    enabled: false, topics: { deadlines: true, hearings: true, matterUpdates: true },
    includeMatterName: false, webhookUrl: "", signingSecret: "",
  };
}

function emptySettings(): NotifySettings {
  return {
    version: 1, revision: 0,
    channels: { feishu: emptyChannel(), dingtalk: emptyChannel(), wecom: emptyChannel() },
  };
}

/** Caller holds notifySettingsPath's lock. Never acquire that same lock recursively. */
export async function readNotifySettingsLocked(config: SettingsConfig): Promise<NotifySettings> {
  try {
    const vault = new OAuthVault(oauthVaultPath(config));
    await vault.ready();
    const stored = await vault.getEntry(notifySettingsEntry, settingsSchema);
    const legacy = await readJson(notifySettingsPath(config));
    if (legacy === undefined) return stored ?? emptySettings();

    const parsed = settingsSchema.parse(legacy);
    // A crash after encryption can leave both copies. Only retire the plaintext when
    // the authenticated, schema-checked vault entry is exactly the same configuration.
    // A different copy may be a restored backup or a write by an older app: preserve it.
    if (stored && !isDeepStrictEqual(stored, parsed)) throw settingsUnreadable();
    if (!stored) await vault.setEntry(notifySettingsEntry, settingsSchema, parsed);
    const verified = await vault.getEntry(notifySettingsEntry, settingsSchema);
    if (!verified || !isDeepStrictEqual(verified, parsed)) throw settingsUnreadable();
    await unlink(notifySettingsPath(config)).catch((error: unknown) => {
      if (!isMissingFile(error)) throw error;
    });
    return verified;
  } catch {
    // Do not leak a webhook, secret or raw schema input in an error response.
    throw settingsUnreadable();
  }
}

/** Settings and migration share one lock; credentials live in the existing encrypted vault. */
export function readNotifySettings(config: SettingsConfig): Promise<NotifySettings> {
  return withFileWriteLock(notifySettingsPath(config), () => readNotifySettingsLocked(config));
}

export async function readNotifyState(config: SettingsConfig): Promise<NotifyState> {
  const saved = await readJson(notifyStatePath(config)).catch(() => {
    throw new ApiError(500, "lexorder_notify_state", "推送记录无法读取，请检查服务器设置文件。");
  });
  const empty = () => ({ dailyDay: null, dailyCutoffAt: null, attemptId: null, lastDelivery: null });
  if (saved === undefined) return { version: 1, channels: { feishu: empty(), dingtalk: empty(), wecom: empty() } };
  const parsed = stateSchema.safeParse(saved);
  if (!parsed.success) throw new ApiError(500, "lexorder_notify_state", "推送记录无法读取，请检查服务器设置文件。");
  return parsed.data;
}

export function writeNotifyState(config: SettingsConfig, state: NotifyState) {
  return writeJson(notifyStatePath(config), state);
}

/** Return the actual destination hostname, never a token-bearing path, query or secret suffix. */
function webhookHost(webhookUrl: string): string | null {
  if (!webhookUrl) return null;
  try { return new URL(webhookUrl).host; } catch { return null; }
}

export async function getNotifySettings(config: SettingsConfig): Promise<NotifySettingsView> {
  const [settings, state] = await Promise.all([readNotifySettings(config), readNotifyState(config)]);
  return settingsView(settings, state);
}

function settingsView(settings: NotifySettings, state: NotifyState): NotifySettingsView {
  return {
    revision: settings.revision, timeZone: watchTimeZone(), dailyTime: "09:00", upcomingDays,
    channels: notifyPlatforms.map(platform => {
      const channel = settings.channels[platform];
      const delivery: NotifyDeliveryView | null = state.channels[platform].lastDelivery;
      return {
        platform, enabled: channel.enabled, topics: channel.topics, includeMatterName: channel.includeMatterName,
        webhookConfigured: Boolean(channel.webhookUrl), webhookHost: webhookHost(channel.webhookUrl),
        signingSecretConfigured: platform !== "wecom" && Boolean(channel.signingSecret), lastDelivery: delivery,
      };
    }),
  };
}

function validateChannel(platform: NotifyPlatform, channel: NotifyChannel) {
  if (channel.webhookUrl) {
    let url: URL;
    try { url = new URL(channel.webhookUrl); }
    catch { throw new ApiError(400, "lexorder_notify_webhook", "请填写完整的 HTTPS 群机器人 Webhook 地址。"); }
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.hash) {
      throw new ApiError(400, "lexorder_notify_webhook", "Webhook 需使用 HTTPS，且不能包含登录信息或片段标记。");
    }
  }
  if (platform === "wecom" && channel.signingSecret) {
    throw new ApiError(400, "lexorder_notify_wecom_secret", "企业微信群机器人使用地址中的 key，不支持单独的加签密钥。");
  }
  if (channel.enabled && !channel.webhookUrl) {
    throw new ApiError(400, "lexorder_notify_webhook", "启用自动推送前，请填写 Webhook 地址。");
  }
}

export async function patchNotifySettings(config: SettingsConfig, input: NotifySettingsPatch): Promise<NotifySettingsView> {
  const parsed = NotifySettingsPatchSchema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_notify_input", "群机器人设置格式不正确，请核对后重试。");
  const { expectedRevision, channel: { platform, ...patch } } = parsed.data;
  return withFileWriteLock(notifySettingsPath(config), async () => {
    const settings = await readNotifySettingsLocked(config);
    if (expectedRevision !== settings.revision) {
      throw new ApiError(409, "lexorder_notify_revision", "设置已被更新，请重新加载后重试。");
    }
    const next = { ...settings.channels[platform], ...patch };
    // Removing the endpoint also disables the channel, so the clear action is one ordinary save.
    if (patch.webhookUrl === "") next.enabled = false;
    validateChannel(platform, next);
    settings.channels[platform] = next;
    settings.revision += 1;
    try {
      const vault = new OAuthVault(oauthVaultPath(config));
      await vault.ready();
      await vault.setEntry(notifySettingsEntry, settingsSchema, settings);
    } catch {
      throw new ApiError(500, "lexorder_notify_settings", "群机器人设置未能保存到保管库，请检查原有加密密钥和服务器配置目录。");
    }
    return settingsView(settings, await readNotifyState(config));
  });
}
