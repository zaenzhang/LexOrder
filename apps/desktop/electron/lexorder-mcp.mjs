import { app } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * One import in main.mjs exposes the bundled local MCP entry to the embedded server.
 * Account secrets and the per-workspace RPC capability are created by the server, not
 * persisted here or written into connector definitions. No mail connection starts here.
 */
const directory = path.dirname(fileURLToPath(import.meta.url));
const entry = app.isPackaged
  ? path.join(process.resourcesPath, "lexorder-mail-mcp", "index.mjs")
  : path.resolve(directory, "../../../packages/lexorder-mail-mcp/dist/index.mjs");
// Match prepare-node-runtime.mjs and runtime.mjs#bundledNodeDirectory.
// Packaged Electron has RunAsNode fused off; always use the existing standalone Node.
const resources = app.isPackaged ? process.resourcesPath : path.resolve(directory, "../resources");
const executable = path.join(resources, "node", process.platform === "win32" ? "node.exe" : "node");

process.env.LEXORDER_MAIL_MCP_ENTRY = entry;
process.env.LEXORDER_MAIL_MCP_NODE = executable;

// Settings → 外部助手 shows other assistant tools how to start this connector.
process.env.LEXORDER_CONNECT_ENTRY = app.isPackaged
  ? path.join(process.resourcesPath, "lexorder-connect", "index.mjs")
  : path.resolve(directory, "../../../packages/lexorder-connect/dist/index.mjs");
process.env.LEXORDER_CONNECT_NODE = executable;

export const lexorderMailMcpRuntime = Object.freeze({ entry, executable });
