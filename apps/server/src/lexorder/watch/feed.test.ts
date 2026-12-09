import { afterEach, expect, mock, setSystemTime, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { MatterFeedResponseSchema } from "@legalwork/types/lexorder-watch";
import { writeMatterFacts } from "../matter/store.js";
import { writeLegalContext } from "../legal-context-store.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";

const cleanups: Array<() => void | Promise<void>> = [];
const database = await import("../../runtime-db.js");
const originalOpen = database.openSqlite, originalPath = database.runtimeDbPath;
mock.module("../../runtime-db.js", () => ({ runtimeDbPath: originalPath, async openSqlite(path: string) {
  const handle = await originalOpen(path); cleanups.push(() => handle.close()); return handle;
} }));
const { calendarStore } = await import("../../calendar/store.js");
const { ingestCourtSms } = await import("../sms/suggestions.js");
const { readMatterFeed, watchStatePath } = await import("./feed.js");
afterEach(async () => { setSystemTime(); for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });

async function fixture() {
  setSystemTime(new Date("2026-12-08T10:00:00Z"));
  const directory = await mkdtemp(join(tmpdir(), "watch-feed-sources-"));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  const previous = process.env.LEGALWORK_RUNTIME_DB; process.env.LEGALWORK_RUNTIME_DB = join(directory, "runtime.sqlite");
  cleanups.push(() => { if (previous === undefined) delete process.env.LEGALWORK_RUNTIME_DB; else process.env.LEGALWORK_RUNTIME_DB = previous; });
  const workspace: WorkspaceInfo = { id: "synthetic-a", name: "合成甲案", path: join(directory, "case-a"), workspaceType: "local", preset: "default" };
  const other: WorkspaceInfo = { ...workspace, id: "synthetic-b", name: "合成乙案", path: join(directory, "case-b") };
  await Promise.all([mkdir(workspace.path), mkdir(other.path)]);
  await writeMatterFacts(workspace.path, { caseNumber: "（2026）浙0101民初123号" });
  await writeLegalContext(workspace.path, "DE");
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", configPath: join(directory, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [workspace, other], authorizedRoots: [], readOnly: false,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false };
  return { config, workspace, other };
}

test("the actual SMS inbox and calendar history expose same-case structured original IDs, never display labels as locators", async () => {
  const { config, workspace, other } = await fixture();
  const imported = await ingestCourtSms(config, [workspace, other], { account: "synthetic", workspaceId: workspace.id,
    text: "【合成法院】（2026）浙0101民初123号，请于2026年12月10日09时30分到合成法院第一法庭开庭。" });
  const message = imported.messages[0];
  if (!message?.candidates.length) throw new Error("Synthetic SMS did not produce its real candidate");
  const path = await projectLexorderPath(workspace.path, "lexorder", "court-sms.json");
  const inbox = z.object({ version: z.literal(1), messages: z.array(z.unknown()), candidates: z.array(z.record(z.string(), z.unknown())) }).parse(await readJson(path));
  const foreignId = randomUUID();
  inbox.candidates.push({ ...inbox.candidates[0], id: foreignId, workspaceId: other.id });
  await writeJson(path, inbox);
  const store = await calendarStore(config);
  const item = store.create(workspace.id, { title: "合成日历原记录", start: "2026-12-09T08:30:00+01:00", timeZone: "Europe/Berlin", kind: "event" });
  store.create(other.id, { title: "不得混入的乙案事项", start: "2026-12-09", timeZone: "Europe/Berlin", kind: "event" });
  setSystemTime(new Date("2026-12-08T10:01:00Z"));
  store.patch(workspace.id, item.id, { revision: item.revision, start: "2026-12-09T10:00:00+01:00" });
  const response = MatterFeedResponseSchema.parse(await readMatterFeed(config, workspace));
  expect(response.timeZone).toBe("Europe/Berlin");
  const sms = response.events.find(event => event.kind === "sms");
  expect(sms?.source).toEqual({ kind: "sms", workspaceId: workspace.id, sourceId: message.sms.sourceId,
    candidates: message.candidates.map(candidate => ({ id: candidate.id, kind: candidate.kind })) });
  expect(sms?.basis.join("\n")).not.toContain(message.sms.sourceId);
  expect(JSON.stringify(sms?.source)).not.toContain(foreignId);
  const calendar = response.events.filter(event => event.kind === "calendar");
  expect(calendar).toHaveLength(2);
  expect(calendar.every(event => event.source?.kind === "calendar" && event.source.calendarItemId === item.id && event.source.workspaceId === workspace.id)).toBe(true);
  expect(calendar.every(event => event.basis.length === 0)).toBe(true);
  expect(response.events.some(event => event.title.includes("不得混入"))).toBe(false);
  expect(response.events.find(event => event.kind === "legal-context")?.source).toEqual({ kind: "legal-context", workspaceId: workspace.id });
});

test("old saved events remain byte-for-byte unchanged and do not gain guessed targets; deleted calendar records have no open target", async () => {
  const { config, workspace } = await fixture(), store = await calendarStore(config);
  const item = store.create(workspace.id, { title: "合成已删除事项", start: "2026-12-09", timeZone: "Europe/Berlin", kind: "event" });
  store.remove(workspace.id, item.id, item.revision);
  const path = await watchStatePath(workspace.path);
  await writeJson(path, { version: 1, claimedDay: null, lastCheckedAt: null, seenExternalIds: [], notes: [], events: [{
    id: "calendar:legacy:opaque-id:1", workspaceId: workspace.id, kind: "calendar", title: "合成旧动态", occurredAt: "2026-12-08T09:00:00Z",
    detail: "2026-12-09T08:30:00+01:00", status: "draft", basis: ["原生日历修订 1"], sourceLinks: [], notes: [],
  }] });
  const before = await readFile(path);
  const response = await readMatterFeed(config, workspace);
  expect(response.events.find(event => event.title === "合成旧动态")?.source).toBeUndefined();
  expect(response.events.filter(event => event.title.includes("合成已删除事项")).every(event => event.source === undefined)).toBe(true);
  expect(await readFile(path)).toEqual(before);
});
