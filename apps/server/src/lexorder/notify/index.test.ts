import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { NotifyDeliveryView } from "@legalwork/types/lexorder-notify";
import type { ServerConfig } from "../../types.js";
import * as digest from "./digest.js";
import { createLexorderDailyNotifier, sendNotifyTest } from "./index.js";
import { patchNotifySettings, readNotifyState, writeNotifyState } from "./store.js";

let root: string;
let config: ServerConfig;
let previousStore: string | undefined;
let previousKey: string | undefined;
let restoreClock = () => {};
let restoreDigest = () => {};
const webhook = "https://notify.example.test/synthetic-bot?key=synthetic-test-token";
const nativeFetch = globalThis.fetch;

function fetchImplementation(handler: () => Promise<Response>) {
  return Object.assign(handler, { preconnect: nativeFetch.preconnect });
}

function interceptFetch() {
  return spyOn(globalThis, "fetch").mockImplementation(fetchImplementation(async () => Response.json({ code: 0, errcode: 0 })));
}

let fetchMock: ReturnType<typeof interceptFetch>;

beforeEach(async () => {
  previousStore = process.env.LEGALWORK_STORAGE_STORE;
  previousKey = process.env.LEGALWORK_ENCRYPTION_KEY;
  delete process.env.LEGALWORK_STORAGE_STORE;
  process.env.LEGALWORK_ENCRYPTION_KEY = "synthetic-notifier-vault-key-tests-a";
  root = await mkdtemp(join(tmpdir(), "lexorder-notifier-tests-a-"));
  config = {
    host: "127.0.0.1", port: 0, token: "synthetic-token", hostToken: "synthetic-host-token", configPath: join(root, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
    startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
  };
  fetchMock = interceptFetch();
  restoreClock = () => {};
  restoreDigest = () => {};
});

afterEach(async () => {
  fetchMock.mockRestore();
  restoreClock();
  restoreDigest();
  if (previousStore === undefined) delete process.env.LEGALWORK_STORAGE_STORE;
  else process.env.LEGALWORK_STORAGE_STORE = previousStore;
  if (previousKey === undefined) delete process.env.LEGALWORK_ENCRYPTION_KEY;
  else process.env.LEGALWORK_ENCRYPTION_KEY = previousKey;
  await rm(root, { recursive: true, force: true });
});

test("an explicit connection test works with automatic notifications off and persists only its delivery result", async () => {
  const saved = await patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", webhookUrl: webhook } });
  expect(saved.channels.find(channel => channel.platform === "feishu")?.enabled).toBe(false);
  const result = await sendNotifyTest(config, "feishu", saved.revision);
  expect(result).toMatchObject({ kind: "test", status: "sent" });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const call = fetchMock.mock.calls[0];
  if (!call) throw new Error("Expected the synthetic webhook request");
  expect(String(call[0])).toBe(webhook);
  expect(call[1]?.method).toBe("POST");
  expect(call[1]?.body).toBe(JSON.stringify({
    msg_type: "text", content: { text: "律迹 · 群机器人测试消息\n连接成功。本条消息不包含任何案件信息。" },
  }));
  const state = await readNotifyState(config);
  expect(state.channels.feishu.lastDelivery).toEqual(result);
  expect(state.channels.feishu.dailyDay).toBeNull();
  expect(state.channels.dingtalk.lastDelivery).toBeNull();
  expect(JSON.stringify(state)).not.toContain("synthetic-test-token");
});

test("missing endpoints, stale revisions and already-cancelled attempts never reach fetch or claim delivery", async () => {
  await expect(sendNotifyTest(config, "feishu", 0)).rejects.toMatchObject({ status: 400, code: "lexorder_notify_unconfigured" });
  await patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", webhookUrl: webhook } });
  await expect(sendNotifyTest(config, "feishu", 0)).rejects.toMatchObject({ status: 409, code: "lexorder_notify_revision" });
  const cancelled = new AbortController();
  cancelled.abort("synthetic-cancellation");
  await expect(sendNotifyTest(config, "feishu", 1, cancelled.signal)).rejects.toMatchObject({ status: 408, code: "lexorder_notify_timeout" });
  expect(fetchMock).not.toHaveBeenCalled();
  expect((await readNotifyState(config)).channels.feishu.lastDelivery).toBeNull();
});

test("a live pending test is deduplicated and its late completion cannot replace a newer attempt", async () => {
  await patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", webhookUrl: webhook } });
  let markStarted = () => {};
  const started = new Promise<void>(resolve => { markStarted = resolve; });
  let respond: (response: Response) => void = () => {};
  const response = new Promise<Response>(resolve => { respond = resolve; });
  fetchMock.mockImplementation(fetchImplementation(async () => { markStarted(); return response; }));
  const first = sendNotifyTest(config, "feishu", 1);
  const newer: NotifyDeliveryView = {
    kind: "test", status: "sent", attemptedAt: new Date().toISOString(), message: "Synthetic newer attempt",
  };
  try {
    await Promise.race([started, first.then(() => { throw new Error("The first request completed before the synthetic fetch was released"); })]);
    const pending = await readNotifyState(config);
    expect(pending.channels.feishu.lastDelivery?.status).toBe("pending");
    const duplicate = await sendNotifyTest(config, "feishu", 1);
    expect(duplicate).toMatchObject({ kind: "test", status: "skipped" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Model a later persisted claim without waiting for the real 15-second lease.
    pending.channels.feishu.attemptId = "00000000-0000-4000-8000-000000000002";
    pending.channels.feishu.lastDelivery = newer;
    await writeNotifyState(config, pending);
  } finally {
    respond(Response.json({ code: 0 }));
    await first;
  }
  expect((await readNotifyState(config)).channels.feishu).toMatchObject({
    attemptId: "00000000-0000-4000-8000-000000000002", lastDelivery: newer,
  });
});

test("failed network delivery is persisted once and never exposes the raw exception", async () => {
  await patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", webhookUrl: webhook } });
  fetchMock.mockRejectedValue(new Error(`Synthetic private failure at ${webhook}`));
  const result = await sendNotifyTest(config, "feishu", 1);
  expect(result).toMatchObject({ kind: "test", status: "failed" });
  expect(result.message).not.toContain("Synthetic private failure");
  expect(result.message).not.toContain("synthetic-test-token");
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect((await readNotifyState(config)).channels.feishu.lastDelivery).toEqual(result);
});

test("an empty daily digest records its day durably and is not collected again after notifier restart", async () => {
  const now = Date.parse("2026-12-07T02:00:00.000Z");
  const clock = spyOn(Date, "now").mockReturnValue(now);
  restoreClock = () => { clock.mockRestore(); };
  await patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", enabled: true, webhookUrl: webhook } });
  let enumerations = 0;
  const options = { listWorkspaces: () => { enumerations += 1; return []; } };
  const signal = new AbortController().signal;
  await createLexorderDailyNotifier(config, options)(signal);
  const saved = await readNotifyState(config);
  expect(saved.channels.feishu).toMatchObject({
    dailyDay: "2026-12-07", dailyCutoffAt: "2026-12-07T02:00:00.000Z", lastDelivery: { kind: "daily", status: "skipped" },
  });
  await createLexorderDailyNotifier(config, options)(signal);
  expect(enumerations).toBe(1);
  expect(await readNotifyState(config)).toEqual(saved);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("concurrent notifier instances send a nonempty daily digest once and advance the durable cutoff only on success", async () => {
  const now = Date.parse("2026-12-07T02:00:00.000Z");
  const clock = spyOn(Date, "now").mockReturnValue(now);
  restoreClock = () => { clock.mockRestore(); };
  const synthetic: Awaited<ReturnType<typeof digest.collectNotificationDigest>> = {
    today: "2026-12-07", through: "2026-12-14", updates: [], unreadableCases: 0,
    reminders: [{ kind: "deadlines", matterName: "合成案件甲", title: "合成期限", date: "2026-12-08", needsReview: false }],
  };
  const collector = spyOn(digest, "collectNotificationDigest").mockResolvedValue(synthetic);
  restoreDigest = () => { collector.mockRestore(); };
  await patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", enabled: true, webhookUrl: webhook } });
  const initial = await readNotifyState(config);
  initial.channels.feishu.dailyCutoffAt = "2026-12-06T02:00:00.000Z";
  await writeNotifyState(config, initial);
  let markStarted = () => {};
  const started = new Promise<void>(resolve => { markStarted = resolve; });
  let respond: (response: Response) => void = () => {};
  const response = new Promise<Response>(resolve => { respond = resolve; });
  fetchMock.mockImplementation(fetchImplementation(async () => { markStarted(); return response; }));
  const options = { listWorkspaces: () => [] };
  const signal = new AbortController().signal;
  const first = createLexorderDailyNotifier(config, options);
  const second = createLexorderDailyNotifier(config, options);
  const running = Promise.all([first(signal), second(signal)]);
  try {
    await Promise.race([started, running.then(() => { throw new Error("Expected a pending synthetic daily delivery"); })]);
    const pending = await readNotifyState(config);
    expect(pending.channels.feishu).toMatchObject({
      dailyDay: "2026-12-07", dailyCutoffAt: "2026-12-06T02:00:00.000Z", lastDelivery: { kind: "daily", status: "pending" },
    });
  } finally {
    respond(Response.json({ code: 0 }));
    await running;
  }
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const call = fetchMock.mock.calls[0];
  if (!call) throw new Error("Expected the synthetic daily webhook request");
  expect(String(call[1]?.body)).toContain("期限 1 项");
  expect(String(call[1]?.body)).not.toContain("合成案件甲");
  const sent = await readNotifyState(config);
  expect(sent.channels.feishu).toMatchObject({
    dailyDay: "2026-12-07", dailyCutoffAt: "2026-12-07T02:00:00.000Z", lastDelivery: { kind: "daily", status: "sent" },
  });
  await createLexorderDailyNotifier(config, options)(signal);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(await readNotifyState(config)).toEqual(sent);
});

test("daily checks before 09:00 Shanghai, in read-only or cancelled mode, or with no selected topics do not claim a day", async () => {
  const clock = spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-07T00:59:00.000Z"));
  restoreClock = () => { clock.mockRestore(); };
  await patchNotifySettings(config, { expectedRevision: 0, channel: { platform: "feishu", enabled: true, webhookUrl: webhook } });
  let enumerations = 0;
  const options = { listWorkspaces: () => { enumerations += 1; return []; } };
  const signal = new AbortController().signal;
  await createLexorderDailyNotifier(config, options)(signal);
  clock.mockReturnValue(Date.parse("2026-12-07T02:00:00.000Z"));
  await createLexorderDailyNotifier({ ...config, readOnly: true }, options)(signal);
  await createLexorderDailyNotifier({ ...config, projectStorageMigrating: true }, options)(signal);
  const cancelled = new AbortController();
  cancelled.abort("synthetic-cancellation");
  await createLexorderDailyNotifier(config, options)(cancelled.signal);
  await patchNotifySettings(config, {
    expectedRevision: 1, channel: { platform: "feishu", topics: { deadlines: false, hearings: false, matterUpdates: false } },
  });
  await createLexorderDailyNotifier(config, options)(signal);
  expect(enumerations).toBe(0);
  expect(fetchMock).not.toHaveBeenCalled();
  expect((await readNotifyState(config)).channels.feishu).toMatchObject({ dailyDay: null, attemptId: null, lastDelivery: null });
});
