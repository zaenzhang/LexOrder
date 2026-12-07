import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addDays, dayInZone } from "../../../calendar/dates.js";
import type { ServerConfig, WorkspaceInfo } from "../../../types.js";
import { projectLexorderPath, readJson } from "../../json-store.js";
import type { AppConnector, AppEventInput, AppTodoInput } from "./contracts.js";
import { feishuAppCapabilities } from "./feishu-app.js";
import { appSyncStateSchema } from "./schema.js";
import { patchAppSettings } from "./store.js";
import { AppApiError } from "./transport.js";

const cleanups: (() => void | Promise<void>)[] = [];
let activeConnector: AppConnector | undefined;

// The repository's file-worker runner isolates module mocks. Only the platform
// boundary is replaced: calendar reads, settings revisions and sync persistence
// use the production implementations below.
mock.module("./index.js", () => ({
  createAppConnector() {
    if (!activeConnector) throw new Error("Synthetic connector fixture is missing");
    return activeConnector;
  },
}));

// Keep real SQLite behavior while owning each fixture's handles, including the
// calendar-visibility store, so cleanup also works with Windows file locking.
const runtimeDbModule = await import("../../../runtime-db.js");
const openFixtureDatabase = runtimeDbModule.openSqlite;
const fixtureDatabasePath = runtimeDbModule.runtimeDbPath;
mock.module("../../../runtime-db.js", () => ({
  runtimeDbPath: fixtureDatabasePath,
  async openSqlite(path: string) {
    const handle = await openFixtureDatabase(path);
    cleanups.push(() => handle.close());
    return handle;
  },
}));
const { calendarStore } = await import("../../../calendar/store.js");
const { resolveAppSync, syncAppMatter, previewAppMatterSync, syncAppItem } = await import("./sync.js");

afterEach(async () => {
  activeConnector = undefined;
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function overrideEnvironment(name: string, value: string) {
  const previous = process.env[name];
  process.env[name] = value;
  cleanups.push(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
}

function deferred() {
  let release = () => {};
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

async function fixture(todos = false) {
  const root = await mkdtemp(join(tmpdir(), "lexorder-tests-b-im-sync-"));
  cleanups.push(() => rm(root, { recursive: true, force: true }));
  overrideEnvironment("LEGALWORK_STORAGE_STORE", join(root, "file-storage.json"));
  overrideEnvironment("LEGALWORK_RUNTIME_DB", join(root, "runtime.sqlite"));
  overrideEnvironment("LEGALWORK_ENCRYPTION_KEY", "synthetic-tests-b-im-key");
  const a: WorkspaceInfo = { id: "case-a", name: "合成甲案", path: join(root, "case-a"), workspaceType: "local", preset: "default" };
  const b: WorkspaceInfo = { id: "case-b", name: "合成乙案", path: join(root, "case-b"), workspaceType: "local", preset: "default" };
  await Promise.all([mkdir(a.path), mkdir(b.path)]);
  const config: ServerConfig = {
    host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host",
    configPath: join(root, "server.json"), approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [],
    workspaces: [a, b], authorizedRoots: [], readOnly: false, startedAt: Date.now(),
    tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
  };
  await patchAppSettings(config, { expectedRevision: 0, channel: { platform: "feishu", enabled: true,
    appId: "synthetic-app", appSecret: "synthetic-secret", calendarId: "synthetic-calendar", assigneeIds: ["synthetic-member"],
    content: { deadlines: true, hearings: true, todos, events: true },
  } });
  const calendar = await calendarStore(config);
  const day = addDays(dayInZone(new Date().toISOString(), "Asia/Shanghai"), 1);
  const item = calendar.create(a.id, { kind: "deadline", title: "合成答辩期限", start: day,
    timeZone: "Asia/Shanghai", source: "Synthetic calendar fixture" });
  const events: AppEventInput[] = [];
  const tasks: AppTodoInput[] = [];
  const behavior: { error?: AppApiError; pause?: { entered: ReturnType<typeof deferred>; finish: ReturnType<typeof deferred> } } = {};
  activeConnector = {
    platform: "feishu", capabilities: feishuAppCapabilities,
    async testConnection() { return { connected: true, checkedAt: new Date().toISOString(), message: "Synthetic connection" }; },
    async sendTodo(input) {
      tasks.push(input);
      return { status: "ok", value: { id: `synthetic-task-${tasks.length}` }, message: "Synthetic task sent" };
    },
    async syncEvent(input, signal) {
      events.push(input);
      if (behavior.pause) {
        behavior.pause.entered.release();
        await behavior.pause.finish.promise;
        if (signal?.aborted) throw new AppApiError("cancelled", "Synthetic in-flight cancellation", true);
      }
      if (behavior.error) throw behavior.error;
      return { status: "ok", value: { id: input.externalId ?? `synthetic-event-${events.length}`,
        action: input.externalId ? "updated" : "created" }, message: "Synthetic event sent" };
    },
    async readGroupMessages() {
      return { status: "ok", value: { messages: [], nextPageToken: null, hasMore: false, notice: "Synthetic unused capability" }, message: "Synthetic read" };
    },
  };
  const nativeFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(
    async () => { throw new Error("Sync state tests must not use a network endpoint"); },
    { preconnect: nativeFetch.preconnect },
  ));
  cleanups.push(() => fetch.mockRestore());
  const input = { platform: "feishu", expectedRevision: 1 } satisfies Parameters<typeof syncAppMatter>[2];
  async function persisted(workspace = a) {
    return appSyncStateSchema.parse(await readJson(await projectLexorderPath(workspace.path, "lexorder", "notify", "apps-sync.json")));
  }
  return { config, a, b, calendar, day, item, events, tasks, behavior, input, persisted };
}

test("one selected calendar item produces only its selected operation and retry reuses that receipt", async () => {
  const local = await fixture(true);
  const second = local.calendar.create(local.a.id, { kind: "deadline", title: "合成第二期限", start: addDays(local.day, 1), timeZone: "Asia/Shanghai", source: "Synthetic second source" });
  const before = local.calendar.list(local.a.id, true);
  const preview = await previewAppMatterSync(local.config, local.a, local.input);
  expect(preview.items).toHaveLength(2);
  expect(preview.targets.map(target => target.operation)).toEqual(["todo", "event"]);
  expect(local.events).toEqual([]);
  const selected = preview.items.find(item => item.itemId === local.item.id);
  const target = preview.targets.find(item => item.operation === "event");
  if (!selected || !target) throw new Error("Synthetic preview is incomplete");
  const input = { ...local.input, sourceId: selected.sourceId, sourceVersion: selected.sourceVersion, operation: target.operation, targetKey: target.targetKey };
  expect((await syncAppItem(local.config, local.a, input)).items.map(item => item.status)).toEqual(["created"]);
  expect(local.events).toHaveLength(1);
  expect(local.tasks).toHaveLength(0);
  expect((await local.persisted()).records.map(record => record.sourceId)).toEqual([selected.sourceId]);
  expect(preview.items.find(item => item.itemId === second.id)?.sourceId).not.toBe(selected.sourceId);
  expect((await syncAppItem(local.config, local.a, input)).items.map(item => item.status)).toEqual(["unchanged"]);
  expect(local.events).toHaveLength(1);
  expect(local.calendar.list(local.a.id, true)).toEqual(before);
});

test("a stale item, another case or a changed target cannot broaden a selected sync", async () => {
  const local = await fixture();
  const preview = await previewAppMatterSync(local.config, local.a, local.input);
  const selected = preview.items[0], target = preview.targets[0];
  if (!selected || !target) throw new Error("Synthetic preview is incomplete");
  const input = { ...local.input, sourceId: selected.sourceId, sourceVersion: selected.sourceVersion, operation: target.operation, targetKey: target.targetKey };
  await expect(syncAppItem(local.config, local.b, input)).rejects.toMatchObject({ status: 409, code: "lexorder_im_item_changed" });
  await expect(syncAppItem(local.config, local.a, { ...input, targetKey: "0".repeat(64) })).rejects.toMatchObject({ status: 409, code: "lexorder_im_target_changed" });
  local.calendar.patch(local.a.id, local.item.id, { revision: local.item.revision, title: "合成已修改事项" });
  await expect(syncAppItem(local.config, local.a, input)).rejects.toMatchObject({ status: 409, code: "lexorder_im_item_changed" });
  expect(local.events).toHaveLength(0);
  expect(local.tasks).toHaveLength(0);
});

test("IM sync creates once, preserves native dates, keeps sent todos as snapshots and updates linked events", async () => {
  const local = await fixture(true);
  const before = local.calendar.list(local.a.id, true);
  const first = await syncAppMatter(local.config, local.a, local.input);
  expect(first.items.map(item => item.status)).toEqual(["created", "created"]);
  expect(local.tasks[0]?.dueAt).toBe(new Date(`${local.day}T23:59:59+08:00`).toISOString());
  expect(local.events[0]).toMatchObject({ startAt: new Date(`${local.day}T00:00:00+08:00`).toISOString(),
    endAt: new Date(`${addDays(local.day, 1)}T00:00:00+08:00`).toISOString(), timeZone: "Asia/Shanghai" });
  expect(local.calendar.list(local.a.id, true)).toEqual(before);
  expect((await syncAppMatter(local.config, local.a, local.input)).items.map(item => item.status)).toEqual(["unchanged", "unchanged"]);
  expect(local.events).toHaveLength(1);
  expect(local.tasks).toHaveLength(1);
  local.calendar.patch(local.a.id, local.item.id, { revision: local.item.revision, title: "合成修改后期限" });
  const edited = local.calendar.list(local.a.id, true);
  const changed = await syncAppMatter(local.config, local.a, local.input);
  expect(changed.items.map(item => item.status)).toEqual(["unchanged", "updated"]);
  expect(local.tasks).toHaveLength(1);
  expect(local.events).toHaveLength(2);
  expect(local.events[1]?.externalId).toBe("synthetic-event-1");
  expect(local.events[1]?.requestId).not.toBe(local.events[0]?.requestId);
  expect(local.calendar.list(local.a.id, true)).toEqual(edited);
});

test("two cases keep separate receipts and cannot recover each other's uncertain event", async () => {
  const local = await fixture();
  local.behavior.error = new AppApiError("timeout", "Synthetic write timeout", true);
  const failed = await syncAppMatter(local.config, local.a, local.input);
  const source = failed.items[0];
  if (!source) throw new Error("Expected a synthetic uncertain source");
  expect(source.status).toBe("uncertain");
  const savedA = await local.persisted();
  local.behavior.error = undefined;
  local.calendar.create(local.b.id, { kind: "deadline", title: "合成答辩期限", start: local.day, timeZone: "Asia/Shanghai", source: "Synthetic case B" });
  const second = await syncAppMatter(local.config, local.b, local.input);
  expect(second.items[0]?.status).toBe("created");
  expect(second.items[0]?.sourceId).not.toBe(source.sourceId);
  await expect(resolveAppSync(local.config, local.b, { ...local.input, sourceId: source.sourceId, operation: "event", remoteId: "synthetic-other-event" }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_im_sync_resolution" });
  expect(await local.persisted()).toEqual(savedA);
  expect((await local.persisted(local.b)).records).toHaveLength(1);
});

test("an uncertain event is not sent again until recovery links an existing record", async () => {
  const local = await fixture();
  local.behavior.error = new AppApiError("timeout", "Synthetic write timeout", true);
  const first = await syncAppMatter(local.config, local.a, local.input);
  const source = first.items[0];
  if (!source) throw new Error("Expected an uncertain source");
  local.behavior.error = undefined;
  expect((await syncAppMatter(local.config, local.a, local.input)).items[0]?.status).toBe("uncertain");
  expect(local.events).toHaveLength(1);
  await resolveAppSync(local.config, local.a, { ...local.input, sourceId: source.sourceId, operation: "event", remoteId: "synthetic-found-event" });
  expect((await syncAppMatter(local.config, local.a, local.input)).items[0]).toMatchObject({ status: "updated", remoteId: "synthetic-found-event" });
  expect(local.events).toHaveLength(2);
  expect(local.events[1]?.externalId).toBe("synthetic-found-event");
  expect(local.events[1]?.requestId).not.toBe(local.events[0]?.requestId);
  expect((await local.persisted()).records[0]).toMatchObject({ status: "sent", remoteId: "synthetic-found-event" });
});

test("a confirmed missing linked event stays failed until explicit recovery allows a fresh create", async () => {
  const local = await fixture();
  const created = await syncAppMatter(local.config, local.a, local.input);
  const source = created.items[0];
  if (!source) throw new Error("Expected a linked source");
  local.calendar.patch(local.a.id, local.item.id, { revision: local.item.revision, title: "合成事项更新" });
  local.behavior.error = new AppApiError("remote_missing", "Synthetic missing remote event");
  expect((await syncAppMatter(local.config, local.a, local.input)).items[0]?.status).toBe("failed");
  local.behavior.error = undefined;
  expect((await syncAppMatter(local.config, local.a, local.input)).items[0]?.status).toBe("failed");
  expect(local.events).toHaveLength(2);
  expect((await local.persisted()).records[0]).toMatchObject({ status: "failed", remoteMissing: true, remoteId: "synthetic-event-1" });
  await resolveAppSync(local.config, local.a, { ...local.input, sourceId: source.sourceId, operation: "event", remoteId: null });
  expect((await syncAppMatter(local.config, local.a, local.input)).items[0]?.status).toBe("created");
  expect(local.events).toHaveLength(3);
  expect(local.events[2]?.externalId).toBeUndefined();
  expect(local.events[2]?.requestId).not.toBe(local.events[1]?.requestId);
  expect((await local.persisted()).records[0]).not.toHaveProperty("remoteMissing");
});

test("stale app revisions prevent dispatch and a rotated secret does not duplicate existing records", async () => {
  const local = await fixture();
  await expect(syncAppMatter(local.config, local.a, { ...local.input, expectedRevision: 0 }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_im_revision" });
  expect(local.events).toEqual([]);
  await syncAppMatter(local.config, local.a, local.input);
  await patchAppSettings(local.config, { expectedRevision: 1, channel: { platform: "feishu", appSecret: "synthetic-rotated-secret" } });
  expect((await syncAppMatter(local.config, local.a, { ...local.input, expectedRevision: 2 })).items[0]?.status).toBe("unchanged");
  expect(local.events).toHaveLength(1);
});

test("pre-cancelled sync does not submit platform writes or change calendar entries", async () => {
  const local = await fixture();
  const before = local.calendar.list(local.a.id, true);
  const controller = new AbortController();
  controller.abort();
  const result = await syncAppMatter(local.config, local.a, local.input, controller.signal);
  expect(result.items).toEqual([]);
  expect(result.notes.join("\n")).toContain("本次连接中断或达到四分钟处理时限");
  expect(local.events).toEqual([]);
  expect(local.calendar.list(local.a.id, true)).toEqual(before);
});

test("in-flight cancellation records uncertainty and stops before a second source", async () => {
  const local = await fixture();
  local.calendar.create(local.a.id, { kind: "deadline", title: "合成次日期限", start: addDays(local.day, 1), timeZone: "Asia/Shanghai", source: "Synthetic second source" });
  const entered = deferred(), finish = deferred();
  cleanups.push(() => finish.release());
  local.behavior.pause = { entered, finish };
  const controller = new AbortController();
  const pending = syncAppMatter(local.config, local.a, local.input, controller.signal);
  try {
    await Promise.race([entered.promise, pending.then(() => { throw new Error("Sync finished before entering the synthetic platform"); })]);
    controller.abort();
    finish.release();
    const result = await pending;
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.status).toBe("uncertain");
    expect(result.notes.join("\n")).toContain("再次同步会继续未完成项");
    expect(local.events).toHaveLength(1);
    expect((await local.persisted()).records[0]?.status).toBe("uncertain");
  } finally { finish.release(); await pending.catch(() => undefined); }
});

test("the four-minute batch budget stops additional sources and retains the first receipt state", async () => {
  const local = await fixture();
  local.calendar.create(local.a.id, { kind: "deadline", title: "合成次日期限", start: addDays(local.day, 1), timeZone: "Asia/Shanghai", source: "Synthetic second source" });
  const budget = new AbortController();
  const timeout = spyOn(AbortSignal, "timeout").mockImplementation(milliseconds => {
    expect(milliseconds).toBe(240000);
    return budget.signal;
  });
  cleanups.push(() => timeout.mockRestore());
  const entered = deferred(), finish = deferred();
  cleanups.push(() => finish.release());
  local.behavior.pause = { entered, finish };
  const pending = syncAppMatter(local.config, local.a, local.input);
  try {
    await Promise.race([entered.promise, pending.then(() => { throw new Error("Sync finished before entering the synthetic platform"); })]);
    budget.abort(new DOMException("Synthetic batch deadline", "TimeoutError"));
    finish.release();
    const result = await pending;
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.status).toBe("uncertain");
    expect(result.notes.join("\n")).toContain("四分钟处理时限");
    expect(local.events).toHaveLength(1);
  } finally { finish.release(); await pending.catch(() => undefined); }
});

test("only active in-range deadlines and hearing events are collected", async () => {
  const local = await fixture();
  const other = (title: string, kind: "event" | "deadline", start = local.day) => local.calendar.create(local.a.id, {
    title, kind, start, timeZone: "Asia/Shanghai", source: "Synthetic filtering fixture",
  });
  other("合成开庭", "event");
  other("合成普通会议", "event");
  other("合成范围外期限", "deadline", addDays(local.day, 31));
  const completed = other("合成已完成期限", "deadline");
  local.calendar.patch(local.a.id, completed.id, { revision: completed.revision, status: "completed" });
  const before = local.calendar.list(local.a.id, true);
  const result = await syncAppMatter(local.config, local.a, local.input);
  expect(result.items).toHaveLength(2);
  expect(result.items.every(item => item.status === "created")).toBe(true);
  expect(local.events.map(item => item.title).sort()).toEqual(["合成甲案 · 开庭 · 合成开庭", "合成甲案 · 期限 · 合成答辩期限"].sort());
  expect(local.calendar.list(local.a.id, true)).toEqual(before);
});
