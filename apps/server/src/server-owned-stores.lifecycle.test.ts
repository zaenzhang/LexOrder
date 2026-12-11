import { expect, spyOn, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { ScheduledTaskStore } from "./scheduled-tasks/store.js";
import { MainAssistant } from "./main-assistant.js";
import { AssistantDelegations, type DelegationExecutor } from "./assistant-delegations.js";
import { AssistantPush, RegistrationSchema } from "./push/service.js";
import { AssistantSessionQueue, type AssistantQueueExecutor } from "./assistant-session-queue.js";
import type { PushTransport } from "./push/apns.js";
import { assistantProactivityStore, closeAssistantProactivityStore } from "./assistant-proactivity-store.js";
import { calendarStore, closeCalendarStore } from "./calendar/store.js";
import { watchCalendarReminders } from "./calendar/reminder-watch.js";
import * as calendarService from "./calendar/service.js";
import { closeMirrorStore, mirrorStore, rearrange, type MirrorKind } from "./legal-storage/mirror-engine.js";
import type { ServerConfig } from "./types.js";
import { closeProjectSyncStore, projectSyncStore } from "./project-sync-store.js";

const executor: DelegationExecutor = {
  result: async () => null, destination: async () => ({ workspaceId: "project", sessionId: "source" }),
  idle: async () => true, hasMessage: async () => false, send: async () => {},
};
const delegation = { workspaceId: "project", sessionId: "delegated", sourceWorkspaceId: "project", sourceSessionId: "source", title: "Synthetic work", scope: "synthetic", model: null };
const registration = RegistrationSchema.parse({ token: "a".repeat(64), environment: "sandbox", replies: true, approvals: true, sounds: true, previews: true, visibleTab: -1 });
const queueExecutor: AssistantQueueExecutor = { inspect: async () => ({ busy: true, pending: false, interrupted: false }), hasMessage: async () => false, send: async () => {}, abort: async () => {} };
const provider = (): PushTransport => ({ environment: "sandbox", send: async () => ({ status: 200 }), close: () => {} });
function configFor(root: string): ServerConfig {
  return {
    host: "127.0.0.1", port: 0, token: "fixture", hostToken: "fixture-host", configPath: join(root, "server.json"),
    workspaces: [], authorizedRoots: [], approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], readOnly: false,
    startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "pretty", logRequests: false,
  };
}
async function removeProfile(root: string) {
  if (resolve(dirname(root)) !== resolve(tmpdir()) || !basename(root).startsWith("owned-store-life-")) throw new Error("Unexpected lifecycle fixture path.");
  await rm(root, { recursive: true, force: true });
}
const turn = () => new Promise<void>(done => setImmediate(done));

async function openOwners(config: ServerConfig, path: string) {
  const scheduled = await ScheduledTaskStore.open(path);
  const assistant = await MainAssistant.open(config, path, workspace => ({
    list: async () => [], get: async () => null,
    create: async title => ({ id: "synthetic", title, directory: workspace.path, time: {} }),
  }));
  const delegations = await AssistantDelegations.open(path, executor);
  const push = await AssistantPush.open(path, async () => [], async () => true, { provider: provider() });
  const queue = await AssistantSessionQueue.open(path, queueExecutor);
  const proactivity = await assistantProactivityStore(config);
  const calendar = await calendarStore(config);
  const mirrors = await mirrorStore(config);
  const projects = await projectSyncStore(config);
  const close = async () => {
    await Promise.all([assistant.close(), delegations.close(), push.close(), queue.close()]);
    scheduled.close();
    await Promise.all([closeAssistantProactivityStore(config), closeCalendarStore(config), closeMirrorStore(config), closeProjectSyncStore(config)]);
  };
  return { scheduled, assistant, delegations, push, queue, proactivity, calendar, mirrors, projects, close };
}

test("server-owned stores release a profile immediately, reopen their data and evict their cached handles", async () => {
  const root = await mkdtemp(join(tmpdir(), "owned-store-life-")), config = configFor(root), path = join(root, "runtime.sqlite");
  const previous = process.env.LEGALWORK_RUNTIME_DB;
  process.env.LEGALWORK_RUNTIME_DB = path;
  let owned: Awaited<ReturnType<typeof openOwners>> | undefined;
  try {
    owned = await openOwners(config, path);
    const scheduled = owned.scheduled.create("project", { title: "Synthetic schedule", prompt: "Check synthetic material", sessionId: null, schedule: { kind: "once", startAt: "2099-01-01T10:00:00Z", timeZone: "UTC" } });
    owned.assistant.updateSettings({ ...owned.assistant.settings(), systemPromptAddition: "Synthetic assistant setting" });
    owned.delegations.track(delegation);
    owned.push.register("phone", "owner", registration);
    await owned.queue.submit({ workspaceId: "project", sessionId: "source" }, "Synthetic follow-up", { scope: "owner" });
    owned.proactivity.updateScratchpad({ text: "Synthetic follow-up", revision: 0 });
    const item = owned.calendar.create("project", { title: "Synthetic calendar", start: "2099-01-01" });
    owned.mirrors.addMirror("synthetic-folder", "lifecycle");
    owned.mirrors.saveRound("synthetic-folder", { pending: 2, settled: false });
    owned.projects.ownCopy("project", "firm-project", join(root, "documents"));
    const first = owned;
    await first.close();
    await first.close();
    owned = await openOwners(config, path);
    expect(owned.scheduled.get("project", scheduled.id).title).toBe("Synthetic schedule");
    expect(owned.assistant.settings().systemPromptAddition).toBe("Synthetic assistant setting");
    expect(owned.delegations.list("project")).toHaveLength(1);
    const reopened = owned;
    expect(() => reopened.push.register("phone", "another-owner", registration)).toThrow("another account");
    expect(owned.queue.list({ workspaceId: "project", sessionId: "source" })).toHaveLength(1);
    expect(owned.proactivity.scratchpad().text).toBe("Synthetic follow-up");
    expect(owned.calendar.list("project").find(current => current.id === item.id)?.title).toBe("Synthetic calendar");
    expect(owned.mirrors.mirror("synthetic-folder")?.pending).toBe(2);
    expect(owned.projects.ownedCopy("project")).toMatchObject({ projectId: "firm-project" });
    expect(owned.proactivity).not.toBe(first.proactivity);
    expect(owned.calendar).not.toBe(first.calendar);
    expect(owned.mirrors).not.toBe(first.mirrors);
    expect(owned.projects).not.toBe(first.projects);
  } finally {
    await owned?.close();
    if (previous === undefined) delete process.env.LEGALWORK_RUNTIME_DB; else process.env.LEGALWORK_RUNTIME_DB = previous;
    await removeProfile(root);
  }
});

test("closing cached owners without an opened store creates no database", async () => {
  const root = await mkdtemp(join(tmpdir(), "owned-store-life-")), config = configFor(root);
  try {
    await Promise.all([closeAssistantProactivityStore(config), closeCalendarStore(config), closeMirrorStore(config), closeProjectSyncStore(config)]);
    expect(await readdir(root)).toEqual([]);
  } finally { await removeProfile(root); }
});

test("assistant close waits for its running day callback", async () => {
  const root = await mkdtemp(join(tmpdir(), "owned-store-life-")), entered = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
  const assistant = await MainAssistant.open(configFor(root), join(root, "runtime.sqlite"), () => ({ list: async () => [], get: async () => null, create: async () => { throw new Error("No session is needed."); } }));
  try {
    assistant.start(async () => { entered.resolve(); await finish.promise; });
    await entered.promise;
    let closed = false;
    const closing = assistant.close().then(() => { closed = true; });
    await turn();
    expect(closed).toBe(false);
    finish.resolve();
    await closing;
  } finally { finish.resolve(); await assistant.close(); await removeProfile(root); }
});

test("delegation close waits for the current result read", async () => {
  const root = await mkdtemp(join(tmpdir(), "owned-store-life-")), entered = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
  const delegations = await AssistantDelegations.open(join(root, "runtime.sqlite"), { ...executor, result: async () => { entered.resolve(); await finish.promise; return null; } });
  try {
    delegations.track(delegation);
    delegations.start();
    await entered.promise;
    let closed = false;
    const closing = delegations.close().then(() => { closed = true; });
    await turn();
    expect(closed).toBe(false);
    finish.resolve();
    await closing;
  } finally { finish.resolve(); await delegations.close(); await removeProfile(root); }
});

test("push close waits for a sent request before closing its provider and SQLite", async () => {
  const root = await mkdtemp(join(tmpdir(), "owned-store-life-")), entered = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
  let providerCloses = 0;
  const push = await AssistantPush.open(join(root, "runtime.sqlite"), async () => [], async () => true, { provider: {
    environment: "sandbox", send: async () => { entered.resolve(); await finish.promise; return { status: 200 }; }, close: () => { providerCloses++; },
  } });
  try {
    push.register("phone", "owner", registration);
    push.test("phone", "owner", 0);
    const stop = push.start();
    await entered.promise;
    let closed = false;
    const closing = push.close().then(() => { closed = true; });
    await turn();
    expect(closed).toBe(false);
    expect(providerCloses).toBe(0);
    finish.resolve();
    await closing;
    await stop();
    expect(providerCloses).toBe(1);
  } finally { finish.resolve(); await push.close(); await removeProfile(root); }
});

test("session queue close drains a submission lock and refuses later ticks", async () => {
  const root = await mkdtemp(join(tmpdir(), "owned-store-life-")), entered = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
  const path = join(root, "runtime.sqlite"), target = { workspaceId: "project", sessionId: "source" };
  const queue = await AssistantSessionQueue.open(path, { ...queueExecutor, inspect: async () => { entered.resolve(); await finish.promise; return { busy: true, pending: false, interrupted: false }; } });
  try {
    const submission = queue.submit(target, "Synthetic in-flight follow-up", { scope: "owner" });
    await entered.promise;
    let closed = false;
    const closing = queue.close().then(() => { closed = true; });
    await turn();
    expect(closed).toBe(false);
    finish.resolve();
    await submission;
    await closing;
    await queue.tick();
    const reopened = await AssistantSessionQueue.open(path, queueExecutor);
    try { expect(reopened.list(target)).toHaveLength(1); } finally { await reopened.close(); }
  } finally { finish.resolve(); await queue.close(); await removeProfile(root); }
});

test("calendar reminder stop drains a scan before its store can close", async () => {
  const root = await mkdtemp(join(tmpdir(), "owned-store-life-")), config = configFor(root), entered = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
  config.workspaces.push({ id: "project", name: "Synthetic", path: root, preset: "starter", workspaceType: "local" });
  const visible = spyOn(calendarService, "calendarVisible").mockImplementation(async () => { entered.resolve(); await finish.promise; return true; });
  const stop = watchCalendarReminders(config);
  try {
    await entered.promise;
    let stopped = false;
    const stopping = stop().then(() => { stopped = true; });
    await turn();
    expect(stopped).toBe(false);
    finish.resolve();
    await stopping;
  } finally { finish.resolve(); await stop(); visible.mockRestore(); await closeCalendarStore(config); await removeProfile(root); }
});

test("mirror close drains an unfinished arrangement and prevents it from starting mirrors", async () => {
  const root = await mkdtemp(join(tmpdir(), "owned-store-life-")), config = configFor(root), entered = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
  const kind: MirrorKind = {
    name: "lifecycle", root: () => join(root, "mirrors"), stateDir: (_config, id) => join(root, "state", id),
    open: async () => { throw new Error("A stopped arrangement must not open a mirror."); },
  };
  rearrange(kind, config, "synthetic", async () => { entered.resolve(); await finish.promise; return new Set(["synthetic-folder"]); });
  try {
    await entered.promise;
    let closed = false;
    const closing = closeMirrorStore(config).then(() => { closed = true; });
    await turn();
    expect(closed).toBe(false);
    finish.resolve();
    await closing;
    expect((await mirrorStore(config)).mirrorIds(kind.name)).toEqual([]);
  } finally { finish.resolve(); await closeMirrorStore(config); await removeProfile(root); }
});

test("mirror close waits for a running remote read before closing its database", async () => {
  const root = await mkdtemp(join(tmpdir(), "owned-store-life-")), config = configFor(root), entered = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
  const kind: MirrorKind = {
    name: "lifecycle", root: () => join(root, "mirrors"), stateDir: (_config, id) => join(root, "state", id),
    open: async () => { entered.resolve(); await finish.promise; throw new Error("Synthetic interrupted remote read"); },
  };
  rearrange(kind, config, "synthetic", async () => new Set(["synthetic-folder"]));
  try {
    await entered.promise;
    let closed = false;
    const closing = closeMirrorStore(config).then(() => { closed = true; });
    await turn();
    expect(closed).toBe(false);
    finish.resolve();
    await closing;
  } finally { finish.resolve(); await closeMirrorStore(config); await removeProfile(root); }
});
