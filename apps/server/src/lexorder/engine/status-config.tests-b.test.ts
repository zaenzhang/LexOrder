import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LexorderEngineBinding } from "@legalwork/types/lexorder-engine";
import { readJson, writeJson } from "../json-store.js";
import {
  enginePaths, prepareEngineHostConfig, readEngineExecution,
  type EngineConfiguration, type EngineWorkspace,
} from "./host-config.js";
import {
  deriveEngineStatus, isEngineBusinessQuery, readEngineSettings, writeEngineSettings,
  type EngineStatusObservation,
} from "./status.js";

const temporary: string[] = [];
afterEach(async () => {
  for (const root of temporary.splice(0)) await rm(root, { recursive: true, force: true });
});

async function temporaryRoot() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "lexorder-tests-b-status-")));
  temporary.push(root);
  return root;
}

function observation(): EngineStatusObservation {
  return {
    workspaceId: "synthetic-case-a", enabled: true, bindingState: "ready",
    installation: { pluginId: "synthetic-engine", version: null, sha256: null },
    configuration: { fingerprint: "configuration-a" },
    connection: {
      workspaceId: "synthetic-case-a", configurationFingerprint: "configuration-a",
      connectionId: "connection-a", connectedAt: "2026-12-01T10:00:00.000Z",
    },
    lastQuery: {
      workspaceId: "synthetic-case-a", configurationFingerprint: "configuration-a",
      connectionId: "connection-a", succeededAt: "2026-12-01T10:00:00.000Z", toolName: "citation.extract",
    },
    executionConfigured: false,
  };
}

test("a successful query at the connection timestamp is accepted without requiring version, digest or a model", () => {
  const status = deriveEngineStatus(observation());
  expect(status).toMatchObject({
    phase: "query-succeeded", configured: true, connected: true, querySucceeded: true,
    lastQueryAt: "2026-12-01T10:00:00.000Z", lastQueryTool: "citation.extract",
    installation: { version: null, sha256: null },
  });
  expect(status.message).toContain("模型执行未配置");
});

const staleQueries: { name: string; query: NonNullable<EngineStatusObservation["lastQuery"]> }[] = [
  { name: "another case", query: { workspaceId: "synthetic-case-b", configurationFingerprint: "configuration-a", connectionId: "connection-a", succeededAt: "2026-12-01T10:00:00.000Z", toolName: "citation.extract" } },
  { name: "another configuration", query: { workspaceId: "synthetic-case-a", configurationFingerprint: "configuration-b", connectionId: "connection-a", succeededAt: "2026-12-01T10:00:00.000Z", toolName: "citation.extract" } },
  { name: "a previous connection", query: { workspaceId: "synthetic-case-a", configurationFingerprint: "configuration-a", connectionId: "connection-old", succeededAt: "2026-12-01T10:00:00.000Z", toolName: "citation.extract" } },
  { name: "before connection", query: { workspaceId: "synthetic-case-a", configurationFingerprint: "configuration-a", connectionId: "connection-a", succeededAt: "2026-12-01T09:59:59.999Z", toolName: "citation.extract" } },
  { name: "an invalid timestamp", query: { workspaceId: "synthetic-case-a", configurationFingerprint: "configuration-a", connectionId: "connection-a", succeededAt: "not-a-date", toolName: "citation.extract" } },
  { name: "only a lifecycle check", query: { workspaceId: "synthetic-case-a", configurationFingerprint: "configuration-a", connectionId: "connection-a", succeededAt: "2026-12-01T10:00:00.000Z", toolName: "case.info" } },
];
for (const scenario of staleQueries) {
  test("query evidence from " + scenario.name + " cannot mark the current case as query-succeeded", () => {
    const status = deriveEngineStatus({ ...observation(), lastQuery: scenario.query });
    expect(status).toMatchObject({ phase: "connected", connected: true, querySucceeded: false, lastQueryAt: null, lastQueryTool: null });
  });
}

test("disabled, missing, nonlocal and misconfigured engines never retain connection or query evidence", () => {
  const changes: Partial<EngineStatusObservation>[] = [
    { enabled: false }, { installation: null }, { bindingState: "missing-local-case" },
    { bindingState: "invalid-binding" }, { bindingState: "case-mismatch" }, { configuration: null },
    { configurationError: "Synthetic broken configuration" }, { connection: null },
  ];
  for (const change of changes) {
    expect(deriveEngineStatus({ ...observation(), ...change })).toMatchObject({
      connected: false, querySucceeded: false, connectedAt: null, lastQueryAt: null, lastQueryTool: null,
    });
  }
  expect(deriveEngineStatus({ ...observation(), installation: null }).phase).toBe("not-installed");
  expect(deriveEngineStatus({ ...observation(), bindingState: "missing-local-case" }).message).toContain("引擎案卷不在本机");
});

test("connections from another workspace, changed configurations and empty or invalid identities are not connected", () => {
  const original = observation();
  const current = original.connection;
  if (!current) throw new Error("Missing synthetic connection");
  for (const connection of [
    { ...current, workspaceId: "synthetic-case-b" }, { ...current, configurationFingerprint: "changed" },
    { ...current, connectionId: "" }, { ...current, connectedAt: "not-a-date" },
  ]) {
    expect(deriveEngineStatus({ ...original, connection })).toMatchObject({
      connected: false, querySucceeded: false, connectedAt: null, lastQueryAt: null,
    });
  }
});

test("handshakes, discovery and lifecycle tools never count as a real business query", () => {
  for (const name of ["", " ", "initialize", "server/discover", "ping", "tools/list", "case.info", "case.open", "case.create", "request.status"]) {
    expect(isEngineBusinessQuery(name)).toBe(false);
  }
  expect(isEngineBusinessQuery("citation.extract")).toBe(true);
});

test("the default engine setting is read-only and settings validate rather than coerce inputs", async () => {
  const root = await temporaryRoot();
  const config = { configPath: join(root, "server.json") };
  expect(await readEngineSettings(config)).toEqual({ version: 1, enabled: true });
  expect(await readdir(root)).toEqual([]);
  for (const invalid of ["false", 0, null, {}, undefined]) {
    await expect(writeEngineSettings(config, invalid)).rejects.toMatchObject({ code: "lexorder_engine_settings_invalid" });
  }
  expect(await readdir(root)).toEqual([]);
  await writeEngineSettings(config, false);
  expect(await readEngineSettings(config)).toEqual({ version: 1, enabled: false });
  await writeEngineSettings(config, true);
  expect(await readEngineSettings(config)).toEqual({ version: 1, enabled: true });
});

test("invalid saved settings are reported without silently resetting the user's preference", async () => {
  const root = await temporaryRoot();
  const config = { configPath: join(root, "server.json") };
  const path = join(root, "lexorder", "engine-settings.json");
  const invalid = { version: 2, enabled: false };
  await writeJson(path, invalid);
  await expect(readEngineSettings(config)).rejects.toMatchObject({ code: "lexorder_engine_settings_invalid" });
  expect(await readJson(path)).toEqual(invalid);
  await writeFile(path, "{");
  await expect(readEngineSettings(config)).rejects.toMatchObject({ code: "lexorder_engine_settings_unreadable" });
});

function executionEnvironment(timeoutSeconds = 600) {
  return {
    LEXORDER_ENGINE_TARGET_JSON: JSON.stringify({ provider: "synthetic-provider", model: "synthetic-model", local: true, crossesBorder: false }),
    LEXORDER_ENGINE_GOOSE_JSON: JSON.stringify({
      executable: "/synthetic/goose", expectedVersionOutput: "synthetic-goose 1", workingDirectory: "/synthetic/empty", timeoutSeconds,
    }),
  };
}

test("the execution group is optional but partial, malformed and out-of-range configurations are errors", async () => {
  expect(readEngineExecution({})).toBeUndefined();
  expect(readEngineExecution(executionEnvironment(1))?.goose).toMatchObject({ timeoutSeconds: 1, extractionConcurrency: 4 });
  expect(readEngineExecution(executionEnvironment(600))?.goose.timeoutSeconds).toBe(600);
  const invalidEnvironments: Readonly<Record<string, string>>[] = [
    { LEXORDER_ENGINE_TARGET_JSON: executionEnvironment().LEXORDER_ENGINE_TARGET_JSON },
    { LEXORDER_ENGINE_GOOSE_JSON: executionEnvironment().LEXORDER_ENGINE_GOOSE_JSON },
    { ...executionEnvironment(), LEXORDER_ENGINE_TARGET_JSON: "{" },
    executionEnvironment(0), executionEnvironment(601),
  ];
  for (const environment of invalidEnvironments) {
    await expect(Promise.resolve().then(() => readEngineExecution(environment)))
      .rejects.toMatchObject({ code: "lexorder_engine_execution_configuration" });
  }
});

test("workspace directory identities reject traversal, reserved Windows names and oversized IDs", async () => {
  const root = await temporaryRoot();
  for (const id of ["", "..", "../case-b", "a/b", "a\\b", "CON", "aux", "LPT9", "a".repeat(129)]) {
    expect(() => enginePaths(root, id)).toThrow("案件编号");
  }
  expect(enginePaths(root, "a".repeat(128)).caseDir).toBe(join(root, "lexorder-engine", "cases", "a".repeat(128)));
  expect(() => enginePaths("relative-app-data", "synthetic-case")).toThrow("绝对路径");
});

test("host configs keep the Rust boundary, stable fingerprints and per-case writable roots", async () => {
  const root = await temporaryRoot();
  const workspace: EngineWorkspace = { id: "synthetic-case-a", name: "Synthetic A", path: join(root, "case-a") };
  const configuration: EngineConfiguration = {
    roots: { appDataDir: join(root, "app-data"), appRoot: join(root, "plugin"),
      toolsRoot: join(root, "tools"), jurisdictionsRoot: join(root, "jurisdictions"), libraryRoot: join(root, "library") },
    executable: join(root, "plugin", "lexorder"), packageIdentity: "synthetic-v1", environment: { B: "two", A: "one" },
  };
  const paths = enginePaths(configuration.roots.appDataDir, workspace.id);
  await Promise.all([workspace.path, ...Object.values(configuration.roots), paths.caseDir].map(path => mkdir(path, { recursive: true })));
  await writeFile(configuration.executable, "synthetic; never launched");
  const binding: LexorderEngineBinding = {
    version: 1, workspaceId: workspace.id, engineCaseId: "c" + "1".repeat(32), engineCaseDir: paths.caseDir,
    createdAt: "2026-12-01T00:00:00.000Z", profileVersion: "synthetic-cn-v1",
  };
  const launch = await prepareEngineHostConfig({ workspace, configuration, mode: { kind: "case", binding } });
  expect(launch.command).toEqual([configuration.executable, "mcp", "--config", paths.hostConfigPath]);
  expect(launch.cwd).toBe(configuration.roots.appRoot);
  expect(await readJson(launch.configPath)).toEqual({
    casePath: paths.caseDir, roles: ["lexorder_host"], appRoot: configuration.roots.appRoot,
    toolsRoot: configuration.roots.toolsRoot, jurisdictionsRoot: configuration.roots.jurisdictionsRoot,
    libraryRoot: configuration.roots.libraryRoot, importRoot: paths.importRoot,
    actor: "lexorder:workspace:" + workspace.id, browserOrigin: "lexorder://workbench",
  });
  expect(await readJson(paths.metadataPath)).toMatchObject({
    workspaceId: workspace.id, engineCaseId: binding.engineCaseId, fingerprint: launch.fingerprint,
    writableDirectories: [paths.caseDir, paths.importRoot],
  });
  const reordered = await prepareEngineHostConfig({
    workspace, configuration: { ...configuration, environment: { A: "one", B: "two" } }, mode: { kind: "case", binding },
  });
  expect(reordered.fingerprint).toBe(launch.fingerprint);
  const updated = await prepareEngineHostConfig({
    workspace, configuration: { ...configuration, packageIdentity: "synthetic-v2" }, mode: { kind: "case", binding },
  });
  expect(updated.fingerprint).not.toBe(launch.fingerprint);
  await expect(prepareEngineHostConfig({
    workspace, configuration, mode: { kind: "case", binding: { ...binding, workspaceId: "synthetic-case-b" } },
  })).rejects.toMatchObject({ code: "lexorder_engine_case_mismatch" });
  expect(await readdir(workspace.path)).toEqual([]);
  expect(await readdir(paths.caseDir)).toEqual([]);
});

test("storage overlapping the case materials is rejected before creating generated directories", async () => {
  const root = await temporaryRoot();
  const workspace: EngineWorkspace = { id: "synthetic-case", name: "Synthetic", path: root };
  const configuration: EngineConfiguration = {
    roots: { appDataDir: root, appRoot: root, toolsRoot: root, jurisdictionsRoot: root, libraryRoot: root },
    executable: join(root, "never-started"), packageIdentity: "synthetic",
  };
  await expect(prepareEngineHostConfig({ workspace, configuration, mode: { kind: "create", selectionId: "synthetic", actor: "synthetic" } }))
    .rejects.toMatchObject({ code: "lexorder_engine_roots_overlap" });
  expect(await readdir(root)).toEqual([]);
});
