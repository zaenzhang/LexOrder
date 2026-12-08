import "./fixtures/browser-dom";
import { afterEach, expect, spyOn, test } from "bun:test";
import { CalendarItemSchema } from "@legalwork/types/calendar";
import type { AppChannelView, AppItemSyncInput, AppMatterSyncPreview, AppSettingsView } from "@legalwork/types/lexorder-im-apps";

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createLegalworkServerClient } = await import("../src/app/lib/legalwork-server");
const { currentLocale, setLocale } = await import("../src/i18n");
const api = await import("../src/lexorder/notify/apps-client");
const { CalendarItemSync } = await import("../src/lexorder/notify/calendar-item-sync");
const { NotifyAppsMatterPanel } = await import("../src/lexorder/notify/apps-section-fixui3a");
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function settle() { await new Promise(resolve => setTimeout(resolve, 20)); }
function button(text: string) {
  const found = [...document.querySelectorAll<HTMLButtonElement>("button")].find(value => value.textContent === text);
  if (!found) throw new Error("Missing button: " + text);
  return found;
}
async function click(text: string) { await act(async () => { button(text).click(); await settle(); }); await act(async () => { await settle(); }); }

function channel(platform: AppChannelView["platform"], enabled: boolean): AppChannelView {
  const capability = (supported: boolean) => ({ supported, detail: supported ? "合成可用能力" : "合成未支持能力", documentationUrl: "https://synthetic.invalid/docs" });
  return { platform, enabled, content: { deadlines: true, hearings: true, todos: false, events: true },
    appId: "synthetic-app", corpId: "", agentId: "", secretConfigured: true, configured: true,
    calendarId: "synthetic-calendar", operatorId: "synthetic-operator", assigneeIds: [], groupId: "synthetic-group", detailUrl: "",
    capabilities: { sendTodo: capability(platform !== "wecom"), syncEvent: capability(true), readGroupMessages: capability(platform === "feishu") },
  };
}

async function fixture(options: { configured?: boolean; currentRevision?: number; messages?: boolean; readOnly?: boolean; disabled?: boolean } = {}) {
  const originalLocale = currentLocale(); setLocale("zh");
  const item = CalendarItemSchema.parse({ id: "10000000-0000-4000-8000-000000000001", uid: "synthetic-item", projectId: "synthetic-case", kind: "deadline", title: "合成期限甲",
    description: "合成说明", start: "2026-12-09", end: null, timeZone: "Asia/Shanghai", status: "active", verified: true, assigneeUserId: null,
    taskIds: [], reminders: [1440], provenance: { kind: "manual", source: "合成来源", reason: "" }, ical: "", revision: 1,
    createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:00:00Z", deletedAt: null });
  let settings: AppSettingsView = { revision: 1, channels: [channel("feishu", options.configured !== false), channel("dingtalk", true), channel("wecom", true)], vaultNotice: "合成凭证存储说明" };
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", hostToken: options.readOnly ? undefined : "synthetic-host" });
  const reads = spyOn(api, "getNotifyAppsSettings").mockImplementation(async () => settings);
  const saves = spyOn(api, "putNotifyAppsSettings").mockImplementation(async (_client, body) => {
    settings = { ...settings, revision: settings.revision + 1, channels: settings.channels.map(value => value.platform === body.channel.platform ? { ...value, ...body.channel } : value) };
    return settings;
  });
  const calendar = spyOn(client, "calendarItem").mockResolvedValue({ item: { ...item, revision: options.currentRevision ?? 1 } });
  const preview: AppMatterSyncPreview = { platform: "feishu", workspaceId: "synthetic-case", expectedRevision: 2, from: "2026-12-08", through: "2027-01-07", notes: [],
    targets: [{ operation: "event", targetKey: "c".repeat(64), calendarId: "synthetic-calendar", operatorId: "synthetic-operator", assigneeIds: [] }],
    items: [{ sourceId: "a".repeat(64), sourceVersion: "b".repeat(64), itemId: item.id, itemRevision: 1, occurrenceId: null,
      title: item.title, startAt: "2026-12-08T16:00:00Z", endAt: "2026-12-09T16:00:00Z", dueAt: "2026-12-08T16:00:00Z", timeZone: "Asia/Shanghai" },
      { sourceId: "d".repeat(64), sourceVersion: "e".repeat(64), itemId: "10000000-0000-4000-8000-000000000002", itemRevision: 1, occurrenceId: null,
        title: "无关期限乙", startAt: "2026-12-08T16:00:00Z", endAt: "2026-12-09T16:00:00Z", dueAt: "2026-12-08T16:00:00Z", timeZone: "Asia/Shanghai" }],
  };
  const previews = spyOn(api, "previewNotifyAppMatterSync").mockImplementation(async (_client, workspaceId, input) => ({ ...preview, platform: input.platform, workspaceId, expectedRevision: input.expectedRevision }));
  const writes: AppItemSyncInput[] = [];
  const sync = spyOn(api, "syncNotifyAppItem").mockImplementation(async (_client, workspaceId, input) => {
    writes.push(input); return { platform: input.platform, workspaceId, from: preview.from, through: preview.through, notes: [],
      items: [{ sourceId: input.sourceId, title: item.title, operation: input.operation, status: "created", remoteId: "synthetic-remote", message: "合成同步回执" }] };
  });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const busy: boolean[] = [];
  cleanups.push(async () => { await act(async () => { root.unmount(); await settle(); }); cache.clear(); for (const value of [reads, saves, calendar, previews, sync]) value.mockRestore(); host.remove(); setLocale(originalLocale); });
  await act(async () => { root.render(<QueryClientProvider client={cache}>{options.messages
    ? <NotifyAppsMatterPanel client={client} workspaceId="synthetic-case" onOpenFile={() => undefined} mode="messages" />
    : <CalendarItemSync client={client} workspaceId="synthetic-case" item={item} disabled={options.disabled === true} unsavedChanges={options.disabled} onBusyChange={value => busy.push(value)} />}</QueryClientProvider>); await settle(); });
  await act(async () => { await settle(); });
  return { item, reads, saves, calendar, previews, writes, busy };
}

test("configuring from a calendar item returns to that item and requires a fresh single-item confirmation", async () => {
  const local = await fixture({ configured: false });
  await click("同步这一项");
  expect(button("预览这一项").disabled).toBe(true);
  await click("配置企业应用");
  expect(document.body.textContent).toContain("飞书自建应用");
  const toggle = document.querySelector<HTMLElement>('[role="switch"]');
  if (!toggle) throw new Error("Missing enterprise app enable switch");
  await act(async () => { toggle.click(); await settle(); });
  await click("保存设置");
  expect(local.saves).toHaveBeenCalledTimes(1);
  expect(local.writes).toEqual([]);
  await click("返回同步并刷新设置");
  await click("预览这一项");
  expect(local.calendar).toHaveBeenCalledWith("synthetic-case", local.item.id);
  expect(document.body.textContent).not.toContain("无关期限乙");
  expect(local.writes).toEqual([]);
  await click("确认同步这一项");
  expect(local.writes).toHaveLength(1);
  expect(local.writes[0]).toMatchObject({ platform: "feishu", expectedRevision: 2, sourceId: "a".repeat(64), operation: "event" });
  expect(local.busy).toEqual([true, false]);
  expect(document.body.textContent).toContain("合成同步回执");
});

test("a changed saved item cannot proceed to preview or write after returning from setup", async () => {
  const local = await fixture({ currentRevision: 2 });
  await click("同步这一项");
  await click("预览这一项");
  expect(document.body.textContent).toContain("所选事项已更改");
  expect(local.previews).not.toHaveBeenCalled();
  expect(local.writes).toEqual([]);
});

test("message import offers only connected readable sources and never sync controls", async () => {
  const local = await fixture({ messages: true });
  expect(document.body.textContent).toContain("飞书");
  expect(document.querySelector('[aria-label="选择自建应用平台"]')?.textContent).toBe("飞书");
  expect(document.body.textContent).toContain("读取群消息");
  expect(document.body.textContent).not.toContain("选择事项同步");
  expect(local.writes).toEqual([]);
});

test("read-only connections cannot start synchronization", async () => {
  const local = await fixture({ readOnly: true });
  expect(button("同步这一项").disabled).toBe(true);
  expect(local.reads).not.toHaveBeenCalled();
  expect(local.writes).toEqual([]);
});

test("unsaved editor changes cannot start synchronization", async () => {
  const local = await fixture({ disabled: true });
  expect(button("同步这一项").disabled).toBe(true);
  expect(document.body.textContent).toContain("请先保存日历修改");
  expect(local.reads).not.toHaveBeenCalled();
  expect(local.writes).toEqual([]);
});
