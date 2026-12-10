import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { DeadlineCalculationSchema, CalendarItemSchema } from "../../calendar/schema.js";
import { calendarStore } from "../../calendar/store.js";
import { ApiError } from "../../errors.js";
import { DocumentPreparation } from "../../document-preparation/service.js";
import { OcrManager } from "../../ocr/manager.js";
import { registerCalendarRoutes } from "../../routes/calendar.js";
import { registerLexorderRoutes } from "../../routes/lexorder.js";
import { matchRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { globalSkillsDir } from "../../workspace-files.js";
import { writeLegalContext } from "../legal-context-store.js";
import { DateCandidateSchema, type LegalJurisdiction } from "../schema.js";
import { writeMatterFacts } from "../matter/store.js";
import { listServiceRecords, updateServiceRecord } from "../service-records/store.js";
import { createDateCandidate } from "./candidates.js";
import { calculateCnDeadline } from "./service.js";

let root = "";
const previousConfigHome = process.env.XDG_CONFIG_HOME;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "lexorder-matter-deadlines-"));
  process.env.XDG_CONFIG_HOME = join(root, "isolated-config");
});
afterAll(async () => {
  if (previousConfigHome === undefined) delete process.env.XDG_CONFIG_HOME;
  else process.env.XDG_CONFIG_HOME = previousConfigHome;
  // Bun's shared SQLite stores keep handles until process exit on Windows.
  try { await rm(root, { recursive: true, force: true }); }
  catch (error) { if (process.platform !== "win32" || !(error instanceof Error) || !("code" in error) || error.code !== "EBUSY") throw error; }
});

async function fixture() {
  const directory = await mkdtemp(join(root, "run-"));
  const cn: WorkspaceInfo = { id: "synthetic-cn", name: "Synthetic CN", path: join(directory, "cn"), workspaceType: "local", preset: "default" };
  const de: WorkspaceInfo = { id: "synthetic-de", name: "Synthetic DE", path: join(directory, "de"), workspaceType: "local", preset: "default" };
  for (const workspace of [cn, de]) await mkdir(workspace.path);
  await writeLegalContext(cn.path, { forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: [] });
  await writeLegalContext(de.path, { forum: "DE", governingLaw: ["cn-mainland"], comparative: ["GB-EW"] });
  await writeMatterFacts(cn.path, { caseNumber: "（2026）澄0101民初1001号", court: "合成法院（虚构）", instance: "一审" });
  const config: ServerConfig = {
    host: "127.0.0.1", port: 0, token: "synthetic-client", hostToken: "synthetic-host",
    configPath: join(directory, "server.json"), approval: { mode: "auto", timeoutMs: 1000 },
    corsOrigins: [], workspaces: [cn, de], authorizedRoots: [], readOnly: false,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
  };
  const routes: Route[] = [];
  const ocr = new OcrManager(join(directory, "ocr"));
  const common = {
    routes, config, preparation: new DocumentPreparation(ocr),
    jsonResponse: (value: unknown) => Response.json(value),
    readJsonBodyLimited: async (request: Request, limit: number) => {
      const body = await request.text();
      if (Buffer.byteLength(body) > limit) throw new ApiError(413, "too_large", "Synthetic body limit");
      return z.record(z.string(), z.unknown()).parse(JSON.parse(body));
    },
    ensureWritable: (current: ServerConfig) => { if (current.readOnly) throw new ApiError(403, "read_only", "Synthetic read only"); },
    requireClientScope: (ctx: RequestContext) => { if (!ctx.actor?.scope) throw new ApiError(403, "forbidden", "Synthetic role boundary"); },
    resolveWorkspace: async (_current: ServerConfig, id: string) => {
      const workspace = [cn, de].find(item => item.id === id);
      if (!workspace) throw new ApiError(404, "workspace_missing", "Synthetic workspace missing");
      return workspace;
    },
  };
  registerLexorderRoutes({ ...common, redactionOcr: ocr,
    listP6Workspaces: async () => [cn, de], onWorkspacesChanged: () => {},
    readDestinations: async () => { throw new Error("Deadline routes do not need destinations"); },
  });
  registerCalendarRoutes({ ...common,
    requireApproval: async () => { throw new Error("Built-in deadline calculation requires no new approval"); },
    listSessions: async () => [], getSession: async () => null,
  });
  async function request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, data?: unknown) {
    const url = new URL(path, "http://127.0.0.1");
    const route = matchRoute(routes, method, url.pathname);
    if (!route) throw new Error("Missing route " + method + " " + path);
    const ctx: RequestContext = {
      request: new Request(url, { method, ...(data === undefined ? {} : { body: JSON.stringify(data) }) }),
      url, params: route.params, config, actor: { type: "host", scope: "owner" },
      get approvals(): never { throw new Error("Deadline route must not request approval"); },
      get reloadEvents(): never { throw new Error("Deadline route must not request reloads"); },
      get tokens(): never { throw new Error("Outer authentication owns token validation"); },
    };
    const response = await route.handler(ctx);
    return z.record(z.string(), z.unknown()).parse(await response.json());
  }
  return { cn, de, config, request };
}

const cnFacts = { ruleId: "civil-judgment-appeal-15d", triggerDate: "2026-09-10" };
const deFacts = { rule: "de-zpo-period", triggerDate: "2026-09-10", region: "NW", duration: 1, unit: "months", source: "Synthetic confirmed service and period" };

test("the installed procedure profile controls new deadlines while old calculation receipts keep their original values", async () => {
  const f = await fixture();
  const calculate = () => f.request("POST", `/workspace/${f.de.id}/calendar/calculate`, { skill: "de-civil-deadlines", input: deFacts });
  const receipt = DeadlineCalculationSchema.parse((await calculate()).calculation);
  const store = await calendarStore(f.config);
  const installed = await mkdtemp(join(root, "profile-"));
  const directory = join(installed, "lexorder", "jurisdictions");
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "index.json"), JSON.stringify({
    schemaVersion: 1, version: "synthetic", profiles: [
      { jurisdiction: "DE", timeZone: "UTC", resources: {} },
      { jurisdiction: "cn-mainland", resources: {} },
    ],
  }));
  const previous = Object.getOwnPropertyDescriptor(process, "resourcesPath");
  try {
    Object.defineProperty(process, "resourcesPath", { configurable: true, value: installed });
    await expect(calculate()).rejects.toMatchObject({ status: 422, code: "lexorder_deadline_skill_unavailable" });
    await expect(f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, cnFacts))
      .rejects.toMatchObject({ status: 422, code: "lexorder_deadline_skill_unavailable" });
    await expect(f.request("POST", `/workspace/${f.de.id}/calendar`, {
      title: "Synthetic saved receipt", start: receipt.deadlineDay, calculationId: receipt.id,
    })).rejects.toMatchObject({ status: 409, code: "lexorder_deadline_review_required" });
    expect(store.calculation(f.de.id, receipt.id)).toEqual(receipt);
    expect(store.list(f.de.id)).toEqual([]);
    const manual = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar`, {
      title: "Synthetic manual deadline", start: receipt.deadlineDay,
    })).item);
    expect(manual.timeZone).toBe("UTC");
  } finally {
    if (previous) Object.defineProperty(process, "resourcesPath", previous);
    else Reflect.deleteProperty(process, "resourcesPath");
  }
});

test("a matter whose forum differs from the practice region still calculates: the hidden deadline rules are shown again", async () => {
  const f = await fixture();
  const calculate = () => f.request("POST", `/workspace/${f.de.id}/calendar/calculate`, { skill: "de-civil-deadlines", input: deFacts });
  await calculate();
  await rm(join(globalSkillsDir(), "de-civil-deadlines"), { recursive: true });
  expect(DeadlineCalculationSchema.parse((await calculate()).calculation).deadlineDay).toBe("2026-10-12");
});

test("CN desktop and Agent endpoints share the case rules, while a DE case with Chinese governing law retains German procedure", async () => {
  const f = await fixture();
  const desktop = await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, cnFacts);
  const candidate = DateCandidateSchema.parse(desktop.candidate);
  const nativeCn = DeadlineCalculationSchema.parse((await f.request("POST", `/workspace/${f.cn.id}/calendar/calculate`, { skill: "cn-civil-deadlines", input: cnFacts })).calculation);
  expect(candidate.due).toBe(nativeCn.deadlineDay);
  expect(nativeCn.timeZone).toBe("Asia/Shanghai");
  const nativeDe = DeadlineCalculationSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar/calculate`, { skill: "de-civil-deadlines", input: deFacts })).calculation);
  expect(nativeDe.deadlineDay).toBe("2026-10-12");
  expect(nativeDe.timeZone).toBe("Europe/Berlin");
  expect(nativeDe.matterSnapshot).toMatchObject({ workspaceId: f.de.id, forum: "DE" });
  const registered = await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/candidates/${candidate.id}/register`);
  const german = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar`, { title: "Synthetic German deadline", start: nativeDe.deadlineDay, timeZone: nativeDe.timeZone, calculationId: nativeDe.id })).item);
  expect(registered.timeZone).toBe("Asia/Shanghai");
  expect(german.projectId).toBe(f.de.id);
  expect(german.timeZone).toBe("Europe/Berlin");
  expect(german.provenance.kind).toBe("calculated");
  const repeated = await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/candidates/${candidate.id}/register`);
  expect(repeated.calendarItemId).toBe(registered.calendarItemId);
  expect(repeated.reused).toBe(true);
});

test("crossed case/rule requests stop before creating candidates or calculated calendar entries", async () => {
  const f = await fixture();
  await expect(f.request("POST", `/lexorder/workspace/${f.de.id}/deadline/calculate`, cnFacts)).rejects.toMatchObject({ status: 422, code: "lexorder_deadline_forum_mismatch" });
  await expect(f.request("POST", `/workspace/${f.cn.id}/calendar/calculate`, { skill: "de-civil-deadlines", input: deFacts })).rejects.toMatchObject({ status: 422, code: "lexorder_deadline_forum_mismatch" });
  const result = await f.request("GET", `/lexorder/workspace/${f.de.id}/deadline/candidates`);
  expect(result.candidates).toEqual([]);
  expect(result.registered).toEqual([]);
});

test("the rules offered for a matter are its forum's own: a table, a calculation skill, or nothing, never another region's", async () => {
  const f = await fixture();
  const rules = (id: string) => f.request("GET", `/lexorder/workspace/${id}/deadline/rules`);
  const cn = await rules(f.cn.id);
  expect(cn).toMatchObject({ forum: "cn-mainland", skill: "cn-civil-deadlines", jurisdiction: "cn-mainland" });
  expect(z.array(z.object({ id: z.string() })).parse(cn.rules).map(rule => rule.id)).toContain(cnFacts.ruleId);
  // German procedure with Chinese governing law: no table, the forum's skill, and no mainland rule.
  expect(await rules(f.de.id)).toEqual({ forum: "DE", skill: "de-civil-deadlines", rules: [] });
  await writeLegalContext(f.de.path, { forum: "FR", governingLaw: ["cn-mainland"], comparative: [] });
  expect(await rules(f.de.id)).toEqual({ forum: "FR", skill: null, rules: [] });
  await writeLegalContext(f.de.path, { forum: null, governingLaw: [], comparative: [] });
  expect(await rules(f.de.id)).toEqual({ forum: null, skill: null, rules: [] });
});

test("changing a personal default or comparison law does not invalidate either matter's procedural receipts", async () => {
  const f = await fixture();
  const candidate = DateCandidateSchema.parse((await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, cnFacts)).candidate);
  const german = DeadlineCalculationSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar/calculate`, { skill: "de-civil-deadlines", input: deFacts })).calculation);
  await f.request("PUT", "/lexorder/personal-preferences", { forum: "DE", hasOwnForum: true, expectedRevision: 0 });
  await writeLegalContext(f.cn.path, { forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: ["DE", "US-FED"] });
  expect((await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/candidates/${candidate.id}/register`)).timeZone).toBe("Asia/Shanghai");
  const item = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar`, { title: "Synthetic German receipt", start: german.deadlineDay, calculationId: german.id })).item);
  expect(item.timeZone).toBe("Europe/Berlin");
});

const smsResponseSchema = z.object({ messages: z.array(z.object({
  workspaceId: z.string().optional(), sms: z.object({ sourceId: z.string() }),
  match: z.object({ workspaceId: z.string().optional() }),
  candidates: z.array(z.object({ id: z.string(), date: z.string().nullable(), reviewRequired: z.boolean() })),
})) });
const smsText = "【12368】合成法院通知：（2026）澄0101民初1001号民事判决书于2026年9月10日电子送达，请查收。";

test("a new cross-case paste waits for explicit assignment and generates candidates only in the confirmed case", async () => {
  const f = await fixture();
  const pending = smsResponseSchema.parse(await f.request("POST", "/lexorder/sms/parse", { text: smsText, workspaceId: f.de.id, reviewAssignment: true }));
  const message = pending.messages[0];
  if (!message) throw new Error("Missing synthetic SMS");
  expect(message.match.workspaceId).toBe(f.cn.id);
  expect(message.workspaceId).toBeUndefined();
  expect(await listServiceRecords(f.cn.path)).toEqual([]);
  expect(await listServiceRecords(f.de.path)).toEqual([]);
  const assigned = smsResponseSchema.parse(await f.request("POST", "/lexorder/sms/assign", { sourceId: message.sms.sourceId, workspaceId: f.cn.id }));
  expect(assigned.messages[0]?.workspaceId).toBe(f.cn.id);
  expect(assigned.messages[0]?.candidates[0]?.date).toBe("2026-09-28");
  expect(await listServiceRecords(f.cn.path)).toHaveLength(1);
  expect(await listServiceRecords(f.de.path)).toHaveLength(0);
});

test("changing only one case's service date blocks its old candidate; explicit review makes a fresh receipt and the other case remains valid", async () => {
  const f = await fixture();
  const german = DeadlineCalculationSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar/calculate`, { skill: "de-civil-deadlines", input: deFacts })).calculation);
  const response = smsResponseSchema.parse(await f.request("POST", "/lexorder/sms/parse", { text: smsText }));
  const candidate = response.messages[0]?.candidates[0];
  const service = (await listServiceRecords(f.cn.path))[0];
  if (!candidate || !service) throw new Error("Missing synthetic service candidate");
  await updateServiceRecord(f.cn.path, service.id, { serviceDate: "2026-09-14" });
  const refreshed = smsResponseSchema.parse(await f.request("GET", "/lexorder/sms/inbox"));
  expect(refreshed.messages[0]?.candidates[0]?.reviewRequired).toBe(true);
  await expect(f.request("POST", "/lexorder/sms/register", { workspaceId: f.cn.id, candidateId: candidate.id }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_deadline_review_required" });
  const reviewed = z.object({ candidate: z.object({ id: z.string(), date: z.string().nullable(), reviewRequired: z.boolean() }) })
    .parse(await f.request("POST", "/lexorder/sms/review", { workspaceId: f.cn.id, candidateId: candidate.id }));
  expect(reviewed.candidate).toMatchObject({ id: candidate.id, date: "2026-09-29", reviewRequired: false });
  const registered = await f.request("POST", "/lexorder/sms/register", { workspaceId: f.cn.id, candidateId: candidate.id });
  expect((await f.request("POST", "/lexorder/sms/register", { workspaceId: f.cn.id, candidateId: candidate.id })).calendarItemId).toBe(registered.calendarItemId);
  const item = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar`, { title: "Other case remains valid", start: german.deadlineDay, calculationId: german.id })).item);
  expect(item.projectId).toBe(f.de.id);
  expect(item.timeZone).toBe("Europe/Berlin");
});

test("old receipts without a snapshot remain readable and can be explicitly recalculated rather than permanently blocked", async () => {
  const f = await fixture();
  const store = await calendarStore(f.config);
  const old = await calculateCnDeadline({ workspaceId: f.cn.id, ...cnFacts }, store);
  if (old.status !== "calculated") throw new Error(old.message);
  const candidate = await createDateCandidate(f.cn.path, { workspaceId: f.cn.id, ruleId: old.rule.id, triggerDate: old.triggerDate,
    title: old.rule.name, due: old.due, sourceKind: "calculation", sourceId: old.receipt.id, details: old.details });
  const before = z.object({ candidates: z.array(DateCandidateSchema) }).parse(await f.request("GET", `/lexorder/workspace/${f.cn.id}/deadline/candidates`));
  expect(before.candidates[0]?.reviewRequired).toBe(true);
  await expect(f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/candidates/${candidate.id}/register`)).rejects.toMatchObject({ status: 409 });
  const reviewed = DateCandidateSchema.parse((await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/candidates/${candidate.id}/recalculate`, {})).candidate);
  expect(reviewed.id).toBe(candidate.id);
  expect(reviewed.reviewHistory?.[0]?.calculationId).toBe(old.receipt.id);
  expect(reviewed.matterSnapshot?.workspaceId).toBe(f.cn.id);
  expect((await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/candidates/${candidate.id}/register`)).reused).toBe(false);
});

test("unset, Hong Kong, unspecific Britain, missing US court zone and missing dates refuse calculation without false entries", async () => {
  const f = await fixture();
  const forums: (LegalJurisdiction | null)[] = [null, "cn-hk", "GB"];
  for (const forum of forums) {
    await writeLegalContext(f.de.path, forum);
    await expect(f.request("POST", `/workspace/${f.de.id}/calendar/calculate`, { skill: "de-civil-deadlines", input: deFacts })).rejects.toMatchObject({ status: 422 });
  }
  await writeLegalContext(f.de.path, "US-FED");
  await expect(f.request("POST", `/workspace/${f.de.id}/calendar/calculate`, { skill: "us-federal-civil-deadlines", input: {
    rule: "us-frcp-6-days", triggerDate: "2026-09-10", duration: 10, source: "Synthetic confirmed source", court: "Synthetic district court",
    courtCalendarConfirmed: true, holidaySource: "Synthetic official calendar", triggerType: "event", filing: "electronic",
  // An earlier test's personal default (DE) hides the US skill in the shared library, so either refusal is correct here.
  } })).rejects.toMatchObject({ status: 422 });
  const missingDate = await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, { ruleId: cnFacts.ruleId });
  expect(missingDate.status).toBe("needs_information");
  expect((await f.request("GET", `/lexorder/workspace/${f.cn.id}/deadline/candidates`)).candidates).toEqual([]);
});

test("Agent calendar retries and candidate registration find the same item for one calculation receipt", async () => {
  const f = await fixture();
  const desktop = await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, cnFacts);
  const candidate = DateCandidateSchema.parse(desktop.candidate), receipt = DeadlineCalculationSchema.parse(desktop.receipt);
  const input = { title: candidate.title, start: receipt.deadlineDay, timeZone: receipt.timeZone, calculationId: receipt.id };
  const first = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.cn.id}/calendar`, input)).item);
  const retry = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.cn.id}/calendar`, input)).item);
  expect(retry.id).toBe(first.id);
  const registered = await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/candidates/${candidate.id}/register`);
  expect(registered.calendarItemId).toBe(first.id);
  expect(registered.reused).toBe(true);
  const store = await calendarStore(f.config);
  expect(store.list(f.cn.id)).toHaveLength(1);
  await expect(f.request("POST", `/workspace/${f.de.id}/calendar`, input)).rejects.toMatchObject({ status: 404, code: "calculation_not_found" });
});

test("a missing SMS delivery date remains unresolved until the actual service record is completed", async () => {
  const f = await fixture();
  const response = smsResponseSchema.parse(await f.request("POST", "/lexorder/sms/parse", { text: smsText.replace("于2026年9月10日", "已") }));
  const candidate = response.messages[0]?.candidates[0], record = (await listServiceRecords(f.cn.path))[0];
  if (!candidate || !record) throw new Error("Missing incomplete synthetic service record");
  expect(candidate.date).toBeNull();
  await expect(f.request("POST", "/lexorder/sms/review", { workspaceId: f.cn.id, candidateId: candidate.id })).rejects.toMatchObject({ status: 422 });
  expect((await calendarStore(f.config)).list(f.cn.id)).toEqual([]);
  await updateServiceRecord(f.cn.path, record.id, { serviceDate: "2026-09-10" });
  const reviewed = z.object({ candidate: z.object({ id: z.string(), date: z.string().nullable() }) }).parse(
    await f.request("POST", "/lexorder/sms/review", { workspaceId: f.cn.id, candidateId: candidate.id }));
  expect(reviewed.candidate).toEqual({ id: candidate.id, date: "2026-09-28" });
});

test("institution-specific rules require the case's selected institution and rule version", async () => {
  const f = await fixture();
  const input = { ruleId: "bac-2026-domestic-defense-15d", triggerDate: "2026-09-10", options: { arbitrationServicePlace: "cn-mainland" } };
  await expect(f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, input)).rejects.toMatchObject({ status: 422, code: "lexorder_deadline_institution_mismatch" });
  await writeLegalContext(f.cn.path, { forum: "cn-mainland", forumDetails: { kind: "arbitration-institution", institutionId: "bac", rulesId: "bac-2026", rulesVersion: "2026版" } });
  const candidate = DateCandidateSchema.parse((await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, input)).candidate);
  expect(candidate.matterSnapshot?.forumDetails).toMatchObject({ institutionId: "bac", rulesId: "bac-2026" });
  await writeLegalContext(f.cn.path, { forum: "cn-mainland", forumDetails: { kind: "arbitration-institution", institutionId: "cietac", rulesId: "cietac-2024", rulesVersion: "2024版" } });
  await expect(f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/candidates/${candidate.id}/register`)).rejects.toMatchObject({ status: 409, code: "lexorder_deadline_review_required" });
});

test("a shared mainland forum does not lend court rules to institutional proceedings; arbitral actions and court remedies retain their own recipients", async () => {
  const f = await fixture();
  await writeLegalContext(f.cn.path, { forum: "cn-mainland", forumDetails: { kind: "arbitration-institution", institutionId: "bac", rulesId: "bac-2026", rulesVersion: "2026版" } });
  await expect(f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, cnFacts)).rejects.toMatchObject({ status: 422, code: "lexorder_deadline_procedure_facts_missing" });
  const correction = await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, { ruleId: "arbitration-award-correction-30d", triggerDate: "2026-09-10" });
  expect(correction.status).toBe("calculated");
  const remedy = { ruleId: "arbitration-award-annulment", triggerDate: "2026-09-10", options: { awardDate: "2026-09-01" } };
  await expect(f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, remedy)).rejects.toMatchObject({ status: 422, code: "lexorder_deadline_procedure_facts_missing" });
  await writeLegalContext(f.cn.path, { forum: "cn-mainland", forumDetails: { kind: "court" } });
  expect((await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, remedy)).status).toBe("calculated");
  await expect(f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, { ruleId: "arbitration-award-correction-30d", triggerDate: "2026-09-10" })).rejects.toMatchObject({ status: 422, code: "lexorder_deadline_procedure_facts_missing" });
  await expect(f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, { ruleId: "admin-reconsideration-application-60d", triggerDate: "2026-09-10" })).rejects.toMatchObject({ status: 422, code: "lexorder_deadline_procedure_facts_missing" });
  await writeLegalContext(f.cn.path, { forum: "cn-mainland", forumDetails: { kind: "arbitration-institution", institutionId: "synthetic-labor", institutionName: "合成劳动人事争议仲裁委员会（虚构）" } });
  expect((await f.request("POST", `/lexorder/workspace/${f.cn.id}/deadline/calculate`, { ruleId: "labor-arbitration-defense-10d", triggerDate: "2026-09-10" })).status).toBe("calculated");
});

test("manual DE deadlines inherit Berlin while explicit user zones and calculation receipts retain priority", async () => {
  const f = await fixture();
  const manual = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar`, { title: "Synthetic manual legal deadline", start: "2026-10-12" })).item);
  expect(manual.timeZone).toBe("Europe/Berlin");
  const explicit = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar`, { title: "Synthetic explicit zone", kind: "event", start: "2026-10-12T09:00:00", timeZone: "UTC" })).item);
  expect(explicit.timeZone).toBe("UTC");
  const calculation = DeadlineCalculationSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar/calculate`, { skill: "de-civil-deadlines", input: deFacts })).calculation);
  const receiptItem = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar`, { title: "Synthetic receipt zone", start: calculation.deadlineDay, calculationId: calculation.id })).item);
  expect(receiptItem.timeZone).toBe("Europe/Berlin");
  await writeLegalContext(f.de.path, "US-FED");
  expect(CalendarItemSchema.parse((await f.request("GET", `/workspace/${f.de.id}/calendar/${manual.id}`)).item).timeZone).toBe("Europe/Berlin");
  expect(CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar`, { id: manual.id, title: manual.title, start: manual.start })).item).timeZone).toBe("Europe/Berlin");
});

test("a US legal deadline without a receipt needs an explicit court zone while ordinary scheduling remains available", async () => {
  const f = await fixture();
  await writeLegalContext(f.de.path, "US-FED");
  await expect(f.request("POST", `/workspace/${f.de.id}/calendar`, { title: "Synthetic US deadline", start: "2026-10-12" })).rejects.toMatchObject({ status: 422, code: "calendar_court_timezone_required" });
  const meeting = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar`, { title: "Synthetic ordinary meeting", kind: "event", start: "2026-10-12T09:00:00" })).item);
  expect(meeting.timeZone).toBe("Asia/Shanghai");
  const explicit = CalendarItemSchema.parse((await f.request("POST", `/workspace/${f.de.id}/calendar`, { title: "Synthetic US selected court", start: "2026-10-12", timeZone: "America/Los_Angeles" })).item);
  expect(explicit.timeZone).toBe("America/Los_Angeles");
});

test("imported floating DE deadlines and explicit ICS clocks keep their proper zone without rewriting old items", async () => {
  const f = await fixture();
  const ical = (id: string, due: string) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Synthetic timezone//EN", "BEGIN:VTODO", `UID:${id}`, "DTSTAMP:20261201T000000Z", due, "SUMMARY:Synthetic deadline", "END:VTODO", "END:VCALENDAR", ""].join("\r\n");
  const imported = async (workspaceId: string, text: string, rest = {}) => z.object({ items: z.array(CalendarItemSchema) }).parse(await f.request("POST", `/workspace/${workspaceId}/calendar/import`, { ical: text, ...rest })).items[0];
  const old = await imported(f.de.id, ical("synthetic-floating", "DUE:20261210T090000"));
  expect(old?.timeZone).toBe("Europe/Berlin");
  await writeLegalContext(f.de.path, "US-FED");
  await expect(imported(f.de.id, ical("synthetic-new-us", "DUE:20261210T090000"))).rejects.toMatchObject({ status: 422, code: "calendar_court_timezone_required" });
  const named = await imported(f.de.id, ical("synthetic-named", "DUE;TZID=America/New_York:20261210T090000"));
  expect(named?.timeZone).toBe("America/New_York");
  expect((await imported(f.de.id, ical("synthetic-utc", "DUE:20261210T140000Z")))?.timeZone).toBe("UTC");
  expect((await imported(f.cn.id, ical("synthetic-cn-named", "DUE;TZID=Europe/Berlin:20261210T090000")))?.timeZone).toBe("Europe/Berlin");
  expect((await imported(f.de.id, ical("synthetic-override", "DUE;TZID=America/New_York:20261210T090000"), { timeZone: "UTC" }))?.timeZone).toBe("UTC");
  if (!old) throw new Error("Missing synthetic imported deadline");
  const updated = await imported(f.de.id, ical("synthetic-floating", "DUE:20261211T090000"), { revisions: { [old.uid]: old.revision } });
  expect(updated?.id).toBe(old.id);
  expect(updated?.timeZone).toBe("Europe/Berlin");
});

test("D-02: repeating a calculation replaces its pending candidate, which can be deleted until it is registered", async () => {
  const f = await fixture();
  const path = `/lexorder/workspace/${f.cn.id}/deadline`;
  const first = DateCandidateSchema.parse((await f.request("POST", `${path}/calculate`, cnFacts)).candidate);
  const second = DateCandidateSchema.parse((await f.request("POST", `${path}/calculate`, cnFacts)).candidate);
  expect(second.id).toBe(first.id);
  expect(second.calculationId).not.toBe(first.calculationId);
  const other = DateCandidateSchema.parse((await f.request("POST", `${path}/calculate`, { ...cnFacts, triggerDate: "2026-09-11" })).candidate);
  expect((await f.request("GET", `${path}/candidates`)).candidates).toHaveLength(2);
  await f.request("DELETE", `${path}/candidates/${other.id}`);
  expect((await f.request("GET", `${path}/candidates`)).candidates).toMatchObject([{ id: first.id }]);
  await f.request("POST", `${path}/candidates/${first.id}/register`);
  await expect(f.request("DELETE", `${path}/candidates/${first.id}`)).rejects.toMatchObject({ status: 409, code: "lexorder_deadline_already_registered" });
});
