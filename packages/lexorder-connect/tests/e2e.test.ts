// The built connector (dist/index.mjs, run by Node as in the packaged app) against a real
// LexOrder server holding the bundled synthetic trial case, driven by the official MCP client.
// Run:  pnpm --filter @lexorder/connect build && bun test packages/lexorder-connect/tests
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { z } from "zod";

const root = await mkdtemp(join(tmpdir(), "lexorder-connect-e2e-"));
Object.assign(process.env, {
  LEGALWORK_RUNTIME_DB: join(root, "runtime.sqlite"), XDG_CONFIG_HOME: join(root, "config"),
  LEGALWORK_DATA_DIR: join(root, "data"), LEGALWORK_PROJECTS_DIR: join(root, "legacy-projects"),
});
const { startServer } = await import("../../../apps/server/src/server.js");
const { openTrialCase } = await import("../../../apps/server/src/lexorder/trial-case.js");
const { connectDiscoveryFile } = await import("../../../apps/server/src/lexorder/connect/gateway.js");

const config: Parameters<typeof startServer>[0] = {
  host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host",
  configPath: join(root, "server.json"), projectsDirectory: join(root, "projects"),
  approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
  startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
};
let server: Awaited<ReturnType<typeof startServer>>;
let caseId: string;
const client = new Client({ name: "Synthetic Assistant", version: "1.0.0" });

const Envelope = z.object({ ok: z.boolean(), referenceData: z.unknown().optional(), error: z.string().optional() });
async function call(name: string, args: Record<string, unknown> = {}) {
  const result = z.object({ isError: z.boolean().optional(), content: z.array(z.object({ type: z.literal("text"), text: z.string() })) })
    .parse(await client.callTool({ name, arguments: args }));
  return { isError: result.isError ?? false, ...Envelope.parse(JSON.parse(result.content[0].text)) };
}
const settings = (body: Record<string, unknown>) => fetch(`http://127.0.0.1:${server.port}/lexorder/connect`, {
  method: "PUT", body: JSON.stringify(body),
  headers: { "Content-Type": "application/json", Authorization: "Bearer synthetic-client", "X-LegalWork-Host-Token": "synthetic-host" },
});

beforeAll(async () => {
  caseId = (await openTrialCase(config)).workspaceId;
  server = await startServer(config);
  await client.connect(new StdioClientTransport({
    command: "node", args: [fileURLToPath(new URL("../dist/index.mjs", import.meta.url))],
    env: { PATH: process.env.PATH ?? "", LEXORDER_CONNECT_DISCOVERY: connectDiscoveryFile(config) },
  }));
}, 60_000);

afterAll(async () => {
  await client.close();
  await server?.stop();
  await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 30 });
});

test("while the switch is off the tools are listed but every call asks to open LexOrder", async () => {
  expect(client.getServerVersion()?.name).toBe("lexorder-connect");
  expect((await client.listTools()).tools).toHaveLength(26);
  expect(await call("lexorder_cases")).toMatchObject({ isError: true, ok: false, error: "请先打开律迹，并在 设置 → 外部助手 中打开开关。" });
});

test("an outside assistant reads and writes the case through the connector", async () => {
  expect((await settings({ enabled: true })).status).toBe(200);
  expect((await client.listTools()).tools.map(tool => tool.name)).toContain("lexorder_task_start");

  const cases = z.object({ cases: z.array(z.object({ id: z.string(), name: z.string(), folder: z.string() })) }).parse((await call("lexorder_cases")).referenceData);
  expect(cases.cases.map(item => item.id)).toEqual([caseId]);

  expect(await call("lexorder_statute_get", { caseId, law: "民法典", article: 577 })).toMatchObject({ ok: true, referenceData: { status: "found" } });
  expect(await call("lexorder_court_fee", { kind: "property", amountYuan: "100000" })).toMatchObject({ isError: false, ok: true });
  expect(await call("lexorder_case_card", { caseId })).toMatchObject({ ok: true });

  const { list } = z.object({ list: z.object({
    revision: z.number(), pageNumberPosition: z.string(), items: z.array(z.record(z.string(), z.unknown())),
  }) }).parse((await call("lexorder_evidence_list", { caseId })).referenceData);
  expect(list.items.length).toBeGreaterThan(0);
  const renamed = list.items.map((item, index) => index === 0 ? { ...item, name: "设备买卖合同（外部助手改名）" } : item);
  const saved = await call("lexorder_evidence_list", { caseId, update: { ...list, items: renamed } });
  expect(saved).toMatchObject({ ok: true });
  expect(JSON.stringify((await call("lexorder_evidence_list", { caseId })).referenceData)).toContain("外部助手改名");

  const rules = z.object({ rules: z.array(z.object({ id: z.string() }).loose()) }).loose().parse((await call("lexorder_deadline_rules")).referenceData);
  expect(rules.rules.length).toBeGreaterThan(0);
  const before = JSON.stringify((await call("lexorder_deadlines", { caseId })).referenceData);
  const calculated = await call("lexorder_deadline_calculate", { caseId, ruleId: "civil-judgment-appeal-15d", triggerDate: "2026-11-02", options: { serviceMethod: "personal" } });
  expect(calculated).toMatchObject({ ok: true, referenceData: { status: "calculated", candidate: { id: expect.any(String) } } });
  expect(JSON.stringify((await call("lexorder_deadlines", { caseId })).referenceData)).not.toBe(before);

  expect(await call("lexorder_case_card", { caseId: "not-a-case" })).toMatchObject({ isError: true, ok: false, referenceData: { code: "lexorder_connect_case" } });
  // No agent engine runs in this test: handing work over is refused cleanly, not left hanging.
  expect(await call("lexorder_task_start", { caseId, prompt: "梳理本案时间线" })).toMatchObject({ isError: true, ok: false });
}, 60_000);

test("look-ups only removes the saving tools, and closing the app is reported plainly", async () => {
  expect((await settings({ enabled: true, access: "read" })).status).toBe(200);
  const names = (await client.listTools()).tools.map(tool => tool.name);
  expect(names).toContain("lexorder_cases");
  expect(names).not.toContain("lexorder_task_start");
  expect(await call("lexorder_deadline_calculate", { caseId, ruleId: "civil-judgment-appeal-15d", triggerDate: "2026-11-02", options: { serviceMethod: "personal" } }))
    .toMatchObject({ ok: false, referenceData: { code: "unknown_tool" } });

  await server.stop();
  expect((await client.listTools()).tools).toHaveLength(26);
  expect(await call("lexorder_cases")).toMatchObject({ isError: true, ok: false, error: "请先打开律迹，并在 设置 → 外部助手 中打开开关。" });
}, 60_000);
