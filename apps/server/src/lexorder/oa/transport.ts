import { createHash, createHmac } from "node:crypto";
import type { OaSettings } from "./settings.js";

const maxResponseBytes = 10 * 1024 * 1024;

/** Error messages never contain URLs, credentials, request data, or response bodies. */
export class OaTransportError extends Error {
  constructor(message: string, readonly retryable: boolean, readonly httpStatus?: number, readonly retryAfterMs?: number) {
    super(message);
  }
}

function authorization(settings: OaSettings, method: string, url: URL, body: string): Headers {
  const headers = new Headers({ Accept: "application/json" });
  if (method !== "GET") headers.set("Content-Type", "application/json; charset=utf-8");
  const auth = settings.auth;
  if (auth.kind === "bearer") headers.set("Authorization", "Bearer " + auth.secret);
  if (auth.kind === "basic") headers.set("Authorization", "Basic " + Buffer.from(auth.username + ":" + auth.secret, "utf8").toString("base64"));
  if (auth.kind === "header") headers.set(auth.headerName, auth.secret);
  if (auth.kind === "signature") {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const digest = createHash("sha256").update(body, "utf8").digest("hex");
    const canonical = [timestamp, method, url.pathname + url.search, digest].join("\n");
    headers.set(auth.timestampHeader, timestamp);
    headers.set(auth.signatureHeader, createHmac("sha256", auth.secret).update(canonical, "utf8").digest("base64"));
    if (auth.keyId) headers.set("X-OA-Key-Id", auth.keyId);
  }
  return headers;
}

async function responseJson(response: Response, required: boolean): Promise<unknown> {
  const length = response.headers.get("content-length");
  if (length && Number(length) > maxResponseBytes) {
    await response.body?.cancel();
    throw new OaTransportError("OA 响应超过 10 MB，请减小单页数据量。", false);
  }
  const reader = response.body?.getReader();
  if (!reader) {
    if (required) throw new OaTransportError("OA 拉取接口未返回 JSON 案件清单。", false);
    return undefined;
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read().catch(() => {
        throw new OaTransportError("OA 响应读取中断，请检查网络后重试。", true);
      });
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes) throw new OaTransportError("OA 响应超过 10 MB，请减小单页数据量。", false);
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    if (!text.trim() && !required) return undefined;
    return JSON.parse(text);
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (error instanceof OaTransportError) throw error;
    throw new OaTransportError("OA 返回内容不是有效的 UTF-8 JSON，请核对接口及映射。", false);
  } finally { reader.releaseLock(); }
}

function retryAfter(response: Response): number | undefined {
  const raw = response.headers.get("retry-after");
  if (!raw) return undefined;
  const milliseconds = /^\d+$/.test(raw) ? Number(raw) * 1000 : Date.parse(raw) - Date.now();
  return Number.isFinite(milliseconds) && milliseconds > 0 ? Math.min(milliseconds, 24 * 60 * 60 * 1000) : undefined;
}

export async function requestOa(
  settings: OaSettings, url: URL, method: "GET" | "POST" | "PUT" | "PATCH",
  payload: Record<string, unknown> | undefined, idempotencyKey: string | undefined, signal: AbortSignal,
): Promise<{ body: unknown; status: number }> {
  signal.throwIfAborted();
  const body = payload === undefined ? "" : JSON.stringify(payload);
  if (Buffer.byteLength(body, "utf8") > maxResponseBytes) throw new OaTransportError("OA 请求超过 10 MB，请减少案件字段内容。", false);
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(() => controller.abort(), settings.timeoutSeconds * 1000);
  try {
    if (signal.aborted) abort();
    const headers = authorization(settings, method, url, body);
    if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
    // Redirects must not silently forward the OA credential to another endpoint.
    const response = await fetch(url, { method, headers, body: method === "GET" ? undefined : body,
      redirect: "error", signal: controller.signal });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new OaTransportError(`OA 接口返回 HTTP ${response.status}。`,
        [408, 425, 429].includes(response.status) || response.status >= 500, response.status, retryAfter(response));
    }
    return { body: await responseJson(response, method === "GET"), status: response.status };
  } catch (error) {
    signal.throwIfAborted();
    if (controller.signal.aborted) throw new OaTransportError("OA 请求超时。", true);
    if (error instanceof OaTransportError) throw error;
    throw new OaTransportError("无法连接 OA 接口，请检查地址、网络和证书。", true);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
