import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { z } from "zod";
import { ApiError } from "../errors.js";
import { matchRoute, type RequestContext, type Route } from "../routes/registry.js";
import type { Actor, ServerConfig } from "../types.js";
import type { SqliteHandle } from "../runtime-db.js";
import { workspaceContentPath } from "../project-storage-paths.js";
import { readLegalContext } from "./legal-context-store.js";
import { readPersonalLegalPreference, writePersonalLegalPreference } from "./personal-preferences.js";
import { lexorderResources } from "./resources.js";

const database = await import("../runtime-db.js"), openDatabase = database.openSqlite;
const handles = new Set<SqliteHandle>();
mock.module("../runtime-db.js", () => ({ ...database, async openSqlite(path: string) {
  const handle = await openDatabase(path);
  let closed = false;
  const tracked: SqliteHandle = { ...handle, close() { if (closed) return; closed = true; handles.delete(tracked); handle.close(); } };
  handles.add(tracked); return tracked;
} }));
const nativeProjects = await import("../routes/workspaces.js");
const { closeCloudPluginConfig } = await import("../cloud-plugins.js");
const { closeRuntimeOpencodeConfig } = await import("../runtime-opencode-config-store.js");
const { closeEigenweltConnectionForTests } = await import("../eigenwelt-connection-store.js");
const { resetOrgPolicyRuntimeForTests } = await import("../org-policy.js");
const { getLexorderEngineRuntime } = await import("./engine/runtime.js");
const { openTrialCase, trialCaseReceiptPath } = await import("./trial-case.js");
const { registerTrialCaseRoutes } = await import("./trial-case-routes.js");
const { startServer } = await import("../server.js");
const profiles: ServerConfig[] = [], roots: string[] = [], restores: (() => void)[] = [];

afterEach(async () => {
  for (const config of profiles.splice(0)) {
    await getLexorderEngineRuntime(config).closeAll();
    await Promise.all([closeCloudPluginConfig(config), closeRuntimeOpencodeConfig(config), closeEigenweltConnectionForTests(config), resetOrgPolicyRuntimeForTests(config)]);
  }
  for (const handle of handles) handle.close();
  Bun.gc(true);
  for (const root of roots.splice(0)) {
    if (dirname(resolve(root)) !== resolve(tmpdir()) || !basename(root).startsWith("lexorder-trial-")) throw new Error("Unexpected cleanup directory");
    await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 30 });
  }
  for (const restore of restores.splice(0).reverse()) restore();
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-trial-")); roots.push(root);
  for (const [key, value] of Object.entries({ LEGALWORK_RUNTIME_DB: join(root, "runtime.sqlite"), XDG_CONFIG_HOME: join(root, "config"), LEGALWORK_DATA_DIR: join(root, "data"), LEGALWORK_PROJECTS_DIR: join(root, "legacy-projects") })) {
    const previous = process.env[key]; process.env[key] = value;
    restores.push(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host",
    configPath: join(root, "server.json"), projectsDirectory: join(root, "projects"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false };
  profiles.push(config);
  return { root, config, configPath: join(root, "server.json"), projectsDirectory: join(root, "projects") };
}

test("concurrent first-use requests create one writable native sample with its own China context", async () => {
  const { config } = await fixture();
  const owner: Actor = { type: "host", scope: "owner" };
  await writePersonalLegalPreference(config, owner, { forum: "DE", hasOwnForum: true, expectedRevision: 0 }, null);
  const results = await Promise.all([openTrialCase(config), openTrialCase(config), openTrialCase(config)]);
  expect(new Set(results.map(result => result.workspaceId)).size).toBe(1);
  expect(results.filter(result => !result.reused)).toHaveLength(1);
  expect(config.workspaces).toHaveLength(1);
  const workspace = config.workspaces[0]; if (!workspace) throw new Error("Missing sample");
  expect((await readLegalContext(workspace.path)).forum).toBe("cn-mainland");
  expect(await readPersonalLegalPreference(config, owner, null)).toMatchObject({ forum: "DE", revision: 1 });
  const documents = workspaceContentPath(workspace);
  expect(documents).not.toBe(workspace.path);
  const original = "材料/01-设备买卖合同（合成）.pdf";
  expect(await readFile(join(documents, original))).toEqual(await readFile(join(lexorderResources(), "samples/trial-case", original)));
  expect(await readFile(join(workspace.path, ".legalwork/lexorder/evidence-list.json"), "utf8")).toContain("材料/");
  await writeFile(join(documents, original), "用户对演练副本的改动");
  const removed = "材料/05-交付现场示意（合成）.png";
  await unlink(join(documents, removed));
  expect(await openTrialCase(config)).toMatchObject({ workspaceId: workspace.id, reused: true });
  expect(await readFile(join(documents, original), "utf8")).toBe("用户对演练副本的改动");
  expect(await readdir(join(documents, "材料"))).not.toContain(basename(removed));
  expect((await readFile(join(lexorderResources(), "samples/trial-case", original))).subarray(0, 4).toString()).toBe("%PDF");
}, 20_000);

test("retry after native publication failure reuses the allocated folder and preserves edits", async () => {
  const { config } = await fixture();
  const nativeRegister = nativeProjects.registerLocalProject;
  const register = spyOn(nativeProjects, "registerLocalProject").mockImplementationOnce(async (...input) => {
    await nativeRegister(...input);
    throw new ApiError(503, "synthetic_failure", "Synthetic failure after native registration");
  });
  await expect(openTrialCase(config)).rejects.toMatchObject({ code: "synthetic_failure" });
  register.mockRestore();
  const originalId = config.workspaces[0]?.id;
  expect(originalId).toBeDefined();
  const receipt = z.object({ stage: z.literal("allocated"), allocation: z.object({ folderPath: z.string() }) }).parse(JSON.parse(await readFile(trialCaseReceiptPath(config), "utf8")));
  const modified = join(receipt.allocation.folderPath, "README.md");
  await writeFile(modified, "已读并保留的演练笔记");
  const result = await openTrialCase(config);
  expect(result.workspaceId).toBe(originalId);
  expect(result.reused).toBe(true);
  expect(config.workspaces).toHaveLength(1);
  expect(await readdir(config.projectsDirectory!)).toHaveLength(1);
  expect(await readFile(modified, "utf8")).toBe("已读并保留的演练笔记");
}, 20_000);

test("read-only, corrupt and missing sample state cannot silently create another case", async () => {
  const { config, projectsDirectory } = await fixture();
  config.readOnly = true;
  await expect(openTrialCase(config)).rejects.toMatchObject({ status: 403 });
  expect(config.workspaces).toHaveLength(0);
  config.readOnly = false;
  await expect(openTrialCase({ ...config, configPath: undefined })).rejects.toMatchObject({ status: 422, code: "lexorder_trial_profile" });
  await mkdir(dirname(trialCaseReceiptPath(config)), { recursive: true });
  await writeFile(trialCaseReceiptPath(config), "{broken");
  await expect(openTrialCase(config)).rejects.toMatchObject({ code: "lexorder_trial_state" });
  expect(config.workspaces).toHaveLength(0);
  await unlink(trialCaseReceiptPath(config));
  await openTrialCase(config);
  const workspace = config.workspaces[0]; if (!workspace) throw new Error("Missing sample");
  const documents = workspaceContentPath(workspace);
  expect(dirname(dirname(documents))).toBe(projectsDirectory);
  await rm(documents, { recursive: true });
  await expect(openTrialCase(config)).rejects.toMatchObject({ status: 404, code: "lexorder_trial_missing" });
  expect(config.workspaces).toHaveLength(1);
}, 20_000);

test("an older local folder layout reopens the same sample after explicit registration removal", async () => {
  const { config } = await fixture();
  config.projectsDirectory = undefined;
  const first = await openTrialCase(config);
  const workspace = config.workspaces[0]; if (!workspace) throw new Error("Missing sample");
  expect(workspaceContentPath(workspace)).toBe(workspace.path);
  await writeFile(join(workspace.path, "演练笔记.txt"), "保留旧布局的修改");
  await nativeProjects.unregisterWorkspace(config, workspace);
  expect(config.workspaces).toHaveLength(0);
  expect(await openTrialCase(config)).toEqual({ ...first, reused: true });
  expect(config.workspaces).toHaveLength(1);
  expect(await readFile(join(workspace.path, "演练笔记.txt"), "utf8")).toBe("保留旧布局的修改");
}, 20_000);

test("separate server profiles keep separate sample receipts", async () => {
  const { config, configPath } = await fixture();
  const second = { ...config, configPath: join(dirname(configPath), "other.json"), workspaces: [], authorizedRoots: [] };
  profiles.push(second);
  const first = await openTrialCase(config), other = await openTrialCase(second);
  expect(first.workspaceId).not.toBe(other.workspaceId);
  expect(config.workspaces).toHaveLength(1);
  expect(second.workspaces).toHaveLength(1);
  expect((await openTrialCase(config)).workspaceId).toBe(first.workspaceId);
}, 20_000);

test("the route enforces host ownership and bounded empty input before touching sample state", async () => {
  const { config, root } = await fixture();
  const routes: Route[] = []; let bodies = 0, changes = 0;
  registerTrialCaseRoutes({ routes, config, onWorkspacesChanged: () => { changes++; }, jsonResponse: (value, status = 200) => Response.json(value, { status }),
    requireClientScope: (ctx, scope) => { if (ctx.actor?.scope !== scope) throw new ApiError(403, "forbidden", "Synthetic owner boundary"); },
    readJsonBodyLimited: async (request, limit) => { bodies++; expect(limit).toBe(2048); return z.record(z.string(), z.unknown()).parse(await request.json()); } });
  const route = matchRoute(routes, "POST", "/lexorder/trial-case"); if (!route) throw new Error("Missing trial route");
  expect(route.auth).toBe("host-token");
  const invoke = (actor: Actor, body: unknown = {}, agentAccess?: RequestContext["agentAccess"]) => route.handler({
    request: new Request("http://localhost/lexorder/trial-case", { method: "POST", body: JSON.stringify(body) }), url: new URL("http://localhost/lexorder/trial-case"),
    params: route.params, config, actor, agentAccess,
    get approvals(): never { throw new Error("No additional approval"); }, get reloadEvents(): never { throw new Error("No unrelated event access"); }, get tokens(): never { throw new Error("Outer authentication owns tokens"); },
  });
  const owner: Actor = { type: "host", scope: "owner" };
  await expect(invoke({ type: "host", scope: "viewer" })).rejects.toMatchObject({ status: 403 });
  await expect(invoke({ type: "remote", scope: "owner" })).rejects.toMatchObject({ status: 403 });
  await expect(invoke(owner, {}, { actor: owner, workspace: { id: "synthetic", name: "合成", path: root, preset: "starter", workspaceType: "local" }, directory: root, sessionId: "synthetic", originSessionId: "synthetic", generation: "synthetic" })).rejects.toMatchObject({ status: 403 });
  expect(bodies).toBe(0);
  await expect(invoke(owner, { workspaceId: "other-case" })).rejects.toMatchObject({ status: 400 });
  expect(config.workspaces).toHaveLength(0);
  expect(changes).toBe(0);
});

test("the actual server exposes the trial action and returns the same saved native project", async () => {
  const { config, configPath } = await fixture();
  const server = await startServer(config);
  try {
    const url = `http://127.0.0.1:${server.port}/lexorder/trial-case`;
    const open = (host: boolean) => fetch(url, { method: "POST", headers: { Authorization: "Bearer synthetic-client", "Content-Type": "application/json", ...(host ? { "X-LegalWork-Host-Token": "synthetic-host" } : {}) }, body: "{}" });
    expect((await open(false)).status).toBe(401);
    const first = await open(true); expect(first.status).toBe(201);
    const result = z.object({ workspaceId: z.string(), reused: z.boolean(), synthetic: z.literal(true) }).parse(await first.json());
    expect((await (await open(true)).json())).toEqual({ ...result, reused: true });
    const stored = z.object({ workspaces: z.array(z.object({ id: z.string() })) }).parse(JSON.parse(await readFile(configPath, "utf8")));
    expect(stored.workspaces.map(workspace => workspace.id)).toEqual([result.workspaceId]);
  } finally { await server.stop(); }
}, 20_000);
