import { afterEach, expect, mock, test } from "bun:test";
import { writeLegalContext } from "../legal-context-store.js";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { LexorderEngineBinding } from "@legalwork/types/lexorder-engine";
import type { CloudImportedPlugin } from "../../cloud-plugins.js";
import type { ServerConfig } from "../../types.js";
import { ApiError } from "../../errors.js";
import { readJson, writeJson } from "../json-store.js";
import { enginePaths, type EngineLaunch, type EngineWorkspace } from "./host-config.js";
import { EngineConnectionStartError, type EngineConnection, type EngineToolDescriptor } from "./stdio.js";

type ConnectorDefinition = { command: string[]; environment: Record<string, string> };
type RuntimeConfiguration = { mcp: { servers: Record<string, ConnectorDefinition> } };
const imports = new Map<string, CloudImportedPlugin[]>();
const configurations = new Map<string, RuntimeConfiguration>();
const key = (config: ServerConfig, workspaceId: string) => `${config.configPath}:${workspaceId}`;

// scripts/ci/run-tests.mjs gives each file its own worker. Only installation and
// native-config reads are replaced; binding/config/status/filesystem code stays real.
mock.module("../../cloud-plugins.js", () => ({
  readInstalledCloudPlugins: async (config: ServerConfig, workspaceId: string) => ({
    skills: {}, providers: {}, marketplaces: {},
    plugins: Object.fromEntries((imports.get(key(config, workspaceId)) ?? []).map(plugin => [plugin.pluginId, plugin])),
  }),
}));
mock.module("../../runtime-opencode-config-store.js", () => ({
  readRuntimeOpencodeConfig: async (config: ServerConfig, workspaceId: string) =>
    configurations.get(key(config, workspaceId)) ?? { mcp: { servers: {} } },
  runtimeStorageDir: (config: Pick<ServerConfig, "configPath">) => {
    if (!config.configPath) throw new Error("Synthetic runtime requires an explicit config path");
    return dirname(config.configPath);
  },
}));
const { LexorderEngineRuntime } = await import("./runtime.js");

function deferred<T>() {
  let resolve: (value: T) => void = () => { throw new Error("Deferred is not initialized"); };
  let reject: (reason: unknown) => void = () => { throw new Error("Deferred is not initialized"); };
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

async function waitForEntry<T>(entered: Promise<void>, operation: Promise<T>) {
  await Promise.race([
    entered,
    operation.then(() => { throw new Error("Synthetic operation completed before reaching its controlled checkpoint"); }),
  ]);
}

function transport(binding: LexorderEngineBinding, sequence: number) {
  let alive = true;
  const closed = deferred<void>();
  let caseReply: unknown = { caseId: binding.engineCaseId };
  let handler: EngineConnection["callTool"] = async name => ({ tool: name, rows: [] });
  const descriptors: EngineToolDescriptor[] = [
    { name: "citation.extract", inputSchema: { type: "object", required: ["caseId"], properties: { caseId: { type: "string" } } } },
    { name: "request.status", inputSchema: { type: "object", properties: { caseId: { type: "string" } } } },
    { name: "library.lookup", inputSchema: { type: "object", required: ["query"] } },
    { name: "case.create", inputSchema: { type: "object" } },
    { name: "case.open", inputSchema: { type: "object" } },
  ];
  const connection = {
    connectionId: `synthetic-connection-${sequence}`, connectedAt: "2026-01-01T00:00:00.000Z", serverVersion: "synthetic-engine-v1",
    isAlive: () => alive,
    listTools: mock(async () => descriptors),
    callTool: mock(async (name: string, args: Record<string, unknown>) => {
      if (!alive) throw new ApiError(503, "synthetic_engine_closed", "Synthetic transport is closed");
      if (name === "case.info") return caseReply;
      return Promise.race([
        handler(name, args),
        closed.promise.then(() => { throw new ApiError(503, "synthetic_engine_closed", "Synthetic call was interrupted"); }),
      ]);
    }),
    close: mock(async () => { alive = false; closed.resolve(); }),
  } satisfies EngineConnection;
  return {
    connection,
    setHandler(next: EngineConnection["callTool"]) { handler = next; },
    setCaseReply(reply: unknown) { caseReply = reply; },
    disconnect() { alive = false; closed.resolve(); },
  };
}
type Transport = ReturnType<typeof transport>;

const temporary: { root: string; runtime: InstanceType<typeof LexorderEngineRuntime> }[] = [];
afterEach(async () => {
  for (const fixture of temporary.splice(0)) {
    await fixture.runtime.closeAll();
    await rm(fixture.root, { recursive: true, force: true });
  }
  imports.clear();
  configurations.clear();
});

async function fixture() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "lexorder-tests-b-runtime-")));
  const appDataDir = join(root, "app-data");
  const pluginRoot = join(root, "plugin");
  const executable = join(pluginRoot, "lexorder");
  const environment = {
    PLUGIN_ROOT: pluginRoot, LEXORDER_ENGINE_APP_ROOT: pluginRoot,
    LEXORDER_ENGINE_TOOLS_ROOT: join(root, "tools"), LEXORDER_ENGINE_JURISDICTIONS_ROOT: join(root, "jurisdictions"),
    LEXORDER_ENGINE_LIBRARY_ROOT: join(root, "library"),
  };
  await Promise.all([appDataDir, ...new Set(Object.values(environment))].map(path => mkdir(path, { recursive: true })));
  await writeFile(executable, "synthetic engine package v1; never executed");
  const config: ServerConfig = {
    host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic", configPath: join(appDataDir, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
    startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
  };
  const definition: ConnectorDefinition = { command: [executable], environment };
  const plugin: CloudImportedPlugin = {
    pluginId: "synthetic-engine-plugin", marketplaceId: null, name: "Synthetic engine", description: null,
    updatedAt: "2026-12-01T00:00:00.000Z", importedAt: 1, sourceKind: "plugin",
    files: [{ configObjectId: "synthetic-connector", versionId: "v1", objectType: "mcp", title: "Synthetic engine", path: "opencode.jsonc#mcp.lexorder_engine", updatedAt: null }],
    connectorDefaults: { lexorder_engine: definition },
  };
  const cases: { workspace: EngineWorkspace; binding: LexorderEngineBinding; bindingPath: string; paths: ReturnType<typeof enginePaths> }[] = [];
  for (const { suffix, digit } of [{ suffix: "a", digit: "1" }, { suffix: "b", digit: "2" }]) {
    const workspace: EngineWorkspace = { id: `synthetic-case-${suffix}`, name: `Synthetic case ${suffix}`, path: join(root, `materials-${suffix}`) };
    const paths = enginePaths(appDataDir, workspace.id);
    const binding: LexorderEngineBinding = {
      version: 1, workspaceId: workspace.id, engineCaseId: "c" + digit.repeat(32), engineCaseDir: paths.caseDir,
      createdAt: "2026-12-01T00:00:00.000Z", profileVersion: "synthetic-cn-v1",
    };
    const bindingPath = join(workspace.path, ".legalwork", "lexorder", "engine-binding.json");
    await mkdir(join(paths.caseDir, ".lexorder"), { recursive: true });
    await writeJson(join(paths.caseDir, ".lexorder", "case.json"), { caseId: binding.engineCaseId, primaryJurisdiction: "cn-mainland", relatedJurisdictions: [] });
    await writeJson(bindingPath, binding);
    await writeLegalContext(workspace.path, "cn-mainland");
    await writeFile(join(workspace.path, "material.txt"), `Synthetic materials ${suffix}`);
    imports.set(key(config, workspace.id), [plugin]);
    configurations.set(key(config, workspace.id), { mcp: { servers: { lexorder_engine: definition } } });
    cases.push({ workspace, binding, bindingPath, paths });
  }
  const a = cases[0], b = cases[1];
  if (!a || !b) throw new Error("Missing synthetic case fixtures");
  const opened: { workspaceId: string; launch: EngineLaunch; transport: Transport }[] = [];
  let nextOpening: ((value: Transport, launch: EngineLaunch) => Promise<EngineConnection>) | undefined;
  const connect = mock(async (launch: EngineLaunch): Promise<EngineConnection> => {
    const target = cases.find(entry => entry.paths.hostConfigPath === launch.configPath);
    if (!target) throw new Error("Unexpected engine creation: fixture bindings are already present");
    const value = transport(target.binding, opened.length + 1);
    opened.push({ workspaceId: target.workspace.id, launch, transport: value });
    const opening = nextOpening;
    nextOpening = undefined;
    return opening ? opening(value, launch) : value.connection;
  });
  const runtime = new LexorderEngineRuntime(config, connect);
  temporary.push({ root, runtime });
  return {
    root, config, appDataDir, executable, plugin, definition, a, b, runtime, connect, opened,
    onNextOpen(opening: (value: Transport, launch: EngineLaunch) => Promise<EngineConnection>) { nextOpening = opening; },
    latest(workspaceId = a.workspace.id) {
      const current = opened.filter(entry => entry.workspaceId === workspaceId).at(-1);
      if (!current) throw new Error("No synthetic connection opened for " + workspaceId);
      return current.transport;
    },
  };
}

test("status reads never start an engine, and queued calls reuse one connection for their own case", async () => {
  const f = await fixture();
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ bindingState: "ready", connected: false, querySucceeded: false });
  expect(f.connect).toHaveBeenCalledTimes(0);
  const args = { text: "Synthetic quotation" };
  await Promise.all([
    f.runtime.listTools(f.a.workspace),
    f.runtime.callTool(f.a.workspace, "citation.extract", args, { stateful: true }),
    f.runtime.callTool(f.a.workspace, "citation.extract", { text: "Second synthetic quotation" }, { stateful: true }),
  ]);
  expect(f.connect).toHaveBeenCalledTimes(1);
  expect(f.latest().connection.callTool.mock.calls[0]).toEqual(["case.info", { caseId: f.a.binding.engineCaseId }]);
  expect(f.latest().connection.callTool.mock.calls[1]).toEqual(["citation.extract", { ...args, caseId: f.a.binding.engineCaseId }]);
  expect(args).toEqual({ text: "Synthetic quotation" });
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ phase: "query-succeeded", connected: true, lastQueryTool: "citation.extract" });
  expect(await f.runtime.readStatus(f.b.workspace)).toMatchObject({ connected: false, querySucceeded: false });
});

test("optional case IDs remain absent and transport discovery is not business-query evidence", async () => {
  const f = await fixture();
  const tools = await f.runtime.listTools(f.a.workspace);
  expect(tools.map(tool => tool.name)).toEqual(["citation.extract", "request.status", "library.lookup"]);
  await f.runtime.callTool(f.a.workspace, "request.status", { requestId: "synthetic-request" }, { stateful: false });
  expect(f.latest().connection.callTool.mock.calls.at(-1)).toEqual(["request.status", { requestId: "synthetic-request" }]);
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ phase: "connected", querySucceeded: false, lastQueryAt: null });
});

test("read-only operations on an unbound case never create a vault or start a transport", async () => {
  const f = await fixture();
  await rm(f.a.bindingPath);
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ bindingState: "unbound", connected: false, querySucceeded: false });
  await expect(f.runtime.listTools(f.a.workspace)).rejects.toMatchObject({ code: "lexorder_engine_binding_unavailable" });
  expect(f.connect).toHaveBeenCalledTimes(0);
  expect(await readJson(f.a.bindingPath)).toBeUndefined();
  expect(await readJson(f.a.paths.requestPath)).toBeUndefined();
  expect(await readJson(join(f.a.paths.caseDir, ".lexorder", "case.json"))).toEqual({ caseId: f.a.binding.engineCaseId, primaryJurisdiction: "cn-mainland", relatedJurisdictions: [] });
});

test("a disabled engine rejects its first call without starting a connection or changing its binding", async () => {
  const f = await fixture();
  await f.runtime.setEnabled(false);
  await expect(f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true }))
    .rejects.toMatchObject({ code: "lexorder_engine_disabled" });
  expect(f.connect).toHaveBeenCalledTimes(0);
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ enabled: false, connected: false, querySucceeded: false });
  expect(await readJson(f.a.bindingPath)).toEqual(f.a.binding);
});

test("one blocked case cannot block another case or lend it a connection, case ID or query receipt", async () => {
  const f = await fixture();
  await Promise.all([f.runtime.listTools(f.a.workspace), f.runtime.listTools(f.b.workspace)]);
  const entered = deferred<void>(), result = deferred<unknown>();
  f.latest().setHandler(async () => { entered.resolve(); return result.promise; });
  const aCall = f.runtime.callTool(f.a.workspace, "citation.extract", { text: "Synthetic A" }, { stateful: true });
  await waitForEntry(entered.promise, aCall);
  await f.runtime.callTool(f.b.workspace, "citation.extract", { text: "Synthetic B" }, { stateful: true });
  expect(await f.runtime.readStatus(f.b.workspace)).toMatchObject({ querySucceeded: true, workspaceId: f.b.workspace.id });
  expect(f.latest(f.b.workspace.id).connection.callTool.mock.calls.at(-1)?.[1]).toMatchObject({ caseId: f.b.binding.engineCaseId });
  expect(f.latest().connection.callTool.mock.calls.at(-1)?.[1]).toMatchObject({ caseId: f.a.binding.engineCaseId });
  result.resolve({ case: "synthetic-a" });
  expect(await aCall).toEqual({ case: "synthetic-a" });
  expect(f.connect).toHaveBeenCalledTimes(2);
});

test("cross-case arguments, lifecycle bypasses, missing tools and incorrect stateful scopes never dispatch", async () => {
  const f = await fixture();
  await f.runtime.listTools(f.a.workspace);
  await expect(f.runtime.callTool(f.a.workspace, "citation.extract", { caseId: f.b.binding.engineCaseId }, { stateful: true }))
    .rejects.toMatchObject({ code: "lexorder_engine_case_argument" });
  for (const name of ["case.create", "case.open"]) {
    await expect(f.runtime.callTool(f.a.workspace, name, {}, { stateful: true }))
      .rejects.toMatchObject({ code: "lexorder_engine_case_lifecycle" });
  }
  await expect(f.runtime.callTool(f.a.workspace, "../case.open", {}, { stateful: true }))
    .rejects.toMatchObject({ code: "lexorder_engine_tool_name" });
  await expect(f.runtime.callTool(f.a.workspace, "synthetic.missing", {}, { stateful: false }))
    .rejects.toMatchObject({ code: "lexorder_engine_tool_missing" });
  await expect(f.runtime.callTool(f.a.workspace, "library.lookup", { query: "synthetic" }, { stateful: true }))
    .rejects.toMatchObject({ code: "lexorder_engine_tool_scope" });
  expect(f.latest().connection.callTool.mock.calls).toEqual([["case.info", { caseId: f.a.binding.engineCaseId }]]);
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ connected: true, querySucceeded: false });
});

for (const failure of [
  { status: 504, code: "lexorder_engine_timeout" },
  { status: 502, code: "lexorder_engine_tool_error" },
]) {
  test(`a ${failure.code} response clears previous successful-query evidence`, async () => {
    const f = await fixture();
    await f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
    expect((await f.runtime.readStatus(f.a.workspace)).querySucceeded).toBe(true);
    f.latest().setHandler(async () => { throw new ApiError(failure.status, failure.code, "Synthetic engine failure"); });
    await expect(f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true }))
      .rejects.toMatchObject({ code: failure.code });
    expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ connected: true, querySucceeded: false, lastQueryAt: null, lastQueryTool: null });
    expect(f.latest().connection.close).toHaveBeenCalledTimes(0);
  });
}

test("a mismatched case.info reply closes the new connection before exposing business tools", async () => {
  const f = await fixture();
  f.onNextOpen(async value => { value.setCaseReply({ caseId: f.b.binding.engineCaseId }); return value.connection; });
  await expect(f.runtime.listTools(f.a.workspace)).rejects.toMatchObject({ code: "lexorder_engine_case_mismatch" });
  expect(f.latest().connection.close).toHaveBeenCalledTimes(1);
  expect(f.latest().connection.listTools).toHaveBeenCalledTimes(0);
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ bindingState: "case-mismatch", connected: false, querySucceeded: false });
});

test("a Rust CASE_MISMATCH business error drops the connection and successful-query observation", async () => {
  const f = await fixture();
  await f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  f.latest().setHandler(async () => { throw new ApiError(409, "lexorder_engine_tool_error", "Synthetic mismatch", { engineCode: "CASE_MISMATCH" }); });
  await expect(f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true })).rejects.toMatchObject({ code: "lexorder_engine_tool_error" });
  expect(f.latest().connection.close).toHaveBeenCalledTimes(1);
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ bindingState: "case-mismatch", connected: false, querySucceeded: false });
});

test("revokeCase interrupts in-flight and queued work; registering again permits only fresh calls", async () => {
  const f = await fixture();
  await Promise.all([f.runtime.listTools(f.a.workspace), f.runtime.listTools(f.b.workspace)]);
  const old = f.latest(), entered = deferred<void>(), neverCompleted = deferred<unknown>();
  old.setHandler(async () => { entered.resolve(); return neverCompleted.promise; });
  const active = f.runtime.callTool(f.a.workspace, "citation.extract", { text: "Old in-flight work" }, { stateful: true });
  const queued = f.runtime.callTool(f.a.workspace, "citation.extract", { text: "Old queued work" }, { stateful: true });
  const outcomes = Promise.allSettled([active, queued]);
  await waitForEntry(entered.promise, active);
  const revoked = f.runtime.revokeCase(f.a.workspace.id);
  const registered = f.runtime.registerCase(f.a.workspace.id);
  const results = await outcomes;
  expect(results[0]).toMatchObject({ status: "rejected", reason: { code: "synthetic_engine_closed" } });
  expect(results[1]).toMatchObject({ status: "rejected", reason: { code: "lexorder_engine_case_revoked" } });
  await revoked;
  await registered;
  expect(old.connection.callTool.mock.calls.filter(call => call[0] === "citation.extract")).toHaveLength(1);
  expect(old.connection.isAlive()).toBe(false);
  await f.runtime.callTool(f.a.workspace, "citation.extract", { text: "Fresh registered work" }, { stateful: true });
  expect(f.latest().connection.connectionId).not.toBe(old.connection.connectionId);
  expect(f.latest(f.b.workspace.id).connection.close).toHaveBeenCalledTimes(0);
  expect(await readJson(f.a.bindingPath)).toEqual(f.a.binding);
  expect(await readFile(join(f.a.workspace.path, "material.txt"), "utf8")).toBe("Synthetic materials a");
});

test("revocation while a transport is opening closes its eventual connection before registration can reuse it", async () => {
  const f = await fixture();
  const entered = deferred<void>(), opening = deferred<EngineConnection>();
  f.onNextOpen(async () => { entered.resolve(); return opening.promise; });
  const pending = f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  const outcome = Promise.allSettled([pending]);
  await waitForEntry(entered.promise, pending);
  const old = f.latest();
  const revoked = f.runtime.revokeCase(f.a.workspace.id);
  const registered = f.runtime.registerCase(f.a.workspace.id);
  opening.resolve(old.connection);
  expect((await outcome)[0]).toMatchObject({ status: "rejected", reason: { code: "lexorder_engine_case_revoked" } });
  await revoked;
  await registered;
  expect(old.connection.isAlive()).toBe(false);
  expect(old.connection.callTool).toHaveBeenCalledTimes(0);
  await f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  expect(f.connect).toHaveBeenCalledTimes(2);
});

test("disabling cancels active and queued requests, preserves bindings, and enabling opens a fresh connection", async () => {
  const f = await fixture();
  await f.runtime.listTools(f.a.workspace);
  const old = f.latest(), entered = deferred<void>(), waiting = deferred<unknown>();
  old.setHandler(async () => { entered.resolve(); return waiting.promise; });
  const active = f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  const queued = f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  const outcomes = Promise.allSettled([active, queued]);
  await waitForEntry(entered.promise, active);
  const disabled = f.runtime.setEnabled(false);
  const results = await outcomes;
  expect(results[0]).toMatchObject({ status: "rejected", reason: { code: "synthetic_engine_closed" } });
  expect(results[1]).toMatchObject({ status: "rejected", reason: { code: "lexorder_engine_disabled" } });
  expect(await disabled).toEqual({ version: 1, enabled: false });
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ enabled: false, connected: false, querySucceeded: false });
  expect(await readJson(f.a.bindingPath)).toEqual(f.a.binding);
  await f.runtime.setEnabled(true);
  await f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  expect(f.latest().connection.connectionId).not.toBe(old.connection.connectionId);
});

test("closeAll closes every case and permanently rejects calls, status reads and registration", async () => {
  const f = await fixture();
  await Promise.all([f.runtime.listTools(f.a.workspace), f.runtime.listTools(f.b.workspace)]);
  await f.runtime.closeAll();
  for (const entry of f.opened) expect(entry.transport.connection.close).toHaveBeenCalledTimes(1);
  await expect(f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true })).rejects.toMatchObject({ code: "lexorder_engine_stopped" });
  await expect(f.runtime.readStatus(f.b.workspace)).rejects.toMatchObject({ code: "lexorder_engine_stopped" });
  await expect(f.runtime.registerCase(f.a.workspace.id)).rejects.toMatchObject({ code: "lexorder_engine_stopped" });
  expect(f.connect).toHaveBeenCalledTimes(2);
});

test("uninstalling a case plugin releases only that case and remembered connector names stay filtered", async () => {
  const f = await fixture();
  await Promise.all([
    f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true }),
    f.runtime.callTool(f.b.workspace, "citation.extract", {}, { stateful: true }),
  ]);
  imports.set(key(f.config, f.a.workspace.id), []);
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ phase: "not-installed", installation: null, connected: false, querySucceeded: false });
  expect(f.latest().connection.close).toHaveBeenCalledTimes(0);
  expect(await f.runtime.readStatus(f.b.workspace)).toMatchObject({ querySucceeded: true });
  const connectors = { lexorder_engine: { label: "Synthetic engine" }, unrelated: { label: "Synthetic unrelated connector" } };
  expect(await f.runtime.projectConnectors(f.a.workspace.id, connectors)).toEqual({ unrelated: connectors.unrelated });
  expect(connectors.lexorder_engine.label).toBe("Synthetic engine");
  expect(await readJson(f.a.bindingPath)).toEqual(f.a.binding);
  await expect(f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true })).rejects.toMatchObject({ code: "lexorder_engine_not_installed" });
  expect(f.latest().connection.close).toHaveBeenCalledTimes(1);
  expect(f.latest(f.b.workspace.id).connection.close).toHaveBeenCalledTimes(0);
});

test("replacing the executable invalidates its digest, connection and old successful-query evidence", async () => {
  const f = await fixture();
  await f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  const before = await f.runtime.readStatus(f.a.workspace), old = f.latest();
  expect(before.installation?.sha256).toMatch(/^[a-f0-9]{64}$/);
  await writeFile(f.executable, "synthetic engine package v2 with a different size; never executed");
  const after = await f.runtime.readStatus(f.a.workspace);
  expect(after.installation?.sha256).not.toBe(before.installation?.sha256);
  expect(after).toMatchObject({ connected: false, querySucceeded: false, lastQueryAt: null });
  expect(old.connection.close).toHaveBeenCalledTimes(0);
  await f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  expect(old.connection.close).toHaveBeenCalledTimes(1);
  expect(f.connect).toHaveBeenCalledTimes(2);
  expect(f.latest().connection.callTool.mock.calls[0]).toEqual(["case.info", { caseId: f.a.binding.engineCaseId }]);
});

test("removing native connector configuration invalidates an imported package instead of using its defaults", async () => {
  const f = await fixture();
  await f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  configurations.set(key(f.config, f.a.workspace.id), { mcp: { servers: {} } });
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ phase: "needs-configuration", connected: false, querySucceeded: false, configured: false });
  expect(f.latest().connection.close).toHaveBeenCalledTimes(0);
  await expect(f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true }))
    .rejects.toMatchObject({ code: "lexorder_engine_not_configured" });
  expect(f.latest().connection.close).toHaveBeenCalledTimes(1);
  expect(f.connect).toHaveBeenCalledTimes(1);
});

test("an unexpectedly ended transport loses its receipt and the next call verifies a new connection", async () => {
  const f = await fixture();
  await f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  const old = f.latest();
  old.disconnect();
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ connected: false, querySucceeded: false, lastQueryAt: null });
  await f.runtime.callTool(f.a.workspace, "citation.extract", {}, { stateful: true });
  expect(f.connect).toHaveBeenCalledTimes(2);
  expect(f.latest().connection.connectionId).not.toBe(old.connection.connectionId);
});

test("startup failures retain ownership long enough to close the partial connection without publishing success", async () => {
  const f = await fixture();
  f.onNextOpen(async value => { throw new EngineConnectionStartError(value.connection, new Error("Synthetic handshake failure")); });
  await expect(f.runtime.listTools(f.a.workspace)).rejects.toMatchObject({ code: "lexorder_engine_stop_failed" });
  expect(f.latest().connection.close).toHaveBeenCalledTimes(1);
  expect(f.latest().connection.callTool).toHaveBeenCalledTimes(0);
  expect(await f.runtime.readStatus(f.a.workspace)).toMatchObject({ connected: false, querySucceeded: false, lastQueryAt: null });
});
