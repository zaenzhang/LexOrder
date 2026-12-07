import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { AppMessagePage, AppMatterSyncInput, AppMatterSyncResult, AppItemSyncInput } from "@legalwork/types/lexorder-im-apps";
import { ApiError } from "../../../errors.js";
import { oauthVaultPath } from "../../../file-storage/oauth/vault.js";
import { matchRoute, type RequestContext, type Route } from "../../../routes/registry.js";
import type { Actor, ServerConfig, WorkspaceInfo } from "../../../types.js";
import { imAppDestinationTargets } from "./destinations.js";
import { cacheAppMessages, importAppMessages } from "./materials.js";
import { readAppSettings } from "./store.js";

// The route boundary is exercised with real settings, vault, adapters and
// materials. Sync's calendar/platform batch is outside this suite's scope.
const syncCalls: { workspace: WorkspaceInfo; input: AppMatterSyncInput; signal?: AbortSignal }[] = [];
mock.module("./sync.js", () => ({
  async previewAppMatterSync(_config: ServerConfig, workspace: WorkspaceInfo, input: AppMatterSyncInput) {
    return { platform: input.platform, workspaceId: workspace.id, expectedRevision: input.expectedRevision,
      from: "2026-12-07", through: "2027-01-06", items: [], targets: [], notes: [] };
  },
  async syncAppItem(_config: ServerConfig, workspace: WorkspaceInfo, input: AppMatterSyncInput, signal?: AbortSignal): Promise<AppMatterSyncResult> {
    syncCalls.push({ workspace, input, signal });
    return { platform: input.platform, workspaceId: workspace.id, from: "2026-12-07", through: "2027-01-06", items: [], notes: [] };
  },
  async syncAppMatter(_config: ServerConfig, workspace: WorkspaceInfo, input: AppMatterSyncInput, signal?: AbortSignal): Promise<AppMatterSyncResult> {
    syncCalls.push({ workspace, input, signal });
    return { platform: input.platform, workspaceId: workspace.id, from: "2026-12-07", through: "2027-01-06", items: [], notes: [] };
  },
  async resolveAppSync() { return { message: "Synthetic sync resolution" }; },
}));
const { registerLexorderImAppRoutes } = await import("./routes.js");
const cleanups: (() => void | Promise<void>)[] = [];
const secret = "synthetic-im-secret";

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  syncCalls.length = 0;
});

function overrideEnvironment(name: string, value: string) {
  const previous = process.env[name];
  process.env[name] = value;
  cleanups.push(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-im-apps-"));
  cleanups.push(() => rm(root, { recursive: true, force: true }));
  overrideEnvironment("LEGALWORK_STORAGE_STORE", join(root, "file-storage.json"));
  overrideEnvironment("LEGALWORK_ENCRYPTION_KEY", "synthetic-im-test-key");
  const workspace: WorkspaceInfo = {
    id: "synthetic-matter", name: "Synthetic matter", path: join(root, "matter"), preset: "default", workspaceType: "local",
  };
  await mkdir(workspace.path);
  const config: ServerConfig = {
    host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host",
    configPath: join(root, "server.json"), approval: { mode: "auto", timeoutMs: 1000 },
    corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
  };
  const routes: Route[] = [];
  const limits: number[] = [];
  registerLexorderImAppRoutes({
    routes, config, listP6Workspaces: async () => [workspace],
    jsonResponse: (value, status = 200) => Response.json(value, { status }),
    readJsonBodyLimited: async (request, limit) => {
      limits.push(limit);
      const body = await request.text();
      if (Buffer.byteLength(body) > limit) throw new ApiError(413, "too_large", "Synthetic body limit");
      return z.record(z.string(), z.unknown()).parse(JSON.parse(body));
    },
    requireClientScope: (ctx, scope) => {
      if (ctx.actor?.scope !== scope) throw new ApiError(403, "forbidden", "Synthetic owner boundary");
    },
    ensureWritable: current => {
      if (current.readOnly) throw new ApiError(403, "read_only", "Synthetic read-only boundary");
    },
  });
  async function request(method: string, path: string, body?: unknown, actor: Actor = { type: "host", scope: "owner" }, agentAccess?: RequestContext["agentAccess"]) {
    const url = new URL(path, "http://127.0.0.1");
    const route = matchRoute(routes, method, url.pathname);
    if (!route) throw new Error(`Missing IM route: ${method} ${path}`);
    const ctx: RequestContext = {
      request: new Request(url, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
      url, params: route.params, config, actor, agentAccess,
      get approvals(): never { throw new Error("IM routes must not request approval"); },
      get reloadEvents(): never { throw new Error("IM routes must not access unrelated events"); },
      get tokens(): never { throw new Error("Outer authentication owns token validation"); },
    };
    return route.handler(ctx);
  }
  return { root, config, workspace, routes, limits, request };
}

const operations = [
  { method: "GET", path: "/lexorder/notify/apps/settings" },
  { method: "PUT", path: "/lexorder/notify/apps/settings" },
  { method: "POST", path: "/lexorder/notify/apps/test" },
  ...["sync", "preview", "sync-item", "resolve", "messages/preview", "messages/import"].map(suffix => ({
    method: "POST", path: `/lexorder/workspaces/synthetic-matter/notify/apps/${suffix}`,
  })),
];

test("IM routes expose all nine host-token endpoints and reject non-owner, remote and agent callers", async () => {
  const local = await fixture();
  expect(local.routes).toHaveLength(9);
  expect(local.routes.every(route => route.auth === "host-token")).toBe(true);
  const agent: NonNullable<RequestContext["agentAccess"]> = {
    actor: { type: "remote", scope: "owner" }, workspace: local.workspace, directory: local.workspace.path,
    sessionId: "synthetic-session", originSessionId: "synthetic-session", generation: "synthetic-generation",
  };
  for (const operation of operations) {
    const body = operation.method === "GET" ? undefined : {};
    await expect(local.request(operation.method, operation.path, body, { type: "host", scope: "viewer" }))
      .rejects.toMatchObject({ status: 403 });
    await expect(local.request(operation.method, operation.path, body, { type: "remote", scope: "owner" }))
      .rejects.toMatchObject({ status: 403, code: "lexorder_host_settings" });
    await expect(local.request(operation.method, operation.path, body, { type: "host", scope: "owner" }, agent))
      .rejects.toMatchObject({ status: 403, code: "lexorder_host_settings" });
  }
  expect(local.limits).toHaveLength(0);
  expect(syncCalls).toHaveLength(0);
});

test("IM settings preserve omitted secrets, reject stale revisions and explicitly clear secrets without echoing them", async () => {
  const local = await fixture();
  const saved = await local.request("PUT", "/lexorder/notify/apps/settings", {
    expectedRevision: 0, channel: { platform: "feishu", enabled: true, appId: "synthetic-app", appSecret: secret },
  });
  expect(saved.headers.get("cache-control")).toBe("no-store");
  const text = await saved.text();
  expect(text).not.toContain(secret);
  expect(JSON.parse(text)).toMatchObject({ revision: 1, channels: [
    { platform: "feishu", configured: true, secretConfigured: true, enabled: true }, {}, {},
  ] });
  expect((await readFile(oauthVaultPath(local.config))).includes(Buffer.from(secret))).toBe(false);
  await local.request("PUT", "/lexorder/notify/apps/settings", {
    expectedRevision: 1, channel: { platform: "feishu", groupId: "synthetic-group" },
  });
  expect((await readAppSettings(local.config)).channels.feishu.appSecret).toBe(secret);
  await expect(local.request("PUT", "/lexorder/notify/apps/settings", {
    expectedRevision: 1, channel: { platform: "feishu", appSecret: "stale-secret" },
  })).rejects.toMatchObject({ status: 409, code: "lexorder_im_revision" });
  await local.request("PUT", "/lexorder/notify/apps/settings", {
    expectedRevision: 2, channel: { platform: "feishu", appSecret: "" },
  });
  expect((await readAppSettings(local.config)).channels.feishu).toMatchObject({ enabled: false, appSecret: "" });
  const read = await local.request("GET", "/lexorder/notify/apps/settings");
  expect(read.headers.get("cache-control")).toBe("no-store");
  expect(await read.text()).not.toContain("appSecret");
});

test("IM mutations enforce read-only mode while settings reads remain available", async () => {
  const local = await fixture();
  local.config.readOnly = true;
  for (const operation of operations.filter(value => value.method === "PUT" || /\/(sync|sync-item|resolve|import)$/.test(value.path))) {
    await expect(local.request(operation.method, operation.path, {})).rejects.toMatchObject({ status: 403, code: "read_only" });
  }
  expect((await local.request("GET", "/lexorder/notify/apps/settings")).status).toBe(200);
  expect(syncCalls).toHaveLength(0);
});

test("IM requests are bounded and resolve only accessible workspaces before invoking sync", async () => {
  const local = await fixture();
  await expect(local.request("PUT", "/lexorder/notify/apps/settings", { padding: "x".repeat(32 * 1024) }))
    .rejects.toMatchObject({ status: 413 });
  await expect(local.request("POST", "/lexorder/workspaces/hidden/notify/apps/sync", { platform: "feishu", expectedRevision: 0 }))
    .rejects.toMatchObject({ status: 404, code: "lexorder_im_workspace" });
  await expect(local.request("POST", "/lexorder/workspaces/synthetic-matter/notify/apps/sync", {
    platform: "feishu", expectedRevision: 0, path: "/synthetic/other-matter",
  })).rejects.toMatchObject({ status: 400, code: "lexorder_im_input" });
  expect(syncCalls).toHaveLength(0);
  const result = await local.request("POST", "/lexorder/workspaces/synthetic-matter/notify/apps/sync", {
    platform: "feishu", expectedRevision: 0,
  });
  expect(await result.json()).toMatchObject({ workspaceId: local.workspace.id });
  expect(syncCalls).toHaveLength(1);
  expect(syncCalls[0]?.workspace).toBe(local.workspace);
  expect(syncCalls[0]?.signal).toBeInstanceOf(AbortSignal);
  expect(local.limits.every(limit => limit === 32 * 1024)).toBe(true);
});

test("single-item routes retain the selected source and refuse hidden cases or malformed selection", async () => {
  const local = await fixture();
  const input = { platform: "feishu", expectedRevision: 0, sourceId: "a".repeat(64), sourceVersion: "b".repeat(64), operation: "event", targetKey: "c".repeat(64) } satisfies AppItemSyncInput;
  await expect(local.request("POST", "/lexorder/workspaces/hidden/notify/apps/sync-item", input)).rejects.toMatchObject({ status: 404 });
  await expect(local.request("POST", "/lexorder/workspaces/synthetic-matter/notify/apps/sync-item", { platform: "feishu", expectedRevision: 0 })).rejects.toMatchObject({ status: 400 });
  expect(syncCalls).toHaveLength(0);
  const preview = await local.request("POST", "/lexorder/workspaces/synthetic-matter/notify/apps/preview", { platform: "feishu", expectedRevision: 0 });
  expect(await preview.json()).toMatchObject({ workspaceId: local.workspace.id, expectedRevision: 0, items: [] });
  expect(syncCalls).toHaveLength(0);
  expect((await local.request("POST", "/lexorder/workspaces/synthetic-matter/notify/apps/sync-item", input)).status).toBe(200);
  expect(syncCalls[0]?.input).toEqual(input);
});

test("IM destinations read only redacted settings and connection tests only obtain a token", async () => {
  const local = await fixture();
  await local.request("PUT", "/lexorder/notify/apps/settings", {
    expectedRevision: 0, channel: { platform: "feishu", appId: "synthetic-app", appSecret: secret },
  });
  const requests: string[] = [];
  const originalFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(async (input: RequestInfo | URL) => {
    requests.push(String(input));
    return Response.json({ code: 0, access_token: "synthetic-token", expires_in: 7200 });
  }, { preconnect: originalFetch.preconnect }));
  cleanups.push(() => fetch.mockRestore());
  const destinations = await imAppDestinationTargets(local.config);
  expect(destinations).toHaveLength(6);
  expect(JSON.stringify(destinations)).not.toContain(secret);
  expect(requests).toHaveLength(0);
  const result = await local.request("POST", "/lexorder/notify/apps/test", { platform: "feishu", expectedRevision: 1 });
  expect(requests).toEqual(["https://accounts.feishu.cn/oauth/v3/token"]);
  const text = await result.text();
  expect(text).not.toContain("synthetic-token");
  expect(text).not.toContain(secret);
});

test("IM group snapshots cannot cross cases or revisions and imports remain drafts with verified reuse", async () => {
  const local = await fixture();
  const input = { platform: "feishu", expectedRevision: 0, groupId: "synthetic-group" } satisfies Parameters<typeof cacheAppMessages>[2];
  const page: AppMessagePage = {
    messages: [{ id: "synthetic-message", groupId: input.groupId, sentAt: "2026-12-07T08:00:00Z", senderId: "synthetic-user",
      messageType: "text", text: "Synthetic case note", rawContent: '{"text":"Synthetic case note"}' }],
    nextPageToken: null, hasMore: false, notice: "Synthetic page",
  };
  const preview = cacheAppMessages(local.config, local.workspace, input, { status: "ok", value: page, message: "Synthetic preview" });
  if (preview.status !== "ok") throw new Error("Expected a cached message page");
  const importInput = { platform: input.platform, expectedRevision: 0, snapshotId: preview.value.snapshotId };
  await expect(importAppMessages(local.config, { ...local.workspace, id: "other-case" }, importInput))
    .rejects.toMatchObject({ status: 409, code: "lexorder_im_apps_snapshot_scope" });
  await expect(importAppMessages(local.config, local.workspace, { ...importInput, expectedRevision: 1 }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_im_apps_snapshot_scope" });
  const saved = await importAppMessages(local.config, local.workspace, importInput);
  expect(saved).toMatchObject({ status: "draft", messageCount: 1, reused: false });
  expect(JSON.parse(await readFile(join(local.workspace.path, saved.sourcePath), "utf8"))).toMatchObject({ status: "draft", messages: page.messages });
  expect(await importAppMessages(local.config, local.workspace, importInput)).toMatchObject({ reused: true });
  await writeFile(join(local.workspace.path, saved.transcriptPath), "Synthetic manual edit");
  await expect(importAppMessages(local.config, local.workspace, importInput))
    .rejects.toMatchObject({ status: 409, code: "lexorder_im_apps_material_changed" });
});
