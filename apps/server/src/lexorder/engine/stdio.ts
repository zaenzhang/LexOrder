import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import { ApiError } from "../../errors.js";
import type { EngineLaunch } from "./host-config.js";

export type EngineToolDescriptor = {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, unknown>;
};

export type EngineConnection = {
  callTool(name: string, args: Record<string, unknown>): Promise<unknown>;
  listTools(): Promise<EngineToolDescriptor[]>;
  close(): Promise<void>;
  connectionId: string;
  connectedAt: string;
  serverVersion: string | null;
  isAlive(): boolean;
};

export type EngineConnectionFactory = (launch: EngineLaunch) => Promise<EngineConnection>;

/** Retain ownership if startup failed before a live connection could be returned. */
export class EngineConnectionStartError extends ApiError {
  constructor(readonly pendingConnection: EngineConnection, startupError: unknown) {
    super(503, "lexorder_engine_stop_failed", "引擎启动未完成，旧进程仍需清理后才能重试。", {
      startupError: startupError instanceof Error ? startupError.message : String(startupError),
    });
  }
}

// Matches LexOrder-ref's native engineProtocol.ts. This engine uses discovery,
// rather than the legacy initialize/initialized lifecycle.
const protocolVersion = "2026-07-28";
const executeFile = promisify(execFile);
const maxMessageBytes = 16 * 1024 * 1024;
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function protocolError(message: string, details?: unknown): ApiError {
  return new ApiError(502, "lexorder_engine_protocol", message, details);
}

function metadata(): Record<string, unknown> {
  return {
    "io.modelcontextprotocol/protocolVersion": protocolVersion,
    "io.modelcontextprotocol/clientInfo": { name: "lexorder-lw", version: "0.1.0" },
    "io.modelcontextprotocol/clientCapabilities": {},
  };
}

function complete(value: unknown): Record<string, unknown> {
  if (!record(value) || value.resultType !== "complete") {
    throw protocolError("引擎未返回已完成的 MCP 结果。", { resultType: record(value) ? value.resultType : undefined });
  }
  return value;
}

function resultData(result: Record<string, unknown>): unknown {
  if (Object.hasOwn(result, "structuredContent")) return result.structuredContent;
  if (!Array.isArray(result.content)) throw protocolError("引擎返回的工具结果缺少内容。");
  const blocks = result.content.filter(record);
  const textBlocks = blocks.filter(block => block.type === "text" && typeof block.text === "string");
  if (textBlocks.length !== 1 || typeof textBlocks[0]?.text !== "string") {
    throw protocolError("引擎返回的工具结果不是单个 JSON 文本或结构化对象。");
  }
  try { return JSON.parse(textBlocks[0].text); }
  catch { throw protocolError("引擎返回的文本结果不是有效 JSON，尚不能认定查询成功。"); }
}

function toolFailure(result: Record<string, unknown>): ApiError {
  let payload: unknown;
  try { payload = resultData(result); } catch { payload = undefined; }
  const code = record(payload) && typeof payload.code === "string" ? payload.code : undefined;
  const engineMessage = record(payload) && typeof payload.message === "string" ? payload.message : undefined;
  const message = code === "CASE_MISMATCH" ? "引擎案件编号与绑定不一致。" : "引擎工具未完成请求，请查看返回的具体原因。";
  return new ApiError(502, "lexorder_engine_tool_failed", message, { engineCode: code, engineMessage, payload });
}

/** One owned process. Never execute via a shell or infer a working directory. */
export const openEngineConnection: EngineConnectionFactory = async launch => {
  const [executable, ...args] = launch.command;
  if (!executable || !isAbsolute(executable) || !isAbsolute(launch.cwd) || !isAbsolute(launch.configPath)) {
    throw new ApiError(400, "lexorder_engine_launch_paths", "引擎程序、配置和工作目录必须为明确的绝对路径。");
  }
  const child = spawn(executable, args, {
    cwd: launch.cwd, env: { ...process.env, ...launch.environment },
    shell: false, windowsHide: true, detached: process.platform !== "win32", stdio: ["pipe", "pipe", "pipe"],
  });
  const connectionId = randomUUID();
  let nextId = 0;
  let terminalError: Error | undefined;
  let exited = false;
  let closing = false;
  let closePromise: Promise<void> | undefined;
  let incoming = "";
  let diagnostic = "";
  const exitWaiters = new Set<() => void>();
  const requests = new Map<number, {
    resolve(value: unknown): void;
    reject(reason: Error): void;
    timer: ReturnType<typeof setTimeout>;
  }>();

  const rejectRequests = (reason: Error) => {
    for (const pending of requests.values()) { clearTimeout(pending.timer); pending.reject(reason); }
    requests.clear();
  };
  const disconnected = () => {
    exited = true;
    terminalError ??= new ApiError(503, "lexorder_engine_disconnected", "引擎连接已结束，请重新使用当前案件的引擎工具。", { diagnostic });
    rejectRequests(terminalError);
    for (const resolve of exitWaiters) resolve();
    exitWaiters.clear();
  };
  const waitForExit = (milliseconds: number): Promise<boolean> => {
    if (exited) return Promise.resolve(true);
    return new Promise(resolve => {
      const done = () => { clearTimeout(timer); exitWaiters.delete(done); resolve(true); };
      const timer = setTimeout(() => { exitWaiters.delete(done); resolve(false); }, milliseconds);
      exitWaiters.add(done);
    });
  };
  const close = (): Promise<void> => {
    if (exited) return Promise.resolve();
    if (closePromise) return closePromise;
    closing = true;
    terminalError ??= new ApiError(503, "lexorder_engine_disconnected", "引擎连接已关闭。");
    rejectRequests(terminalError);
    closePromise = Promise.resolve().then(async () => {
      child.stdin.end();
      if (await waitForExit(500)) return;
      // Only signal the child this connection still owns. Windows needs /T to
      // include descendants; POSIX children are started in their own group.
      if (!exited && child.pid !== undefined && child.exitCode === null) {
        if (process.platform === "win32") {
          const systemRoot = process.env.SystemRoot;
          if (systemRoot && isAbsolute(systemRoot)) {
            await executeFile(join(systemRoot, "System32", "taskkill.exe"), ["/PID", String(child.pid), "/T", "/F"],
              { timeout: 10_000, windowsHide: true }).catch(error => { if (!exited && child.exitCode === null) throw error; });
          } else child.kill("SIGKILL");
        } else {
          try { process.kill(-child.pid, "SIGTERM"); }
          catch { if (!exited) child.kill("SIGTERM"); }
          if (!await waitForExit(1_000) && !exited && child.exitCode === null) {
            try { process.kill(-child.pid, "SIGKILL"); }
            catch { if (!exited) child.kill("SIGKILL"); }
          }
        }
      }
      if (!await waitForExit(2_000)) throw new ApiError(503, "lexorder_engine_stop_failed", "尚未确认上一条引擎连接退出，请稍后重试。");
    }).catch(error => {
      throw error instanceof ApiError ? error
        : new ApiError(503, "lexorder_engine_stop_failed", "引擎进程尚未完成清理，请稍后重试。");
    }).finally(() => { closePromise = undefined; });
    return closePromise;
  };
  const fail = (reason: Error) => {
    terminalError ??= reason;
    rejectRequests(terminalError);
    void close().catch(() => { /* Ownership is retained for the next awaited close. */ });
  };
  child.once("error", error => fail(new ApiError(503, "lexorder_engine_start_failed", "引擎进程启动失败。", { reason: error.message })));
  child.once("exit", disconnected);
  child.once("close", disconnected);
  child.stdin.on("error", error => fail(protocolError("写入引擎连接失败。", { reason: error.message })));
  child.stdout.on("error", error => fail(protocolError("读取引擎连接失败。", { reason: error.message })));
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (text: string) => { diagnostic = (diagnostic + text).slice(-4096); });
  child.stderr.on("error", () => { /* stderr is diagnostic only. */ });

  const send = (message: Record<string, unknown>) => {
    if (terminalError || closing || exited) throw terminalError ?? protocolError("引擎连接已结束。");
    const text = JSON.stringify(message) + "\n";
    if (Buffer.byteLength(text) > maxMessageBytes) throw new ApiError(413, "lexorder_engine_message_size", "引擎请求超过 16 MiB。");
    child.stdin.write(text, error => { if (error) fail(protocolError("写入引擎请求失败。")); });
  };
  const respond = (message: Record<string, unknown>) => {
    try { send(message); } catch (error) { fail(error instanceof Error ? error : protocolError("无法回复引擎请求。")); }
  };
  const receive = (line: string) => {
    if (!line.trim() || terminalError || closing) return;
    let value: unknown;
    try { value = JSON.parse(line); } catch { fail(protocolError("引擎标准输出包含无效的 JSON-RPC 消息。")); return; }
    if (!record(value) || value.jsonrpc !== "2.0") { fail(protocolError("引擎返回了无效的 JSON-RPC 消息。")); return; }
    if (typeof value.method === "string") {
      if (!Object.hasOwn(value, "id")) return; // Notifications are not query receipts.
      if (value.method === "ping") respond({ jsonrpc: "2.0", id: value.id, result: { resultType: "complete" } });
      else respond({ jsonrpc: "2.0", id: value.id, error: { code: -32601, message: "Client method not supported" } });
      return;
    }
    if (typeof value.id !== "number") { fail(protocolError("引擎响应缺少对应请求编号。")); return; }
    const pending = requests.get(value.id);
    if (!pending) return;
    clearTimeout(pending.timer);
    requests.delete(value.id);
    if (Object.hasOwn(value, "error")) {
      pending.reject(protocolError("引擎拒绝了 MCP 请求。", { rpcError: value.error }));
    } else if (Object.hasOwn(value, "result")) pending.resolve(value.result);
    else pending.reject(protocolError("引擎响应缺少结果。"));
  };
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    if (terminalError || closing) return;
    incoming += chunk;
    let newline: number;
    while ((newline = incoming.indexOf("\n")) >= 0) {
      const line = incoming.slice(0, newline);
      incoming = incoming.slice(newline + 1);
      if (Buffer.byteLength(line) > maxMessageBytes) { fail(protocolError("引擎响应超过 16 MiB。")); return; }
      receive(line);
    }
    if (Buffer.byteLength(incoming) > maxMessageBytes) fail(protocolError("引擎响应超过 16 MiB。"));
  });
  const request = (method: string, params: Record<string, unknown>, timeout: number): Promise<unknown> => {
    if (terminalError || closing || exited) return Promise.reject(terminalError ?? protocolError("引擎连接已结束。"));
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        fail(new ApiError(504, "lexorder_engine_timeout", "引擎请求超时；操作结果可能尚未返回，请用原请求编号恢复。", { method }));
      }, timeout);
      requests.set(id, { resolve, reject, timer });
      try { send({ jsonrpc: "2.0", id, method, params: { ...params, _meta: metadata() } }); }
      catch (error) {
        clearTimeout(timer);
        requests.delete(id);
        reject(error);
      }
    });
  };

  try {
    const discovery = complete(await request("server/discover", {}, 15_000));
    const info = record(discovery._meta) ? discovery._meta["io.modelcontextprotocol/serverInfo"] : undefined;
    if (!Array.isArray(discovery.supportedVersions) || !discovery.supportedVersions.every(version => typeof version === "string")
      || !discovery.supportedVersions.includes(protocolVersion)
      || !record(discovery.capabilities) || !record(discovery.capabilities.tools)
      || !record(info) || info.name !== "lexorder-mcp" || typeof info.version !== "string" || !info.version) {
      throw protocolError("所选程序不是兼容当前协议的律迹引擎。");
    }
    const connectedAt = new Date().toISOString();
    return {
      connectionId, connectedAt, serverVersion: info.version, isAlive: () => !exited && !closing && !terminalError,
      close,
      async listTools() {
        const tools: EngineToolDescriptor[] = [];
        const seen = new Set<string>();
        let cursor: string | undefined;
        do {
          const result = complete(await request("tools/list", cursor ? { cursor } : {}, 15_000));
          if (!Array.isArray(result.tools)) throw protocolError("引擎未返回工具目录。");
          for (const tool of result.tools) {
            if (!record(tool) || typeof tool.name !== "string" || !record(tool.inputSchema)) {
              throw protocolError("引擎工具目录包含无效条目。");
            }
            tools.push({ name: tool.name, inputSchema: tool.inputSchema,
              ...(typeof tool.description === "string" ? { description: tool.description } : {}),
              ...(record(tool.annotations) ? { annotations: tool.annotations } : {}) });
          }
          if (result.nextCursor !== undefined && typeof result.nextCursor !== "string") throw protocolError("引擎工具目录的分页标记无效。");
          cursor = typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : undefined;
          if (cursor) {
            if (seen.has(cursor) || seen.size >= 100) throw protocolError("引擎工具目录分页未结束。");
            seen.add(cursor);
          }
        } while (cursor);
        return tools;
      },
      async callTool(name, arguments_) {
        if (!/^[A-Za-z0-9_.-]{1,128}$/.test(name) || !record(arguments_)) {
          throw new ApiError(400, "lexorder_engine_tool_input", "引擎工具名称或参数无效。");
        }
        const result = complete(await request("tools/call", { name, arguments: arguments_ }, 120_000));
        if (result.isError !== undefined && typeof result.isError !== "boolean") throw protocolError("引擎工具结果的错误标记无效。");
        if (result.isError === true) throw toolFailure(result);
        return resultData(result);
      },
    };
  } catch (error) {
    try { await close(); }
    catch {
      throw new EngineConnectionStartError({
        connectionId, connectedAt: "", serverVersion: null, isAlive: () => !exited, close,
        callTool: async () => { throw error; }, listTools: async () => { throw error; },
      }, error);
    }
    throw error;
  }
};
