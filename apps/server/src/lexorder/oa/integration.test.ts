import { afterEach, expect, test } from "bun:test";
import { createServer } from "node:http";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { matchRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { Actor, ServerConfig, WorkspaceInfo } from "../../types.js";
import { readMatterFacts, writeMatterFacts } from "../matter/store.js";
import { createOaAdapter } from "./adapter.js";
import { readOaDestinations } from "./destinations.js";
import { readOaMapping } from "./mapping.js";
import { registerLexorderOaRoutes } from "./routes.js";
import { createOaMinuteChecker } from "./scheduler.js";
import { OaSettingsInputSchema, type OaSettingsInput } from "./schema.js";
import { readOaSettings } from "./settings.js";
import { oaConnectionKey, readOaState, writeOaState } from "./store.js";

const cleanups: Array<() => Promise<void>> = [];
const syntheticSecret = "synthetic-oa-secret";
const caseNumber = "(2026)合成民初1号";

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function deferred() {
  let release = () => {};
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
}

type RemoteRecord = { id: string; fields: Record<string, string> };
type RecordedRequest = {
  method: string;
  path: string;
  authorization: string | string[] | undefined;
  idempotencyKey: string | string[] | undefined;
  body: unknown;
};

async function mockOa() {
  const requests: RecordedRequest[] = [];
  const state: {
    records: RemoteRecord[];
    writeStatus: number;
    pullGate?: { entered: ReturnType<typeof deferred>; finish: ReturnType<typeof deferred> };
  } = { records: [], writeStatus: 200 };
  const server = createServer((request, response) => {
    void (async () => {
      let text = "";
      for await (const chunk of request) text += String(chunk);
      const body: unknown = text ? JSON.parse(text) : undefined;
      requests.push({
        method: request.method ?? "", path: request.url ?? "",
        authorization: request.headers.authorization,
        idempotencyKey: request.headers["idempotency-key"], body,
      });
      if (request.method === "GET") {
        const gate = state.pullGate;
        if (gate) { gate.entered.release(); await gate.finish.promise; }
        if (response.destroyed) return;
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify({ data: { cases: state.records } }));
      } else {
        response.statusCode = state.writeStatus;
        response.setHeader("Content-Type", "application/json");
        if (state.writeStatus === 503) response.setHeader("Retry-After", "120");
        response.end(JSON.stringify({}));
      }
    })().catch(() => {
      if (!response.destroyed) { response.statusCode = 500; response.end(); }
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  cleanups.push(async () => {
    state.pullGate?.finish.release();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Synthetic OA server did not start");
  return { state, requests, url: `http://127.0.0.1:${address.port}` };
}

function settings(baseUrl: string, expectedRevision = 0, overrides: Partial<OaSettingsInput> = {}): OaSettingsInput {
  return OaSettingsInputSchema.parse({
    expectedRevision, enabled: true, baseUrl,
    pushPath: "/api/cases/{id}", pullPath: "/api/cases", pushMethod: "PUT",
    pushEnabled: true, pullEnabled: true, intervalMinutes: 30,
    mappingId: "generic-rest", timeoutSeconds: 5, maxAttempts: 3,
    auth: { kind: "bearer", secret: syntheticSecret }, ...overrides,
  });
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-oa-integration-"));
  cleanups.push(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "synthetic-matter");
  await mkdir(path);
  const workspace: WorkspaceInfo = {
    id: "synthetic-matter", name: "Synthetic matter", path, preset: "default", workspaceType: "local",
  };
  const config: ServerConfig = {
    host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host",
    configPath: join(root, "server.json"), approval: { mode: "auto", timeoutMs: 1000 },
    corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
  };
  let changes = 0;
  const newAdapter = () => createOaAdapter({ config, listWorkspaces: () => [workspace], onMatterChanged: () => { changes += 1; } });
  await writeMatterFacts(path, { caseNumber, court: "", cause: "合成合同纠纷", lawyer: "合成律师" });
  return { config, workspace, newAdapter, adapter: newAdapter(), changes: () => changes };
}

function routed(adapter: ReturnType<typeof createOaAdapter>, config: ServerConfig) {
  const routes: Route[] = [];
  const limits: number[] = [];
  registerLexorderOaRoutes({
    routes, config, adapter,
    jsonResponse: (value, status = 200) => Response.json(value, { status }),
    readJsonBodyLimited: async (request, limit) => {
      limits.push(limit);
      const text = await request.text();
      if (Buffer.byteLength(text) > limit) throw new ApiError(413, "too_large", "Synthetic request too large");
      return z.record(z.string(), z.unknown()).parse(JSON.parse(text));
    },
    requireClientScope: (ctx, scope) => {
      if (ctx.actor?.scope !== scope) throw new ApiError(403, "forbidden", "Synthetic scope check");
    },
    ensureWritable: (current) => {
      if (current.readOnly) throw new ApiError(403, "read_only", "Synthetic read-only check");
    },
  });
  async function request(method: string, path: string, body?: unknown, actor: Actor = { type: "host", scope: "owner" }) {
    const url = new URL(path, "http://127.0.0.1");
    const route = matchRoute(routes, method, url.pathname);
    if (!route) throw new Error(`Missing OA route: ${method} ${path}`);
    const ctx: RequestContext = {
      request: new Request(url, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
      url, params: route.params, config, actor,
      get approvals(): never { throw new Error("OA must not request approval"); },
      get reloadEvents(): never { throw new Error("OA route must use its shared adapter"); },
      get tokens(): never { throw new Error("Outer authentication owns token validation"); },
    };
    return route.handler(ctx);
  }
  return { routes, limits, request };
}

test("OA registers all host settings routes and shares the adapter without exposing credentials", async () => {
  const oa = await mockOa();
  const local = await fixture();
  const http = routed(local.adapter, local.config);
  expect(http.routes).toHaveLength(10);
  expect(http.routes.every((route) => route.auth === "host-token")).toBe(true);
  const saved = await http.request("PUT", "/lexorder/oa/settings", settings(oa.url, 0, { pullEnabled: false }));
  expect(saved.headers.get("cache-control")).toBe("no-store");
  expect(await saved.json()).toMatchObject({ revision: 1, auth: { kind: "bearer", configured: true } });
  const read = await http.request("GET", "/lexorder/oa/settings");
  expect(read.headers.get("cache-control")).toBe("no-store");
  expect(await read.text()).not.toContain(syntheticSecret);
  expect(http.limits).toEqual([32 * 1024]);
  const destinations = await readOaDestinations(local.config);
  expect(destinations).toMatchObject([
    { id: "lexorder-oa:push", endpoint: oa.url, state: "configured" },
    { id: "lexorder-oa:pull", endpoint: oa.url, state: "configured" },
  ]);
  expect(destinations[1]?.note).toContain("定时拉取已关闭");
  expect(JSON.stringify(destinations)).not.toContain(syntheticSecret);
  expect(JSON.stringify(destinations)).not.toContain("/api/cases");
  await expect(http.request("GET", "/lexorder/oa/settings", undefined, { type: "remote", scope: "owner" }))
    .rejects.toMatchObject({ status: 403, code: "lexorder_oa_host" });
  await expect(http.request("GET", "/lexorder/oa/settings", undefined, { type: "host", scope: "collaborator" }))
    .rejects.toMatchObject({ status: 403 });
  local.config.readOnly = true;
  await expect(http.request("POST", "/lexorder/oa/push", { workspaceId: local.workspace.id }))
    .rejects.toMatchObject({ status: 403, code: "read_only" });
  expect(oa.requests).toHaveLength(0);
});

test("OA routes pull and push a synthetic matter through the real mapping and shared adapter", async () => {
  const oa = await mockOa();
  const local = await fixture();
  const http = routed(local.adapter, local.config);
  oa.state.records = [{ id: "OA-SYNTHETIC-1", fields: { case_number: caseNumber, court: "合成法院", cause: "合成合同纠纷" } }];
  await http.request("PUT", "/lexorder/oa/settings", settings(oa.url));
  const pulled = await http.request("POST", "/lexorder/oa/pull", {});
  expect(await pulled.json()).toMatchObject({ record: { status: "success", direction: "pull", conflictCount: 0 } });
  expect((await readMatterFacts(local.workspace.path)).court).toBe("合成法院");
  expect(local.changes()).toBe(1);
  await writeMatterFacts(local.workspace.path, { lawyer: "合成更新律师" });
  const pushed = await http.request("POST", "/lexorder/oa/push", { workspaceId: local.workspace.id });
  expect(await pushed.json()).toMatchObject({ record: { status: "success", direction: "push", attempt: 1 } });
  expect(oa.requests.map((request) => request.method)).toEqual(["GET", "GET", "PUT"]);
  expect(oa.requests[2]?.path).toBe("/api/cases/OA-SYNTHETIC-1");
  expect(oa.requests[2]?.body).toMatchObject({ data: { case: { id: "OA-SYNTHETIC-1", fields: { case_number: caseNumber, court: "合成法院", lawyer: "合成更新律师" } } } });
  expect(oa.requests.every((request) => request.authorization === "Bearer " + syntheticSecret)).toBe(true);
  expect(oa.requests[2]?.idempotencyKey).toMatch(/^[a-f0-9-]{36}$/);
});

test("OA conflicting edits retain both values, block push and require the current conflict revision", async () => {
  const oa = await mockOa();
  const local = await fixture();
  oa.state.records = [{ id: "OA-SYNTHETIC-1", fields: { case_number: caseNumber, cause: "合成合同纠纷" } }];
  await local.adapter.saveSettings(settings(oa.url));
  await local.adapter.pull();
  await writeMatterFacts(local.workspace.path, { cause: "合成本地修改" });
  oa.state.records[0].fields.cause = "合成远端修改";
  expect((await local.adapter.pull()).record.status).toBe("partial");
  const conflict = (await local.adapter.conflicts()).conflicts.find((item) => item.field === "cause" && item.state === "open");
  if (!conflict) throw new Error("Expected a real OA field conflict");
  expect(conflict).toMatchObject({ local: "合成本地修改", remote: "合成远端修改", base: "合成合同纠纷" });
  expect((await local.adapter.push(local.workspace.id)).record).toMatchObject({ status: "skipped", conflictCount: 1 });
  expect(oa.requests.every((request) => request.method === "GET")).toBe(true);
  await expect(local.adapter.resolve(conflict.id, { expectedRevision: conflict.revision + 1, choice: "remote" }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_oa_conflict" });
  const resolved = await local.adapter.resolve(conflict.id, { expectedRevision: conflict.revision, choice: "remote" });
  expect(resolved.conflict.state).toBe("resolved");
  expect((await readMatterFacts(local.workspace.path)).cause).toBe("合成远端修改");
});

test("OA retry survives adapter recreation and reuses the saved idempotency key", async () => {
  const oa = await mockOa();
  const local = await fixture();
  await local.adapter.saveSettings(settings(oa.url));
  oa.state.writeStatus = 503;
  const failed = await local.adapter.push(local.workspace.id);
  expect(failed.record).toMatchObject({ status: "retrying", attempt: 1, httpStatus: 503 });
  expect(Date.parse(failed.record.nextRetryAt ?? "") - Date.now()).toBeGreaterThan(110_000);
  const saved = await readOaSettings(local.config);
  const mapping = await readOaMapping(local.config, saved.mappingId);
  const key = oaConnectionKey(saved, mapping);
  const state = await readOaState(local.config, key);
  expect(state.jobs).toHaveLength(1);
  const job = state.jobs[0];
  if (!job) throw new Error("Expected persisted retry job");
  const idempotencyKey = job.id;
  job.nextAttemptAt = new Date(Date.now() - 1_000).toISOString();
  await writeOaState(local.config, key, state);
  oa.state.writeStatus = 200;
  const restarted = local.newAdapter();
  await restarted.pushChanges();
  expect(oa.requests.filter((request) => request.method === "PUT").map((request) => request.idempotencyKey))
    .toEqual([idempotencyKey, idempotencyKey]);
  expect((await readOaState(local.config, key)).jobs).toHaveLength(0);
  expect((await restarted.history()).records[0]).toMatchObject({ status: "success", trigger: "retry", attempt: 2 });
});

test("saving OA settings cancels in-flight HTTP and rejects queued work from the previous configuration", async () => {
  const oa = await mockOa();
  const local = await fixture();
  await local.adapter.saveSettings(settings(oa.url));
  const gate = { entered: deferred(), finish: deferred() };
  oa.state.pullGate = gate;
  const active = local.adapter.pull();
  await gate.entered.promise;
  const queued = local.adapter.pull().then(
    () => "unexpected-success",
    (error: unknown) => error instanceof ApiError ? error.code : "unexpected-error",
  );
  const updated = await local.adapter.saveSettings(settings(oa.url, 1, { enabled: false }));
  expect(updated).toMatchObject({ revision: 2, enabled: false });
  expect((await active).record.status).toBe("failed");
  expect(await queued).toBe("lexorder_oa_changed");
  expect(oa.requests).toHaveLength(1);
  gate.finish.release();
});

test("the shared OA minute callback returns promptly, prevents overlap and respects the runner lifetime", async () => {
  const local = await fixture();
  const entered = deferred();
  const finish = deferred();
  const pulled = deferred();
  const lifetime = new AbortController();
  let pushes = 0;
  let pulls = 0;
  const check = createOaMinuteChecker(local.config, {
    readSchedule: async () => ({ revision: 1, enabled: true, pullEnabled: true, intervalMinutes: 30 }),
    pushChanges: async (signal) => {
      expect(signal).toBe(lifetime.signal);
      pushes += 1; entered.release(); await finish.promise;
    },
    pull: async (signal) => { expect(signal).toBe(lifetime.signal); pulls += 1; pulled.release(); },
  });
  await check(lifetime.signal);
  await entered.promise;
  await check(lifetime.signal);
  expect(pushes).toBe(1);
  expect(pulls).toBe(0);
  finish.release();
  await pulled.promise;
  await new Promise<void>((resolve) => setImmediate(resolve));
  await check(lifetime.signal);
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(pushes).toBe(2);
  expect(pulls).toBe(1);
  lifetime.abort();
  await check(lifetime.signal);
  expect(pushes).toBe(2);
});
