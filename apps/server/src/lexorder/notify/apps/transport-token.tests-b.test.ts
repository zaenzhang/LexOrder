import { afterEach, expect, spyOn, test } from "bun:test";
import type { AppCredentials } from "./contracts.js";
import { AppApiError, AppTokenCache, credentialsKey, requestAppJson, type LoadedAppToken } from "./transport.js";

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function intercept(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const nativeFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(
    (input: RequestInfo | URL, init: RequestInit = {}) => Promise.resolve(handler(String(input), init)),
    { preconnect: nativeFetch.preconnect },
  ));
  cleanups.push(() => fetch.mockRestore());
  return fetch;
}

function deferred<T>() {
  let release = (_value: T) => {};
  const promise = new Promise<T>(resolve => { release = resolve; });
  return { promise, release };
}

const endpoint = "https://im.synthetic.invalid/synthetic-operation";
const credentials: AppCredentials = { platform: "feishu", appId: "synthetic-app", appSecret: "synthetic-secret" };

test("IM transport sends one JSON request with redirects disabled", async () => {
  const fetch = intercept((url, init) => {
    expect(url).toBe(endpoint);
    expect(init).toMatchObject({ method: "POST", redirect: "error", body: '{"title":"合成事项"}' });
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer synthetic-token");
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    return Response.json({ id: "synthetic-remote-id" });
  });
  expect(await requestAppJson(endpoint, { method: "POST", body: { title: "合成事项" },
    headers: { Authorization: "Bearer synthetic-token" } })).toEqual({ id: "synthetic-remote-id" });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("IM HTTP errors distinguish denied, expired, throttled and uncertain writes without exposing remote text", async () => {
  let status = 401;
  intercept(() => new Response("synthetic-secret-in-remote-error", { status }));
  const examples = [
    { status: 401, code: "token", uncertain: false }, { status: 403, code: "platform", uncertain: false },
    { status: 404, code: "http", uncertain: false }, { status: 429, code: "platform", uncertain: false },
    { status: 503, code: "http", uncertain: true },
  ];
  for (const example of examples) {
    status = example.status;
    const error: unknown = await requestAppJson(endpoint, { method: "POST", body: {} }).catch((failure: unknown) => failure);
    expect(error).toMatchObject({ name: "AppApiError", code: example.code, uncertain: example.uncertain });
    if (!(error instanceof Error)) throw new Error("Expected a locally authored error");
    expect(error.message).not.toContain("synthetic-secret");
    expect(error.message).not.toContain(endpoint);
  }
  await expect(requestAppJson(endpoint)).rejects.toMatchObject({ code: "http", uncertain: false });
  await expect(requestAppJson(endpoint, { method: "POST", tokenRequest: true, body: {} }))
    .rejects.toMatchObject({ code: "http", uncertain: false });
});

test("only a bounded, explicitly classified provider error marks an existing event as absent", async () => {
  let body: unknown = { code: 193001 };
  let classifications = 0;
  const classify = (value: Record<string, unknown>, status: number) => {
    classifications += 1;
    expect(status).toBe(404);
    return value.code === 193001 ? new AppApiError("remote_missing", "Synthetic event absent") : undefined;
  };
  intercept(() => Response.json(body, { status: 404 }));
  await expect(requestAppJson(endpoint, { method: "PATCH", body: {}, classifyFailure: classify }))
    .rejects.toMatchObject({ code: "remote_missing", uncertain: false });
  body = { code: 999, message: "synthetic remote detail" };
  await expect(requestAppJson(endpoint, { method: "PATCH", body: {}, classifyFailure: classify }))
    .rejects.toMatchObject({ code: "http", uncertain: false });
  body = { padding: "x".repeat(64 * 1024) };
  await expect(requestAppJson(endpoint, { method: "PATCH", body: {}, classifyFailure: classify }))
    .rejects.toMatchObject({ code: "http", uncertain: false });
  expect(classifications).toBe(2);
});

test("IM response limits and missing write responses preserve uncertainty without consuming unbounded data", async () => {
  let cancelled = 0;
  let response = new Response(new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(new Uint8Array(2 * 1024 * 1024 + 1)); },
    cancel() { cancelled += 1; },
  }));
  intercept(() => response);
  await expect(requestAppJson(endpoint, { method: "POST", body: {} }))
    .rejects.toMatchObject({ code: "invalid_response", uncertain: true });
  expect(cancelled).toBe(1);
  response = new Response(null, { status: 204 });
  await expect(requestAppJson(endpoint, { method: "POST", body: {} }))
    .rejects.toMatchObject({ code: "invalid_response", uncertain: true });
});

test("IM pre-cancellation does not dispatch a write or mark its outcome uncertain", async () => {
  const fetch = intercept(() => { throw new Error("A cancelled request must not reach fetch"); });
  const controller = new AbortController();
  controller.abort(new Error("Synthetic user cancellation"));
  await expect(requestAppJson(endpoint, { method: "POST", body: {}, signal: controller.signal }))
    .rejects.toMatchObject({ code: "cancelled", uncertain: false, message: "操作已取消，尚未向平台提交请求。" });
  expect(fetch).toHaveBeenCalledTimes(0);
});

test("IM cancellation after dispatch is uncertain only for business writes", async () => {
  const fetch = intercept((_url, init) => new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
  }));
  const examples: { method: "GET" | "POST"; tokenRequest: boolean; uncertain: boolean }[] = [
    { method: "POST", tokenRequest: false, uncertain: true },
    { method: "GET", tokenRequest: false, uncertain: false },
    { method: "POST", tokenRequest: true, uncertain: false },
  ];
  for (const example of examples) {
    const controller = new AbortController();
    const pending = requestAppJson(endpoint, { method: example.method, tokenRequest: example.tokenRequest, signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "cancelled", uncertain: example.uncertain });
  }
  expect(fetch).toHaveBeenCalledTimes(3);
});

test("IM's 15-second deadline aborts an in-flight write once and retains an uncertain outcome", async () => {
  const timeout = new AbortController();
  const deadline = spyOn(AbortSignal, "timeout").mockImplementation(milliseconds => {
    expect(milliseconds).toBe(15000);
    return timeout.signal;
  });
  cleanups.push(() => deadline.mockRestore());
  let dispatched: AbortSignal | null | undefined;
  const fetch = intercept((_url, init) => new Promise<Response>((_resolve, reject) => {
    dispatched = init.signal;
    init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
  }));
  const pending = requestAppJson(endpoint, { method: "POST", body: {} });
  timeout.abort(new DOMException("Synthetic timeout", "TimeoutError"));
  await expect(pending).rejects.toMatchObject({ code: "timeout", uncertain: true });
  expect(dispatched?.aborted).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("IM token refresh is shared by concurrent callers and cached without a second load", async () => {
  const cache = new AppTokenCache();
  const gate = deferred<LoadedAppToken>();
  let loads = 0;
  const loader = () => { loads += 1; return gate.promise; };
  const first = cache.get(credentials, loader);
  const second = cache.get(credentials, loader);
  await Promise.resolve();
  expect(loads).toBe(1);
  gate.release({ token: "synthetic-token", expiresIn: 3600 });
  expect(await Promise.all([first, second])).toEqual(["synthetic-token", "synthetic-token"]);
  expect(await cache.get(credentials, () => { throw new Error("Cached token must be reused"); })).toBe("synthetic-token");
});

test("IM token namespaces include platform, application and full credentials", async () => {
  const cache = new AppTokenCache();
  const identities: AppCredentials[] = [
    credentials, { ...credentials, appSecret: "synthetic-rotated-secret" },
    { ...credentials, appId: "synthetic-other-app" },
    { platform: "dingtalk", appId: "synthetic-app", appSecret: "synthetic-secret" },
    { platform: "wecom", corpId: "synthetic-corp", agentId: "100001", appSecret: "synthetic-secret" },
  ];
  expect(new Set(identities.map(credentialsKey)).size).toBe(identities.length);
  for (const [index, identity] of identities.entries()) {
    const expected = `synthetic-token-${index}`;
    expect(await cache.get(identity, async () => ({ token: expected, expiresIn: 3600 }))).toBe(expected);
  }
  expect(await cache.get(credentials, () => { throw new Error("Another app's refresh must not replace this token"); }))
    .toBe("synthetic-token-0");
});

test("an invalidated in-flight token refresh cannot repopulate the cache after a replacement", async () => {
  const cache = new AppTokenCache();
  const old = deferred<LoadedAppToken>();
  const pending = cache.get(credentials, () => old.promise);
  await Promise.resolve();
  cache.invalidate(credentials);
  expect(await cache.get(credentials, async () => ({ token: "synthetic-new-token", expiresIn: 3600 })))
    .toBe("synthetic-new-token");
  old.release({ token: "synthetic-old-token", expiresIn: 3600 });
  expect(await pending).toBe("synthetic-old-token");
  expect(await cache.get(credentials, () => { throw new Error("Late refresh must not evict the replacement"); }))
    .toBe("synthetic-new-token");
});

test("IM tokens refresh exactly at the early-expiry boundary", async () => {
  let now = 0;
  const clock = spyOn(Date, "now").mockImplementation(() => now);
  cleanups.push(() => clock.mockRestore());
  const cache = new AppTokenCache();
  let loads = 0;
  const loader = async () => ({ token: `synthetic-token-${++loads}`, expiresIn: 100 });
  expect(await cache.get(credentials, loader)).toBe("synthetic-token-1");
  now = 89999;
  expect(await cache.get(credentials, loader)).toBe("synthetic-token-1");
  now = 90000;
  expect(await cache.get(credentials, loader)).toBe("synthetic-token-2");
  expect(loads).toBe(2);
});

test("invalid or failed token loads are not retained and a later refresh can recover", async () => {
  const invalid: LoadedAppToken[] = [
    { token: "", expiresIn: 3600 }, { token: "synthetic-token", expiresIn: 0 },
    { token: "synthetic-token", expiresIn: -1 }, { token: "synthetic-token", expiresIn: Number.NaN },
  ];
  for (const value of invalid) {
    const cache = new AppTokenCache();
    await expect(cache.get(credentials, async () => value)).rejects.toMatchObject({ code: "invalid_response" });
    expect(await cache.get(credentials, async () => ({ token: "synthetic-recovered", expiresIn: 3600 }))).toBe("synthetic-recovered");
  }
  const cache = new AppTokenCache();
  const failure = new Error("Synthetic token endpoint failure");
  await expect(cache.get(credentials, async () => { throw failure; })).rejects.toBe(failure);
  expect(await cache.get(credentials, async () => ({ token: "synthetic-recovered", expiresIn: 3600 }))).toBe("synthetic-recovered");
});
