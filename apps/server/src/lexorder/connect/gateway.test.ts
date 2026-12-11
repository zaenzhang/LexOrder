import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConnectCatalogSchema, ConnectDiscoverySchema, ConnectViewSchema } from "@legalwork/types/lexorder-connect";
import { z } from "zod";
import { DocumentPreparation } from "../../document-preparation/service.js";
import { ApprovalService } from "../../approvals.js";
import { ApiError } from "../../errors.js";
import { ReloadEventStore } from "../../events.js";
import { OcrManager } from "../../ocr/manager.js";
import { registerLexorderRoutes } from "../../routes/lexorder.js";
import { matchRoute, type RequestContext, type Route } from "../../routes/registry.js";
import { TokenService } from "../../tokens.js";
import type { Actor, ServerConfig, WorkspaceInfo } from "../../types.js";
import { closeRuntimeProfileStorage } from "../../runtime-storage-lifecycle.js";
import { writeLegalContext } from "../legal-context-store.js";
import { readMatterFacts } from "../matter/store.js";
import { CONNECT_TASK_AGENT, CONNECT_TASK_TOOLS, connectTaskPermissions, hasConnectTaskBoundary } from "./access.js";
import { connectCatalog } from "./tools.js";
import { closeConnectGateway, connectDiscoveryFile, connectPlatformConfigs, publishConnectGateway, registerConnectRoutes } from "./gateway.js";

const roots: string[] = [];
const stops: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

const host: Actor = { type: "host", scope: "owner" };
const rank = { viewer: 1, collaborator: 2, owner: 3 };

async function gateway() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-connect-")); roots.push(root);
  const a: WorkspaceInfo = { id: "case-a", path: join(root, "a"), name: "Synthetic A", preset: "starter", workspaceType: "local" };
  const b: WorkspaceInfo = { ...a, id: "case-b", path: join(root, "b"), name: "Synthetic B" };
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", hostTokenSource: "cli",
    configPath: join(root, "server.json"), workspaces: [a, b], authorizedRoots: [],
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], readOnly: false,
    startedAt: 0, tokenSource: "cli", logFormat: "json", logRequests: false };
  await Promise.all([mkdir(a.path), mkdir(b.path)]);
  await Promise.all([writeLegalContext(a.path, "cn-mainland"), writeLegalContext(b.path, "cn-mainland")]);
  const ocr = new OcrManager(join(root, "ocr"));
  const preparation = new DocumentPreparation(ocr);
  stops.push(async () => {
    await closeConnectGateway(config);
    preparation.stop();
    ocr.stop();
    await closeRuntimeProfileStorage(config);
  });
  const routes: Route[] = [];
  const ensureWritable = () => { if (config.readOnly) throw new ApiError(403, "read_only", "Synthetic read only"); };
  registerLexorderRoutes({
    config, routes, redactionOcr: ocr, preparation, ensureWritable,
    jsonResponse: (value, status) => Response.json(value, { status }),
    readJsonBodyLimited: async request => z.record(z.string(), z.unknown()).parse(await request.json()),
    requireClientScope: (ctx, scope) => {
      if (!ctx.actor?.scope || rank[ctx.actor.scope] < rank[scope]) throw new ApiError(403, "forbidden", "Insufficient token scope");
    },
    resolveWorkspace: async (_config, id) => {
      const workspace = config.workspaces.find(item => item.id === id);
      if (!workspace) throw new ApiError(404, "workspace_missing", "Synthetic missing workspace");
      return workspace;
    },
    listP6Workspaces: async () => [a, b], onWorkspacesChanged() {},
    readDestinations: async () => { throw new Error("Connect calls must not activate integrations."); },
  });
  registerConnectRoutes({ routes, config, ensureWritable, listCases: async () => [a, b] });

  async function send(method: string, path: string, init: { actor?: Actor; headers?: Record<string, string>; body?: unknown; origin?: string } = {}) {
    const url = new URL(path, init.origin ?? "http://127.0.0.1:4321");
    const route = matchRoute(routes, method, url.pathname);
    if (!route) throw new Error("Missing route " + path);
    const ctx: RequestContext = { config, url, params: route.params, actor: init.actor,
      request: new Request(url, { method, headers: init.headers, ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }) }),
      approvals: new ApprovalService(config.approval), reloadEvents: new ReloadEventStore(), tokens: new TokenService(config) };
    const response = await route.handler(ctx);
    return { status: response.status, body: await response.json() as unknown };
  }
  const save = async (settings: Record<string, unknown>) =>
    ConnectViewSchema.parse((await send("PUT", "/lexorder/connect", { actor: host, body: settings })).body);
  const token = async () => ConnectDiscoverySchema.parse(JSON.parse(await readFile(connectDiscoveryFile(config), "utf8"))).token;
  const call = async (tool: string, args?: unknown, headers?: Record<string, string>) => {
    const result = await send("POST", "/lexorder/connect/call", {
      headers: headers ?? { Authorization: "Bearer " + await token() }, body: { tool, arguments: args, client: "Synthetic <b>Tool</b>" },
    });
    return { status: result.status, ...z.object({ ok: z.boolean().optional(), referenceData: z.unknown(), code: z.string().optional() }).parse(result.body) };
  };
  return { config, a, b, send, save, token, call };
}

test("stays closed until the lawyer turns it on, and answers every refusal the same way", async () => {
  const { config, send, save, token, call } = await gateway();
  await publishConnectGateway(config, 4321);
  await expect(readFile(connectDiscoveryFile(config))).rejects.toMatchObject({ code: "ENOENT" });
  expect((await send("GET", "/lexorder/connect/catalog", { headers: { Authorization: "Bearer anything" } })).status).toBe(401);
  await expect(send("PUT", "/lexorder/connect", { actor: { type: "remote", scope: "owner" }, body: { enabled: true } })).rejects.toMatchObject({ status: 403 });

  const view = await save({ enabled: true });
  expect(view.settings).toEqual({ enabled: true, access: "write", cases: "all" });
  const secret = await token();
  expect(JSON.stringify(view)).not.toContain(secret);
  expect(JSON.parse(await readFile(connectDiscoveryFile(config), "utf8"))).toMatchObject({ version: 1, baseUrl: "http://127.0.0.1:4321", pid: process.pid });

  const good = { Authorization: "Bearer " + secret };
  expect((await send("GET", "/lexorder/connect/catalog", { headers: good })).status).toBe(200);
  const refusals = await Promise.all([
    send("GET", "/lexorder/connect/catalog", {}),
    send("GET", "/lexorder/connect/catalog", { headers: { Authorization: "Bearer " + secret + "x" } }),
    send("GET", "/lexorder/connect/catalog", { headers: { ...good, Origin: "https://example.test" } }),
    send("GET", "/lexorder/connect/catalog", { headers: good, origin: "http://192.168.1.20:4321" }),
    send("POST", "/lexorder/connect/call", { headers: { Authorization: "Bearer " + config.token }, body: { tool: "lexorder_cases" } }),
  ]);
  for (const refusal of refusals) expect(refusal).toEqual(refusals[0]);
  expect(refusals[0].status).toBe(401);

  // Off and on again: the earlier token no longer opens anything.
  await save({ enabled: false });
  await expect(readFile(connectDiscoveryFile(config))).rejects.toMatchObject({ code: "ENOENT" });
  expect((await call("lexorder_cases", {}, good)).status).toBe(401);
  await save({ enabled: true });
  expect(await token()).not.toBe(secret);
  expect((await call("lexorder_cases", {}, good)).status).toBe(401);
  await closeConnectGateway(config);
  await expect(readFile(connectDiscoveryFile(config))).rejects.toMatchObject({ code: "ENOENT" });
});

test("look-ups only offers no saving tools and cannot save through any of them", async () => {
  const { config, a, send, save, token, call } = await gateway();
  await publishConnectGateway(config, 4321);
  await save({ enabled: true, access: "read" });
  const catalog = ConnectCatalogSchema.parse((await send("GET", "/lexorder/connect/catalog", { headers: { Authorization: "Bearer " + await token() } })).body);
  const names = catalog.tools.map(tool => tool.name);
  expect(names).toContain("lexorder_matter_facts");
  for (const hidden of ["lexorder_task_start", "lexorder_deadline_calculate", "lexorder_document_draft", "lexorder_markdown_draft"]) expect(names).not.toContain(hidden);
  expect(catalog.tools.find(tool => tool.name === "lexorder_matter_facts")?.inputSchema).toMatchObject({ properties: { caseId: {} }, additionalProperties: false });
  expect(JSON.stringify(catalog.tools.find(tool => tool.name === "lexorder_matter_facts")?.inputSchema)).not.toContain("update");

  expect(await call("lexorder_matter_facts", { caseId: a.id })).toMatchObject({ status: 200, ok: true });
  expect(await call("lexorder_matter_facts", { caseId: a.id, update: { cause: "买卖合同纠纷" } })).toMatchObject({ ok: false, referenceData: { code: "invalid_arguments" } });
  expect(await call("lexorder_task_start", { caseId: a.id, prompt: "梳理时间线" })).toMatchObject({ ok: false, referenceData: { code: "unknown_tool" } });
  expect((await readMatterFacts(a.path)).cause).toBe("");
});

test("works only inside the chosen cases and records calls without their content", async () => {
  const { config, a, b, send, save, call } = await gateway();
  await publishConnectGateway(config, 4321);
  await save({ enabled: true, cases: [a.id] });
  expect(await call("lexorder_cases")).toMatchObject({ ok: true, referenceData: { cases: [{ id: a.id, name: "Synthetic A", folder: a.path }] } });
  expect(await call("lexorder_case_card", { caseId: b.id })).toMatchObject({ ok: false, referenceData: { code: "lexorder_connect_case" } });
  expect(await call("lexorder_case_card", { caseId: "../" + a.id })).toMatchObject({ ok: false, referenceData: { code: "lexorder_connect_case" } });
  expect(await call("lexorder_statute_get", { caseId: a.id, law: "民法典", article: 509 })).toMatchObject({ ok: true, referenceData: { status: "found" } });
  expect(await call("lexorder_statute_get", { law: "民法典", article: 509 })).toMatchObject({ ok: true, referenceData: { status: "found" } });
  expect(await call("lexorder_court_fee", { kind: "property", amountYuan: "100000" })).toMatchObject({ status: 200 });
  expect(await call("lexorder_matter_facts", { caseId: a.id, update: { cause: "买卖合同纠纷" } })).toMatchObject({ ok: true });
  expect((await readMatterFacts(a.path)).cause).toBe("买卖合同纠纷");
  expect(await call("lexorder_task_status", { taskId: "00000000-0000-4000-8000-000000000000" })).toMatchObject({ ok: false, referenceData: { code: "lexorder_connect_task_unknown" } });

  const { activity } = ConnectViewSchema.parse((await send("GET", "/lexorder/connect", { actor: host })).body);
  expect(activity[0]).toMatchObject({ tool: "lexorder_task_status", caseName: null, ok: false, client: "Synthetic bToolb" });
  expect(activity.find(entry => entry.tool === "lexorder_matter_facts")).toMatchObject({ caseName: "Synthetic A", ok: true });
  for (const entry of activity) expect(Object.keys(entry).sort()).toEqual(["at", "caseName", "client", "ok", "tool"]);
  expect(JSON.stringify(activity)).not.toContain("买卖合同纠纷");
});

test("configuration entries name the connector and the discovery file, never a token", () => {
  const configs = connectPlatformConfigs({ executable: "C:\\Program Files\\LexOrder\\resources\\node\\node.exe", entry: "C:\\x\\index.mjs" }, "C:\\Users\\me\\connect-discovery.json");
  expect(configs.map(item => item.id)).toEqual(["workbuddy", "deepseek-harness", "autoclaw", "openclaw", "generic"]);
  expect(JSON.parse(configs[0].config)).toEqual({ mcpServers: { lexorder: {
    command: "C:\\Program Files\\LexOrder\\resources\\node\\node.exe", args: ["C:\\x\\index.mjs"],
    env: { LEXORDER_CONNECT_DISCOVERY: "C:\\Users\\me\\connect-discovery.json" },
  } } });
  expect(configs[1].config).toContain("name: '@deepseek-ai/dsh-mcp-client'");
  expect(configs[1].config).toContain('command: "C:\\\\Program Files\\\\LexOrder\\\\resources\\\\node\\\\node.exe"');
  for (const item of configs) expect(item.config.toLowerCase()).not.toContain("token");
});

test("the bundled tool list matches the tools the gateway serves", async () => {
  // Stale? Run: bun scripts/gen-connect-catalog.ts
  expect((await readFile(new URL("../../../../../packages/lexorder-connect/catalog.json", import.meta.url), "utf8")).replaceAll("\r\n", "\n"))
    .toBe(JSON.stringify(connectCatalog("write"), null, 2) + "\n");
});

test("handed-over tasks run with case tools only", async () => {
  const permissions = connectTaskPermissions([{ action: "lexorder_matter_*", resource: "*", effect: "ask" }, { action: "bash", resource: "*", effect: "allow" }]);
  expect(permissions[0]).toEqual({ action: "*", resource: "*", effect: "deny" });
  expect(permissions).toContainEqual({ action: "lexorder_matter_facts", resource: "*", effect: "ask" });
  expect(permissions.some(rule => rule.action === "bash" || rule.action === "question")).toBe(false);
  expect(hasConnectTaskBoundary({ id: CONNECT_TASK_AGENT, permissions })).toBe(true);
  expect(hasConnectTaskBoundary({ id: CONNECT_TASK_AGENT, permissions: [...permissions, { action: "bash", resource: "*", effect: "allow" }] })).toBe(false);
  expect(hasConnectTaskBoundary({ id: "legalwork", permissions })).toBe(false);
  expect(hasConnectTaskBoundary(undefined)).toBe(false);

  const source = await readFile(new URL("../../opencode-plugins/lexorder-tools.ts", import.meta.url), "utf8");
  const builtIn = new Set([...source.matchAll(/name: "(lexorder_[a-z_]+)"/g)].map(match => match[1]));
  for (const tool of CONNECT_TASK_TOOLS) if (tool.startsWith("lexorder_")) expect(builtIn.has(tool)).toBe(true);
});
