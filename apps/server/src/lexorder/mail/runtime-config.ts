import { access } from "node:fs/promises";
import { resolve } from "node:path";
import { ApiError } from "../../errors.js";
import { announceSyncChange } from "../../app-sync-events.js";
import { scheduleProjectSync } from "../../project-sync.js";
import type { ServerConfig } from "../../types.js";
import { startMailBridge } from "./bridge.js";
import { createMailService } from "./service.js";

type Bridge = Awaited<ReturnType<typeof startMailBridge>>;
type Entry = { identity: string; bridge: Promise<Bridge> };
const runtimes = new WeakMap<ServerConfig, Map<string, Entry>>();
const closing = new WeakSet<ServerConfig>();

/** A new server generation may open fresh bridges after the previous one drained. */
export function startLexorderMailMcp(config: ServerConfig): void {
  closing.delete(config);
}

export async function mailMcpAvailability() {
  const entry = process.env.LEXORDER_MAIL_MCP_ENTRY;
  const executable = process.env.LEXORDER_MAIL_MCP_NODE;
  if (!entry || !executable) return {
    available: false, reason: "此服务器尚未配置随包邮箱工具；仍可使用邮件导入界面。",
  };
  try { await Promise.all([access(entry), access(executable)]); return { available: true }; }
  catch { return { available: false, reason: "未找到随包邮箱工具或 Node 运行时，请补齐邮箱 MCP 构建和打包资源。" }; }
}

/** Host-created MCP capabilities are fixed to an existing case, never a model-supplied path. */
export async function lexorderMailMcpDefinitions(config: ServerConfig, workspaceId?: string): Promise<Record<string, Record<string, unknown>>> {
  if (!workspaceId || closing.has(config)) return {};
  const entry = process.env.LEXORDER_MAIL_MCP_ENTRY;
  const executable = process.env.LEXORDER_MAIL_MCP_NODE;
  if (!entry || !executable) return {};
  const workspace = config.workspaces.find(item => item.id === workspaceId && item.workspaceType === "local");
  if (!workspace) return {};
  const service = createMailService(config, () => {
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
  });
  // No mailbox connections are opened here. Only explicit calls open IMAP/SMTP.
  if (!(await service.accounts.list()).length) {
    const previous = runtimes.get(config)?.get(workspaceId);
    runtimes.get(config)?.delete(workspaceId);
    if (previous) await (await previous.bridge).close();
    return {};
  }
  if (!(await mailMcpAvailability()).available) return {};
  const identity = JSON.stringify([resolve(workspace.path), workspace.contentPath ? resolve(workspace.contentPath) : "", entry, executable]);
  let entries = runtimes.get(config);
  if (!entries) { entries = new Map(); runtimes.set(config, entries); }
  let saved = entries.get(workspaceId);
  if (saved && saved.identity !== identity) {
    entries.delete(workspaceId);
    await (await saved.bridge).close();
    saved = undefined;
  }
  if (!saved) {
    const bridge = startMailBridge({ workspaceId, handle: async (operation, input) => {
      const current = config.workspaces.find(item => item.id === workspaceId && item.workspaceType === "local");
      const currentIdentity = current && JSON.stringify([resolve(current.path), current.contentPath ? resolve(current.contentPath) : "", entry, executable]);
      if (!current || closing.has(config) || currentIdentity !== identity) {
        throw new ApiError(403, "lexorder_mail_case_changed", "案件已移除或目录已变化，请重新打开会话。");
      }
      return service.execute(current, operation, input);
    } });
    saved = { identity, bridge };
    entries.set(workspaceId, saved);
    const selected = saved;
    void bridge.catch(() => { if (entries.get(workspaceId) === selected) entries.delete(workspaceId); });
  }
  const bridge = await saved.bridge;
  return { "lexorder-mail": {
    type: "local", command: [executable, entry],
    environment: {
      LEXORDER_MAIL_SERVER_URL: bridge.serverUrl, LEXORDER_MAIL_SERVER_TOKEN: bridge.token,
      LEXORDER_MAIL_WORKSPACE_ID: workspaceId,
    },
    timeout: { startup: 30_000, catalog: 30_000, execution: 300_000 },
  } };
}

/** Close at server shutdown; sockets do not keep the process alive. */
export async function closeLexorderMailMcp(config: ServerConfig) {
  closing.add(config);
  const entries = runtimes.get(config);
  runtimes.delete(config);
  if (entries) await Promise.allSettled([...entries.values()].map(async value => (await value.bridge).close()));
}
