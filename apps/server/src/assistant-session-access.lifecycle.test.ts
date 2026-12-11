import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AssistantSessionAccess } from "./assistant-session-access.js";
import { backOfficeTestConfig } from "./back-office/config.test-support.js";
import { closeRuntimeProfileStorage } from "./runtime-storage-lifecycle.js";
import type { ServerConfig } from "./types.js";
import { currentWikiAgentSession, grantWikiAgentSession, revokeWikiAgentSession } from "./wiki/agent-access.js";

const opened: AssistantSessionAccess[] = [];
const profiles: { root: string; config: ServerConfig }[] = [];
async function open(path: string, config: ServerConfig) {
  const access = await AssistantSessionAccess.open(path, config);
  opened.push(access);
  return access;
}
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "assistant-access-lifecycle-"));
  const config = backOfficeTestConfig(root, { workspaces: [{ id: "matter", path: root, name: "Synthetic", preset: "starter", workspaceType: "local" }] });
  profiles.push({ root, config });
  const path = join(root, "runtime.sqlite");
  return { root, config, path, access: await open(path, config) };
}
afterEach(async () => {
  for (const access of opened.splice(0).reverse()) access.close();
  for (const { root, config } of profiles.splice(0)) {
    await closeRuntimeProfileStorage(config);
    await rm(root, { recursive: true, force: true });
  }
});

test("closing access removes its observer before later grants touch the stopped database", async () => {
  const { root, config, access } = await fixture();
  await access.authorize("worker", root, { scope: "owner" });
  access.close();
  await grantWikiAgentSession(config, { sessionId: "worker", directory: root, scope: "viewer" });
  expect(currentWikiAgentSession(config, "worker")?.scope).toBe("viewer");
});

test("closing an older access instance leaves its replacement's revocation observer active", async () => {
  const { root, config, path, access } = await fixture();
  await access.authorize("worker", root, { scope: "owner" });
  const replacement = await open(path, config);
  access.close();
  revokeWikiAgentSession(config, "worker");
  replacement.close();
  const restarted = await open(path, { ...config });
  await expect(restarted.prepare("worker", root, { scope: "owner" })).rejects.toMatchObject({ code: "assistant_session_reauthorization" });
});

test("closing the newer access instance preserves an older live instance's revocation observer", async () => {
  const { root, config, path, access } = await fixture();
  await access.authorize("worker", root, { scope: "owner" });
  const replacement = await open(path, config);
  replacement.close();
  revokeWikiAgentSession(config, "worker");
  access.close();
  const restarted = await open(path, { ...config });
  await expect(restarted.prepare("worker", root, { scope: "owner" })).rejects.toMatchObject({ code: "assistant_session_reauthorization" });
});
