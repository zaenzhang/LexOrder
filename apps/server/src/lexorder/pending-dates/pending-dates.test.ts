import { afterEach, expect, mock, setSystemTime, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { projectLexorderPath, writeJson } from "../json-store.js";
import { writeLegalContext } from "../legal-context-store.js";
import { writeMatterFacts } from "../matter/store.js";

const cleanups: Array<() => void | Promise<void>> = [];
const database = await import("../../runtime-db.js");
const originalOpen = database.openSqlite, originalPath = database.runtimeDbPath;
mock.module("../../runtime-db.js", () => ({ runtimeDbPath: originalPath, async openSqlite(path: string) {
  const handle = await originalOpen(path); cleanups.push(() => handle.close()); return handle;
} }));
const { calendarStore } = await import("../../calendar/store.js");
const { ingestCourtSms } = await import("../sms/suggestions.js");
const { AUTO_ADDED_MARK, actOnPendingDate, addStatedHearings, listAllPendingDates, listPendingDates } = await import("./service.js");
afterEach(async () => { setSystemTime(); for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });

const hearingSms = "【合成法院】（2027）浙0101民初88号，本院定于2027年1月12日09时30分在合成法院第三法庭开庭，请准时到庭。";
const periodSms = "【合成法院】（2027）浙0101民初88号，请于收到本通知之日起十五日内提交答辩状及证据材料。";

async function fixture() {
  setSystemTime(new Date("2026-12-10T02:00:00Z"));
  const directory = await mkdtemp(join(tmpdir(), "pending-dates-"));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  const previous = process.env.LEGALWORK_RUNTIME_DB; process.env.LEGALWORK_RUNTIME_DB = join(directory, "runtime.sqlite");
  cleanups.push(() => { if (previous === undefined) delete process.env.LEGALWORK_RUNTIME_DB; else process.env.LEGALWORK_RUNTIME_DB = previous; });
  const workspace: WorkspaceInfo = { id: "synthetic-a", name: "合成甲案", path: join(directory, "case-a"), workspaceType: "local", preset: "default" };
  const other: WorkspaceInfo = { ...workspace, id: "synthetic-b", name: "合成乙案", path: join(directory, "case-b") };
  await Promise.all([mkdir(workspace.path), mkdir(other.path)]);
  await writeMatterFacts(workspace.path, { caseNumber: "（2027）浙0101民初88号" });
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", configPath: join(directory, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [workspace, other], authorizedRoots: [], readOnly: false,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false };
  const save = async (text: string) => {
    const result = await ingestCourtSms(config, [workspace, other], { account: "synthetic", workspaceId: workspace.id, text });
    return addStatedHearings(config, [workspace, other], result.messages);
  };
  return { config, workspace, other, save };
}

test("a hearing with a stated date and time is added automatically, marked, listed, and can be undone and added again", async () => {
  const { config, workspace, save } = await fixture();
  const [message] = await save(hearingSms);
  expect(message?.candidates.find(candidate => candidate.kind === "hearing")?.state).toBe("registered");
  const store = await calendarStore(config);
  const [entry] = store.list(workspace.id).filter(item => item.kind === "event");
  expect(entry?.title).toBe(`开庭 · (2027)浙0101民初88号${AUTO_ADDED_MARK}`);
  expect(entry?.start).toBe("2027-01-12T09:30:00+08:00");

  const listed = await listPendingDates(config, workspace);
  const hearing = listed.items.find(item => item.kind === "hearing");
  expect(hearing).toMatchObject({ state: "auto-added", source: "sms", date: "2027-01-12T09:30:00+08:00", workspaceName: "合成甲案" });
  expect(hearing?.quote).toContain("开庭");

  const undone = await actOnPendingDate(config, workspace, hearing?.key ?? "", "undo");
  expect(undone.items.find(item => item.key === hearing?.key)).toMatchObject({ state: "pending", canAdd: true });
  expect(store.list(workspace.id).filter(item => item.kind === "event")).toHaveLength(0);

  const added = await actOnPendingDate(config, workspace, hearing?.key ?? "", "add");
  expect(added.items.some(item => item.key === hearing?.key)).toBe(false);
  const [restored] = store.list(workspace.id).filter(item => item.kind === "event");
  expect(restored?.id).toBe(entry?.id);
  expect(restored?.title).toBe("开庭 · (2027)浙0101民初88号");

  // Saving the same SMS again neither duplicates nor re-marks the entry.
  await save(hearingSms);
  expect(store.list(workspace.id).filter(item => item.kind === "event").map(item => item.title)).toEqual(["开庭 · (2027)浙0101民初88号"]);
});

test("a stated period without a start date is listed for review, and ignoring it survives importing the same SMS again", async () => {
  const { config, workspace, other, save } = await fixture();
  await save(periodSms);
  const listed = await listPendingDates(config, workspace);
  const period = listed.items.find(item => item.source === "sms");
  expect(period).toMatchObject({ kind: "defence", date: null, canAdd: false, state: "pending" });
  expect(period?.quote).toContain("十五日内提交答辩状");
  expect(period?.calc?.hint).toBeTruthy();
  expect((await listAllPendingDates(config, [workspace, other])).count).toBe(listed.count);
  await expect(actOnPendingDate(config, workspace, period?.key ?? "", "add")).rejects.toMatchObject({ status: 400 });

  const ignored = await actOnPendingDate(config, workspace, period?.key ?? "", "ignore");
  expect(ignored.items.some(item => item.key === period?.key)).toBe(false);
  expect(ignored.ignored).toBe(1);

  await save(periodSms);
  const again = await listPendingDates(config, workspace);
  expect(again.items.some(item => item.key === period?.key)).toBe(false);
  expect(again.ignored).toBe(1);
});

test("an ignored hearing is not added automatically when another SMS restates it", async () => {
  const { config, workspace, save } = await fixture();
  await save(hearingSms);
  const hearing = (await listPendingDates(config, workspace)).items.find(item => item.kind === "hearing");
  await actOnPendingDate(config, workspace, hearing?.key ?? "", "undo");
  await expect(actOnPendingDate(config, workspace, hearing?.key ?? "", "undo")).rejects.toMatchObject({ status: 409 });
  await actOnPendingDate(config, workspace, hearing?.key ?? "", "ignore");
  await save(hearingSms.replace("请准时到庭。", "特此提醒。"));
  const store = await calendarStore(config);
  expect(store.list(workspace.id).filter(item => item.kind === "event")).toHaveLength(0);
  expect((await listPendingDates(config, workspace)).items.some(item => item.key === hearing?.key)).toBe(false);
});

test("a future dated chronology entry that states a period is listed and can be added; past entries are not", async () => {
  const { config, workspace } = await fixture();
  const event = (id: string, start: string, text: string) => {
    const quote = `${start}举证期限届满前提交证据。`;
    return { id: createHash("sha256").update(id).digest("hex"), date: { precision: "day", text: start, start, end: null }, event: text,
      source: { path: "材料/合成通知.txt", sha256: "0".repeat(64), page: null, section: 1, sectionLabel: "", paragraph: 1, start: 0, end: quote.length,
        quote, extraction: "native", complete: true }, decision: "pending", note: "", extractedAt: "2026-12-01T00:00:00.000Z", reviewedAt: null, generatedByAi: false };
  };
  await writeJson(await projectLexorderPath(workspace.path, "lexorder", "chronology.json"), { version: 1, status: "draft", revision: 1,
    updatedAt: "2026-12-01T00:00:00.000Z", documents: [], events: [event("future", "2027-02-01", "举证期限届满"), event("past", "2026-11-01", "举证期限届满")] });
  const listed = await listPendingDates(config, workspace);
  const rows = listed.items.filter(item => item.source === "chronology");
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ kind: "evidence", date: "2027-02-01", canAdd: true });
  const after = await actOnPendingDate(config, workspace, rows[0]?.key ?? "", "add");
  expect(after.items.some(item => item.source === "chronology")).toBe(false);
  const store = await calendarStore(config);
  expect(store.list(workspace.id).find(item => item.kind === "deadline")).toMatchObject({ start: "2027-02-01", title: "举证期限 · 举证期限届满" });
});

test("a stated period is calculated in the row from the received date, replaces the row, and ignored rows can be restored", async () => {
  const { config, workspace, save } = await fixture();
  await save(periodSms);
  const period = (await listPendingDates(config, workspace)).items.find(item => item.source === "sms");
  expect(period?.calc?.options.map(option => option.ruleId)).toEqual(["civil-defense-15d", "court-designated-period"]);
  await expect(actOnPendingDate(config, workspace, period?.key ?? "", "calculate", { ruleId: "civil-defense-15d" })).rejects.toMatchObject({ status: 400 });
  await expect(actOnPendingDate(config, workspace, period?.key ?? "", "calculate", { receivedDate: "2026-12-10", ruleId: "court-designated-period" }))
    .rejects.toMatchObject({ status: 422, code: "lexorder_deadline_forum_missing" });
  await writeLegalContext(workspace.path, { forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: [] });

  const calculated = await actOnPendingDate(config, workspace, period?.key ?? "", "calculate", { receivedDate: "2026-12-10", ruleId: "court-designated-period" });
  expect(calculated.items.some(item => item.key === period?.key)).toBe(false);
  const row = calculated.items.find(item => item.source === "calculation");
  expect(row).toMatchObject({ date: "2026-12-25", canAdd: true, calc: null });
  expect(row?.quote).toContain("起算日 2026-12-10");

  const ignored = await actOnPendingDate(config, workspace, row?.key ?? "", "ignore");
  expect(ignored.items.find(item => item.key === period?.key)?.calc).toBeTruthy();
  await actOnPendingDate(config, workspace, period?.key ?? "", "ignore");
  const restored = await actOnPendingDate(config, workspace, "*", "restore");
  expect(restored).toMatchObject({ ignored: 0 });
  expect(restored.items.some(item => item.key === period?.key)).toBe(true);
});

test("a chronology sentence naming where a period starts is never added with that date", async () => {
  const { config, workspace } = await fixture();
  const quote = "自2026年12月1日起十五日内提交答辩状。";
  await writeJson(await projectLexorderPath(workspace.path, "lexorder", "chronology.json"), { version: 1, status: "draft", revision: 1,
    updatedAt: "2026-12-01T00:00:00.000Z", documents: [], events: [{ id: createHash("sha256").update("start").digest("hex"),
      date: { precision: "day", text: "2026年12月1日", start: "2026-12-01", end: null }, event: "提交答辩状",
      source: { path: "材料/合成通知.txt", sha256: "0".repeat(64), page: null, section: 1, sectionLabel: "", paragraph: 1, start: 0, end: quote.length,
        quote, extraction: "native", complete: true }, decision: "pending", note: "", extractedAt: "2026-12-01T00:00:00.000Z", reviewedAt: null, generatedByAi: false }] });
  const [row] = (await listPendingDates(config, workspace)).items;
  expect(row).toMatchObject({ source: "chronology", kind: "defence", date: null, canAdd: false });
  expect(row?.calc?.hint).toContain("2026-12-01");
  await expect(actOnPendingDate(config, workspace, row?.key ?? "", "add")).rejects.toMatchObject({ status: 400 });
  expect((await calendarStore(config)).list(workspace.id)).toHaveLength(0);
});

test("a period stated as “期限为十五日” offers the court-designated rule with that length", async () => {
  const { config, workspace, save } = await fixture();
  await save("【合成法院】（2027）浙0101民初88号，举证期限为十五日。");
  const rows = (await listPendingDates(config, workspace)).items;
  expect(rows.some(item => item.calc?.options.some(option => option.ruleId === "court-designated-period" && option.amount === 15))).toBe(true);
});
