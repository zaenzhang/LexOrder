import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { onSyncChange, syncEventStream } from "../app-sync-events.js";
import { ApiError } from "../errors.js";
import { matchRoute, type RequestContext, type Route } from "../routes/registry.js";
import type { Actor, ServerConfig } from "../types.js";
import type { LexorderOrgDefaults } from "./org-defaults-schema.js";
import { registerPersonalLegalPreferenceRoutes } from "./personal-preferences-routes.js";
import { PersonalLegalPreferenceViewSchema } from "./personal-preferences-schema.js";
import { personalLegalPreferencePath, readPersonalLegalPreference, writePersonalLegalPreference } from "./personal-preferences.js";

const cleanups: (() => void | Promise<void>)[] = [];
const owner: Actor = { type: "host", scope: "owner", tokenHash: "synthetic-host-token" };

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-personal-preferences-"));
  cleanups.push(() => rm(root, { recursive: true, force: true }));
  const config: ServerConfig = {
    host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host",
    configPath: join(root, "server.json"), approval: { mode: "auto", timeoutMs: 1000 },
    corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
  };
  let organization: LexorderOrgDefaults | null = null;
  const routes: Route[] = [];
  const bodyLimits: number[] = [];
  registerPersonalLegalPreferenceRoutes({
    routes, config, jsonResponse: value => Response.json(value),
    readOrganizationDefaults: async () => ({ context: organization, language: null, orgId: null, orgName: null, revision: 0, state: "none", notes: [] }),
    readJsonBodyLimited: async (request, limit) => {
      bodyLimits.push(limit);
      const body = await request.text();
      if (Buffer.byteLength(body) > limit) throw new ApiError(413, "too_large", "Synthetic body limit");
      return z.record(z.string(), z.unknown()).parse(JSON.parse(body));
    },
    requireClientScope: (ctx, required) => {
      const rank = (scope: string | undefined) => scope === "owner" ? 3 : scope === "collaborator" ? 2 : scope === "viewer" ? 1 : 0;
      if (rank(ctx.actor?.scope) < rank(required)) throw new ApiError(403, "forbidden", "Synthetic authentication boundary");
    },
  });
  async function request(method: "GET" | "PUT", body?: unknown, actor: Actor = owner, agentAccess?: RequestContext["agentAccess"]) {
    const url = new URL("http://127.0.0.1/lexorder/personal-preferences");
    const route = matchRoute(routes, method, url.pathname);
    if (!route) throw new Error("Missing personal preference route");
    const ctx: RequestContext = {
      request: new Request(url, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
      url, params: route.params, config, actor, agentAccess,
      get approvals(): never { throw new Error("Preferences must not request approval"); },
      get reloadEvents(): never { throw new Error("Preferences must not access unrelated events"); },
      get tokens(): never { throw new Error("Outer authentication owns token validation"); },
    };
    return route.handler(ctx);
  }
  return { root, config, routes, bodyLimits, request, setOrganization(value: LexorderOrgDefaults | null) { organization = value; } };
}

test("an untouched installation reads product or organization defaults without creating a preference", async () => {
  const { config, root } = await fixture();
  expect(await readPersonalLegalPreference(config, owner, null)).toMatchObject({ forum: "cn-mainland", source: "product", hasOwnForum: false, revision: 0, writable: true });
  expect(await readPersonalLegalPreference(config, owner, { forum: "cn-hk" })).toMatchObject({ forum: "cn-hk", source: "organization", hasOwnForum: false });
  expect(await readPersonalLegalPreference(config, owner, { forum: null })).toMatchObject({ forum: null, source: "organization", hasOwnForum: false });
  expect(await readdir(root)).toEqual([]);
});

test("explicit unset, restoring inheritance, reconnecting and rotating credentials preserve the owner's choices", async () => {
  const { config } = await fixture();
  const selected = await writePersonalLegalPreference(config, owner, { forum: "DE", hasOwnForum: true, expectedRevision: 0 }, null);
  expect(selected).toMatchObject({ forum: "DE", source: "personal", hasOwnForum: true, revision: 1 });
  const reconnected = await readPersonalLegalPreference({ ...config, hostToken: "rotated-synthetic-host" }, { ...owner, tokenHash: "rotated-hash" }, { forum: "cn-mainland" });
  expect(reconnected).toEqual(selected);
  expect(await writePersonalLegalPreference(config, owner, { forum: null, hasOwnForum: true, expectedRevision: 1 }, { forum: "cn-mainland" }))
    .toMatchObject({ forum: null, source: "personal", hasOwnForum: true, revision: 2 });
  expect(await writePersonalLegalPreference(config, owner, { forum: "cn-hk", hasOwnForum: false, expectedRevision: 2 }, { forum: "cn-mainland" }))
    .toMatchObject({ forum: "cn-mainland", source: "organization", hasOwnForum: false, revision: 3 });
  expect(await readPersonalLegalPreference(config, owner, { forum: "DE" })).toMatchObject({ forum: "DE", source: "organization", revision: 3 });
});

test("two servers in one directory and remote members keep separate preferences from the host", async () => {
  const { config, root } = await fixture();
  const other = { ...config, configPath: join(root, "other-server.json") };
  await writePersonalLegalPreference(config, owner, { forum: "DE", hasOwnForum: true, expectedRevision: 0 }, null);
  expect(personalLegalPreferencePath(config)).not.toBe(personalLegalPreferencePath(other));
  expect(await readPersonalLegalPreference(other, owner, null)).toMatchObject({ forum: "cn-mainland", hasOwnForum: false, revision: 0 });
  const userA: Actor = { type: "remote", scope: "owner", clientId: "user-a", tokenHash: "shared-token" };
  const userB: Actor = { type: "remote", scope: "owner", clientId: "user-b", tokenHash: "shared-token" };
  const ownerName: Actor = { type: "remote", scope: "collaborator", clientId: "local-owner", tokenHash: owner.tokenHash };
  // Members with a client ID each keep their own preference; the key is self-declared, not a security boundary.
  for (const member of [userA, userB, ownerName]) {
    expect(await readPersonalLegalPreference(config, member, null)).toMatchObject({ forum: "cn-mainland", source: "product", hasOwnForum: false, revision: 0, writable: true });
  }
  expect(await writePersonalLegalPreference(config, userA, { forum: "GB-EW", hasOwnForum: true, expectedRevision: 0 }, null))
    .toMatchObject({ forum: "GB-EW", source: "personal", revision: 1 });
  expect(await readPersonalLegalPreference(config, userB, { forum: "US-FED" })).toMatchObject({ forum: "US-FED", source: "organization", revision: 0 });
  expect(await writePersonalLegalPreference(config, ownerName, { forum: "cn-hk", hasOwnForum: true, expectedRevision: 0 }, null))
    .toMatchObject({ forum: "cn-hk", revision: 1 });
  const anonymous: Actor[] = [{ type: "remote", scope: "owner", tokenHash: "shared-token" }, { type: "host", scope: "viewer" }];
  for (const caller of anonymous) {
    expect(await readPersonalLegalPreference(config, caller, null)).toMatchObject({ forum: "cn-mainland", source: "product", hasOwnForum: false, revision: 0, writable: false });
    await expect(writePersonalLegalPreference(config, caller, { forum: null, hasOwnForum: true, expectedRevision: 0 }, null))
      .rejects.toMatchObject({ status: 403, code: "lexorder_personal_identity_required" });
  }
  expect(await readPersonalLegalPreference(config, owner, null)).toMatchObject({ forum: "DE", revision: 1 });
});

test("concurrent windows enforce the revision and only preference changes are announced", async () => {
  const { config, root } = await fixture();
  const first: string[] = [], second: string[] = [], other: string[] = [];
  cleanups.push(onSyncChange(config, change => first.push(change)));
  cleanups.push(onSyncChange(config, change => second.push(change)));
  cleanups.push(onSyncChange({ ...config, configPath: join(root, "other.json") }, change => other.push(change)));
  const results = await Promise.allSettled([
    writePersonalLegalPreference(config, owner, { forum: "cn-hk", hasOwnForum: true, expectedRevision: 0 }, null),
    writePersonalLegalPreference(config, owner, { forum: null, hasOwnForum: true, expectedRevision: 0 }, null),
  ]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  const rejected = results.find(result => result.status === "rejected");
  expect(rejected?.status === "rejected" ? rejected.reason : undefined).toMatchObject({ status: 409, code: "lexorder_personal_preferences_conflict" });
  expect(first).toEqual(["policy"]);
  expect(second).toEqual(["policy"]);
  expect(other).toEqual([]);
  const current = await readPersonalLegalPreference(config, owner, null);
  expect(await writePersonalLegalPreference(config, owner, { forum: current.forum, hasOwnForum: current.hasOwnForum, expectedRevision: current.revision }, null)).toEqual(current);
  expect(first).toEqual(["policy"]);
});

test("saving preferences leaves matter facts, skills and workflows byte-for-byte unchanged", async () => {
  const { root, config } = await fixture();
  const matter = join(root, "synthetic-matter", ".legalwork");
  const skills = join(root, "synthetic-skills");
  await mkdir(matter, { recursive: true });
  await mkdir(skills);
  const contextPath = join(matter, "legal-context.json"), workflowPath = join(skills, "custom-workflow.md");
  const context = '{"version":1,"forum":"cn-mainland","governingLaw":["CN"],"history":[]}\n';
  const workflow = "# Synthetic user workflow\nEdited by the user.\n";
  await writeFile(contextPath, context);
  await writeFile(workflowPath, workflow);
  await writePersonalLegalPreference(config, owner, { forum: "cn-hk", hasOwnForum: true, expectedRevision: 0 }, null);
  await writePersonalLegalPreference(config, owner, { forum: "cn-mainland", hasOwnForum: true, expectedRevision: 1 }, null);
  expect(await readFile(contextPath, "utf8")).toBe(context);
  expect(await readFile(workflowPath, "utf8")).toBe(workflow);
  expect(await readdir(skills)).toEqual(["custom-workflow.md"]);
});

test("preference routes retain auth, no-store, bounded input and read-only or agent rejection", async () => {
  const local = await fixture();
  expect(local.routes).toHaveLength(2);
  expect(local.routes.every(route => route.auth === "client")).toBe(true);
  const response = await local.request("GET");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(PersonalLegalPreferenceViewSchema.parse(await response.json())).toMatchObject({ writable: true, revision: 0 });
  await local.request("PUT", { forum: "cn-hk", hasOwnForum: true, expectedRevision: 0 });
  expect(local.bodyLimits).toEqual([4096]);
  await expect(local.request("PUT", { forum: "cn-mainland", hasOwnForum: true, expectedRevision: 0 })).rejects.toMatchObject({ status: 409 });
  await expect(local.request("PUT", { forum: "cn-mainland", hasOwnForum: true })).rejects.toMatchObject({ status: 400 });
  await expect(local.request("PUT", { forum: "cn-mainland", hasOwnForum: true, expectedRevision: 1, extra: "x".repeat(4096) })).rejects.toMatchObject({ status: 413 });
  const remote: Actor = { type: "remote", scope: "viewer" };
  const remoteView = PersonalLegalPreferenceViewSchema.parse(await (await local.request("GET", undefined, remote)).json());
  expect(remoteView).toMatchObject({ source: "product", writable: false, revision: 0 });
  expect(remoteView.reason).toContain("个人身份");
  await expect(local.request("PUT", { forum: null, hasOwnForum: true, expectedRevision: 0 }, remote)).rejects.toMatchObject({ status: 403 });
  local.config.readOnly = true;
  expect(PersonalLegalPreferenceViewSchema.parse(await (await local.request("GET")).json())).toMatchObject({ forum: "cn-hk", writable: false, revision: 1 });
  await expect(local.request("PUT", { forum: null, hasOwnForum: true, expectedRevision: 1 })).rejects.toMatchObject({ status: 403, code: "read_only" });
  const agent: NonNullable<RequestContext["agentAccess"]> = {
    actor: remote, workspace: { id: "synthetic", name: "Synthetic", path: local.root, workspaceType: "local", preset: "default" },
    directory: local.root, sessionId: "synthetic-session", originSessionId: "synthetic-session", generation: "synthetic-generation",
  };
  await expect(local.request("GET", undefined, owner, agent)).rejects.toMatchObject({ status: 403, code: "lexorder_personal_preferences_agent" });
});

test("reconnection begins with resync and a malformed saved preference is reported, not silently replaced", async () => {
  const { config } = await fixture();
  const controller = new AbortController();
  const reader = syncEventStream(config, controller.signal).body?.getReader();
  if (!reader) throw new Error("Missing sync stream");
  expect(new TextDecoder().decode((await reader.read()).value)).toContain('"resync":true');
  controller.abort();
  await reader.cancel();
  const path = personalLegalPreferencePath(config);
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, "{broken}");
  await expect(readPersonalLegalPreference(config, owner, null)).rejects.toMatchObject({ status: 503, code: "lexorder_personal_preferences_unavailable" });
  expect(await readFile(path, "utf8")).toBe("{broken}");
});
