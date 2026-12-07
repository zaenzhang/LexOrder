import { afterEach, expect, test } from "bun:test";
import { ApiError } from "../../errors.js";
import { startMailBridge, type MailBridgeHandler } from "./bridge.js";
import { MailError } from "./runtime.js";

type Bridge = Awaited<ReturnType<typeof startMailBridge>>;
const bridges: Bridge[] = [];
afterEach(async () => {
  for (const bridge of bridges.splice(0)) await bridge.close();
});

async function bridgeFor(workspaceId: string, handle: MailBridgeHandler) {
  const bridge = await startMailBridge({ workspaceId, handle });
  bridges.push(bridge);
  return bridge;
}

async function request(bridge: Bridge, operation: string, input: unknown = {}, options: {
  authorization?: string | null; origin?: string; method?: string; rawBody?: string;
} = {}) {
  const headers = new Headers({ "Content-Type": "application/json" });
  const authorization = options.authorization === undefined ? `Bearer ${bridge.token}` : options.authorization;
  if (authorization !== null) headers.set("Authorization", authorization);
  if (options.origin !== undefined) headers.set("Origin", options.origin);
  const method = options.method ?? "POST";
  const response = await fetch(`${bridge.serverUrl}/operation/${operation}`, {
    method, headers, body: method === "GET" ? undefined : options.rawBody ?? JSON.stringify(input),
    signal: AbortSignal.timeout(10_000),
  });
  const body: unknown = await response.json();
  return { response, body };
}

function deferred() {
  let release = () => {};
  const promise = new Promise<void>(resolve => { release = () => resolve(); });
  return { promise, release };
}

test("an authenticated loopback operation forwards its payload once and disables response caching", async () => {
  const calls: Array<{ operation: string; input: unknown }> = [];
  const bridge = await bridgeFor("synthetic-case-a", async (operation, input) => {
    calls.push({ operation, input });
    return { messages: [], totalMatches: 0 };
  });
  expect(new URL(bridge.serverUrl).hostname).toBe("127.0.0.1");
  const input = { accountId: "00000000-0000-4000-8000-000000000001", mailbox: "INBOX", subject: "合成邮件" };
  const result = await request(bridge, "search", input);
  expect(result.response.status).toBe(200);
  expect(result.response.headers.get("Cache-Control")).toBe("no-store");
  expect(result.body).toEqual({ messages: [], totalMatches: 0 });
  expect(calls).toEqual([{ operation: "search", input }]);
});

test.each(["missing", "wrong", "browser-origin"])("%s credentials never reach the mailbox handler", async mode => {
  let calls = 0;
  const bridge = await bridgeFor("synthetic-case-a", async () => { calls++; return {}; });
  const options = mode === "missing" ? { authorization: null }
    : mode === "wrong" ? { authorization: "Bearer synthetic-invalid-capability" }
      : { origin: "https://example.invalid" };
  const result = await request(bridge, "accounts", {}, options);
  expect(result.response.status).toBe(401);
  expect(result.body).toMatchObject({ error: { code: "mail_bridge_unauthorized" } });
  expect(calls).toBe(0);
});

test("unknown operations and non-POST requests do not reach the handler", async () => {
  let calls = 0;
  const bridge = await bridgeFor("synthetic-case-a", async () => { calls++; return {}; });
  for (const { operation, method } of [
    { operation: "remove", method: "POST" }, { operation: "accounts", method: "GET" }, { operation: "send/extra", method: "POST" },
  ]) {
    const result = await request(bridge, operation, {}, { method });
    expect(result.response.status).toBe(404);
    expect(result.body).toMatchObject({ error: { code: "mail_operation_missing" } });
  }
  expect(calls).toBe(0);
});

test("malformed JSON is rejected while an empty body has the documented empty-object payload", async () => {
  const inputs: unknown[] = [];
  const bridge = await bridgeFor("synthetic-case-a", async (_operation, input) => { inputs.push(input); return {}; });
  const invalid = await request(bridge, "accounts", {}, { rawBody: "{" });
  expect(invalid.response.status).toBe(400);
  expect(invalid.body).toMatchObject({ error: { code: "mail_body_invalid" } });
  expect(inputs).toEqual([]);
  expect((await request(bridge, "accounts", {}, { rawBody: "" })).response.status).toBe(200);
  expect(inputs).toEqual([{}]);
});

test("public mail and API errors retain actionable status, code and uncertainty", async () => {
  const failures = [
    { error: new MailError("mail_smtp_failed", "合成发信状态待核。", true), status: 400,
      code: "mail_smtp_failed", uncertain: true },
    { error: new ApiError(409, "synthetic_revision", "合成材料已变更。", { uncertain: true }), status: 409,
      code: "synthetic_revision", uncertain: true },
    { error: new ApiError(403, "server_read_only", "合成只读案件。"), status: 403,
      code: "server_read_only", uncertain: false },
  ];
  for (const failure of failures) {
    const bridge = await bridgeFor("synthetic-case-a", async () => { throw failure.error; });
    const result = await request(bridge, "send");
    expect(result.response.status).toBe(failure.status);
    expect(result.body).toEqual({ error: { code: failure.code, message: failure.error.message, uncertain: failure.uncertain } });
  }
});

test.each(["send", "draft", "read"])("unexpected %s failures hide internal details and mark uncertain writes", async operation => {
  const internal = "synthetic-provider-password-and-response";
  const bridge = await bridgeFor("synthetic-case-a", async () => { throw new Error(internal); });
  const result = await request(bridge, operation);
  expect(result.response.status).toBe(500);
  expect(result.body).toMatchObject({ error: { code: "mail_operation_failed", uncertain: operation !== "read" } });
  expect(JSON.stringify(result.body)).not.toContain(internal);
});

test("four in-flight operations reject a fifth and release capacity after completion", async () => {
  const allEntered = deferred(), releaseHandlers = deferred();
  let calls = 0;
  const bridge = await bridgeFor("synthetic-case-a", async () => {
    calls++;
    if (calls === 4) allEntered.release();
    await releaseHandlers.promise;
    return { ok: true };
  });
  const pending = Array.from({ length: 4 }, () => request(bridge, "accounts"));
  try {
    await Promise.race([allEntered.promise, Promise.all(pending).then(() => {
      throw new Error("The four synthetic operations must remain in flight until released");
    })]);
    const overflow = await request(bridge, "accounts");
    expect(overflow.response.status).toBe(429);
    expect(overflow.body).toMatchObject({ error: { code: "mail_busy" } });
    expect(calls).toBe(4);
  } finally {
    releaseHandlers.release();
    await Promise.allSettled(pending);
  }
  for (const result of await Promise.all(pending)) expect(result.response.status).toBe(200);
  expect((await request(bridge, "accounts")).response.status).toBe(200);
  expect(calls).toBe(5);
}, 20_000);

test("case capabilities cannot be reused against another case bridge", async () => {
  const called: string[] = [];
  const first = await bridgeFor("synthetic-case-a", async () => { called.push("a"); return { caseId: "a" }; });
  const second = await bridgeFor("synthetic-case-b", async () => { called.push("b"); return { caseId: "b" }; });
  const foreign = await request(second, "accounts", {}, { authorization: `Bearer ${first.token}` });
  expect(foreign.response.status).toBe(401);
  expect(called).toEqual([]);
  expect((await request(first, "accounts")).body).toEqual({ caseId: "a" });
  expect((await request(second, "accounts")).body).toEqual({ caseId: "b" });
  expect(called).toEqual(["a", "b"]);
  await first.close();
  await first.close();
  expect((await request(second, "accounts")).response.status).toBe(200);
});
