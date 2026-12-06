import type { NotifyPlatform } from "@legalwork/types/lexorder-notify";
import type { AppSettingsPatch, AppSettingsView } from "@legalwork/types/lexorder-im-apps";
import { ApiError } from "../../../errors.js";
import { withFileWriteLock } from "../../../file-write-lock.js";
import { OAuthVault, oauthVaultPath } from "../../../file-storage/oauth/vault.js";
import type { ServerConfig } from "../../../types.js";
import { lexorderSettingsPath } from "../../settings-path.js";
import type { AppCredentials } from "./contracts.js";
import { dingtalkAppCapabilities } from "./dingtalk-app.js";
import { feishuAppCapabilities } from "./feishu-app.js";
import { wecomAppCapabilities } from "./wecom-app.js";
import { appSettingsPatchSchema, appSettingsSchema, type StoredAppChannel, type StoredAppSettings } from "./schema.js";
import { appTokenCache } from "./transport.js";

type SettingsConfig = Pick<ServerConfig, "configPath">;
const entryId = "lexorder:notify:apps:v1";
export const appPlatforms: readonly NotifyPlatform[] = ["feishu", "dingtalk", "wecom"];
export const appCapabilities = { feishu: feishuAppCapabilities, dingtalk: dingtalkAppCapabilities, wecom: wecomAppCapabilities };
export const appSettingsLock = (config: SettingsConfig) => lexorderSettingsPath(config, "im-apps-settings.lock");

function emptyChannel(): StoredAppChannel {
  return { enabled: false, appId: "", corpId: "", agentId: "", appSecret: "",
    content: { deadlines: true, hearings: true, todos: false, events: true },
    calendarId: "", operatorId: "", assigneeIds: [], groupId: "", detailUrl: "" };
}
/** Same vault file and encryption key as P7A; namespaced entry leaves OAuth grants intact. */
export async function readAppSettings(config: SettingsConfig): Promise<StoredAppSettings> {
  try {
    return await new OAuthVault(oauthVaultPath(config)).getEntry(entryId, appSettingsSchema) ?? {
      version: 1, revision: 0, channels: { feishu: emptyChannel(), dingtalk: emptyChannel(), wecom: emptyChannel() },
    };
  } catch {
    throw new ApiError(503, "lexorder_im_vault", "自建应用保管库无法读取，请恢复原保管库及配套密钥；未覆盖已有凭证。");
  }
}
export function appCredentials(platform: NotifyPlatform, channel: StoredAppChannel): AppCredentials | undefined {
  if (!channel.appSecret) return undefined;
  if (platform === "wecom") return channel.corpId && /^\d+$/.test(channel.agentId)
    ? { platform, corpId: channel.corpId, agentId: channel.agentId, appSecret: channel.appSecret } : undefined;
  return channel.appId ? { platform, appId: channel.appId, appSecret: channel.appSecret } : undefined;
}
function settingsView(settings: StoredAppSettings): AppSettingsView {
  return {
    revision: settings.revision,
    vaultNotice: "凭证使用现有加密保管库。桌面版沿用系统密钥链或既有文件密钥；独立服务器沿用其原有密钥配置。令牌只在服务端内存缓存。",
    channels: appPlatforms.map(platform => {
      const { appSecret, ...channel } = settings.channels[platform];
      return { platform, ...channel, secretConfigured: Boolean(appSecret),
        configured: Boolean(appCredentials(platform, settings.channels[platform])), capabilities: appCapabilities[platform] };
    }),
  };
}
export async function getAppSettings(config: SettingsConfig): Promise<AppSettingsView> { return settingsView(await readAppSettings(config)); }
export async function patchAppSettings(config: SettingsConfig, input: AppSettingsPatch): Promise<AppSettingsView> {
  const parsed = appSettingsPatchSchema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_im_input", "自建应用配置格式不正确，请检查编号、详情页和同步内容。");
  const { expectedRevision, channel: { platform, ...patch } } = parsed.data;
  return withFileWriteLock(appSettingsLock(config), async () => {
    const settings = await readAppSettings(config);
    if (settings.revision !== expectedRevision) throw new ApiError(409, "lexorder_im_revision", "应用设置已更新，请重新加载后保存。");
    const current = settings.channels[platform];
    const next = { ...current, ...patch };
    if (patch.appSecret === "") next.enabled = false;
    if (platform === "wecom" && next.agentId && (!/^\d+$/.test(next.agentId) || !Number.isSafeInteger(Number(next.agentId)) || Number(next.agentId) <= 0)) {
      throw new ApiError(400, "lexorder_im_input", "企业微信 AgentId 须为正整数。");
    }
    if (next.enabled && !appCredentials(platform, next)) throw new ApiError(400, "lexorder_im_configuration", "启用同步前请填写完整的应用编号和密钥。");
    const oldCredentials = appCredentials(platform, current);
    settings.channels[platform] = next;
    settings.revision += 1;
    try { await new OAuthVault(oauthVaultPath(config)).setEntry(entryId, appSettingsSchema, settings); }
    catch { throw new ApiError(503, "lexorder_im_vault", "自建应用凭证未能保存，请检查原保管库及密钥。"); }
    if (oldCredentials) appTokenCache.invalidate(oldCredentials);
    return settingsView(settings);
  });
}

export async function requireAppChannel(config: SettingsConfig, platform: NotifyPlatform, expectedRevision: number) {
  const settings = await readAppSettings(config);
  if (settings.revision !== expectedRevision) throw new ApiError(409, "lexorder_im_revision", "设置已更新，本次操作未开始，请重新加载。");
  const channel = settings.channels[platform];
  const credentials = appCredentials(platform, channel);
  if (!credentials) throw new ApiError(400, "lexorder_im_configuration", "请先保存完整的自建应用凭证。");
  return { channel, credentials };
}
