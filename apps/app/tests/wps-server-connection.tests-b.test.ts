import { afterEach, expect, mock, spyOn, test } from "bun:test";
import type { LegalworkServerSettings } from "../src/app/lib/legalwork-server";

let savedSettings: LegalworkServerSettings = {};
let persistWrites = true;
const settingsWrites: LegalworkServerSettings[] = [];
const cleanups: (() => void)[] = [];

// Test the WPS protocol independently of desktop storage and IPC. The normal
// app test runner gives this module mock its own file worker.
mock.module("@/app/lib/legalwork-server", () => ({
  readLegalworkServerSettings(): LegalworkServerSettings { return { ...savedSettings }; },
  writeLegalworkServerSettings(settings: LegalworkServerSettings) {
    settingsWrites.push({ ...settings });
    if (persistWrites) savedSettings = { ...settings };
  },
}));
const { connectWpsServer, consumeLaunchCredential } = await import("../src/lexorder/wps-addin/server-connection");

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
  savedSettings = {};
  settingsWrites.length = 0;
  persistWrites = true;
});

const origin = "https://localhost:47443";
const launch = "s".repeat(64);
const officeToken = "office_synthetic_wps_token";
function defaultResponse(path: string): Response {
  if (path === "/word-addin/bootstrap") return Response.json({ app: "legalwork-server" });
  if (path === "/word-addin/session") return Response.json({ token: officeToken });
  if (path === "/whoami") return Response.json({ scope: "collaborator" });
  throw new Error("Unexpected synthetic WPS path");
}

function fixture(initial: LegalworkServerSettings = {}) {
  savedSettings = { ...initial };
  settingsWrites.length = 0;
  persistWrites = true;
  const requests: { path: string; init: RequestInit }[] = [];
  const state: { respond: (path: string, init: RequestInit) => Response | Promise<Response> } = { respond: defaultResponse };
  const nativeFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(
    (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = String(input);
      requests.push({ path, init });
      return Promise.resolve(state.respond(path, init));
    },
    { preconnect: nativeFetch.preconnect },
  ));
  cleanups.push(() => fetch.mockRestore());
  const location = { origin, hash: "", pathname: "/word-addin/wps/taskpane.html", search: "" };
  const replacements: string[] = [];
  let now = 0, nextTimer = 0;
  const timers: { id: number; due: number; active: boolean; callback: () => void }[] = [];
  const hostWindow = {
    location,
    history: {
      replaceState(_data: unknown, _unused: string, url: string) {
        replacements.push(url);
        const next = new URL(url, origin);
        location.hash = next.hash;
        location.pathname = next.pathname;
        location.search = next.search;
      },
    },
    setTimeout(callback: () => void, delay: number) {
      const id = ++nextTimer;
      timers.push({ id, due: now + delay, active: true, callback });
      return id;
    },
    clearTimeout(id: number) {
      const timer = timers.find(item => item.id === id);
      if (timer) timer.active = false;
    },
  };
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: hostWindow });
  cleanups.push(() => {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  });
  function advance(milliseconds: number) {
    const target = now + milliseconds;
    for (;;) {
      const next = timers.filter(timer => timer.active && timer.due <= target).sort((a, b) => a.due - b.due)[0];
      if (!next) break;
      now = next.due;
      next.active = false;
      next.callback();
    }
    now = target;
  }
  return { state, requests, location, replacements, timers, advance, writes: settingsWrites };
}

function deferred() {
  let release = () => {};
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

type ConnectionOutcome = { status: "fulfilled" } | { status: "rejected"; error: unknown };
function observe(promise: Promise<void>) {
  const state: { outcome?: ConnectionOutcome } = {};
  const done = promise.then(
    (): ConnectionOutcome => { state.outcome = { status: "fulfilled" }; return state.outcome; },
    (error: unknown): ConnectionOutcome => { state.outcome = { status: "rejected", error }; return state.outcome; },
  );
  return { state, done };
}

async function flush() {
  for (let turn = 0; turn < 12; turn += 1) await Promise.resolve();
}

test("WPS consumes the host launch fragment without deleting unrelated navigation state", () => {
  const host = fixture();
  host.location.hash = `#view=synthetic&office_launch=${launch}&keep=1`;
  host.location.search = "?mode=synthetic";
  expect(consumeLaunchCredential()).toBe(launch);
  expect(host.replacements).toEqual(["/word-addin/wps/taskpane.html?mode=synthetic#view=synthetic&keep=1"]);
  expect(consumeLaunchCredential()).toBe("");
  expect(host.replacements).toHaveLength(1);
  expect(host.requests).toEqual([]);
  expect(host.writes).toEqual([]);
});

test("WPS bootstraps and exchanges a connection code for an origin-scoped office credential", async () => {
  const host = fixture();
  await connectWpsServer(`  ${launch}  `);
  expect(host.requests.map(request => request.path)).toEqual(["/word-addin/bootstrap", "/word-addin/session"]);
  expect(host.requests.every(request => request.init.cache === "no-store" && request.init.redirect === "error")).toBe(true);
  expect(host.requests[1]?.init.method).toBe("POST");
  expect(new Headers(host.requests[1]?.init.headers).get("x-legalwork-office-launch")).toBe(launch);
  expect(host.requests[1]?.init.body).toBeUndefined();
  expect(host.writes).toEqual([{ urlOverride: origin, token: officeToken }]);
  expect(JSON.stringify(host.writes)).not.toContain(launch);
  expect(host.timers.every(timer => !timer.active)).toBe(true);
});

test("a valid office credential from the current origin is checked and reused without another session", async () => {
  const host = fixture({ urlOverride: origin, token: "office_synthetic_existing", hostToken: "synthetic-old-host" });
  await connectWpsServer();
  expect(host.requests.map(request => request.path)).toEqual(["/word-addin/bootstrap", "/whoami"]);
  expect(new Headers(host.requests[1]?.init.headers).get("authorization")).toBe("Bearer office_synthetic_existing");
  expect(host.writes).toEqual([{ urlOverride: origin, token: "office_synthetic_existing" }]);
  expect(JSON.stringify(host.requests)).not.toContain("synthetic-old-host");
});

test("WPS never reuses another server's credential or a general host/client token", async () => {
  const examples: LegalworkServerSettings[] = [
    { urlOverride: "https://localhost:47444", token: "office_other_server" },
    { urlOverride: "https://127.0.0.1:47443", token: "office_other_origin" },
    { urlOverride: "http://localhost:47443", token: "office_other_protocol" },
    { urlOverride: origin, token: "synthetic_general_token", hostToken: "synthetic_host_token" },
  ];
  for (const settings of examples) {
    const host = fixture(settings);
    await connectWpsServer(launch);
    expect(host.requests.map(request => request.path)).toEqual(["/word-addin/bootstrap", "/word-addin/session"]);
    expect(host.requests.every(request => new Headers(request.init.headers).get("authorization") === null)).toBe(true);
    expect(host.writes).toEqual([{ urlOverride: origin, token: officeToken }]);
  }
});

test("an expired office credential falls back to a fresh session without reusing its value", async () => {
  const host = fixture({ urlOverride: origin, token: "office_synthetic_expired" });
  host.state.respond = path => path === "/whoami" ? new Response(null, { status: 401 }) : defaultResponse(path);
  await connectWpsServer(launch);
  expect(host.requests.map(request => request.path)).toEqual(["/word-addin/bootstrap", "/whoami", "/word-addin/session"]);
  expect(new Headers(host.requests[2]?.init.headers).get("authorization")).toBeNull();
  expect(host.writes).toEqual([{ urlOverride: origin, token: officeToken }]);
});

test("missing and malformed connection codes never reach the session endpoint", async () => {
  for (const value of ["", "short", "s".repeat(63), "?".repeat(64)]) {
    const host = fixture();
    await expect(connectWpsServer(value)).rejects.toThrow(value ? "本机连接码格式不正确" : "首次使用请填写本机连接码");
    expect(host.requests.map(request => request.path)).toEqual(["/word-addin/bootstrap"]);
    expect(host.writes).toEqual([]);
  }
});

test("invalid bootstrap metadata, malformed JSON and non-office session tokens are rejected without persistence", async () => {
  const scenarios = [
    { response: () => new Response(null, { status: 503 }), path: "/word-addin/bootstrap", message: "本机加载项服务尚未启用" },
    { response: () => Response.json({ app: "synthetic-other-server" }), path: "/word-addin/bootstrap", message: "当前地址不是律迹加载项服务" },
    { response: () => new Response("synthetic-not-json"), path: "/word-addin/bootstrap", message: "本机服务返回的连接信息无效" },
    { response: () => Response.json({ token: "synthetic-general-token" }), path: "/word-addin/session", message: "本机服务返回的连接信息无效" },
  ];
  for (const scenario of scenarios) {
    const host = fixture();
    host.state.respond = path => path === scenario.path ? scenario.response() : defaultResponse(path);
    await expect(connectWpsServer(launch)).rejects.toThrow(scenario.message);
    expect(host.writes).toEqual([]);
  }
});

test("session errors use local explanations for expired codes, wrong origins and server failures", async () => {
  const scenarios = [
    { status: 401, message: "连接码已失效或不属于此本机服务" },
    { status: 403, message: "加载项页面与本机服务的地址不一致" },
    { status: 503, message: "本机服务暂时无法建立连接" },
  ];
  for (const scenario of scenarios) {
    const host = fixture();
    host.state.respond = path => path === "/word-addin/session"
      ? new Response("synthetic private upstream text", { status: scenario.status }) : defaultResponse(path);
    await expect(connectWpsServer(launch)).rejects.toThrow(scenario.message);
    expect(host.writes).toEqual([]);
  }
});

test("a blocked local credential write is detected instead of reporting a successful connection", async () => {
  const host = fixture();
  persistWrites = false;
  await expect(connectWpsServer(launch)).rejects.toThrow("WPS 未能保存连接信息");
  expect(host.writes).toEqual([{ urlOverride: origin, token: officeToken }]);
  expect(savedSettings.token).toBeUndefined();
});

test("WPS aborts a pending response-header request at its 12-second deadline", async () => {
  const host = fixture();
  const dispatched: { signal?: AbortSignal | null } = {};
  host.state.respond = (_path, init) => new Promise<Response>((_resolve, reject) => {
    dispatched.signal = init.signal;
    init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
  });
  const pending = connectWpsServer(launch);
  host.advance(11999);
  expect(dispatched.signal?.aborted).toBe(false);
  host.advance(1);
  await expect(pending).rejects.toThrow("无法连接本机律迹服务");
  expect(dispatched.signal?.aborted).toBe(true);
  expect(host.requests).toHaveLength(1);
  expect(host.writes).toEqual([]);
  expect(host.timers.every(timer => !timer.active)).toBe(true);
});

async function expectBodyDeadline(path: "/word-addin/bootstrap" | "/word-addin/session") {
  const host = fixture();
  const reading = deferred();
  let releaseBody = () => {};
  host.state.respond = (requested, init) => {
    if (requested !== path) return defaultResponse(requested);
    let ended = false;
    let removeAbort = () => {};
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const abort = () => {
          if (ended) return;
          ended = true;
          controller.error(init.signal?.reason ?? new DOMException("Synthetic timeout", "AbortError"));
        };
        init.signal?.addEventListener("abort", abort, { once: true });
        removeAbort = () => init.signal?.removeEventListener("abort", abort);
        releaseBody = () => {
          removeAbort();
          if (ended) return;
          ended = true;
          controller.enqueue(new TextEncoder().encode(JSON.stringify(path === "/word-addin/bootstrap"
            ? { app: "legalwork-server" } : { token: officeToken })));
          controller.close();
        };
      },
      pull() { reading.release(); },
      cancel() { ended = true; removeAbort(); },
    }, { highWaterMark: 0 });
    return new Response(body, { headers: { "Content-Type": "application/json" } });
  };
  const observed = observe(connectWpsServer(launch));
  try {
    await Promise.race([reading.promise, observed.done.then(() => { throw new Error("WPS finished before reading the synthetic body"); })]);
    host.advance(12000);
    await flush();
    // TESTSB-WPS-01: currently expected to fail by static review. localRequest
    // clears its timer at response headers, leaving connectionJson unbounded.
    // The assertion expresses the required behavior, not the current defect.
    expect(observed.state.outcome?.status).toBe("rejected");
    expect(host.writes).toEqual([]);
  } finally {
    // Even when the regression assertion fails, unblock JSON and finish all
    // promises. This test never waits a real 12 seconds or leaves a hung stream.
    releaseBody();
    await observed.done;
  }
}

test("TESTSB-WPS-01: bootstrap JSON must remain within the connection deadline after response headers", async () => {
  await expectBodyDeadline("/word-addin/bootstrap");
});

test("TESTSB-WPS-01: session JSON must remain within the connection deadline after response headers", async () => {
  await expectBodyDeadline("/word-addin/session");
});
