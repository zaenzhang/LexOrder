import { afterAll, afterEach, beforeAll, expect, mock, spyOn, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { NotifyTopics } from "@legalwork/types/lexorder-notify";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import * as feed from "../watch/feed.js";
import type { MatterFeedEvent } from "../watch/feed.js";
import { collectNotificationDigest, formatNotificationDigest, type NotificationDigest } from "./digest.js";

const now = Date.parse("2026-03-08T02:00:00.000Z");
const dayMs = 86_400_000;
const topics: NotifyTopics = { deadlines: true, hearings: true, matterUpdates: true };
const updatesOnly: NotifyTopics = { deadlines: false, hearings: false, matterUpdates: true };

// Collection reads the firm's region from the server's data folder, so the folder must be writable.
let root = "";
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "lexorder-notify-digest-tests-"));
});
afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});
afterEach(() => mock.restore());

function event(id: string, occurredAt = new Date(now - 1000).toISOString()): MatterFeedEvent {
  return {
    id, workspaceId: "synthetic-matter-a", kind: "external", title: `Synthetic title ${id}`,
    detail: `Synthetic private detail ${id}`, occurredAt, status: "draft", basis: ["Synthetic source"],
    sourceLinks: ["https://example.invalid/synthetic-source"], notes: [],
  };
}

function digest(overrides: Partial<NotificationDigest> = {}): NotificationDigest {
  return { today: "2026-03-08", through: "2026-03-15", reminders: [], updates: [], unreadableCases: 0, ...overrides };
}

function format(value: NotificationDigest, overrides: Partial<Parameters<typeof formatNotificationDigest>[1]> = {}) {
  return formatNotificationDigest(value, { topics, includeMatterName: false, previousCutoffAt: null, now, ...overrides });
}

function workspace(id: string): WorkspaceInfo {
  return { id, name: `Synthetic ${id}`, path: `/synthetic-notify/${id}`, workspaceType: "local", preset: "custom" };
}

function config(): ServerConfig {
  return {
    host: "127.0.0.1", port: 0, token: "synthetic-token", hostToken: "synthetic-host-token",
    configPath: join(root, "config.json"), approval: { mode: "manual", timeoutMs: 1000 },
    corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false, startedAt: now,
    tokenSource: "generated", hostTokenSource: "generated", logFormat: "json", logRequests: false,
  };
}

test("P9AN: an empty digest reports zero selected reminders without inventing case text", () => {
  const result = format(digest());
  expect(result.count).toBe(0);
  expect(result.text).toContain("期限 0 项 · 开庭 0 项 · 新动态 0 条");
  expect(result.text).toContain("2026-03-08 至 2026-03-15");
});

test("P9AN: anonymous mode aggregates dates and never includes arbitrary case names, titles or details", () => {
  const result = format(digest({
    reminders: [
      { kind: "deadlines", matterName: "Synthetic private A", title: "Synthetic private deadline", date: "2026-03-08", needsReview: true },
      { kind: "deadlines", matterName: "Synthetic private B", title: "Synthetic private second", date: "2026-03-08", needsReview: true },
    ],
    updates: [{ matterName: "Synthetic private C", event: event("private-update") }],
  }));
  expect(result.count).toBe(3);
  expect(result.text).toContain("期限 2026-03-08（全天）（待核对）：2 项");
  expect(result.text).toContain("外部案件信息 2026-03-08：1 项");
  expect(result.text).not.toContain("Synthetic");
  expect(result.text).not.toContain("private-update");
  expect(result.text).not.toContain("example.invalid");
});

test("jurisdiction changes have a label in both detailed and anonymous summaries", () => {
  const value = digest({ updates: [{
    matterName: "Synthetic private matter",
    event: { ...event("private-jurisdiction"), kind: "legal-context" },
  }] });
  const detailed = format(value, { includeMatterName: true });
  expect(detailed.text).toContain("法域变更 2026-03-08 09:59 · Synthetic private matter");
  expect(detailed.text).toContain("Synthetic private detail private-jurisdiction");
  const anonymous = format(value);
  expect(anonymous.count).toBe(1);
  expect(anonymous.text).toContain("法域变更 2026-03-08：1 项");
  expect(anonymous.text).not.toContain("Synthetic");
  expect(anonymous.text).not.toContain("private-jurisdiction");
});

test("P9AN: each channel's selected topics filter both counts and detailed content", () => {
  const value = digest({
    reminders: [
      { kind: "deadlines", matterName: "Synthetic deadline matter", title: "Deadline-only title", date: "2026-03-09", needsReview: false },
      { kind: "hearings", matterName: "Synthetic hearing matter", title: "Hearing-only title", date: "2026-03-09T01:00:00Z", needsReview: true },
    ],
    updates: [{ matterName: "Synthetic updates matter", event: event("update-only") }],
  });
  const result = format(value, { topics: { deadlines: false, hearings: true, matterUpdates: false }, includeMatterName: true });
  expect(result.count).toBe(1);
  expect(result.text).toContain("期限 0 项 · 开庭 1 项 · 新动态 0 条");
  expect(result.text).toContain("开庭 2026-03-09 09:00");
  expect(result.text).toContain("Hearing-only title（待核对）");
  expect(result.text).not.toContain("Deadline-only title");
  expect(result.text).not.toContain("update-only");
});

test("P9AN: the cutoff is exclusive, the current instant inclusive and future updates excluded", () => {
  const cutoff = now - 60_000;
  const value = digest({ updates: [
    { matterName: "Synthetic", event: event("at-cutoff", new Date(cutoff).toISOString()) },
    { matterName: "Synthetic", event: event("after-cutoff", new Date(cutoff + 1).toISOString()) },
    { matterName: "Synthetic", event: event("at-now", new Date(now).toISOString()) },
    { matterName: "Synthetic", event: event("future", new Date(now + 1).toISOString()) },
  ] });
  const result = format(value, { previousCutoffAt: new Date(cutoff).toISOString(), includeMatterName: true });
  expect(result.count).toBe(2);
  expect(result.text).toContain("after-cutoff");
  expect(result.text).toContain("at-now");
  expect(result.text).not.toContain("at-cutoff");
  expect(result.text).not.toContain("future");
});

test("P9AN: a missing cutoff uses 24 hours and an old cutoff is bounded to 30 days", () => {
  const value = digest({ updates: [
    { matterName: "Synthetic", event: event("at-24h", new Date(now - dayMs).toISOString()) },
    { matterName: "Synthetic", event: event("inside-24h", new Date(now - dayMs + 1).toISOString()) },
    { matterName: "Synthetic", event: event("at-30d", new Date(now - 30 * dayMs).toISOString()) },
    { matterName: "Synthetic", event: event("inside-30d", new Date(now - 30 * dayMs + 1).toISOString()) },
  ] });
  expect(format(value).count).toBe(1);
  const retained = format(value, { previousCutoffAt: new Date(now - 60 * dayMs).toISOString(), includeMatterName: true });
  expect(retained.count).toBe(3);
  expect(retained.text).not.toContain("at-30d");
  expect(retained.text).toContain("inside-30d");
});

test("P9AN: detailed summaries normalize embedded lines and neutralize mention markup", () => {
  const result = format(digest({ reminders: [{
    kind: "hearings", matterName: "Synthetic\n<at id=all>\u2028matter", title: "Synthetic\r\n<@all>\titem",
    date: "2026-03-09", needsReview: true,
  }] }), { includeMatterName: true });
  const lines = result.text.split("\n");
  expect(lines).toHaveLength(5);
  expect(lines[3]).toContain("Synthetic ＜at id=all> matter");
  expect(lines[3]).toContain("Synthetic ＜@all> item（待核对）");
  expect(result.text).not.toMatch(/<at\b|<@/iu);
  expect(result.text).not.toContain("\r");
  expect(result.text).not.toContain("\u2028");
});

test("P9AN: multibyte and emoji summaries stay below 1800 bytes without losing the total count", () => {
  const result = format(digest({
    reminders: Array.from({ length: 60 }, (_, index): NotificationDigest["reminders"][number] => ({
      kind: "deadlines", matterName: "合成案件🙂".repeat(20), title: `合成事项${index}🙂`.repeat(20),
      date: "2026-03-09", needsReview: true,
    })), unreadableCases: 2,
  }), { includeMatterName: true });
  expect(result.count).toBe(60);
  expect(Buffer.byteLength(result.text, "utf8")).toBeLessThanOrEqual(1800);
  expect(result.text).toContain("其余 ");
  expect(result.text).toContain("另有 2 个案件未能完整读取");
  expect(result.text).toContain("…");
  expect(Buffer.from(result.text, "utf8").toString("utf8")).toBe(result.text);
});

test("P9AN: collection reads only the supplied matter set and deduplicates repeated roots", async () => {
  const selected = workspace("synthetic-matter-a");
  const outside = workspace("synthetic-matter-b");
  const read = spyOn(feed, "readMatterFeed").mockImplementation(async (_config, item): Promise<feed.MatterFeedResponse> => ({
    events: [event(item.id)], lastCheckedAt: null, notes: [],
  }));
  const settings = { ...config(), workspaces: [selected, outside] };
  const result = await collectNotificationDigest(settings, [selected, { ...selected, displayName: "Synthetic chosen alias" }], updatesOnly, now, new AbortController().signal);
  expect(read).toHaveBeenCalledTimes(1);
  expect(read.mock.calls.map(call => call[1].id)).toEqual([selected.id]);
  expect(result.updates.map(item => item.event.id)).toEqual([selected.id]);
  expect(result.updates[0]?.matterName).toBe("Synthetic chosen alias");
  expect(result.updates.some(item => item.event.id === outside.id)).toBe(false);
  expect(result.today).toBe("2026-03-08");
  expect(result.through).toBe("2026-03-15");
});

test("P9AN: an unreadable matter does not discard other matters and deadlines are not counted as updates", async () => {
  spyOn(feed, "readMatterFeed").mockImplementation(async (_config, item): Promise<feed.MatterFeedResponse> => {
    if (item.id === "broken") throw new Error("Synthetic read failure");
    return { events: [event("visible"), { ...event("not-an-update"), kind: "deadline" }], lastCheckedAt: null, notes: [] };
  });
  const result = await collectNotificationDigest(config(), [workspace("broken"), workspace("good")], updatesOnly, now, new AbortController().signal);
  expect(result.unreadableCases).toBe(1);
  expect(result.updates.map(item => item.event.id)).toEqual(["visible"]);
  expect(result.reminders).toEqual([]);
});

test("P9AN: aborting collection propagates cancellation without reading another matter", async () => {
  const controller = new AbortController();
  const reason = new Error("Synthetic cancelled read");
  const read = spyOn(feed, "readMatterFeed").mockImplementation(async () => {
    controller.abort(reason);
    throw reason;
  });
  await expect(collectNotificationDigest(config(), [workspace("first"), workspace("second")], updatesOnly, now, controller.signal)).rejects.toBe(reason);
  expect(read).toHaveBeenCalledTimes(1);
});
