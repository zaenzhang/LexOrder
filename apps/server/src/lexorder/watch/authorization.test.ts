import { afterEach, expect, mock, setSystemTime, spyOn, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { readWatchAuthorization, updateWatchAuthorization } from "./authorization.js";
import { patchWatchCredentials, readP6Settings } from "./settings.js";
import { writeMatterFacts } from "../matter/store.js";
import { z } from "zod";
import { registerWatchAuthorizationRoutes } from "./authorization-routes.js";
import { matchRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { Actor } from "../../types.js";
import { ApiError } from "../../errors.js";

const cleanups: (() => void | Promise<void>)[] = [];
const database = await import("../../runtime-db.js");
const originalOpen = database.openSqlite, originalPath = database.runtimeDbPath;
mock.module("../../runtime-db.js", () => ({ runtimeDbPath: originalPath, async openSqlite(path: string) {
  const handle = await originalOpen(path);
  cleanups.push(() => handle.close());
  return handle;
} }));
const { createLexorderDailyCheck } = await import("./daily-check.js");

afterEach(async () => { setSystemTime(); for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), "lexorder-watch-auth-"));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  const previous = process.env.LEGALWORK_RUNTIME_DB;
  process.env.LEGALWORK_RUNTIME_DB = join(directory, "runtime.sqlite");
  cleanups.push(() => { if (previous === undefined) delete process.env.LEGALWORK_RUNTIME_DB; else process.env.LEGALWORK_RUNTIME_DB = previous; });
  const workspaces: WorkspaceInfo[] = ["a", "b"].map(id => ({ id, name: `合成${id}案`, path: join(directory, id), workspaceType: "local", preset: "default" }));
  for (const workspace of workspaces) {
    await mkdir(workspace.path);
    await writeMatterFacts(workspace.path, { caseNumber: `（2026）合成${workspace.id}号` });
  }
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host",
    configPath: join(directory, "server.json"), approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces,
    authorizedRoots: [], readOnly: false, startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false };
  return { directory, config, workspaces };
}

test("vendor credential clearing preserves other vendors and never authorizes external monitoring", async () => {
  const { config } = await fixture();
  await patchWatchCredentials(config, { kdniaoBusinessId: "synthetic-kd", kdniaoApiKey: "synthetic-kd-key",
    kuaidi100Customer: "synthetic-k100", kuaidi100Key: "synthetic-k100-key", yuandianApiKey: "synthetic-yd" });
  await patchWatchCredentials(config, { kdniaoBusinessId: "", kdniaoApiKey: "" });
  expect(await readP6Settings(config)).toEqual({ kdniaoBusinessId: "", kdniaoApiKey: "", kuaidi100Customer: "synthetic-k100", kuaidi100Key: "synthetic-k100-key", yuandianApiKey: "synthetic-yd" });
  expect((await readWatchAuthorization(config)).grants).toEqual({ kdniao: [], kuaidi100: [], yuandian: [] });
  await patchWatchCredentials(config, { yuandianApiKey: "" });
  expect((await readP6Settings(config)).kuaidi100Key).toBe("synthetic-k100-key");
});

test("case grants are per vendor, revision checked and isolated between server configurations", async () => {
  const { config, directory } = await fixture();
  await updateWatchAuthorization(config, { service: "yuandian", workspaceIds: ["a"], expectedRevision: 0 }, ["a", "b"]);
  expect((await readWatchAuthorization(config)).grants).toEqual({ kdniao: [], kuaidi100: [], yuandian: ["a"] });
  await expect(updateWatchAuthorization(config, { service: "kdniao", workspaceIds: ["b"], expectedRevision: 0 }, ["a", "b"])).rejects.toMatchObject({ status: 409 });
  await expect(updateWatchAuthorization(config, { service: "yuandian", workspaceIds: ["foreign"], expectedRevision: 1 }, ["a", "b"])).rejects.toMatchObject({ status: 403 });
  expect((await readWatchAuthorization({ ...config, configPath: join(directory, "other-server.json") })).revision).toBe(0);
  await expect(updateWatchAuthorization({ ...config, readOnly: true }, { service: "yuandian", workspaceIds: [], expectedRevision: 1 }, ["a", "b"])).rejects.toMatchObject({ status: 403 });
});

test("the authorization endpoint requires a host owner before reading cases or parsing updates", async () => {
  const { config } = await fixture();
  const routes: Route[] = [];
  let lists = 0, bodies = 0;
  registerWatchAuthorizationRoutes({ routes, config, jsonResponse: value => Response.json(value),
    listP6Workspaces: async () => { lists++; return config.workspaces; },
    requireClientScope: (ctx, scope) => { if (ctx.actor?.scope !== scope) throw new ApiError(403, "scope", "Synthetic scope"); },
    readJsonBodyLimited: async request => { bodies++; return z.record(z.string(), z.unknown()).parse(await request.json()); },
  });
  async function invoke(method: "GET" | "PUT", actor: Actor, body?: unknown, agentAccess?: RequestContext["agentAccess"]) {
    const url = new URL("http://synthetic.invalid/lexorder/watch/authorization");
    const route = matchRoute(routes, method, url.pathname);
    if (!route) throw new Error("Synthetic route missing");
    const ctx: RequestContext = { config, actor, agentAccess, url, params: route.params,
      request: new Request(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) }),
      get approvals(): never { throw new Error("No additional approval flow"); },
      get reloadEvents(): never { throw new Error("No content reload"); },
      get tokens(): never { throw new Error("Outer auth owns tokens"); },
    };
    return route.handler(ctx);
  }
  await expect(invoke("GET", { type: "remote", scope: "owner" })).rejects.toMatchObject({ status: 403 });
  await expect(invoke("PUT", { type: "host", scope: "viewer" }, {})).rejects.toMatchObject({ status: 403 });
  expect({ lists, bodies }).toEqual({ lists: 0, bodies: 0 });
  const owner: Actor = { type: "host", scope: "owner" };
  expect(await (await invoke("GET", owner)).json()).toMatchObject({ revision: 0, writable: true, grants: { yuandian: [] } });
  expect(await (await invoke("PUT", owner, { service: "yuandian", workspaceIds: ["a"], expectedRevision: 0 })).json()).toMatchObject({ revision: 1, grants: { yuandian: ["a"], kdniao: [] } });
});

test("saved credentials alone trigger no scheduled external request", async () => {
  const { config, workspaces } = await fixture();
  setSystemTime(new Date("2026-12-07T04:30:00Z"));
  const calls: unknown[] = [];
  const nativeFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(async () => { calls.push("unexpected"); throw new Error("Synthetic network is blocked"); }, { preconnect: nativeFetch.preconnect }));
  cleanups.push(() => fetch.mockRestore());
  await patchWatchCredentials(config, { yuandianApiKey: "synthetic-key" });
  await createLexorderDailyCheck(config, { listWorkspaces: () => workspaces, yuandianApiKey: async () => (await readP6Settings(config)).yuandianApiKey })(new AbortController().signal);
  expect(calls).toEqual([]);
});

test("only the explicitly authorized case reaches the synthetic litigation adapter", async () => {
  const { config, workspaces } = await fixture();
  setSystemTime(new Date("2026-12-07T04:30:00Z"));
  await updateWatchAuthorization(config, { service: "yuandian", workspaceIds: ["a"], expectedRevision: 0 }, ["a", "b"]);
  const bodies: unknown[] = [];
  const nativeFetch = globalThis.fetch;
  const fetch = spyOn(globalThis, "fetch").mockImplementation(Object.assign(async (_url: unknown, init?: RequestInit) => {
    bodies.push(typeof init?.body === "string" ? JSON.parse(init.body) : null);
    return Response.json({ code: 200, data: { total: 0, lst: [] } });
  }, { preconnect: nativeFetch.preconnect }));
  cleanups.push(() => fetch.mockRestore());
  await createLexorderDailyCheck(config, { listWorkspaces: () => workspaces, yuandianApiKey: () => "synthetic-key" })(new AbortController().signal);
  expect(bodies).toHaveLength(1);
  expect(bodies[0]).toMatchObject({ ah: "（2026）合成a号" });
});
