import type {
  AppCapabilities, AppConnector, AppEventInput, WecomAppCredentials,
} from "./contracts.js";
import {
  AppApiError, AppTokenCache, appTokenCache, numberValue, objectValue, requestAppJson,
  requiredString, stringValue,
} from "./transport.js";

const tokenUrl = "https://qyapi.weixin.qq.com/cgi-bin/gettoken";
const scheduleBaseUrl = "https://qyapi.weixin.qq.com/cgi-bin/oa/schedule/";

export const wecomAppCapabilities: AppCapabilities = {
  sendTodo: {
    supported: false,
    detail: "本接入使用 CorpID 和自建应用 Secret，不支持创建企业微信原生待办。官方 CLI 待办使用成员授权，不能以应用消息代替待办。",
    documentationUrl: "https://github.com/WecomTeam/wecom-cli/blob/main/skills/wecomcli-todo/references/todo-create.md",
  },
  syncEvent: {
    supported: true,
    detail: "创建或更新本应用的日程，需指定日历或管理员。管理端需授权“可调用接口的应用”，涉及的成员需在应用可见范围内。",
    documentationUrl: "https://developer.work.weixin.qq.com/document/path/93648",
  },
  readGroupMessages: {
    supported: false,
    detail: "普通自建应用凭证不能读取指定群的历史消息。会话内容存档需另行开通、专用 Secret 和官方 SDK，本接入未包含该能力。",
    documentationUrl: "https://developer.work.weixin.qq.com/document/path/91774",
  },
};

function validateCredentials(credentials: WecomAppCredentials): number {
  const agentId = Number(credentials.agentId);
  if (!credentials.corpId.trim() || !credentials.appSecret.trim()
    || !/^[1-9]\d*$/.test(credentials.agentId) || !Number.isSafeInteger(agentId)) {
    throw new AppApiError("configuration", "请填写企业 CorpID、自建应用 Secret 和有效的数字 AgentId。");
  }
  return agentId;
}

function textWithin(value: string | undefined, label: string, maximum: number): string {
  const text = value ?? "";
  if (Array.from(text).length > maximum) {
    throw new AppApiError("configuration", `企业微信${label}最多支持 ${maximum} 个字符，请缩短后再同步。`);
  }
  return text;
}

function eventTimes(input: AppEventInput): { start: number; end: number } {
  const hasOffset = (value: string) => value.includes("T") && /(?:Z|[+-]\d{2}:\d{2})$/iu.test(value);
  const start = Math.floor(Date.parse(input.startAt) / 1000);
  const end = Math.floor(Date.parse(input.endAt) / 1000);
  if (!hasOffset(input.startAt) || !hasOffset(input.endAt)
    || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start) {
    throw new AppApiError("configuration", "日程需包含带时区的开始、结束时间，且结束时间必须晚于开始时间。");
  }
  return { start, end };
}

/**
 * App credentials, not the user-authorized CLI/MCP credentials. Token reference:
 * https://developer.work.weixin.qq.com/document/path/91039
 * Calendar references:
 * https://developer.work.weixin.qq.com/document/path/93648 (create)
 * https://developer.work.weixin.qq.com/document/path/97720 (update)
 * https://developer.work.weixin.qq.com/document/path/97724 (details)
 * Updates replace the schedule, so preserve the platform's reminder/admin fields
 * after reading it. Calendar membership cannot be changed by an update.
 */
export function createWecomAppConnector(
  credentials: WecomAppCredentials, cache: AppTokenCache = appTokenCache,
): AppConnector {
  function requireSuccess(response: Record<string, unknown>, writing: boolean): void {
    const code = numberValue(response.errcode);
    if (code === undefined || !Number.isSafeInteger(code)) {
      throw new AppApiError("invalid_response", "企业微信未返回有效的操作结果，请到企业微信核对。", writing);
    }
    if (code === 0) return;
    if (code === 40001 || code === 40014 || code === 42001) {
      cache.invalidate(credentials);
      throw new AppApiError("token", `企业微信凭证或令牌无效（错误码 ${code}），请重新测试连接。`);
    }
    if (code === 60020) {
      throw new AppApiError("platform", "企业微信拒绝了服务端的出口 IP，请在应用的企业可信 IP 设置中配置实际出口 IP。");
    }
    throw new AppApiError("platform", `企业微信拒绝了操作（错误码 ${code}），请核对应用权限、成员可见范围和日历所属应用。`);
  }

  async function getToken(signal?: AbortSignal): Promise<string> {
    validateCredentials(credentials);
    if (signal?.aborted) throw new AppApiError("cancelled", "连接操作已取消。");
    return cache.get(credentials, async () => {
      const url = new URL(tokenUrl);
      url.searchParams.set("corpid", credentials.corpId);
      url.searchParams.set("corpsecret", credentials.appSecret);
      const response = await requestAppJson(url, { signal, tokenRequest: true });
      requireSuccess(response, false);
      const token = stringValue(response.access_token);
      const expiresIn = numberValue(response.expires_in);
      if (!token || expiresIn === undefined || expiresIn <= 0) {
        throw new AppApiError("invalid_response", "企业微信未返回有效的应用令牌或有效期。");
      }
      return { token, expiresIn };
    });
  }

  async function readSchedule(scheduleId: string, calendarId: string | undefined, signal?: AbortSignal) {
    try {
      const token = await getToken(signal);
      const url = new URL("get", scheduleBaseUrl);
      url.searchParams.set("access_token", token);
      // This POST reads details only. Any failure here precedes the write below.
      const response = await requestAppJson(url, { method: "POST", signal,
        body: { schedule_id_list: [scheduleId] } });
      requireSuccess(response, false);
      if (!Array.isArray(response.schedule_list) || response.schedule_list.length !== 1) {
        throw new AppApiError("invalid_response", "企业微信未返回唯一的日程详情，本次未更新。");
      }
      const row = objectValue(response.schedule_list[0]);
      if (row.schedule_id !== scheduleId) {
        throw new AppApiError("invalid_response", "企业微信返回的日程编号不匹配，本次未更新。");
      }
      if (numberValue(row.status) !== 1) {
        throw new AppApiError("platform", "企业微信日程已取消或无法确认状态，请在平台核对后关联正确记录。");
      }
      if (calendarId && row.cal_id !== calendarId) {
        throw new AppApiError("configuration", "企业微信日程所属日历与当前设置不同，请核对原记录；更新日程不能迁移所属日历。");
      }
      let admins: string[] | undefined;
      if (row.admins !== undefined) {
        if (!Array.isArray(row.admins)) throw new AppApiError("invalid_response", "企业微信日程管理员列表无法识别，本次未更新。");
        admins = row.admins.map(value => requiredString(value));
      }
      return {
        admins,
        reminders: row.reminders === undefined ? undefined : objectValue(row.reminders),
        location: stringValue(row.location),
        description: stringValue(row.description),
      };
    } catch (error) {
      if (error instanceof AppApiError) {
        if (error.code === "token") cache.invalidate(credentials);
        // A read error must not be reported as a possibly accepted calendar write.
        throw new AppApiError(error.code, error.message);
      }
      throw new AppApiError("invalid_response", "无法读取企业微信日程详情，本次未更新。");
    }
  }

  return {
    platform: "wecom",
    capabilities: wecomAppCapabilities,
    async testConnection(signal) {
      cache.invalidate(credentials);
      await getToken(signal);
      return {
        connected: true,
        checkedAt: new Date().toISOString(),
        message: "应用凭证已通过校验；日程授权及成员可见范围将在实际同步时校验。本次测试未发送消息或创建日程。",
      };
    },
    async sendTodo() {
      return { status: "unsupported", message: wecomAppCapabilities.sendTodo.detail,
        documentationUrl: wecomAppCapabilities.sendTodo.documentationUrl };
    },
    async syncEvent(input, signal) {
      const agentId = validateCredentials(credentials);
      const title = textWithin(input.title, "日程标题", 128);
      if (!title.trim()) throw new AppApiError("configuration", "日程标题不能为空。");
      const description = input.description === undefined ? undefined : textWithin(input.description, "日程说明", 512);
      const location = input.location === undefined ? undefined : textWithin(input.location, "日程地点", 128);
      const times = eventTimes(input);
      const attendees = [...new Set(input.attendeeIds ?? [])];
      if (attendees.some(id => !id.trim()) || (input.organizerId !== undefined && !input.organizerId.trim())) {
        throw new AppApiError("configuration", "企业微信日程成员需使用有效的企业成员 UserID。");
      }
      if (input.externalId !== undefined && !input.externalId.trim()) {
        throw new AppApiError("configuration", "待更新的企业微信日程编号不能为空。");
      }
      const updating = input.externalId !== undefined;
      if (!updating && !input.calendarId?.trim() && !input.organizerId?.trim()) {
        throw new AppApiError("configuration", "请指定企业微信日历编号或日程管理员 UserID，以便成员查看创建的日程。");
      }
      const existing = input.externalId === undefined ? undefined
        : await readSchedule(input.externalId, input.calendarId, signal);
      if (existing?.reminders?.is_repeat !== undefined
        && existing.reminders.is_repeat !== 0 && existing.reminders.is_repeat !== false) {
        return { status: "unsupported", documentationUrl: "https://developer.work.weixin.qq.com/document/path/97720",
          message: "平台日程已设为重复日程或重复规则无法识别，请在企业微信中修改；本次未覆盖整个日程系列。" };
      }
      const admins = existing ? existing.admins : input.organizerId ? [input.organizerId] : undefined;
      const finalDescription = description === undefined ? existing?.description : description;
      const finalLocation = location === undefined ? existing?.location : location;
      // ISO offsets determine the instant. WeCom consumes Unix seconds, not an IANA zone.
      const schedule = {
        ...(updating ? { schedule_id: input.externalId } : {}),
        ...(admins === undefined ? {} : { admins }),
        start_time: times.start,
        end_time: times.end,
        ...(input.attendeeIds === undefined ? {} : { attendees: attendees.map(userid => ({ userid })) }),
        summary: title,
        ...(finalDescription === undefined ? {} : { description: finalDescription }),
        ...(finalLocation === undefined ? {} : { location: finalLocation }),
        ...(existing?.reminders === undefined ? {} : { reminders: existing.reminders }),
        ...(!updating && input.calendarId ? { cal_id: input.calendarId } : {}),
      };
      const token = await getToken(signal);
      const url = new URL(updating ? "update" : "add", scheduleBaseUrl);
      url.searchParams.set("access_token", token);
      let response: Record<string, unknown>;
      try {
        response = await requestAppJson(url, {
          method: "POST", signal,
          // A content-only sync must not remove participants added in the platform.
          body: updating ? { schedule, skip_attendees: input.attendeeIds === undefined ? 1 : 0 }
            : { schedule, agentid: agentId },
        });
      } catch (error) {
        if (error instanceof AppApiError && error.code === "token") cache.invalidate(credentials);
        throw error;
      }
      requireSuccess(response, true);
      // Updates of a nonrepeating schedule may only return errcode/errmsg.
      const id = response.schedule_id === undefined && input.externalId !== undefined
        ? input.externalId : requiredString(response.schedule_id);
      return {
        status: "ok",
        value: { id, action: updating ? "updated" : "created" },
        message: updating ? "企业微信日程已更新。" : "企业微信日程已创建。",
      };
    },
    async readGroupMessages() {
      return { status: "unsupported", message: wecomAppCapabilities.readGroupMessages.detail,
        documentationUrl: wecomAppCapabilities.readGroupMessages.documentationUrl };
    },
  };
}
