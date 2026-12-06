import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMailMcpServer } from "./server.js";

async function main() {
  const serverUrl = process.env.LEXORDER_MAIL_SERVER_URL ?? "";
  const token = process.env.LEXORDER_MAIL_SERVER_TOKEN ?? "";
  const workspaceId = process.env.LEXORDER_MAIL_WORKSPACE_ID ?? "";
  const server = createMailMcpServer({ serverUrl, token, workspaceId });
  await server.connect(new StdioServerTransport());
  const close = async () => { await server.close(); process.exit(0); };
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
}

main().catch(() => {
  process.stderr.write("律迹邮箱 MCP 无法启动，请重新打开案件并检查邮箱连接。\n");
  process.exitCode = 1;
});
