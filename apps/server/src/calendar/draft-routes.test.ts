import { expect, mock, test } from "bun:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { Actor, ServerConfig, WorkspaceInfo } from "../types.js";
import type { RequestContext, Route } from "../routes/registry.js";

// Run boundary mocks in a separate process, so other calendar suites always
// receive the real modules. Calendar storage, draft files, locks and link
// validation remain real; unrelated platform/calculation services are excluded.
async function exercise(scenario: string) {
  const unexpected = () => { throw new Error("Unrelated calendar dependency was called"); };
  let visible = true;
  const changes: string[] = [];
  mock.module("../back-office/native-links.js", () => ({ prepareFormLinks: unexpected }));
  mock.module("../calculations/python-runner.js", () => ({ calculationScript: unexpected, runPythonCalculation: unexpected }));
  mock.module("../calculations/present.js", () => ({ presentCalculation: unexpected, validatePresentationSources: unexpected }));
  mock.module("../eigenwelt-connection-store.js", () => ({ readEigenweltConnection: unexpected }));
  mock.module("../eigenwelt-intake.js", () => ({ requireIntakeClient: unexpected, intakeRequest: unexpected }));
  mock.module("../project-sync-store.js", () => ({ projectSyncStore: unexpected }));
  mock.module("../tasks-api.js", () => ({ connectedTaskOrgId: unexpected }));
  mock.module("./service.js", () => ({
    calendarVisible: async () => visible, globalCalendarOccurrences: unexpected, calendarExport: unexpected,
    calendarOccurrences: unexpected, collectCalendarReminders: unexpected, datedTasks: unexpected,
  }));
  mock.module("./deadline-rules.js", () => ({ DEADLINE_SKILLS: [], DEADLINE_RULE_VERSION: "synthetic", DeadlineInputSchema: z.unknown() }));
  mock.module("./skills.js", () => ({ calculateWithSkill: unexpected, reviewedDeadlineCodeHash: unexpected, DEADLINE_CODE_HASH: "synthetic", ensureDeadlineSkills: async () => {} }));
  mock.module("../app-sync-events.js", () => ({ announceSyncChange: () => { changes.push("announce"); } }));
  mock.module("../project-sync.js", () => ({ scheduleProjectSync: () => { changes.push("schedule"); } }));
  mock.module("./subscriptions.js", () => ({ calendarSubscription: unexpected, changeCalendarSubscription: unexpected }));
  mock.module("../lexorder/legal-context-store.js", () => ({ readLegalContext: async () => ({ forum: "cn-mainland" }) }));
  mock.module("../project-storage.js", () => ({ workspaceContentPath: unexpected }));
  mock.module("../project-file-sync.js", () => ({ safeRemotePath: unexpected }));

  const { ApiError } = await import("../errors.js");
  const { registerCalendarRoutes } = await import("../routes/calendar.js");
  const { matchRoute } = await import("../routes/registry.js");
  const { calendarStore } = await import("./store.js");
  const { CalendarEventDraftInputSchema, CalendarEventDraftSchema } = await import("@legalwork/types/calendar-event-draft");
  const { CalendarItemSchema } = await import("./schema.js");
  const { draftPaths, saveDraftFiles } = await import("../email-drafts/store.js");
  const { eventDraftTimes, renderEventDraft } = await import("../calendar-event-drafts/ics.js");

  const root = process.env.LEXORDER_CALENDAR_DRAFT_ROOT;
  assert.ok(root, "The parent must provide an isolated test directory");
  process.env.LEGALWORK_RUNTIME_DB = join(root, "runtime.sqlite");
  const workspace: WorkspaceInfo = { id: "synthetic-matter", name: "Synthetic matter", path: join(root, "matter"), preset: "default", workspaceType: "local" };
  const other: WorkspaceInfo = { ...workspace, id: "other-matter", path: join(root, "other") };
  await Promise.all([mkdir(workspace.path), mkdir(other.path)]);
  const config: ServerConfig = {
    host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", configPath: join(root, "config.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [workspace, other], authorizedRoots: [root],
    readOnly: false, startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
  };
  const routes: Route[] = [];
  registerCalendarRoutes({
    routes, config, get preparation(): never { return unexpected(); }, requireApproval: async () => { unexpected(); },
    jsonResponse: (value, status = 200) => Response.json(value, { status }),
    readJsonBodyLimited: async request => z.record(z.string(), z.unknown()).parse(await request.json()),
    ensureWritable: current => { if (current.readOnly) throw new ApiError(403, "read_only", "Read only"); },
    requireClientScope: (ctx, scope) => {
      const current = ctx.actor?.scope;
      if (!current || (scope === "collaborator" && current === "viewer")) throw new ApiError(403, "forbidden", "Insufficient scope");
    },
    resolveWorkspace: async (_config, id) => {
      const found = config.workspaces.find(item => item.id === id);
      if (!found) throw new ApiError(404, "workspace_missing", "Missing workspace");
      return found;
    },
    listSessions: async () => [],
    getSession: async (_workspace, id) => id === "local-session" ? { directory: workspace.path }
      : id === "other-session" ? { directory: other.path } : null,
  });
  const actor: Actor = { type: "host", scope: "owner" };
  async function request(method: string, suffix: string, input?: unknown, current: Actor = actor, workspaceId = workspace.id) {
    const url = new URL(`/workspace/${workspaceId}/calendar${suffix}`, "http://calendar.invalid");
    const matched = matchRoute(routes, method, url.pathname);
    assert.ok(matched, `Missing route: ${method} ${url.pathname}`);
    assert.equal(matched.auth, "client");
    const ctx: RequestContext = {
      request: new Request(url, { method, ...(input === undefined ? {} : { body: JSON.stringify(input) }) }),
      url, params: matched.params, config, actor: current,
      get approvals(): never { return unexpected(); }, get reloadEvents(): never { return unexpected(); }, get tokens(): never { return unexpected(); },
    };
    return matched.handler(ctx);
  }
  const statusSchema = z.object({ item: CalendarItemSchema.nullable(), savedRevision: z.string().nullable() });
  async function status(draftId: string) {
    return statusSchema.parse(await (await request("GET", `/drafts/${draftId}`)).json());
  }
  async function save(draftId: string, input: unknown) {
    return z.object({ item: CalendarItemSchema, savedRevision: z.string() }).parse(await (await request("POST", `/drafts/${draftId}`, input)).json());
  }
  const input = CalendarEventDraftInputSchema.parse({ title: "Synthetic hearing", start: "2026-12-10T09:00:00", end: "2026-12-10T10:00:00", timeZone: "Asia/Shanghai" });
  async function writeDraft(title = input.title, previous?: { id: string; revision: string }) {
    const value = { ...input, title };
    return CalendarEventDraftSchema.parse(await saveDraftFiles(workspace.path, workspace.id, "calendar", async id => ({
      input: { ...value, sequence: 0, ...eventDraftTimes(value) }, content: renderEventDraft(value, id, 0),
    }), previous));
  }
  const draft = await writeDraft();
  const paths = await draftPaths(workspace.path, draft.id, "calendar");
  const database = await calendarStore(config);
  if (scenario === "save") {
    assert.deepEqual(await status(draft.id), { item: null, savedRevision: null });
    assert.equal(changes.length, 0);
    const before = await Promise.all([readFile(paths.metadata), readFile(paths.artifact)]);
    const saved = await save(draft.id, { draftRevision: draft.revision, sessionId: "local-session" });
    assert.equal(saved.savedRevision, draft.revision);
    assert.equal(saved.item.timeZone, "Asia/Shanghai");
    assert.equal(saved.item.start, input.start);
    assert.deepEqual(saved.item.sessionIds, ["local-session"]);
    assert.deepEqual((await status(draft.id)).item, saved.item);
    assert.equal((await status(draft.id)).savedRevision, draft.revision);
    assert.deepEqual(await Promise.all([readFile(paths.metadata), readFile(paths.artifact)]), before);
    assert.deepEqual(changes, ["announce", "schedule"]);
  } else if (scenario === "conflicts") {
    await assert.rejects(save(draft.id, { draftRevision: randomUUID() }), { status: 409, code: "draft_conflict" });
    assert.equal(database.list(workspace.id).length, 0);
    const saved = await save(draft.id, { draftRevision: draft.revision });
    const updated = await writeDraft("Revised synthetic hearing", draft);
    await assert.rejects(save(draft.id, { draftRevision: draft.revision, calendarRevision: saved.item.revision }), { status: 409, code: "draft_conflict" });
    await assert.rejects(save(draft.id, { draftRevision: updated.revision, calendarRevision: 0 }), { status: 409, code: "calendar_conflict" });
    assert.equal(database.get(workspace.id, saved.item.id).title, input.title);
    const current = await save(draft.id, { draftRevision: updated.revision, calendarRevision: saved.item.revision });
    assert.equal(current.item.id, saved.item.id);
    assert.equal(current.item.title, updated.title);
    assert.equal(current.item.revision, 2);
    assert.equal(current.savedRevision, updated.revision);
    assert.equal(database.list(workspace.id).length, 1);
  } else if (scenario === "boundaries") {
    await request("GET", `/drafts/${draft.id}`, undefined, { type: "remote", scope: "viewer", clientId: "viewer" });
    await assert.rejects(request("POST", `/drafts/${draft.id}`, { draftRevision: draft.revision }, { type: "remote", scope: "viewer", clientId: "viewer" }), { status: 403 });
    config.readOnly = true;
    await status(draft.id);
    await assert.rejects(save(draft.id, { draftRevision: draft.revision }), { status: 403 });
    config.readOnly = false;
    visible = false;
    await assert.rejects(status(draft.id), { status: 403, code: "calendar_not_shared" });
    visible = true;
    await assert.rejects(save(draft.id, { draftRevision: draft.revision, sessionId: "other-session" }), { status: 400, code: "calendar_session" });
    await writeFile(paths.metadata, JSON.stringify({ ...draft, workspaceId: other.id }));
    await assert.rejects(status(draft.id), { status: 404, code: "calendar_draft_missing" });
    await assert.rejects(save(draft.id, { draftRevision: draft.revision }), { status: 404, code: "calendar_draft_missing" });
    assert.equal(database.list(workspace.id).length, 0);
    assert.equal(changes.length, 0);
  } else if (scenario === "concurrent") {
    const results = await Promise.allSettled([save(draft.id, { draftRevision: draft.revision }), save(draft.id, { draftRevision: draft.revision })]);
    assert.equal(results.filter(value => value.status === "fulfilled").length, 1);
    const rejected = results.find(value => value.status === "rejected");
    assert.ok(rejected && rejected.status === "rejected" && rejected.reason instanceof ApiError);
    assert.equal(rejected.reason.code, "calendar_conflict");
    assert.equal(database.list(workspace.id).length, 1);
    assert.equal(database.list(workspace.id)[0].revision, 1);
  } else if (scenario === "deleted") {
    const saved = await save(draft.id, { draftRevision: draft.revision });
    const deleted = database.remove(workspace.id, saved.item.id, saved.item.revision);
    assert.equal((await status(draft.id)).savedRevision, null);
    await assert.rejects(save(draft.id, { draftRevision: draft.revision, calendarRevision: deleted.revision }), { status: 410, code: "calendar_deleted" });
    assert.equal(database.list(workspace.id).length, 0);
    assert.equal(database.list(workspace.id, true).length, 1);
  } else if (scenario === "input") {
    await assert.rejects(status(randomUUID()), { status: 404 });
    await assert.rejects(status("invalid-draft"), { status: 400 });
    await assert.rejects(save(draft.id, { draftRevision: "invalid" }), { status: 400, code: "calendar_input" });
    await assert.rejects(save(draft.id, { draftRevision: draft.revision, calendarRevision: -1 }), { status: 400, code: "calendar_input" });
    assert.equal(database.list(workspace.id).length, 0);
  } else if (scenario === "china-import") {
    const ical = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Synthetic//EN\r\nBEGIN:VEVENT\r\nUID:cn-event\r\nDTSTAMP:20261201T000000Z\r\nDTSTART:20261210T090000\r\nDTEND:20261210T100000\r\nSUMMARY:Synthetic hearing\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
    const imported = z.object({ items: z.array(CalendarItemSchema) }).parse(await (await request("POST", "/import", { ical })).json());
    assert.equal(imported.items[0].timeZone, "Asia/Shanghai");
    const explicit = z.object({ items: z.array(CalendarItemSchema) }).parse(await (await request("POST", "/import", { ical: ical.replace("cn-event", "explicit-event"), timeZone: "Europe/Berlin" })).json());
    assert.equal(explicit.items[0].timeZone, "Europe/Berlin");
  } else throw new Error(`Unknown scenario: ${scenario}`);

}

const scenario = process.env.LEXORDER_CALENDAR_DRAFT_SCENARIO;
if (scenario) {
  await exercise(scenario);
  console.log(`calendar draft route passed: ${scenario}`);
} else {
  for (const [name, description] of [
    ["save", "GET status and POST save use real draft files and retain timezone and session links"],
    ["conflicts", "stale draft and calendar revisions cannot overwrite a saved event"],
    ["boundaries", "scope, read-only, sharing, workspace and session boundaries stay enforced"],
    ["concurrent", "concurrent draft submissions create a single calendar entry"],
    ["deleted", "deleted calendar entries require their existing restore flow"],
    ["input", "missing drafts and invalid identifiers or revisions fail without writes"],
    ["china-import", "China ICS defaults and explicit timezone overrides survive route restoration"],
  ]) test(`calendar drafts: ${description}`, async () => {
    const root = await mkdtemp(join(tmpdir(), "calendar-draft-routes-"));
    try {
      const child = Bun.spawn([process.execPath, import.meta.path], {
        env: { ...process.env, LEXORDER_CALENDAR_DRAFT_SCENARIO: name, LEXORDER_CALENDAR_DRAFT_ROOT: root }, stdout: "pipe", stderr: "pipe",
      });
      const [exit, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
      expect({ exit, error: exit === 0 ? "" : stderr + stdout }).toEqual({ exit: 0, error: "" });
      expect(stdout).toContain(`calendar draft route passed: ${name}`);
    } finally { await rm(root, { recursive: true, force: true }); }
  }, 15_000);
}
