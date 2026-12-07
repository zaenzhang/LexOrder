import { afterEach, expect, spyOn, test } from "bun:test";
import { z } from "zod";
import type { AppEventInput, AppTodoInput } from "./contracts.js";
import { createDingtalkAppConnector } from "./dingtalk-app.js";
import { createFeishuAppConnector } from "./feishu-app.js";
import { AppTokenCache } from "./transport.js";
import { createWecomAppConnector } from "./wecom-app.js";

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

type RecordedRequest = { url: URL; method: string; headers: Headers; body: unknown };
function intercept(handler: (request: RecordedRequest) => Response | Promise<Response>) {
  const requests: RecordedRequest[] = [];
  const nativeFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(
    (input: RequestInfo | URL, init: RequestInit = {}) => {
      expect(init.redirect).toBe("error");
      const request: RecordedRequest = { url: new URL(String(input)), method: init.method ?? "GET",
        headers: new Headers(init.headers), body: typeof init.body === "string" ? JSON.parse(init.body) : undefined };
      requests.push(request);
      return Promise.resolve(handler(request));
    },
    { preconnect: nativeFetch.preconnect },
  ));
  cleanups.push(() => fetch.mockRestore());
  return requests;
}

function tokenResponse(request: RecordedRequest): Response | undefined {
  if (request.url.href === "https://accounts.feishu.cn/oauth/v3/token") {
    return Response.json({ code: 0, access_token: "synthetic-feishu-token", expires_in: 3600 });
  }
  if (request.url.href === "https://api.dingtalk.com/v1.0/oauth2/accessToken") {
    return Response.json({ accessToken: "synthetic-dingtalk-token", expireIn: 3600 });
  }
  if (request.url.hostname === "qyapi.weixin.qq.com" && request.url.pathname === "/cgi-bin/gettoken") {
    return Response.json({ errcode: 0, access_token: "synthetic-wecom-token", expires_in: 3600 });
  }
  return undefined;
}

const feishu = () => createFeishuAppConnector({ platform: "feishu", appId: "synthetic-app", appSecret: "synthetic-secret" }, new AppTokenCache());
const dingtalk = () => createDingtalkAppConnector({ platform: "dingtalk", appId: "synthetic-app", appSecret: "synthetic-secret" }, new AppTokenCache());
const wecom = () => createWecomAppConnector({ platform: "wecom", corpId: "synthetic-corp", agentId: "100001", appSecret: "synthetic-secret" }, new AppTokenCache());
const requestId = "00000000-0000-4000-8000-000000000001";
function event(overrides: Partial<AppEventInput> = {}): AppEventInput {
  return { title: "合成案件开庭", startAt: "2027-01-03T09:00:00+08:00", endAt: "2027-01-03T10:00:00+08:00",
    timeZone: "Asia/Shanghai", calendarId: "synthetic-calendar", requestId, ...overrides };
}
function todo(overrides: Partial<AppTodoInput> = {}): AppTodoInput {
  return { title: "合成案件期限", assigneeIds: ["synthetic-member"], dueAt: "2027-01-03T23:59:59+08:00", requestId, ...overrides };
}

test("Feishu tasks carry a stable client token, open_id assignees and an explicit millisecond cutoff", async () => {
  const requests = intercept(request => tokenResponse(request) ?? Response.json({ code: 0, data: { task: { guid: "synthetic-task" } } }));
  expect(await feishu().sendTodo(todo())).toMatchObject({ status: "ok", value: { id: "synthetic-task" } });
  expect(requests).toHaveLength(2);
  expect(requests[0]?.body).toEqual({ grant_type: "client_credentials", client_id: "synthetic-app", client_secret: "synthetic-secret" });
  const write = requests[1];
  if (!write) throw new Error("Expected a synthetic task request");
  expect(write.url.href).toBe("https://open.feishu.cn/open-apis/task/v2/tasks?user_id_type=open_id");
  expect(write.headers.get("authorization")).toBe("Bearer synthetic-feishu-token");
  expect(write.body).toEqual({ summary: "合成案件期限", description: "",
    members: [{ id: "synthetic-member", type: "user", role: "assignee" }], client_token: requestId,
    due: { timestamp: String(Date.parse("2027-01-03T15:59:59Z")), is_all_day: false } });
});

test("Feishu creates once with idempotency and updates the encoded existing ID using PATCH", async () => {
  const requests = intercept(request => tokenResponse(request) ?? Response.json({ code: 0, data: { event: { event_id: "synthetic-event" } } }));
  const connector = feishu();
  expect(await connector.syncEvent(event({ calendarId: "calendar/one" }))).toMatchObject({ status: "ok", value: { action: "created" } });
  expect(await connector.syncEvent(event({ calendarId: "calendar/one", externalId: "event/one" })))
    .toMatchObject({ status: "ok", value: { id: "synthetic-event", action: "updated" } });
  expect(requests).toHaveLength(3);
  const create = requests[1], update = requests[2];
  if (!create || !update) throw new Error("Expected create and update requests");
  expect(create.method).toBe("POST");
  expect(create.url.pathname).toBe("/open-apis/calendar/v4/calendars/calendar%2Fone/events");
  expect(create.url.searchParams.get("idempotency_key")).toBe(requestId);
  expect(update.method).toBe("PATCH");
  expect(update.url.pathname).toBe("/open-apis/calendar/v4/calendars/calendar%2Fone/events/event%2Fone");
  expect(update.url.search).toBe("");
  expect(update.body).toMatchObject({ summary: "合成案件开庭", visibility: "private", location: { name: "" },
    start_time: { timestamp: String(Date.parse("2027-01-03T01:00:00Z") / 1000), timezone: "Asia/Shanghai" },
    end_time: { timestamp: String(Date.parse("2027-01-03T02:00:00Z") / 1000), timezone: "Asia/Shanghai" } });
});

test("Feishu missing-event errors are distinct from calendar access errors and never create replacements", async () => {
  let code = 193003;
  const requests = intercept(request => tokenResponse(request) ?? Response.json({ code, msg: "synthetic private response" }, { status: 404 }));
  const connector = feishu();
  await expect(connector.syncEvent(event({ externalId: "existing-event" }))).rejects.toMatchObject({ code: "remote_missing", uncertain: false });
  code = 193002;
  await expect(connector.syncEvent(event({ externalId: "existing-event" }))).rejects.toMatchObject({ code: "http", uncertain: false });
  expect(requests.filter(request => request.url.hostname === "open.feishu.cn").map(request => request.method)).toEqual(["PATCH", "PATCH"]);
});

test("Feishu group paging retains the requested group and never exposes a withdrawn body", async () => {
  let returnedGroup = "synthetic-group-a";
  let nextPage: string | undefined = "synthetic-page-2";
  const requests = intercept(request => tokenResponse(request) ?? Response.json({ code: 0, data: {
    has_more: true, page_token: nextPage,
    items: [{ message_id: "synthetic-message", chat_id: returnedGroup, msg_type: "text", create_time: "1798966800000",
      deleted: true, body: { content: '{"text":"synthetic withdrawn text"}' }, sender: { id: "synthetic-sender" } }],
  } }));
  const connector = feishu();
  const result = await connector.readGroupMessages({ groupId: "synthetic-group-a", pageSize: 1, pageToken: "synthetic-page-1" });
  expect(result).toMatchObject({ status: "ok", value: { hasMore: true, nextPageToken: "synthetic-page-2",
    messages: [{ id: "synthetic-message", groupId: "synthetic-group-a", text: "[消息已撤回]", rawContent: "" }] } });
  expect(requests[1]?.url.searchParams.get("container_id")).toBe("synthetic-group-a");
  expect(requests[1]?.url.searchParams.get("page_size")).toBe("1");
  expect(requests[1]?.url.searchParams.get("page_token")).toBe("synthetic-page-1");
  returnedGroup = "synthetic-group-b";
  await expect(connector.readGroupMessages({ groupId: "synthetic-group-a" })).rejects.toMatchObject({ code: "invalid_response" });
  returnedGroup = "synthetic-group-a";
  nextPage = undefined;
  await expect(connector.readGroupMessages({ groupId: "synthetic-group-a" })).rejects.toMatchObject({ code: "invalid_response" });
});

test("DingTalk requires real detail links before dispatch and chunks Chinese card text without losing characters", async () => {
  const requests = intercept(request => tokenResponse(request) ?? Response.json({ id: "synthetic-dingtalk-task" }));
  const connector = dingtalk();
  await expect(connector.sendTodo(todo({ creatorId: "synthetic-creator" }))).rejects.toMatchObject({ code: "configuration" });
  expect(requests).toEqual([]);
  const description = "合成".repeat(300);
  const detailUrl = { appUrl: "https://synthetic.invalid/mobile", pcUrl: "https://synthetic.invalid/desktop" };
  expect(await connector.sendTodo(todo({ creatorId: "synthetic/creator", description, detailUrl, assigneeIds: ["synthetic-member", "synthetic-member"] })))
    .toMatchObject({ status: "ok", value: { id: "synthetic-dingtalk-task" } });
  const write = requests[1];
  if (!write) throw new Error("Expected a synthetic DingTalk task request");
  expect(write.url.pathname).toBe("/v1.0/todo/users/synthetic%2Fcreator/tasks");
  expect(write.url.searchParams.get("operatorId")).toBe("synthetic/creator");
  expect(write.headers.get("x-acs-dingtalk-access-token")).toBe("synthetic-dingtalk-token");
  expect(write.body).toMatchObject({ sourceId: requestId, executorIds: ["synthetic-member"], detailUrl,
    dueTime: Date.parse("2027-01-03T15:59:59Z"), isOnlyShowExecutor: true });
  const body = z.object({ contentFieldList: z.array(z.object({ fieldKey: z.string(), fieldValue: z.string() })) }).parse(write.body);
  expect(body.contentFieldList).toHaveLength(2);
  expect(body.contentFieldList.map(field => field.fieldValue).join("")).toBe(description);
  expect(body.contentFieldList.every(field => Buffer.byteLength(field.fieldValue, "utf8") <= 1024)).toBe(true);
});

test("DingTalk updates primary-calendar events with PUT, body.id and the stable request header", async () => {
  const requests = intercept(request => tokenResponse(request) ?? Response.json({ id: "existing-event" }));
  const connector = dingtalk();
  await expect(connector.syncEvent(event({ calendarId: "other-calendar", organizerId: "synthetic-organizer" })))
    .rejects.toMatchObject({ code: "configuration" });
  expect(requests).toEqual([]);
  expect(await connector.syncEvent(event({ calendarId: "primary", organizerId: "synthetic/organizer", externalId: "existing/event" })))
    .toMatchObject({ status: "ok", value: { action: "updated" } });
  const update = requests[1];
  if (!update) throw new Error("Expected a synthetic DingTalk update");
  expect(update.method).toBe("PUT");
  expect(update.url.pathname).toBe("/v1.0/calendar/users/synthetic%2Forganizer/calendars/primary/events/existing%2Fevent");
  expect(update.headers.get("x-client-token")).toBe(requestId);
  expect(update.body).toMatchObject({ id: "existing/event", start: { dateTime: "2027-01-03T01:00:00.000Z" }, isAllDay: false });
  expect(update.body).not.toHaveProperty("attendees");
});

test("unsupported app capabilities return an explicit result without obtaining tokens or sending substitutes", async () => {
  const requests = intercept(() => { throw new Error("Unsupported capabilities must not call a platform"); });
  expect(await wecom().sendTodo(todo())).toMatchObject({ status: "unsupported" });
  expect(await wecom().readGroupMessages({ groupId: "synthetic-group" })).toMatchObject({ status: "unsupported" });
  expect(await dingtalk().readGroupMessages({ groupId: "synthetic-group" })).toMatchObject({ status: "unsupported" });
  expect(await feishu().syncEvent(event({ attendeeIds: ["synthetic-member"] }))).toMatchObject({ status: "unsupported" });
  expect(requests).toEqual([]);
});

test("WeCom reads an existing event and preserves admins, reminders and omitted participants on update", async () => {
  const requests = intercept(request => tokenResponse(request) ?? (request.url.pathname.endsWith("/get")
    ? Response.json({ errcode: 0, schedule_list: [{ schedule_id: "synthetic-event", status: 1, cal_id: "synthetic-calendar",
      admins: ["synthetic-admin"], reminders: { is_repeat: 0, remind_before_event_secs: 600 },
      location: "合成会议室", description: "合成平台说明" }] })
    : Response.json({ errcode: 0 })));
  expect(await wecom().syncEvent(event({ externalId: "synthetic-event" })))
    .toMatchObject({ status: "ok", value: { id: "synthetic-event", action: "updated" } });
  expect(requests.map(request => request.url.pathname)).toEqual(["/cgi-bin/gettoken", "/cgi-bin/oa/schedule/get", "/cgi-bin/oa/schedule/update"]);
  expect(requests[1]?.body).toEqual({ schedule_id_list: ["synthetic-event"] });
  expect(requests[2]?.body).toEqual({ skip_attendees: 1, schedule: {
    schedule_id: "synthetic-event", admins: ["synthetic-admin"], summary: "合成案件开庭",
    start_time: Date.parse("2027-01-03T01:00:00Z") / 1000, end_time: Date.parse("2027-01-03T02:00:00Z") / 1000,
    reminders: { is_repeat: 0, remind_before_event_secs: 600 }, location: "合成会议室", description: "合成平台说明",
  } });
});

test("WeCom rejects mismatched event IDs and calendars and leaves recurring series untouched", async () => {
  let details: Record<string, unknown> = { schedule_id: "other-event", status: 1, cal_id: "synthetic-calendar" };
  const requests = intercept(request => tokenResponse(request) ?? Response.json({ errcode: 0, schedule_list: [details] }));
  const connector = wecom();
  await expect(connector.syncEvent(event({ externalId: "synthetic-event" }))).rejects.toMatchObject({ code: "invalid_response", uncertain: false });
  details = { schedule_id: "synthetic-event", status: 1, cal_id: "other-calendar" };
  await expect(connector.syncEvent(event({ externalId: "synthetic-event" }))).rejects.toMatchObject({ code: "configuration", uncertain: false });
  details = { schedule_id: "synthetic-event", status: 1, cal_id: "synthetic-calendar", reminders: { is_repeat: 1 } };
  expect(await connector.syncEvent(event({ externalId: "synthetic-event" }))).toMatchObject({ status: "unsupported" });
  expect(requests.filter(request => /\/(add|update)$/.test(request.url.pathname))).toEqual([]);
});

test("a failed WeCom prerequisite read never reports an uncertain calendar write", async () => {
  const requests = intercept(request => {
    const token = tokenResponse(request);
    if (token) return token;
    throw new Error("synthetic upstream URL and token must not escape");
  });
  await expect(wecom().syncEvent(event({ externalId: "synthetic-event" })))
    .rejects.toMatchObject({ code: "network", uncertain: false });
  expect(requests.map(request => request.url.pathname)).toEqual(["/cgi-bin/gettoken", "/cgi-bin/oa/schedule/get"]);
});
