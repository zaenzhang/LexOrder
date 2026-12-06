import type {
  NotifyDeliveryView,
  NotifyPlatform,
  NotifySettingsPatch,
  NotifySettingsView,
  NotifyTestInput,
} from "@legalwork/types/lexorder-notify";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";

export function notifySettingsKey(client: LegalworkServerClient) {
  return ["lexorder-notify-settings", client.baseUrl, client.credentialScope];
}

export function getNotifySettings(client: LegalworkServerClient, signal?: AbortSignal) {
  return client.lexorder<NotifySettingsView>("/notify/settings", { signal });
}

export function putNotifySettings(
  client: LegalworkServerClient, body: NotifySettingsPatch, signal?: AbortSignal,
) {
  return client.lexorder<NotifySettingsView>("/notify/settings", { method: "PUT", body, signal });
}

export function sendNotifyTest(
  client: LegalworkServerClient, platform: NotifyPlatform, expectedRevision: number, signal?: AbortSignal,
) {
  const body: NotifyTestInput = { platform, expectedRevision };
  return client.lexorder<NotifyDeliveryView>("/notify/test", { method: "POST", body, signal });
}

export function isNotifySettingsConflict(error: unknown): boolean {
  return error instanceof LegalworkServerError && error.status === 409 && error.code === "lexorder_notify_revision";
}

/** Do not display an arbitrary transport error: it can include a credential-bearing URL. */
export function notifyRequestError(error: unknown): string {
  if (error instanceof LegalworkServerError) {
    if (isNotifySettingsConflict(error)) return "设置已被更新，本次保存未提交。请核对最新设置后重新保存。";
    if (error.status === 400) return "配置格式不正确。请检查 HTTPS Webhook 地址、签名密钥和推送选项。";
    if (error.status === 401 || error.status === 403) return "当前连接无法管理群机器人设置，请使用有权限的服务器连接。";
    if (error.status === 404) return "当前服务器尚未接入群机器人功能，请更新服务器后重试。";
    if (error.status === 429) return "操作过于频繁，请稍后重试。";
  }
  return "操作未完成，请检查服务器连接后重试。";
}

export function notifyTestRequestError(error: unknown): string {
  if (isNotifySettingsConflict(error)) return "设置在测试前发生变化，本次测试未发送。请核对最新设置后重新测试。";
  if (error instanceof LegalworkServerError && error.status < 500) return notifyRequestError(error);
  return "未能取得测试结果，消息可能已经送达。请先到目标群核对，并重新加载推送记录，再决定是否重试。";
}
