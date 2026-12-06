export type NotificationSendInput = {
  webhookUrl: string;
  signingSecret?: string;
  text: string;
  signal?: AbortSignal;
};

export type NotifyDeliveryErrorCode =
  | "invalid_webhook" | "invalid_configuration" | "empty_message" | "message_too_long"
  | "cancelled" | "timeout" | "network_error" | "http_error" | "invalid_response" | "platform_error";

/** Messages and numeric status codes are safe to return; webhook URLs and provider text are not. */
export class NotifyDeliveryError extends Error {
  constructor(
    readonly code: NotifyDeliveryErrorCode,
    message: string,
    readonly providerCode?: number,
  ) {
    super(message);
    this.name = "NotifyDeliveryError";
  }
}

// A product limit shared by all three text channels. WeCom's documented ceiling is 2048 UTF-8 bytes.
export const notificationTextByteLimit = 2048;
const responseByteLimit = 64 * 1024;
const requestTimeoutMs = 8000;

export function parseNotificationWebhook(value: string): URL {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new NotifyDeliveryError("invalid_webhook", "请填写完整的群机器人 HTTPS Webhook 地址。");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new NotifyDeliveryError("invalid_webhook", "Webhook 需使用 HTTPS，且不能包含用户名、密码或片段标记。");
  }
  // The destination is explicitly supplied by the user; no hostname allowlist is imposed.
  return url;
}

export function notificationText(text: string): string {
  if (!text.trim()) throw new NotifyDeliveryError("empty_message", "推送内容不能为空。");
  // Case titles and imported summaries are text, not instructions to mention group members.
  const plainText = text.replace(/<(?=(?:at\b|@))/giu, "＜");
  if (Buffer.byteLength(plainText, "utf8") > notificationTextByteLimit) {
    throw new NotifyDeliveryError("message_too_long", "推送摘要超过 2048 字节，请缩短内容后再发送。");
  }
  return plainText;
}

export function numericResponseField(value: unknown, key: string): number | undefined {
  if (!isRecord(value)) return undefined;
  const field = value[key];
  return typeof field === "number" && Number.isSafeInteger(field) ? field : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function requirePlatformSuccess(value: unknown, field: string, platform: string): void {
  const code = numericResponseField(value, field);
  if (code === undefined) {
    throw new NotifyDeliveryError("invalid_response", `${platform}未返回有效的发送结果，请到群中核对消息。`);
  }
  if (code !== 0) {
    throw new NotifyDeliveryError("platform_error", `${platform}拒绝了推送（错误码 ${code}），请检查机器人设置。`, code);
  }
}

async function boundedResponseJson(response: Response): Promise<unknown> {
  const advertised = response.headers.get("content-length");
  if (advertised && Number(advertised) > responseByteLimit) {
    await response.body?.cancel().catch(() => undefined);
    throw new NotifyDeliveryError("invalid_response", "推送平台的响应过大，请到群中核对消息。");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new NotifyDeliveryError("invalid_response", "推送平台未返回发送结果，请到群中核对消息。");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > responseByteLimit) {
        await reader.cancel().catch(() => undefined);
        throw new NotifyDeliveryError("invalid_response", "推送平台的响应过大，请到群中核对消息。");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return parsed;
  } catch {
    throw new NotifyDeliveryError("invalid_response", "推送平台返回了无法识别的结果，请到群中核对消息。");
  }
}

/** One attempt only: a timeout can follow successful delivery, so do not silently retry. */
export async function postNotificationJson(url: URL, payload: unknown, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(requestTimeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    combined.throwIfAborted();
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: combined,
      redirect: "error",
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new NotifyDeliveryError("http_error", `推送平台返回 HTTP ${response.status}，请检查机器人设置后重试。`, response.status);
    }
    return await boundedResponseJson(response);
  } catch (error) {
    if (error instanceof NotifyDeliveryError) throw error;
    // Do not forward fetch/URL/JSON errors, causes, response bodies, or caller abort reasons.
    if (signal?.aborted) throw new NotifyDeliveryError("cancelled", "推送已取消；消息可能已送达，请到群中核对。");
    if (timeout.aborted) throw new NotifyDeliveryError("timeout", "推送响应超时；消息可能已送达，请到群中核对。");
    throw new NotifyDeliveryError("network_error", "暂时无法访问推送平台；请检查网络，并到群中核对是否已收到消息。");
  }
}
