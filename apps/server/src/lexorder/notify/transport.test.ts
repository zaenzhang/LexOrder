import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { sendDingtalkNotification } from "./dingtalk.js";
import { sendFeishuNotification } from "./feishu.js";
import { sendWecomNotification } from "./wecom.js";
import {
  notificationText, numericResponseField, parseNotificationWebhook,
  postNotificationJson, requirePlatformSuccess,
} from "./transport.js";

const webhook = "https://synthetic.example.invalid:9443/hook?key=synthetic-secret";
afterEach(() => mock.restore());

test("P9AN: webhook parsing accepts a user-supplied HTTPS destination and rejects malformed credentials or fragments", () => {
  expect(parseNotificationWebhook(`  ${webhook}  `).href).toBe(webhook);
  for (const value of ["not-a-url", "http://example.invalid/hook", "https://user:password@example.invalid/hook", `${webhook}#fragment`]) {
    expect(() => parseNotificationWebhook(value)).toThrow("Webhook");
  }
});

test("P9AN: text limits count UTF-8 bytes after neutralizing mention syntax", () => {
  expect(notificationText("a".repeat(2048))).toHaveLength(2048);
  expect(notificationText("🙂".repeat(512))).toBe("🙂".repeat(512));
  expect(() => notificationText("a".repeat(2049))).toThrow("2048");
  expect(() => notificationText("🙂".repeat(513))).toThrow("2048");
  expect(() => notificationText(" \n\t ")).toThrow("不能为空");
  expect(notificationText("Synthetic <at id=all>name</at> and <@all>")).toBe("Synthetic ＜at id=all>name</at> and ＜@all>");
  // The fullwidth replacement adds two bytes; the raw length alone must not pass.
  expect(() => notificationText("a".repeat(2044) + "<@x>")).toThrow("2048");
});

test("P9AN: platform result codes must be safe integer fields, with numeric failure codes retained", () => {
  expect(numericResponseField({ code: 0 }, "code")).toBe(0);
  for (const value of [null, [], { code: "0" }, { code: 0.1 }, { code: Infinity }, { code: Number.MAX_SAFE_INTEGER + 1 }]) {
    expect(numericResponseField(value, "code")).toBeUndefined();
    expect(() => requirePlatformSuccess(value, "code", "Synthetic platform")).toThrow("有效的发送结果");
  }
  expect(() => requirePlatformSuccess({ code: 0 }, "code", "Synthetic platform")).not.toThrow();
  try {
    requirePlatformSuccess({ code: 23, message: "synthetic-provider-secret" }, "code", "Synthetic platform");
    throw new Error("Expected a platform error");
  } catch (error) {
    expect(error).toMatchObject({ code: "platform_error", providerCode: 23 });
    expect(String(error)).not.toContain("synthetic-provider-secret");
  }
});

test("P9AN: JSON delivery sends one POST, disables redirects and preserves the payload", async () => {
  const fetcher = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ code: 0 }));
  const payload = { content: { text: "Synthetic summary" } };
  expect(await postNotificationJson(new URL(webhook), payload)).toEqual({ code: 0 });
  expect(fetcher).toHaveBeenCalledTimes(1);
  const call = fetcher.mock.calls[0];
  if (!call) throw new Error("Expected one synthetic request");
  expect(String(call[0])).toBe(webhook);
  expect(call[1]).toMatchObject({
    method: "POST", redirect: "error", body: JSON.stringify(payload),
    headers: { "Content-Type": "application/json; charset=utf-8", Accept: "application/json" },
  });
  expect(call[1]?.signal).toBeInstanceOf(AbortSignal);
});

test("P9AN: an already cancelled request never starts transport and does not expose its reason", async () => {
  const fetcher = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ code: 0 }));
  const controller = new AbortController();
  controller.abort(new Error("synthetic-private-cancel-reason"));
  const error = await postNotificationJson(new URL(webhook), {}, controller.signal).catch((error: unknown) => error);
  expect(error).toMatchObject({ code: "cancelled" });
  expect(String(error)).not.toContain("synthetic-private-cancel-reason");
  expect(fetcher).not.toHaveBeenCalled();
});

test("P9AN: network failures produce a safe error after exactly one attempt", async () => {
  const fetcher = spyOn(globalThis, "fetch").mockRejectedValue(new Error(`Synthetic failure at ${webhook}`));
  const error = await postNotificationJson(new URL(webhook), {}).catch((error: unknown) => error);
  expect(error).toMatchObject({ code: "network_error" });
  expect(String(error)).not.toContain("synthetic-secret");
  expect(String(error)).not.toContain("example.invalid");
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("P9AN: HTTP failure retains only the status and never returns the provider body or retries", async () => {
  const fetcher = spyOn(globalThis, "fetch").mockResolvedValue(new Response("synthetic-private-provider-body", { status: 503 }));
  const error = await postNotificationJson(new URL(webhook), {}).catch((error: unknown) => error);
  expect(error).toMatchObject({ code: "http_error", providerCode: 503 });
  expect(String(error)).not.toContain("synthetic-private-provider-body");
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("P9AN: malformed and missing response bodies reject without exposing response text", async () => {
  const fetcher = spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("synthetic-secret-not-json"))
    .mockResolvedValueOnce(new Response(null));
  const malformed = await postNotificationJson(new URL(webhook), {}).catch((error: unknown) => error);
  expect(malformed).toMatchObject({ code: "invalid_response" });
  expect(String(malformed)).not.toContain("synthetic-secret-not-json");
  await expect(postNotificationJson(new URL(webhook), {})).rejects.toMatchObject({ code: "invalid_response" });
  expect(fetcher).toHaveBeenCalledTimes(2);
});

test("P9AN: advertised oversized responses are cancelled before their contents are read", async () => {
  const cancel = mock(() => undefined);
  const body = new ReadableStream<Uint8Array>({ cancel });
  spyOn(globalThis, "fetch").mockResolvedValue(new Response(body, { headers: { "Content-Length": "65537" } }));
  await expect(postNotificationJson(new URL(webhook), {})).rejects.toMatchObject({ code: "invalid_response" });
  expect(cancel).toHaveBeenCalledTimes(1);
});

test("P9AN: streaming responses also enforce the byte cap when Content-Length is absent", async () => {
  const cancel = mock(() => undefined);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(32_768));
      controller.enqueue(new Uint8Array(32_769));
    },
    cancel,
  });
  spyOn(globalThis, "fetch").mockResolvedValue(new Response(body));
  await expect(postNotificationJson(new URL(webhook), {})).rejects.toMatchObject({ code: "invalid_response" });
  expect(cancel).toHaveBeenCalledTimes(1);
});

test("P9AN: a valid JSON response exactly at the 64 KiB limit is accepted", async () => {
  const envelope = { code: 0, padding: "" };
  const payload = { ...envelope, padding: "x".repeat(65_536 - Buffer.byteLength(JSON.stringify(envelope), "utf8")) };
  const text = JSON.stringify(payload);
  expect(Buffer.byteLength(text, "utf8")).toBe(65_536);
  spyOn(globalThis, "fetch").mockResolvedValue(new Response(text, { headers: { "Content-Length": "65536" } }));
  expect(await postNotificationJson(new URL(webhook), {})).toEqual(payload);
});

test("P9AN: Feishu supports the legacy success envelope and rejects contradictory result fields", async () => {
  const fetcher = spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ StatusCode: 0 }))
    .mockResolvedValueOnce(Response.json({ code: 0, StatusCode: 7, message: "synthetic-private-provider-text" }));
  await expect(sendFeishuNotification({ webhookUrl: webhook, text: "Synthetic <@all>" })).resolves.toBeUndefined();
  expect(fetcher.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ msg_type: "text", content: { text: "Synthetic ＜@all>" } }));
  const error = await sendFeishuNotification({ webhookUrl: webhook, text: "Synthetic summary" }).catch((error: unknown) => error);
  expect(error).toMatchObject({ code: "platform_error", providerCode: 7 });
  expect(String(error)).not.toContain("synthetic-private-provider-text");
});

test("P9AN: unsigned DingTalk sends remove stale signatures and keep mentions disabled", async () => {
  const fetcher = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ errcode: 0 }));
  await sendDingtalkNotification({ webhookUrl: webhook + "&timestamp=old&sign=old-signature", signingSecret: " ", text: "Synthetic summary" });
  const call = fetcher.mock.calls[0];
  if (!call) throw new Error("Expected one synthetic request");
  const url = new URL(String(call[0]));
  expect(url.searchParams.get("key")).toBe("synthetic-secret");
  expect(url.searchParams.has("timestamp")).toBe(false);
  expect(url.searchParams.has("sign")).toBe(false);
  expect(call[1]?.body).toBe(JSON.stringify({ msgtype: "text", text: { content: "Synthetic summary" }, at: { isAtAll: false } }));
});

test("P9AN: WeCom rejects unsupported signing secrets before transport and validates its own result field", async () => {
  const fetcher = spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ errcode: 0 }))
    .mockResolvedValueOnce(Response.json({ code: 0 }));
  await expect(sendWecomNotification({ webhookUrl: webhook, signingSecret: "synthetic-signing-secret", text: "Synthetic summary" }))
    .rejects.toMatchObject({ code: "invalid_configuration" });
  expect(fetcher).not.toHaveBeenCalled();
  await sendWecomNotification({ webhookUrl: webhook, text: "Synthetic summary" });
  expect(fetcher.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ msgtype: "text", text: { content: "Synthetic summary" } }));
  await expect(sendWecomNotification({ webhookUrl: webhook, text: "Synthetic summary" })).rejects.toMatchObject({ code: "invalid_response" });
  expect(fetcher).toHaveBeenCalledTimes(2);
});
