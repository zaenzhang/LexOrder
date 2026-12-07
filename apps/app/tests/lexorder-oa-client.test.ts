import { afterEach, expect, spyOn, test } from "bun:test";
import { createLegalworkServerClient } from "../src/app/lib/legalwork-server";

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
    baseUrl: "http://oa-client.invalid", token: "synthetic-client-token", hostToken: "synthetic-host-token",
  });
  function start(path: string, options: Parameters<typeof client.lexorder>[1] = {}) {
    let settled = false;
    const result = client.lexorder(path, options).then(
      value => { settled = true; return { status: "fulfilled", value }; },
      reason => { settled = true; return { status: "rejected", reason }; },
    );
    const request = requests.at(-1);
    if (!request) throw new Error("Expected the actual client to call fetch");
    return { request, result, settled: () => settled };
  }
  return { clock, start, requests };
}

async function flush() {
  for (let turn = 0; turn < 8; turn++) await Promise.resolve();
}

const longOperations = ["/oa/push", "/oa/pull", "/oa/bind", "/oa/conflicts/conflict-1/resolve"];

test.each(longOperations)("OA %s can complete after the ordinary ten-second deadline", async (path) => {
  const { clock, start, requests } = fixture();
  const controller = new AbortController();
  const body = { expectedRevision: "synthetic-revision", requestId: "same-request-on-retry" };
  const pending = start(path, { method: "POST", body, signal: controller.signal });
  clock.advance(30_001);
  await flush();
  expect(pending.settled()).toBe(false);
  expect(pending.request.init.signal).toBe(controller.signal);
  expect(pending.request.init.signal?.aborted).toBe(false);
  expect(pending.request.url).toBe("http://oa-client.invalid/lexorder" + path);
  expect(pending.request.init.method).toBe("POST");
  expect(JSON.parse(String(pending.request.init.body))).toEqual(body);
  expect(new Headers(pending.request.init.headers).get("X-LegalWork-Host-Token")).toBe("synthetic-host-token");
  pending.request.reply({ ok: true });
  expect(await pending.result).toEqual({ status: "fulfilled", value: { ok: true } });
  expect(requests).toHaveLength(1);
});

test.each(longOperations)("OA %s still propagates caller cancellation without retrying", async (path) => {
  const { clock, start, requests } = fixture();
  const controller = new AbortController();
  const pending = start(path, { method: "POST", signal: controller.signal });
  clock.advance(15_000);
  await flush();
  expect(pending.settled()).toBe(false);
  const reason = new DOMException("Synthetic user cancellation", "AbortError");
  controller.abort(reason);
  expect(await pending.result).toEqual({ status: "rejected", reason });
  expect(pending.request.init.signal?.aborted).toBe(true);
  expect(requests).toHaveLength(1);
});

test("OA reads, settings saves and other paths retain the ten-second deadline", async () => {
  const { clock, start } = fixture();
  const cases: { path: string; method: "GET" | "PUT" | "POST" }[] = [
    { path: "/oa/history", method: "GET" },
    { path: "/oa/settings", method: "GET" },
    { path: "/oa/settings", method: "PUT" },
    { path: "/oa/conflicts/conflict-1", method: "GET" },
    { path: "/oa/push-preview", method: "POST" },
  ];
  for (const entry of cases) {
    const pending = start(entry.path, { method: entry.method });
    clock.advance(9_999);
    await flush();
    expect(pending.settled()).toBe(false);
    clock.advance(1);
    const result = await pending.result;
    expect(result.status).toBe("rejected");
    expect(pending.request.init.signal?.aborted).toBe(true);
  }
});

test("OA wiring preserves existing engine, mail and unbounded Lexorder waits", async () => {
  const { clock, start } = fixture();
  for (const entry of [
    { path: "/workspaces/matter-1/engine/call", budget: 180_000 },
    { path: "/workspaces/matter-1/mail/import", budget: 300_000 },
  ]) {
    const pending = start(entry.path, { method: "POST" });
    clock.advance(entry.budget - 1);
    await flush();
    expect(pending.settled()).toBe(false);
    expect(pending.request.init.signal?.aborted).toBe(false);
    clock.advance(1);
    expect((await pending.result).status).toBe("rejected");
    expect(pending.request.init.signal?.aborted).toBe(true);
  }
  for (const path of ["/ledger/import", "/workspaces/matter-1/sessions/session-1/cite-check/workbench"]) {
    const controller = new AbortController();
    const pending = start(path, { method: "POST", signal: controller.signal });
    clock.advance(600_000);
    await flush();
    expect(pending.settled()).toBe(false);
    expect(pending.request.init.signal).toBe(controller.signal);
    pending.request.reply({ ok: true });
    expect(await pending.result).toEqual({ status: "fulfilled", value: { ok: true } });
  }
});
