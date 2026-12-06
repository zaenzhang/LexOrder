import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { ApiError } from "../../errors.js";
import { MailError, MailOperationSchema, type MailOperation } from "./runtime.js";

export type MailBridgeHandler = (operation: MailOperation, input: unknown) => Promise<unknown>;

/**
 * One capability is bound to one workspace by the caller's immutable handle closure.
 * It is never a general server token, never accepts a path/workspace override, and is
 * kept in memory until shutdown. The bridge has no account-creation operation.
 */
export async function startMailBridge(options: { workspaceId: string; handle: MailBridgeHandler }) {
  const token = randomBytes(32).toString("hex");
  const expected = createHash("sha256").update(`Bearer ${token}`).digest();
  let running = 0;
  let closed = false;
  const server = createServer(async (request, response) => {
    const reply = (status: number, body: unknown) => {
      if (response.destroyed || response.writableEnded) return;
      response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      response.end(JSON.stringify(body));
    };
    const supplied = createHash("sha256").update(request.headers.authorization ?? "").digest();
    if (closed || request.headers.origin !== undefined || !timingSafeEqual(expected, supplied)) {
      reply(401, { error: { code: "mail_bridge_unauthorized", message: "邮箱连接已失效，请重新打开当前案件。" } }); return;
    }
    const path = request.url?.match(/^\/operation\/([a-z]+)$/);
    const operation = MailOperationSchema.safeParse(path?.[1]);
    if (request.method !== "POST" || !operation.success) { reply(404, { error: { code: "mail_operation_missing", message: "邮箱操作不存在。" } }); return; }
    if (running >= 4) { reply(429, { error: { code: "mail_busy", message: "邮箱仍在处理之前的请求，请稍后重试。" } }); return; }
    running++;
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of request) {
        if (!Buffer.isBuffer(chunk) && !(chunk instanceof Uint8Array)) throw new MailError("mail_body_invalid", "邮箱请求内容无效。");
        size += chunk.length;
        if (size > 34 * 1024 * 1024) { reply(413, { error: { code: "mail_body_too_large", message: "邮箱请求内容过大。" } }); return; }
        chunks.push(Buffer.from(chunk));
      }
      let body: unknown;
      try { body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); }
      catch { reply(400, { error: { code: "mail_body_invalid", message: "邮箱请求格式无效。" } }); return; }
      reply(200, await options.handle(operation.data, body));
    } catch (error) {
      if (error instanceof MailError) reply(400, { error: { code: error.code, message: error.message, uncertain: error.uncertain } });
      else if (error instanceof ApiError) {
        const details = error.details;
        const uncertain = typeof details === "object" && details !== null && "uncertain" in details && details.uncertain === true;
        reply(error.status, { error: { code: error.code, message: error.message, uncertain } });
      } else reply(500, { error: { code: "mail_operation_failed", message: "邮箱操作未完成，请在邮箱设置检查连接。",
        uncertain: operation.data === "send" || operation.data === "draft" } });
    } finally { running--; }
  });
  server.requestTimeout = 300_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 1_000;
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => { server.off("error", reject); resolve(); });
  });
  const address = server.address();
  if (!address || typeof address === "string") { server.close(); throw new Error("邮箱本地连接无法启动。"); }
  server.unref();
  return {
    serverUrl: `http://127.0.0.1:${address.port}`, token, workspaceId: options.workspaceId,
    close: async () => {
      if (closed) return;
      closed = true;
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    },
  };
}
