import { afterEach, expect, spyOn, test } from "bun:test";
import { createHash, createHmac } from "node:crypto";
import type { OaSettings } from "./settings.js";
import { requestOa } from "./transport.js";

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function settings(auth: Partial<OaSettings["auth"]> = {}): OaSettings {
  return {
    version: 1, revision: 1, enabled: true, baseUrl: "https://oa.synthetic.invalid",
    pushPath: "/cases/{id}", pullPath: "/cases", pushMethod: "PUT", pushEnabled: true, pullEnabled: true,
    intervalMinutes: 30, mappingId: "generic-rest", timeoutSeconds: 30, maxAttempts: 3,
    auth: { kind: "none", username: "", headerName: "X-Synthetic-Key", keyId: "",
      signatureHeader: "X-Synthetic-Signature", timestampHeader: "X-Synthetic-Timestamp", secret: "", ...auth },
  };
}

function intercept(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const nativeFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(
    (input: RequestInfo | URL, init: RequestInit = {}) => Promise.resolve(handler(String(input), init)),
    { preconnect: nativeFetch.preconnect },
  ));
  cleanups.push(() => fetch.mockRestore());
  return fetch;
}

const endpoint = new URL("https://oa.synthetic.invalid/cases/synthetic-case?version=1");
const signal = () => new AbortController().signal;

test("OA auth modes preserve the JSON body, idempotency key and redirect boundary", async () => {
  const observed: RequestInit[] = [];
  intercept((_url, init) => { observed.push(init); return new Response(null, { status: 204 }); });
  const variants: { auth: Partial<OaSettings["auth"]>; header: string; expected: string | null }[] = [
    { auth: { kind: "none" }, header: "authorization", expected: null },
    { auth: { kind: "bearer", secret: "synthetic-token" }, header: "authorization", expected: "Bearer synthetic-token" },
    { auth: { kind: "basic", username: "user", secret: "pass" }, header: "authorization", expected: "Basic dXNlcjpwYXNz" },
    { auth: { kind: "header", secret: "synthetic-key" }, header: "x-synthetic-key", expected: "synthetic-key" },
  ];
  for (const variant of variants) {
    expect(await requestOa(settings(variant.auth), endpoint, "PUT", { case: "合成案件" }, "synthetic-job", signal()))
      .toEqual({ body: undefined, status: 204 });
    const request = observed.at(-1);
    if (!request) throw new Error("Synthetic fetch was not called");
    expect(request).toMatchObject({ method: "PUT", body: '{"case":"合成案件"}', redirect: "error" });
    const headers = new Headers(request.headers);
    expect(headers.get(variant.header)).toBe(variant.expected);
    expect(headers.get("idempotency-key")).toBe("synthetic-job");
    expect(headers.get("content-type")).toBe("application/json; charset=utf-8");
  }
});

test("OA HMAC signs timestamp, method, query-bearing path and the exact UTF-8 body", async () => {
  const clock = spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
  cleanups.push(() => clock.mockRestore());
  let observed: RequestInit | undefined;
  intercept((_url, init) => { observed = init; return Response.json({ accepted: true }); });
  const body = '{"name":"合成"}';
  const digest = createHash("sha256").update(body, "utf8").digest("hex");
  const signature = createHmac("sha256", "synthetic-signing-secret")
    .update(`1800000000\nPOST\n/cases/synthetic-case?version=1\n${digest}`, "utf8").digest("base64");
  await requestOa(settings({ kind: "signature", secret: "synthetic-signing-secret", keyId: "synthetic-key-id" }),
    endpoint, "POST", { name: "合成" }, undefined, signal());
  if (!observed) throw new Error("Synthetic fetch was not called");
  const headers = new Headers(observed.headers);
  expect(observed.body).toBe(body);
  expect(headers.get("x-synthetic-timestamp")).toBe("1800000000");
  expect(headers.get("x-synthetic-signature")).toBe(signature);
  expect(headers.get("x-oa-key-id")).toBe("synthetic-key-id");
  expect(headers.get("idempotency-key")).toBeNull();
});

test("OA GET returns decoded JSON without a request body or content-type header", async () => {
  const fetch = intercept((_url, init) => {
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
    expect(new Headers(init.headers).get("content-type")).toBeNull();
    return Response.json({ data: { cases: [] } });
  });
  expect(await requestOa(settings(), endpoint, "GET", undefined, undefined, signal()))
    .toEqual({ status: 200, body: { data: { cases: [] } } });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("OA HTTP errors classify retries without echoing synthetic remote bodies or credentials", async () => {
  let status = 400;
  intercept(() => new Response("synthetic-secret-and-private-response", { status, headers: { "Retry-After": "120" } }));
  for (const code of [400, 401, 403, 404, 408, 425, 429, 500, 503]) {
    status = code;
    await expect(requestOa(settings(), endpoint, "GET", undefined, undefined, signal())).rejects.toMatchObject({
      message: `OA 接口返回 HTTP ${code}。`, httpStatus: code,
      retryable: [408, 425, 429, 500, 503].includes(code), retryAfterMs: 120000,
    });
  }
});

test("OA Retry-After accepts future HTTP dates, caps long waits and ignores invalid or elapsed values", async () => {
  const now = Date.parse("2026-12-07T10:00:00Z");
  const clock = spyOn(Date, "now").mockReturnValue(now);
  cleanups.push(() => clock.mockRestore());
  let retryAfter = "";
  intercept(() => new Response(null, { status: 503, headers: { "Retry-After": retryAfter } }));
  const examples = [
    { header: "Mon, 07 Dec 2026 10:02:00 GMT", expected: 120000 },
    { header: "999999999", expected: 86400000 },
    { header: "0", expected: undefined }, { header: "invalid", expected: undefined },
    { header: "Mon, 07 Dec 2026 09:59:00 GMT", expected: undefined },
  ];
  for (const example of examples) {
    retryAfter = example.header;
    await expect(requestOa(settings(), endpoint, "GET", undefined, undefined, signal()))
      .rejects.toMatchObject({ retryable: true, retryAfterMs: example.expected });
  }
});

test("OA malformed JSON and invalid UTF-8 are nonretryable and a write may return an empty body", async () => {
  let response = new Response("{synthetic-invalid");
  intercept(() => response);
  await expect(requestOa(settings(), endpoint, "GET", undefined, undefined, signal()))
    .rejects.toMatchObject({ retryable: false, message: "OA 返回内容不是有效的 UTF-8 JSON，请核对接口及映射。" });
  response = new Response(new Uint8Array([0xff]));
  await expect(requestOa(settings(), endpoint, "GET", undefined, undefined, signal()))
    .rejects.toMatchObject({ retryable: false, message: "OA 返回内容不是有效的 UTF-8 JSON，请核对接口及映射。" });
  response = new Response(null, { status: 204 });
  await expect(requestOa(settings(), endpoint, "GET", undefined, undefined, signal()))
    .rejects.toMatchObject({ retryable: false, message: "OA 拉取接口未返回 JSON 案件清单。" });
  response = new Response(" \n ");
  expect(await requestOa(settings(), endpoint, "PATCH", {}, undefined, signal())).toEqual({ status: 200, body: undefined });
});

test("OA bounds declared and streamed response sizes and oversized outgoing bodies", async () => {
  let cancelled = 0;
  let response = new Response(new ReadableStream<Uint8Array>({ cancel() { cancelled += 1; } }), {
    headers: { "Content-Length": String(10 * 1024 * 1024 + 1) },
  });
  const fetch = intercept(() => response);
  await expect(requestOa(settings(), endpoint, "GET", undefined, undefined, signal())).rejects.toMatchObject({ retryable: false, message: "OA 响应超过 10 MB，请减小单页数据量。" });
  expect(cancelled).toBe(1);
  response = new Response(new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(new Uint8Array(10 * 1024 * 1024 + 1)); },
    cancel() { cancelled += 1; },
  }));
  await expect(requestOa(settings(), endpoint, "GET", undefined, undefined, signal())).rejects.toMatchObject({ retryable: false, message: "OA 响应超过 10 MB，请减小单页数据量。" });
  expect(cancelled).toBe(2);
  await expect(requestOa(settings(), endpoint, "PUT", { value: "x".repeat(10 * 1024 * 1024) }, undefined, signal()))
    .rejects.toMatchObject({ retryable: false, message: "OA 请求超过 10 MB，请减少案件字段内容。" });
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("OA pre-cancellation does not dispatch and in-flight cancellation keeps the caller's reason", async () => {
  const controller = new AbortController();
  const reason = new Error("Synthetic user cancellation");
  const fetch = intercept((_url, init) => new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
  }));
  controller.abort(reason);
  await expect(requestOa(settings(), endpoint, "GET", undefined, undefined, controller.signal)).rejects.toBe(reason);
  expect(fetch).toHaveBeenCalledTimes(0);
  const active = new AbortController();
  const pending = requestOa(settings(), endpoint, "GET", undefined, undefined, active.signal);
  active.abort(reason);
  await expect(pending).rejects.toBe(reason);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("OA timeout aborts the pending HTTP call, clears its timer and reports a retryable timeout", async () => {
  const nativeSetTimeout = globalThis.setTimeout;
  const nativeClearTimeout = globalThis.clearTimeout;
  const handles: ReturnType<typeof setTimeout>[] = [];
  let expire: (() => void) | undefined;
  const timer = spyOn(globalThis, "setTimeout").mockImplementation(new Proxy(nativeSetTimeout, {
    apply(_target, _thisArg, [callback, delay, ...args]: Parameters<typeof nativeSetTimeout>) {
      if (typeof callback !== "function" || delay !== 30000) throw new Error("Unexpected OA deadline");
      const handle = nativeSetTimeout(() => {}, 60000);
      handles.push(handle);
      expire = () => callback(...args);
      return handle;
    },
  }));
  const clear = spyOn(globalThis, "clearTimeout");
  cleanups.push(() => { timer.mockRestore(); clear.mockRestore(); for (const handle of handles) nativeClearTimeout(handle); });
  let requestSignal: AbortSignal | null | undefined;
  const fetch = intercept((_url, init) => new Promise<Response>((_resolve, reject) => {
    requestSignal = init.signal;
    init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
  }));
  const pending = requestOa(settings(), endpoint, "GET", undefined, undefined, signal());
  if (!expire) throw new Error("OA did not schedule its deadline");
  expire();
  await expect(pending).rejects.toMatchObject({ retryable: true, message: "OA 请求超时。" });
  expect(requestSignal?.aborted).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(clear).toHaveBeenCalledWith(handles[0]);
});
