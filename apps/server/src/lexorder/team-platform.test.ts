import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eigenweltPlatformUrl, setStoredEigenweltPlatformUrl } from "../eigenwelt-endpoints.js";
import { loadTeamPlatformUrl, normalizeTeamPlatformUrl, teamPlatformView, writeTeamPlatformUrl } from "./team-platform.js";

const previousEnv = process.env.EIGENWELT_PLATFORM_URL;
const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
  if (previousEnv === undefined) delete process.env.EIGENWELT_PLATFORM_URL;
  else process.env.EIGENWELT_PLATFORM_URL = previousEnv;
});

async function config() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-team-platform-"));
  const location = { configPath: join(root, "server.json") };
  cleanups.push(async () => {
    await writeTeamPlatformUrl(location, null);
    await rm(root, { recursive: true, force: true });
  });
  return location;
}

test("accepts https addresses and local http, without a trailing slash", () => {
  expect(normalizeTeamPlatformUrl("https://team.example.test/")).toBe("https://team.example.test");
  expect(normalizeTeamPlatformUrl("  team.example.test  ")).toBe("https://team.example.test");
  expect(normalizeTeamPlatformUrl("https://team.example.test/firm//")).toBe("https://team.example.test/firm");
  expect(normalizeTeamPlatformUrl("http://localhost:3006")).toBe("http://localhost:3006");
  expect(normalizeTeamPlatformUrl("http://127.0.0.1:3006/")).toBe("http://127.0.0.1:3006");
  expect(normalizeTeamPlatformUrl("http://[::1]:3006")).toBe("http://[::1]:3006");
});

test("rejects plain http, credentials, query, fragment and other schemes", () => {
  for (const value of [
    "", "http://team.example.test", "https://user:secret@team.example.test", "https://user@team.example.test",
    "https://team.example.test/?a=1", "https://team.example.test/#x", "ftp://team.example.test", "https://",
  ]) expect(normalizeTeamPlatformUrl(value)).toBeNull();
});

test("the saved address overrides the environment default and clearing it restores the default", async () => {
  process.env.EIGENWELT_PLATFORM_URL = "https://env.example.test";
  const location = await config();
  loadTeamPlatformUrl(location);
  expect(eigenweltPlatformUrl()).toBe("https://env.example.test");

  await writeTeamPlatformUrl(location, "https://team.example.test");
  expect(eigenweltPlatformUrl()).toBe("https://team.example.test");
  expect(teamPlatformView()).toEqual({ url: "https://team.example.test" });

  // A restart reads the saved file again.
  setStoredEigenweltPlatformUrl(undefined);
  expect(eigenweltPlatformUrl()).toBe("https://env.example.test");
  loadTeamPlatformUrl(location);
  expect(eigenweltPlatformUrl()).toBe("https://team.example.test");

  await writeTeamPlatformUrl(location, null);
  expect(eigenweltPlatformUrl()).toBe("https://env.example.test");
});
