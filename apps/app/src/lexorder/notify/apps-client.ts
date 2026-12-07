import type {
  AppConnectionResult, AppMatterSyncInput, AppMatterSyncResult, AppMessagesImportInput,
  AppMessagesImportResult, AppMessagesPreview, AppMessagesReadInput, AppOperationInput,
  AppSettingsPatch, AppSettingsView, AppSyncResolutionInput,
  AppMatterSyncPreview, AppItemSyncInput,
} from "@legalwork/types/lexorder-im-apps";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { t } from "@/i18n";

const notifyAppsZh = {
  "lexorder.im_apps.title": "企业自建应用",
  "lexorder.im_apps.matter_title": "企业自建应用",
  "lexorder.im_apps.matter_sync_title": "{platform}案件同步",
  "lexorder.im_apps.save": "保存设置",
  "lexorder.im_apps.test": "测试连接",
  "lexorder.im_apps.save_test": "保存并测试连接",
  "lexorder.im_apps.sync": "同步本案期限与开庭",
  "lexorder.im_apps.read": "读取群消息",
  "lexorder.im_apps.import": "将当前页存入案件材料",
  "lexorder.im_apps.next_page": "读取下一页",
  "lexorder.im_apps.refresh": "刷新应用设置",
  "lexorder.im_apps.working": "正在处理…",
  "lexorder.im_apps.imported": "本页已存入材料",
  "lexorder.im_apps.reload": "重新加载",
  "lexorder.im_apps.discard": "放弃本页修改",
  "lexorder.im_apps.read_title": "读取指定群消息",
  "lexorder.im_apps.revision_conflict": "应用设置已有变更，本次操作未开始。请刷新后核对设置。",
  "lexorder.im_apps.request_failed": "操作未完成，请检查服务器连接和平台配置后重试。",
  "lexorder.im_apps.write_uncertain": "未能取得操作结果。请先核对平台记录；再次同步会显示已记录的结果，结果待核对项可关联平台记录后继续。",
};

/** Global locale entries are supplied by INTEGRATION-P9BI; untranslated builds stay readable in Chinese. */
export function notifyAppsText(key: keyof typeof notifyAppsZh, params?: Record<string, string | number>): string {
  const localized = t(key, params);
  if (localized !== key) return localized;
  let fallback = notifyAppsZh[key];
  for (const [name, value] of Object.entries(params ?? {})) fallback = fallback.replace(`{${name}}`, String(value));
  return fallback;
}

export function notifyAppsSettingsKey(client: LegalworkServerClient) {
  return ["lexorder-notify-apps-settings", client.baseUrl, client.credentialScope];
}

/** The existing lexorder wrapper forwards options to requestJson, preserving host credentials. */
function appRequest<T>(client: LegalworkServerClient, path: string, options: {
  method?: "GET" | "POST" | "PUT"; body?: unknown; signal?: AbortSignal; timeoutMs?: number;
}) {
  return client.lexorder<T>(path, options);
}

export function getNotifyAppsSettings(client: LegalworkServerClient, signal?: AbortSignal) {
  return appRequest<AppSettingsView>(client, "/notify/apps/settings", { signal, timeoutMs: 30_000 });
}

export function putNotifyAppsSettings(client: LegalworkServerClient, body: AppSettingsPatch, signal?: AbortSignal) {
  return appRequest<AppSettingsView>(client, "/notify/apps/settings", { method: "PUT", body, signal, timeoutMs: 30_000 });
}

export function testNotifyApp(client: LegalworkServerClient, body: AppOperationInput, signal?: AbortSignal) {
  return appRequest<AppConnectionResult>(client, "/notify/apps/test", { method: "POST", body, signal, timeoutMs: 45_000 });
}

export function syncNotifyAppMatter(
  client: LegalworkServerClient, workspaceId: string, body: AppMatterSyncInput, signal?: AbortSignal,
) {
  return appRequest<AppMatterSyncResult>(client, `/workspaces/${encodeURIComponent(workspaceId)}/notify/apps/sync`, {
    method: "POST", body, signal, timeoutMs: 300_000,
  });
}

export function previewNotifyAppMatterSync(client: LegalworkServerClient, workspaceId: string, body: AppOperationInput, signal?: AbortSignal) {
  return appRequest<AppMatterSyncPreview>(client, `/workspaces/${encodeURIComponent(workspaceId)}/notify/apps/preview`, {
    method: "POST", body, signal, timeoutMs: 30_000,
  });
}

export function syncNotifyAppItem(client: LegalworkServerClient, workspaceId: string, body: AppItemSyncInput, signal?: AbortSignal) {
  return appRequest<AppMatterSyncResult>(client, `/workspaces/${encodeURIComponent(workspaceId)}/notify/apps/sync-item`, {
    method: "POST", body, signal, timeoutMs: 300_000,
  });
}

export function previewNotifyAppMessages(
  client: LegalworkServerClient, workspaceId: string, body: AppMessagesReadInput, signal?: AbortSignal,
) {
  return appRequest<AppMessagesPreview>(client, `/workspaces/${encodeURIComponent(workspaceId)}/notify/apps/messages/preview`, {
    method: "POST", body, signal, timeoutMs: 45_000,
  });
}

export function importNotifyAppMessages(
  client: LegalworkServerClient, workspaceId: string, body: AppMessagesImportInput, signal?: AbortSignal,
) {
  return appRequest<AppMessagesImportResult>(client, `/workspaces/${encodeURIComponent(workspaceId)}/notify/apps/messages/import`, {
    method: "POST", body, signal, timeoutMs: 45_000,
  });
}

export function resolveNotifyAppSync(
  client: LegalworkServerClient, workspaceId: string, body: AppSyncResolutionInput, signal?: AbortSignal,
) {
  return appRequest<{ message: string }>(client, `/workspaces/${encodeURIComponent(workspaceId)}/notify/apps/resolve`, {
    method: "POST", body, signal, timeoutMs: 30_000,
  });
}

export function isNotifyAppsSettingsConflict(error: unknown): boolean {
  return error instanceof LegalworkServerError && error.status === 409 && error.code === "lexorder_im_revision";
}

/** Never echo arbitrary transport errors or platform response bodies into the settings screen. */
export function notifyAppsRequestError(error: unknown, writing = false): string {
  if (error instanceof LegalworkServerError) {
    if (isNotifyAppsSettingsConflict(error)) return notifyAppsText("lexorder.im_apps.revision_conflict");
    if (error.code === "lexorder_im_item_changed" || error.code === "lexorder_im_target_changed") return "所选事项或同步目标已更改。请重新预览并确认，本次未向平台写入。";
    if (error.code === "lexorder_im_vault") return "无法读取或保存应用保管库，请检查原保管库及配套密钥；已有凭证未被覆盖。";
    if (error.code === "lexorder_im_token") return "平台应用令牌无效，请在设置中重新测试连接。";
    if (error.code === "lexorder_im_platform") return "平台拒绝了操作，请检查应用权限、发布状态和资源可见范围。";
    if (error.status === 400) return "填写内容不完整或格式不正确，请检查应用编号、负责人、日历和查询时间。";
    if (error.status === 401 || error.status === 403) return "当前连接无法管理自建应用，请使用服务器所有者连接。";
    if (error.status === 404) return "当前服务器尚未接入此功能，或目标案件已不存在，请刷新连接。";
    if (error.status === 409 || error.status === 410) return "记录状态或预览已变化，请重新加载；群消息需重新读取后存入材料。";
    if (error.status === 429) return "操作过于频繁，请稍后重试。";
  }
  return writing
    ? notifyAppsText("lexorder.im_apps.write_uncertain")
    : notifyAppsText("lexorder.im_apps.request_failed");
}
