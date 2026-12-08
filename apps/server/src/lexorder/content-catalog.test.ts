import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { ApprovalService } from "../approvals.js";
import { ApiError } from "../errors.js";
import { ReloadEventStore } from "../events.js";
import { matchRoute, type RequestContext, type Route } from "../routes/registry.js";
import { TokenService } from "../tokens.js";
import { removeCloudPlugin, readInstalledCloudPlugins, closeCloudPluginConfig } from "../cloud-plugins.js";
import { GLOBAL_MCP_ID, closeRuntimeOpencodeConfig } from "../runtime-opencode-config-store.js";
import { closeEigenweltConnectionForTests } from "../eigenwelt-connection-store.js";
import { resetOrgPolicyRuntimeForTests } from "../org-policy.js";
import { listSkills } from "../skills.js";
import type { Actor, ServerConfig, WorkspaceInfo } from "../types.js";
import { globalSkillsDir } from "../workspace-files.js";
import { installLexorderSkill, listLexorderSkillCatalog } from "./skills-install.js";
import { registerLexorderSkillCatalogRoutes } from "./skill-catalog-routes.js";

let root: string;
let config: ServerConfig;
let workspace: WorkspaceInfo;
let previous: Record<string, string | undefined>;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lexorder-content-"));
  previous = Object.fromEntries(["LEGALWORK_RUNTIME_DB", "XDG_CONFIG_HOME", "LEGALWORK_DATA_DIR"].map(key => [key, process.env[key]]));
  process.env.LEGALWORK_RUNTIME_DB = join(root, "runtime.sqlite");
  process.env.XDG_CONFIG_HOME = join(root, "config");
  process.env.LEGALWORK_DATA_DIR = join(root, "data");
  workspace = { id: "synthetic-matter-a", name: "虚构案件甲", path: join(root, "matter-a"), preset: "starter", workspaceType: "local" };
  await mkdir(join(workspace.path, ".git"), { recursive: true });
  config = { host: "127.0.0.1", port: 0, token: "test", hostToken: "host", configPath: join(root, "server.json"), approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [workspace], authorizedRoots: [root], readOnly: false, startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "pretty", logRequests: false };
});
afterEach(async () => {
  await Promise.all([closeCloudPluginConfig(config), closeRuntimeOpencodeConfig(config), closeEigenweltConnectionForTests(config), resetOrgPolicyRuntimeForTests(config)]);
  Bun.gc(true);
  for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 30 });
});

async function chronology(scope: "global" | "project" = "global") {
  const entry = (await listLexorderSkillCatalog(config, workspace, scope)).items.find(item => item.name === "workflow-cn-chronology");
  if (!entry) throw new Error("Bundled chronology workflow missing");
  return entry;
}

test("shipped Chinese originals are discoverable without installing skills or touching project files", async () => {
  const before = await readdir(workspace.path);
  const catalog = await listLexorderSkillCatalog(config, workspace, "global");
  expect(catalog.items.some(item => item.name === "cn-cite-check" && item.state === "available")).toBe(true);
  expect(await chronology()).toMatchObject({ title: "生成事实时间线", kind: "workflow", state: "available" });
  expect((await chronology()).content).toContain("lexorder_chronology");
  expect(await readdir(workspace.path)).toEqual(before);
  expect(await readdir(globalSkillsDir()).catch(() => [])).toEqual([]);
});

test("a separately registered regional workflow is discoverable and installable without mainland directories", async () => {
  const installed = Object.getOwnPropertyDescriptor(process, "resourcesPath");
  const resources = join(root, "packaged", "lexorder");
  const workflow = join(resources, "german-skills", "workflow-de-synthetic");
  await mkdir(join(resources, "jurisdictions"), { recursive: true });
  await mkdir(workflow, { recursive: true });
  await writeFile(join(resources, "jurisdictions/index.json"), JSON.stringify({
    schemaVersion: 1, version: "synthetic-1",
    profiles: [{ jurisdiction: "DE", resources: { skills: "german-skills" } }],
  }));
  await writeFile(join(workflow, "SKILL.md"), [
    "---", "name: workflow-de-synthetic", "kind: workflow", "description: Synthetische Prüfung",
    "applicability:", "  kind: jurisdictions", "  codes: [DE]", "---",
    "# Synthetische Prüfung", "Read only the supplied synthetic materials.",
  ].join("\n"));
  Object.defineProperty(process, "resourcesPath", { configurable: true, value: join(root, "packaged") });
  try {
    const catalog = await listLexorderSkillCatalog(config, workspace, "project");
    expect(catalog.items).toHaveLength(1);
    const item = catalog.items[0];
    expect(item).toMatchObject({ name: "workflow-de-synthetic", applicability: { kind: "jurisdictions", codes: ["DE"] } });
    const result = await installLexorderSkill(config, workspace, item.name, {
      scope: "project", expectedVersion: item.version, expectedInstalledDigest: null,
    });
    expect(result.item.state).toBe("installed");
  } finally {
    if (installed) Object.defineProperty(process, "resourcesPath", installed);
    else Reflect.deleteProperty(process, "resourcesPath");
  }
});

test("explicit installation uses native workflow discovery and preserves subsequent edits", async () => {
  const item = await chronology();
  const result = await installLexorderSkill(config, workspace, item.name, { scope: "global", expectedVersion: item.version, expectedInstalledDigest: null });
  expect(result.item.state).toBe("installed");
  const native = (await listSkills(workspace, true)).find(skill => skill.name === result.item.installedName);
  expect(native?.kind).toBe("workflow");
  if (!native) throw new Error("Installed native skill missing");
  await writeFile(native.path, (await readFile(native.path, "utf8")) + "\n律所人工修订，保留这段内容。\n");
  const edited = await chronology();
  expect(edited.state).toBe("modified");
  await expect(installLexorderSkill(config, workspace, item.name, { scope: "global", expectedVersion: edited.version, expectedInstalledDigest: edited.installedDigest })).rejects.toMatchObject({ code: "plugin_locally_changed" });
  expect(await readFile(native.path, "utf8")).toContain("律所人工修订");
});

test("native removal remains removed through catalog reads and a later explicit install is possible", async () => {
  const item = await chronology();
  await installLexorderSkill(config, workspace, item.name, { scope: "global", expectedVersion: item.version, expectedInstalledDigest: null });
  await removeCloudPlugin({ serverConfig: config, workspaceId: workspace.id, workspaceRoot: workspace.path, pluginId: "lexorder:catalog:" + item.name, scope: "global" });
  expect((await chronology()).state).toBe("available");
  expect((await chronology()).state).toBe("available");
  expect((await listSkills(workspace, true)).filter(skill => skill.kind === "workflow")).toHaveLength(0);
  await installLexorderSkill(config, workspace, item.name, { scope: "global", expectedVersion: item.version, expectedInstalledDigest: null });
  expect((await chronology()).state).toBe("installed");
});

test("legacy personal instructions are retained instead of merged or overwritten", async () => {
  const folder = join(globalSkillsDir(), "cn-chronology");
  await mkdir(folder, { recursive: true });
  const original = "---\nname: cn-chronology\ndescription: Personal chronology instructions\n---\n\n# 自建规则\n仅处理指定材料。\n";
  await writeFile(join(folder, "SKILL.md"), original);
  const item = (await listLexorderSkillCatalog(config, workspace, "global")).items.find(entry => entry.name === "cn-chronology");
  if (!item) throw new Error("Legacy skill missing from catalog");
  expect(item.state).toBe("legacy");
  await expect(installLexorderSkill(config, workspace, item.name, { scope: "global", expectedVersion: item.version, expectedInstalledDigest: null })).rejects.toMatchObject({ code: "lexorder_skill_owned" });
  expect(await readFile(join(folder, "SKILL.md"), "utf8")).toBe(original);
});

test("project-scoped selection stays out of another project and the global library", async () => {
  const item = await chronology("project");
  const result = await installLexorderSkill(config, workspace, item.name, { scope: "project", expectedVersion: item.version, expectedInstalledDigest: null });
  expect((await listSkills(workspace, false)).some(skill => skill.name === result.item.installedName)).toBe(true);
  const other = { ...workspace, id: "synthetic-matter-b", path: join(root, "matter-b") };
  await mkdir(join(other.path, ".git"), { recursive: true });
  expect((await listSkills(other, false)).some(skill => skill.name === result.item.installedName)).toBe(false);
  expect((await readInstalledCloudPlugins(config, GLOBAL_MCP_ID)).plugins).toEqual({});
});

test("stale catalog requests and concurrent installs cannot create duplicate packages", async () => {
  const item = await chronology();
  await expect(installLexorderSkill(config, workspace, item.name, { scope: "global", expectedVersion: "old", expectedInstalledDigest: null })).rejects.toMatchObject({ code: "lexorder_catalog_changed" });
  const results = await Promise.allSettled([1, 2].map(() => installLexorderSkill(config, workspace, item.name, { scope: "global", expectedVersion: item.version, expectedInstalledDigest: null })));
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(Object.keys((await readInstalledCloudPlugins(config, GLOBAL_MCP_ID)).plugins)).toHaveLength(1);
  await expect(installLexorderSkill({ ...config, readOnly: true }, workspace, item.name, { scope: "global", expectedVersion: item.version, expectedInstalledDigest: null })).rejects.toMatchObject({ code: "read_only" });
});

test("the route retains host-only shared-library writes, collaborator project writes and approval denial", async () => {
  const routes: Route[] = [];
  const events = new ReloadEventStore();
  const scopes: string[] = [];
  let resolved = 0;
  let parsed = 0;
  registerLexorderSkillCatalogRoutes({ routes, config, jsonResponse: data => Response.json(data),
    readJsonBodyLimited: async request => { parsed++; return z.record(z.string(), z.unknown()).parse(await request.json()); },
    ensureWritable: target => { if (target.readOnly) throw new ApiError(403, "read_only", "Read only"); },
    requireClientScope: (ctx, required) => { scopes.push(required); if (required !== "viewer" && ctx.actor?.scope === "viewer") throw new ApiError(403, "client_scope", "Read only"); },
    resolveWorkspace: async (_config, id) => { resolved++; if (id !== workspace.id) throw new ApiError(404, "workspace_not_found", "Not found"); return workspace; },
  });
  const invoke = async (method: string, suffix: string, actor: Actor, body?: unknown, denyApproval = false, agentAccess?: RequestContext["agentAccess"]) => {
    const url = new URL("http://localhost/lexorder/workspaces/" + workspace.id + "/skill-catalog" + suffix);
    const matched = matchRoute(routes, method, url.pathname);
    if (!matched) throw new Error("Catalog route missing");
    const ctx: RequestContext = { request: new Request(url, { method, ...(body ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}) }), url, params: matched.params, config, actor, agentAccess,
      tokens: new TokenService(config), reloadEvents: events, approvals: new ApprovalService(denyApproval ? { mode: "manual", timeoutMs: 1 } : config.approval) };
    return matched.handler(ctx);
  };
  const remote: Actor = { type: "remote", scope: "collaborator" };
  await expect(invoke("GET", "?scope=global", remote)).rejects.toMatchObject({ code: "host_required" });
  expect((await invoke("GET", "?scope=project", { type: "remote", scope: "viewer" })).status).toBe(200);
  expect(scopes.at(-1)).toBe("viewer");
  const item = await chronology("project");
  const input = { scope: "project", expectedVersion: item.version, expectedInstalledDigest: null };
  const agent: NonNullable<RequestContext["agentAccess"]> = { actor: remote, workspace: { ...workspace, id: "synthetic-matter-b" }, directory: join(root, "matter-b"), sessionId: "synthetic-session-b", originSessionId: "synthetic-session-b", generation: "synthetic-generation" };
  const before = { parsed, resolved };
  await expect(invoke("GET", "?scope=project", remote, undefined, false, agent)).rejects.toMatchObject({ code: "wiki_agent_endpoint_denied" });
  await expect(invoke("POST", `/${item.name}/install`, remote, input, false, agent)).rejects.toMatchObject({ code: "wiki_agent_endpoint_denied" });
  // Same-case sessions do not gain a new installation endpoint either.
  await expect(invoke("POST", `/${item.name}/install`, remote, input, false, { ...agent, workspace })).rejects.toMatchObject({ code: "wiki_agent_endpoint_denied" });
  expect({ parsed, resolved }).toEqual(before);
  expect(events.list(workspace.id)).toHaveLength(0);
  await expect(invoke("POST", `/${item.name}/install`, { type: "remote", scope: "viewer" }, input)).rejects.toMatchObject({ code: "client_scope" });
  await expect(invoke("POST", `/${item.name}/install`, remote, { ...input, scope: "global" })).rejects.toMatchObject({ code: "host_required" });
  await expect(invoke("POST", `/${item.name}/install`, remote, input, true)).rejects.toMatchObject({ code: "write_denied" });
  expect((await invoke("POST", `/${item.name}/install`, remote, input)).status).toBe(200);
  expect(events.list(workspace.id).some(event => event.reason === "skills")).toBe(true);
});
