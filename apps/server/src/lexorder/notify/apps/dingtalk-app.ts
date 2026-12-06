import type {
  AppCapabilities, AppConnector, AppEventInput, AppTodoInput, DingtalkAppCredentials,
} from "./contracts.js";
import {
  AppApiError, AppTokenCache, appTokenCache, numberValue, requestAppJson,
  requiredString, stringValue,
} from "./transport.js";

const origin = "https://api.dingtalk.com";
const todoDocumentation = "https://open.dingtalk.com/document/orgapp/add-dingtalk-to-do-task";
const eventDocumentation = "https://open.dingtalk.com/document/orgapp/create-event";
const messagesDocumentation = "https://open.dingtalk.com/document/orgapp/receive-message";

export const dingtalkAppCapabilities: AppCapabilities = {
  sendTodo: {
    supported: true,
    detail: "创建工作待办，需创建者及执行者的 unionId 和实际手机、电脑详情页链接；个人待办需另外的用户授权。",
    documentationUrl: todoDocumentation,
  },
  syncEvent: {
    supported: true,
    detail: "在组织者的主日历 primary 中创建或更新日程；组织者及参与者使用 unionId。",
    documentationUrl: eventDocumentation,
  },
  readGroupMessages: {
    supported: false,
    detail: "当前企业内部应用凭证模式不提供指定群历史消息拉取。机器人接收 @ 或单聊的回调不能替代历史读取。",
    documentationUrl: messagesDocumentation,
  },
};

function inputText(value: string | undefined, label: string, maximum: number, unit: "bytes" | "characters" = "bytes"): string {
  if (!value?.trim()) throw new AppApiError("configuration", `请填写${label}。`);
  if ((unit === "bytes" ? Buffer.byteLength(value, "utf8") : value.length) > maximum) {
    throw new AppApiError("configuration", `${label}超过钉钉接口可接受的长度。`);
  }
  return value;
}

function instant(value: string, label: string): number {
  // An explicit offset prevents the server machine's timezone from changing a deadline.
  const parsed = Date.parse(value);
  if (!/T.*(?:Z|[+-]\d{2}:\d{2})$/iu.test(value) || !Number.isFinite(parsed)) {
    throw new AppApiError("configuration", `${label}需为带时区的完整日期时间。`);
  }
  return parsed;
}

function memberIds(values: string[], label: string, maximum: number): string[] {
  if (!values.length || values.length > maximum || values.some((value) => !value.trim())) {
    throw new AppApiError("configuration", `${label}需填写 1 至 ${maximum} 个有效 unionId。`);
  }
  return [...new Set(values.map((value) => value.trim()))];
}

/** Work tasks do not show description reliably; show the same text in bounded card fields. */
function descriptionFields(description: string): { fieldKey: string; fieldValue: string }[] {
  const chunks: string[] = [];
  let chunk = "";
  let size = 0;
  for (const character of description) {
    const bytes = Buffer.byteLength(character, "utf8");
    if (size + bytes > 1024) { chunks.push(chunk); chunk = ""; size = 0; }
    chunk += character;
    size += bytes;
  }
  if (chunk) chunks.push(chunk);
  return chunks.map((fieldValue, index) => ({ fieldKey: `事项说明 ${index + 1}`, fieldValue }));
}

function todoBody(input: AppTodoInput) {
  const creatorId = inputText(input.creatorId?.trim(), "待办创建者 unionId", 1024);
  const title = inputText(input.title, "待办标题", 1024, "characters");
  const sourceId = inputText(input.requestId, "待办来源编号", 1024);
  const executorIds = memberIds(input.assigneeIds, "待办执行者", 100);
  if (!input.detailUrl) {
    throw new AppApiError("configuration", "钉钉工作待办需真实的手机和电脑详情页链接，请先填写待办详情链接。");
  }
  const detailUrl = {
    appUrl: inputText(input.detailUrl.appUrl, "手机详情页链接", 1024),
    pcUrl: inputText(input.detailUrl.pcUrl, "电脑详情页链接", 1024),
  };
  if (input.description && input.description.length > 4096) {
    throw new AppApiError("configuration", "钉钉待办说明超过 4096 个字符，请缩短后发送。");
  }
  return {
    creatorId,
    body: {
      sourceId, subject: title, creatorId, executorIds, detailUrl,
      isOnlyShowExecutor: true,
      ...(input.description ? { description: input.description, contentFieldList: descriptionFields(input.description) } : {}),
      ...(input.dueAt ? { dueTime: instant(input.dueAt, "待办截止时间") } : {}),
    },
  };
}

function eventBody(input: AppEventInput) {
  const organizerId = inputText(input.organizerId?.trim(), "日程组织者 unionId", 1024);
  const title = inputText(input.title, "日程标题", 2048, "characters");
  const requestId = inputText(input.requestId, "日程请求编号", 1024);
  if (/[\r\n]/u.test(requestId)) throw new AppApiError("configuration", "日程请求编号不能包含换行。");
  const calendarId = input.calendarId?.trim() || "primary";
  if (calendarId !== "primary") {
    throw new AppApiError("configuration", "钉钉企业应用日程接口使用主日历，请将日历编号填写为 primary。");
  }
  const start = instant(input.startAt, "日程开始时间");
  const end = instant(input.endAt, "日程结束时间");
  if (end <= start) throw new AppApiError("configuration", "日程结束时间必须晚于开始时间。");
  try { new Intl.DateTimeFormat("zh-CN", { timeZone: input.timeZone }).format(start); }
  catch { throw new AppApiError("configuration", "请填写有效的日程时区，例如 Asia/Shanghai。"); }
  if (!input.timeZone.trim()) throw new AppApiError("configuration", "请填写日程时区。");
  if (input.description && input.description.length > 5000) {
    throw new AppApiError("configuration", "钉钉日程说明超过 5000 个字符，请缩短后同步。");
  }
  const attendees = input.attendeeIds?.length ? memberIds(input.attendeeIds, "日程参与者", 500) : [];
  if (input.externalId !== undefined && !input.externalId.trim()) {
    throw new AppApiError("configuration", "需要更新的钉钉日程编号不能为空。");
  }
  return {
    organizerId, calendarId, requestId,
    body: {
      summary: title,
      description: input.description ?? "",
      start: { dateTime: new Date(start).toISOString(), timeZone: input.timeZone },
      end: { dateTime: new Date(end).toISOString(), timeZone: input.timeZone },
      isAllDay: false,
      location: { displayName: input.location ?? "" },
      // Do not clear existing external participants when the caller supplied no participant list.
      ...(attendees.length ? { attendees: attendees.map((id) => ({ id, isOptional: false })) } : {}),
      ...(input.externalId ? { id: input.externalId } : {}),
    },
  };
}

/**
 * Enterprise-internal application accessToken, never a webhook token or personal OAuth grant.
 * Token: /document/orgapp/obtain-the-access_token-of-an-internal-app
 * Updates: /document/orgapp/modify-event (HTTP PUT, body.id is required).
 */
export function createDingtalkAppConnector(
  credentials: DingtalkAppCredentials,
  cache: AppTokenCache = appTokenCache,
): AppConnector {
  function platformSuccess(reply: Record<string, unknown>): Record<string, unknown> {
    const code = stringValue(reply.code);
    const numericCode = numberValue(reply.code);
    if ((code && code !== "0") || (numericCode !== undefined && numericCode !== 0)) {
      if (code && /token/iu.test(code)) {
        cache.invalidate(credentials);
        throw new AppApiError("token", "钉钉应用令牌无效，请重新测试连接后再操作。");
      }
      throw new AppApiError("platform", "钉钉拒绝了请求，请核对应用权限、发布状态和成员可见范围。");
    }
    return reply;
  }

  async function accessToken(signal?: AbortSignal): Promise<string> {
    if (!credentials.appId.trim() || !credentials.appSecret.trim()) {
      throw new AppApiError("configuration", "请填写钉钉应用 Client ID（AppKey）和 Client Secret（AppSecret）。");
    }
    return cache.get(credentials, async () => {
      const reply = platformSuccess(await requestAppJson(`${origin}/v1.0/oauth2/accessToken`, {
        method: "POST", tokenRequest: true, signal,
        body: { appKey: credentials.appId, appSecret: credentials.appSecret },
      }));
      const token = stringValue(reply.accessToken);
      const expiresIn = numberValue(reply.expireIn);
      if (!token || expiresIn === undefined || expiresIn <= 0) {
        throw new AppApiError("invalid_response", "钉钉未返回有效的应用令牌或有效期，请核对应用凭证。");
      }
      return { token, expiresIn };
    });
  }

  async function write(
    path: string, method: "POST" | "PUT", body: unknown, signal?: AbortSignal, requestId?: string,
  ): Promise<Record<string, unknown>> {
    try {
      const token = await accessToken(signal);
      return platformSuccess(await requestAppJson(`${origin}${path}`, {
        method, body, signal,
        headers: {
          "x-acs-dingtalk-access-token": token,
          ...(requestId ? { "x-client-token": requestId } : {}),
        },
      }));
    } catch (error) {
      if (error instanceof AppApiError && error.code === "token") cache.invalidate(credentials);
      // A timeout may happen after a successful write. Let the caller preserve that uncertainty.
      throw error;
    }
  }

  return {
    platform: "dingtalk",
    capabilities: dingtalkAppCapabilities,
    async testConnection(signal) {
      cache.invalidate(credentials);
      await accessToken(signal);
      return {
        connected: true, checkedAt: new Date().toISOString(),
        message: "钉钉应用凭证验证成功；待办、日程的接口权限与成员范围会在实际操作时由钉钉校验。",
      };
    },
    async sendTodo(input, signal) {
      const { creatorId, body } = todoBody(input);
      const reply = await write(`/v1.0/todo/users/${encodeURIComponent(creatorId)}/tasks?operatorId=${encodeURIComponent(creatorId)}`, "POST", body, signal);
      return { status: "ok", value: { id: requiredString(reply.id) }, message: "已创建钉钉工作待办。" };
    },
    async syncEvent(input, signal) {
      const { organizerId, calendarId, requestId, body } = eventBody(input);
      const base = `/v1.0/calendar/users/${encodeURIComponent(organizerId)}/calendars/${encodeURIComponent(calendarId)}/events`;
      const reply = await write(input.externalId ? `${base}/${encodeURIComponent(input.externalId)}` : base,
        input.externalId ? "PUT" : "POST", body, signal, requestId);
      return {
        status: "ok", value: { id: requiredString(reply.id), action: input.externalId ? "updated" : "created" },
        message: input.externalId ? "已更新钉钉日程。" : "已创建钉钉日程。",
      };
    },
    async readGroupMessages() {
      return {
        status: "unsupported", message: dingtalkAppCapabilities.readGroupMessages.detail,
        documentationUrl: messagesDocumentation,
      };
    },
  };
}
