import type {
  AppCapabilities, AppConnector, AppEventInput, AppGroupMessagesInput,
  AppRemoteMessage, FeishuAppCredentials,
} from "./contracts.js";
import {
  AppApiError, AppTokenCache, appTokenCache, numberValue, objectValue,
  requestAppJson, requiredString, stringValue,
} from "./transport.js";

const taskDocumentation = "https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/task-v2/task/create";
const calendarDocumentation = "https://open.feishu.cn/document/server-docs/calendar-v4/calendar-event/create";
const messagesDocumentation = "https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/message/list";

/** Calendar-v4 distinguishes event absence from calendar/bot absence and access denial. */
function missingCalendarEvent(response: Record<string, unknown>): AppApiError | undefined {
  // https://open.feishu.cn/document/server-docs/calendar-v4/calendar-event/list#error-code
  const code = numberValue(response.code);
  if (code === 193001) return new AppApiError("remote_missing", "飞书找不到原日程。");
  if (code === 193003) return new AppApiError("remote_missing", "飞书原日程已删除。");
  return undefined;
}

export const feishuAppCapabilities: AppCapabilities = {
  sendTodo: {
    supported: true,
    detail: "以应用身份创建任务；负责人使用本应用的 open_id，需 task:task:write 权限。",
    documentationUrl: taskDocumentation,
  },
  syncEvent: {
    supported: true,
    detail: "创建或更新应用有 writer/owner 权限的日历日程；需机器人能力及 calendar:calendar 权限，不创建参与人邀请。",
    documentationUrl: calendarDocumentation,
  },
  readGroupMessages: {
    supported: true,
    detail: "读取机器人所在指定群的消息；需 im:message:readonly 和 im:message.group_msg。话题回复与附件原件不在本次读取范围。",
    documentationUrl: messagesDocumentation,
  },
};

function instantMilliseconds(value: string): number {
  const parsed = Date.parse(value);
  if (!value.includes("T") || !/(?:Z|[+-]\d{2}:\d{2})$/iu.test(value) || !Number.isSafeInteger(parsed)) {
    throw new AppApiError("configuration", "请使用带时区的完整日期时间；仅日期请先按案件时区转换。");
  }
  return parsed;
}

function eventBody(input: AppEventInput): Record<string, unknown> {
  const start = instantMilliseconds(input.startAt);
  const end = instantMilliseconds(input.endAt);
  if (end <= start) throw new AppApiError("configuration", "日程结束时间须晚于开始时间。");
  try { new Intl.DateTimeFormat("zh-CN", { timeZone: input.timeZone }); }
  catch { throw new AppApiError("configuration", "请填写有效的日程时区。"); }
  return {
    summary: input.title,
    description: input.description ?? "",
    start_time: { timestamp: String(Math.floor(start / 1000)), timezone: input.timeZone },
    end_time: { timestamp: String(Math.floor(end / 1000)), timezone: input.timeZone },
    // Explicitly clear a previously synced location when it is removed locally.
    location: { name: input.location ?? "" },
    visibility: "private",
  };
}

function messageText(messageType: string, rawContent: string, deleted: boolean): string {
  if (deleted) return "[消息已撤回]";
  if (messageType === "text") {
    try {
      const parsed: unknown = JSON.parse(rawContent);
      const text = stringValue(objectValue(parsed).text);
      if (text !== undefined) return text;
    } catch { /* Preserve unrecognised content in rawContent instead of fabricating text. */ }
  }
  return `[${messageType} 消息；原始内容见来源文件]`;
}

function remoteMessage(value: unknown, groupId: string): AppRemoteMessage {
  const row = objectValue(value);
  const returnedGroup = stringValue(row.chat_id);
  if (returnedGroup !== undefined && returnedGroup !== groupId) {
    throw new AppApiError("invalid_response", "飞书返回的消息不属于当前查询会话，请重新读取。");
  }
  const body = row.body === undefined || row.body === null ? undefined : objectValue(row.body);
  const sender = row.sender === undefined || row.sender === null ? undefined : objectValue(row.sender);
  const deleted = row.deleted === true;
  // Withdrawn bodies are not exposed even if a provider supplies a residual body.
  const rawContent = deleted ? "" : stringValue(body?.content) ?? "";
  const messageType = requiredString(row.msg_type);
  const timestamp = stringValue(row.create_time);
  const milliseconds = timestamp && /^\d+$/u.test(timestamp) ? Number(timestamp) : NaN;
  const date = new Date(milliseconds);
  return {
    id: requiredString(row.message_id), groupId,
    sentAt: Number.isSafeInteger(milliseconds) && Number.isFinite(date.getTime()) ? date.toISOString() : null,
    senderId: stringValue(sender?.id) ?? null,
    messageType, text: messageText(messageType, rawContent, deleted), rawContent,
  };
}

function messageQuery(input: AppGroupMessagesInput): URL {
  if (!input.groupId.trim()) throw new AppApiError("configuration", "请填写需要读取的飞书群 ID。");
  const pageSize = input.pageSize ?? 50;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    throw new AppApiError("configuration", "飞书每次读取的消息条数须为 1 至 50。");
  }
  const start = input.startAt === undefined ? undefined : instantMilliseconds(input.startAt);
  const end = input.endAt === undefined ? undefined : instantMilliseconds(input.endAt);
  if (start !== undefined && end !== undefined && end <= start) {
    throw new AppApiError("configuration", "消息查询结束时间须晚于开始时间。");
  }
  const url = new URL("https://open.feishu.cn/open-apis/im/v1/messages");
  url.searchParams.set("container_id_type", "chat");
  url.searchParams.set("container_id", input.groupId);
  url.searchParams.set("sort_type", "ByCreateTimeAsc");
  url.searchParams.set("page_size", String(pageSize));
  if (start !== undefined) url.searchParams.set("start_time", String(Math.floor(start / 1000)));
  if (end !== undefined) url.searchParams.set("end_time", String(Math.floor(end / 1000)));
  if (input.pageToken) url.searchParams.set("page_token", input.pageToken);
  return url;
}

/** Official API contracts also checked against larksuite/node-sdk code-gen/projects/{task,calendar,im}.ts. */
export function createFeishuAppConnector(
  credentials: FeishuAppCredentials,
  cache: AppTokenCache = appTokenCache,
): AppConnector {
  function successful(response: Record<string, unknown>, write = false, eventUpdate = false): Record<string, unknown> {
    const missing = eventUpdate ? missingCalendarEvent(response) : undefined;
    if (missing) throw missing;
    const code = numberValue(response.code);
    if (code === undefined || !Number.isSafeInteger(code)) {
      throw new AppApiError("invalid_response", "飞书未返回有效的操作结果，请到平台核对。", write);
    }
    if ([99991661, 99991663, 99991664, 99991665, 99991668, 99991671].includes(code)) {
      cache.invalidate(credentials);
      throw new AppApiError("token", "飞书应用令牌已失效，请重新测试连接后再操作。");
    }
    if (code !== 0) {
      throw new AppApiError("platform", `飞书返回错误码 ${code}，请核对应用权限、资源编号和可见范围。`, write && code === 1470500);
    }
    return response;
  }

  async function accessToken(signal?: AbortSignal): Promise<string> {
    if (!credentials.appId.trim() || !credentials.appSecret) {
      throw new AppApiError("configuration", "请填写飞书自建应用的 App ID 和 App Secret。");
    }
    return cache.get(credentials, async () => {
      // Since 2026-10 the documented client-credentials endpoint returns access_token/expires_in.
      // https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/authentication-management/access-token/tenant_access_token
      const response = successful(await requestAppJson("https://accounts.feishu.cn/oauth/v3/token", {
        method: "POST", tokenRequest: true, signal,
        body: { grant_type: "client_credentials", client_id: credentials.appId, client_secret: credentials.appSecret },
      }));
      const expiresIn = numberValue(response.expires_in);
      if (expiresIn === undefined || expiresIn <= 0) {
        throw new AppApiError("invalid_response", "飞书未返回有效的令牌有效期。");
      }
      return { token: requiredString(response.access_token), expiresIn };
    });
  }

  async function request(url: URL, method: "GET" | "POST" | "PATCH", body: unknown, signal?: AbortSignal, eventUpdate = false) {
    const token = await accessToken(signal);
    try {
      return successful(await requestAppJson(url, {
        method, headers: { Authorization: `Bearer ${token}` },
        ...(body === undefined ? {} : { body }), signal,
        ...(eventUpdate ? { classifyFailure: missingCalendarEvent } : {}),
      }), method !== "GET", eventUpdate);
    } catch (error) {
      if (error instanceof AppApiError && error.code === "token") cache.invalidate(credentials);
      throw error;
    }
  }

  return {
    platform: "feishu",
    capabilities: feishuAppCapabilities,
    async testConnection(signal) {
      cache.invalidate(credentials);
      await accessToken(signal);
      return {
        connected: true, checkedAt: new Date().toISOString(),
        message: "已取得飞书应用访问凭证；待办、日历和群消息权限以实际操作结果为准。",
      };
    },
    async sendTodo(input, signal) {
      if (!input.title.trim() || !input.requestId || !input.assigneeIds.length || input.assigneeIds.some(id => !id.trim())) {
        throw new AppApiError("configuration", "请填写任务标题、稳定请求编号及负责人的飞书 open_id。");
      }
      const url = new URL("https://open.feishu.cn/open-apis/task/v2/tasks");
      url.searchParams.set("user_id_type", "open_id");
      const response = await request(url, "POST", {
        summary: input.title, description: input.description ?? "",
        members: input.assigneeIds.map(id => ({ id, type: "user", role: "assignee" })),
        client_token: input.requestId,
        ...(input.dueAt === undefined ? {} : {
          due: { timestamp: String(instantMilliseconds(input.dueAt)), is_all_day: false },
        }),
      }, signal);
      const task = objectValue(objectValue(response.data).task);
      const id = requiredString(task.guid);
      const taskUrl = stringValue(task.url);
      return {
        status: "ok", value: { id, ...(taskUrl ? { url: taskUrl } : {}) },
        message: "已在飞书创建任务。",
      };
    },
    async syncEvent(input, signal) {
      if (input.attendeeIds?.length) {
        return { status: "unsupported", documentationUrl: calendarDocumentation,
          message: "本接入同步到指定飞书日历，不创建参与人邀请；本次尚未写入日程，请移除参与人参数后重试。" };
      }
      if (!input.title.trim() || !input.calendarId?.trim() || !input.requestId) {
        throw new AppApiError("configuration", "请填写日程标题、飞书日历 ID 和稳定请求编号。");
      }
      const base = `https://open.feishu.cn/open-apis/calendar/v4/calendars/${encodeURIComponent(input.calendarId)}/events`;
      const url = new URL(input.externalId ? `${base}/${encodeURIComponent(input.externalId)}` : base);
      if (!input.externalId) url.searchParams.set("idempotency_key", input.requestId);
      const response = await request(url, input.externalId ? "PATCH" : "POST", eventBody(input), signal, Boolean(input.externalId));
      const event = objectValue(objectValue(response.data).event);
      return {
        status: "ok", value: { id: requiredString(event.event_id), action: input.externalId ? "updated" : "created" },
        message: input.externalId ? "已更新飞书日历日程。" : "已创建飞书日历日程。",
      };
    },
    async readGroupMessages(input, signal) {
      const response = await request(messageQuery(input), "GET", undefined, signal);
      const data = objectValue(response.data);
      if (typeof data.has_more !== "boolean") {
        throw new AppApiError("invalid_response", "飞书未返回有效的消息分页状态，请重新读取。");
      }
      const items = data.items === undefined && !data.has_more ? [] : data.items;
      if (!Array.isArray(items)) throw new AppApiError("invalid_response", "飞书未返回有效的群消息列表。");
      return {
        status: "ok",
        value: {
          messages: items.map(value => remoteMessage(value, input.groupId)),
          hasMore: data.has_more,
          nextPageToken: data.has_more ? requiredString(data.page_token) : null,
          notice: "仅包含当前页与当前应用可读取的群消息。话题回复、附件原件和撤回内容不在此读取范围；非文字消息保留类型与原始内容。继续分页须沿用原群、时间范围与每页条数。",
        },
        message: "已读取飞书群消息。",
      };
    },
  };
}
