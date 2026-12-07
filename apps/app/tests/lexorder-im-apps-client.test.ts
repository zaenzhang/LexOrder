import { afterEach, expect, spyOn, test } from "bun:test";
import { createLegalworkServerClient, type LegalworkServerClient } from "../src/app/lib/legalwork-server";

import {
  getNotifyAppsSettings, importNotifyAppMessages, notifyAppsRequestError, notifyAppsSettingsKey,
  previewNotifyAppMessages, syncNotifyAppMatter, testNotifyApp, previewNotifyAppMatterSync, syncNotifyAppItem,
} from "../src/lexorder/notify/apps-client";

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

// Advance the real client's deadline callbacks without waiting minutes or
// replacing its request implementation. Native handles keep timer types intact.
function deadlineClock() {
  const nativeSetTimeout = globalThis.setTimeout;
  const nativeClearTimeout = globalThis.clearTimeout;
  const timers: { handle: ReturnType<typeof setTimeout>; due: number; active: boolean; run: () => void }[] = [];
  let now = 0;
  const schedule = spyOn(globalThis, "setTimeout").mockImplementation((callback, delay, ...args) => {
    if (typeof callback !== "function") throw new Error("Expected a timer callback");
    const handle = nativeSetTimeout(() => {}, 60_000);
    timers.push({ handle, due: now + (delay ?? 0), active: true, run: () => callback(...args) });
    return handle;
  });
  const cancel = spyOn(globalThis, "clearTimeout").mockImplementation((handle) => {
    for (const timer of timers) if (timer.handle === handle) timer.active = false;
    nativeClearTimeout(handle);
  });
  cleanups.push(() => {
    schedule.mockRestore();
    cancel.mockRestore();
    for (const timer of timers) nativeClearTimeout(timer.handle);
  });
  return {
    advance(milliseconds: number) {
      const target = now + milliseconds;
      for (;;) {
        const next = timers.filter(timer => timer.active && timer.due <= target).sort((a, b) => a.due - b.due)[0];
        if (!next) break;
        now = next.due;
        next.active = false;
        nativeClearTimeout(next.handle);
        next.run();
      }
      now = target;
    },
  };
}

function fixture() {
  const requests: { url: string; init: RequestInit; reply: (body: unknown) => void }[] = [];
  const originalFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(
    (input: RequestInfo | URL, init: RequestInit = {}) => new Promise<Response>((resolve, reject) => {
      const signal = init.signal;
      const abort = () => reject(signal?.reason ?? new DOMException("Request cancelled", "AbortError"));
      requests.push({
        url: String(input), init,
        reply(body) {
          signal?.removeEventListener("abort", abort);
          resolve(Response.json(body));
        },
      });
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
    }),
    { preconnect: originalFetch.preconnect },
  ));
  const warnings = spyOn(console, "warn").mockImplementation(() => {});
  cleanups.push(() => fetch.mockRestore(), () => warnings.mockRestore());
  const clock = deadlineClock();
  const client = createLegalworkServerClient({
    baseUrl: "http://im-client.invalid", token: "synthetic-client-token", hostToken: "synthetic-host-token",
  });
  function start(invoke: (client: LegalworkServerClient, signal: AbortSignal) => Promise<unknown>, signal = new AbortController().signal) {
    let settled = false;
    const result = invoke(client, signal).then(
      value => { settled = true; return { status: "fulfilled", value }; },
      reason => { settled = true; return { status: "rejected", reason }; },
    );
    const request = requests.at(-1);
    if (!request) throw new Error("Expected the actual client to call fetch");
    return { request, result, settled: () => settled };
  }
  return { clock, start, requests, client };
}

async function flush() {
  for (let turn = 0; turn < 8; turn++) await Promise.resolve();
}

const input = { platform: "feishu", expectedRevision: 3 } satisfies Parameters<typeof testNotifyApp>[1];
const operations: { name: string; timeout: number; suffix: string; invoke: (client: LegalworkServerClient, signal: AbortSignal) => Promise<unknown> }[] = [
  { name: "item preview", timeout: 30_000, suffix: "/workspaces/matter%2Fone/notify/apps/preview",
    invoke: (client, signal) => previewNotifyAppMatterSync(client, "matter/one", input, signal) },
  { name: "single item", timeout: 300_000, suffix: "/workspaces/matter%2Fone/notify/apps/sync-item",
    invoke: (client, signal) => syncNotifyAppItem(client, "matter/one", { ...input, sourceId: "a".repeat(64), sourceVersion: "b".repeat(64), operation: "event", targetKey: "c".repeat(64) }, signal) },
  { name: "sync", timeout: 300_000, suffix: "/workspaces/matter%2Fone/notify/apps/sync",
    invoke: (client, signal) => syncNotifyAppMatter(client, "matter/one", input, signal) },
  { name: "test", timeout: 45_000, suffix: "/notify/apps/test",
    invoke: (client, signal) => testNotifyApp(client, input, signal) },
  { name: "preview", timeout: 45_000, suffix: "/workspaces/matter%2Fone/notify/apps/messages/preview",
    invoke: (client, signal) => previewNotifyAppMessages(client, "matter/one", { ...input, groupId: "synthetic-group" }, signal) },
  { name: "import", timeout: 45_000, suffix: "/workspaces/matter%2Fone/notify/apps/messages/import",
    invoke: (client, signal) => importNotifyAppMessages(client, "matter/one", { ...input, snapshotId: "00000000-0000-4000-8000-000000000001" }, signal) },
];

for (const operation of operations) {
  test(`IM ${operation.name} uses its requested deadline with host credentials and encoded workspace IDs`, async () => {
    const { clock, start, requests } = fixture();
    const pending = start(operation.invoke);
    expect(pending.request.url).toBe("http://im-client.invalid/lexorder" + operation.suffix);
    expect(new Headers(pending.request.init.headers).get("x-legalwork-host-token")).toBe("synthetic-host-token");
    expect(pending.request.init.method).toBe("POST");
    expect(JSON.parse(String(pending.request.init.body))).toMatchObject(input);
    clock.advance(operation.timeout - 1);
    await flush();
    expect(pending.settled()).toBe(false);
    clock.advance(1);
    expect((await pending.result).status).toBe("rejected");
    expect(pending.request.init.signal?.aborted).toBe(true);
    expect(requests).toHaveLength(1);
  });

  test(`IM ${operation.name} still forwards caller cancellation without retry`, async () => {
    const { clock, start, requests } = fixture();
    const controller = new AbortController();
    const pending = start(operation.invoke, controller.signal);
    clock.advance(15_000);
    await flush();
    expect(pending.settled()).toBe(false);
    const reason = new DOMException("Synthetic cancellation", "AbortError");
    controller.abort(reason);
    expect(await pending.result).toEqual({ status: "rejected", reason });
    expect(pending.request.init.signal?.aborted).toBe(true);
    expect(requests).toHaveLength(1);
  });
}

test("IM settings reads can complete after ten seconds and cache keys separate server credentials", async () => {
  const { clock, start, client } = fixture();
  const pending = start(getNotifyAppsSettings);
  clock.advance(15_000);
  await flush();
  expect(pending.settled()).toBe(false);
  pending.request.reply({ revision: 3, channels: [] });
  expect(await pending.result).toEqual({ status: "fulfilled", value: { revision: 3, channels: [] } });
  const otherHost = createLegalworkServerClient({ baseUrl: "http://im-client.invalid", hostToken: "different-synthetic-host" });
  const otherServer = createLegalworkServerClient({ baseUrl: "http://other-im-client.invalid", hostToken: "synthetic-host-token" });
  expect(notifyAppsSettingsKey(client)).not.toEqual(notifyAppsSettingsKey(otherHost));
  expect(notifyAppsSettingsKey(client)).not.toEqual(notifyAppsSettingsKey(otherServer));
});

test("IM errors do not render transport secrets and distinguish uncertain writes", () => {
  const failure = new Error("Synthetic provider rejected secret=do-not-display");
  expect(notifyAppsRequestError(failure)).not.toContain("do-not-display");
  expect(notifyAppsRequestError(failure, true)).not.toContain("do-not-display");
  expect(notifyAppsRequestError(failure, true)).not.toBe(notifyAppsRequestError(failure));
});
