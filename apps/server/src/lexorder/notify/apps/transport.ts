import { createHash } from "node:crypto";
import type { AppCredentials } from "./contracts.js";

export type AppErrorCode = "configuration" | "cancelled" | "timeout" | "network" | "http"
  | "invalid_response" | "platform" | "token" | "remote_missing";
/** Messages must be authored locally. Never put response text, credentials or URLs in errors. */
export class AppApiError extends Error {
  constructor(readonly code: AppErrorCode, message: string, readonly uncertain = false) {
    super(message);
    this.name = "AppApiError";
  }
}
export function objectValue(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AppApiError("invalid_response", "平台返回的数据格式无法识别。", true);
  }
  // JSON object refinement, not a provider payload assertion.
  return value as Record<string, unknown>;
}
export function stringValue(value: unknown): string | undefined { return typeof value === "string" ? value : undefined; }
export function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
export function requiredString(value: unknown): string {
  const text = stringValue(value);
  if (!text) throw new AppApiError("invalid_response", "平台响应缺少必要的编号，请先到平台核对操作结果。", true);
  return text;
}

/** Read only a bounded error payload for a provider's exact, documented error codes. */
async function classifiedFailure(response: Response, classify: (body: Record<string, unknown>, status: number) => AppApiError | undefined) {
  const reader = response.body?.getReader();
  if (!reader) return undefined;
  try {
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > 64 * 1024) return undefined;
      chunks.push(chunk.value);
    }
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return classify(objectValue(value), response.status);
  } catch { return undefined; }
  finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

/** Fixed provider URLs are constructed by adapters; redirects never forward their credentials. */
export async function requestAppJson(url: string | URL, options: {
  method?: "GET" | "POST" | "PUT" | "PATCH"; headers?: Record<string, string>; body?: unknown;
  signal?: AbortSignal; tokenRequest?: boolean;
  classifyFailure?: (body: Record<string, unknown>, status: number) => AppApiError | undefined;
} = {}): Promise<Record<string, unknown>> {
  const timeout = AbortSignal.timeout(15_000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const write = options.method !== undefined && options.method !== "GET" && !options.tokenRequest;
  let fetchStarted = false;
  try {
    signal.throwIfAborted();
    const request: RequestInit = {
      method: options.method ?? "GET", redirect: "error", signal,
      headers: { Accept: "application/json", ...(options.body === undefined ? {} : { "Content-Type": "application/json" }), ...options.headers },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    };
    signal.throwIfAborted();
    fetchStarted = true;
    const response = await fetch(url, request);
    if (!response.ok) {
      // Generic 403/404 can mean a missing calendar, bot, or permission. Only a
      // provider's event-specific code may classify the event itself as absent.
      const classified = options.classifyFailure && (response.status === 403 || response.status === 404)
        ? await classifiedFailure(response, options.classifyFailure) : undefined;
      await response.body?.cancel().catch(() => undefined);
      if (classified) throw classified;
      if (response.status === 401) throw new AppApiError("token", "平台令牌已失效，请重新测试连接后再操作。");
      if (response.status === 403) throw new AppApiError("platform", "平台拒绝访问，请核对应用权限、发布状态和资源可见范围。");
      if (response.status === 429) throw new AppApiError("platform", "平台请求过于频繁，请稍后重试。");
      throw new AppApiError("http", `平台接口暂不可用（HTTP ${response.status}）。`, write && response.status >= 500);
    }
    const reader = response.body?.getReader();
    if (!reader) throw new AppApiError("invalid_response", "平台未返回可读取的响应。", write);
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > 2 * 1024 * 1024) {
          await reader.cancel();
          throw new AppApiError("invalid_response", "平台响应过大，请缩小查询范围。", write);
        }
        chunks.push(chunk.value);
      }
    } finally { reader.releaseLock(); }
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return objectValue(value);
  } catch (error) {
    if (error instanceof AppApiError) throw error;
    const uncertain = write && fetchStarted;
    if (options.signal?.aborted) throw new AppApiError("cancelled", fetchStarted
      ? "操作已取消。若已提交写入，请到平台核对结果。" : "操作已取消，尚未向平台提交请求。", uncertain);
    if (timeout.aborted) throw new AppApiError("timeout", fetchStarted
      ? "平台响应超时。若已提交写入，请到平台核对结果。" : "请求已超时，尚未向平台提交。", uncertain);
    throw new AppApiError("network", fetchStarted
      ? "无法取得平台响应，请检查网络。写入结果需到平台核对。" : "未能发出平台请求，请检查请求数据和网络。", uncertain);
  }
}

export type LoadedAppToken = { token: string; expiresIn: number };
type CachedToken = { token: string; validUntil: number };
export function credentialsKey(credentials: AppCredentials): string {
  return createHash("sha256").update(JSON.stringify(credentials)).digest("hex");
}
/** Memory-only, credential-scoped, bounded cache. One refresh at a time; no token reaches JSON settings. */
export class AppTokenCache {
  private readonly tokens = new Map<string, CachedToken>();
  private readonly loading = new Map<string, Promise<string>>();
  invalidate(credentials: AppCredentials) {
    const key = credentialsKey(credentials);
    this.tokens.delete(key);
    this.loading.delete(key);
  }
  async get(credentials: AppCredentials, load: () => Promise<LoadedAppToken>): Promise<string> {
    const key = credentialsKey(credentials);
    const saved = this.tokens.get(key);
    if (saved && Date.now() < saved.validUntil) return saved.token;
    const pending = this.loading.get(key);
    if (pending) return pending;
    const request: Promise<string> = Promise.resolve().then(load).then(value => {
      if (!value.token || !Number.isFinite(value.expiresIn) || value.expiresIn <= 0) {
        throw new AppApiError("invalid_response", "平台未返回有效令牌或有效期。");
      }
      // An invalidated or superseded refresh may finish for its caller, but cannot repopulate the cache.
      if (this.loading.get(key) !== request) return value.token;
      for (const [id, token] of this.tokens) if (token.validUntil <= Date.now()) this.tokens.delete(id);
      if (this.tokens.size >= 24) { const first = this.tokens.keys().next().value; if (first) this.tokens.delete(first); }
      this.tokens.set(key, { token: value.token,
        validUntil: Date.now() + Math.max(1, value.expiresIn - Math.min(60, value.expiresIn / 10)) * 1000 });
      return value.token;
    });
    this.loading.set(key, request);
    try { return await request; } finally { if (this.loading.get(key) === request) this.loading.delete(key); }
  }
}
export const appTokenCache = new AppTokenCache();
