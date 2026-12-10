import { createHash } from "node:crypto";
import { CN_DEADLINE_TIME_ZONE, DateCandidateSchema, type DateCandidate } from "../schema.js";
import { z } from "zod";
import { announceSyncChange } from "../../app-sync-events.js";
import { calendarVisible } from "../../calendar/service.js";
import { calendarStore } from "../../calendar/store.js";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { scheduleProjectSync } from "../../project-sync.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import {
  createDateCandidate, deleteDateCandidate, listCaseDates, registerDateCandidate, recalculateDateCandidate, reviewCandidateStates,
} from "../deadlines/candidates.js";
import { calculateMatterCnDeadline } from "../deadlines/matter-service.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { listServiceRecords, unlinkServiceRecordSource, upsertServiceRecord } from "../service-records/store.js";
import { lexorderSettingsPath } from "../settings-path.js";
import { createCourtSmsMatterMatcher, type SmsMatterMatch } from "./match.js";
import { normalizeSmsCourt } from "../court-directory.js";
import { parseCourtSms, parseSingleCourtSms, type ParsedCourtSms } from "./parser.js";

const parseNormalizedSms = (rawText: string) => normalizeSmsCourt(parseSingleCourtSms(rawText));

const DAY = z.iso.date();
const DATE_TIME = z.iso.datetime({ offset: true });
const calendarDate = z.union([DAY, DATE_TIME]);
const revisionSchema = z.object({
  date: calendarDate.nullable(),
  location: z.string().optional(),
  sourceId: z.string(),
  changedAt: DATE_TIME,
});
const candidateSchema = z.object({
  id: z.uuid(), workspaceId: z.string(), dedupeKey: z.string(),
  sourceId: z.string(), sourceIds: z.array(z.string()),
  status: z.literal("draft"), kind: z.enum(["hearing", "deadline"]),
  title: z.string(), date: calendarDate.nullable(), location: z.string().optional(),
  basis: z.array(z.string()), sourceLinks: z.array(z.string()), notes: z.array(z.string()),
  updatedAt: DATE_TIME, history: z.array(revisionSchema),
  version: z.number().int().positive(), registeredVersion: z.number().int().positive().optional(),
  calendarItemId: z.uuid().optional(), serviceRecordId: z.string().optional(), deadlineCandidate: DateCandidateSchema.optional(),
});
const messageSchema = z.object({ rawText: z.string(), receivedAt: DATE_TIME, notes: z.array(z.string()) });
const inboxSchema = z.object({ version: z.literal(1), messages: z.array(messageSchema), candidates: z.array(candidateSchema) });
type Inbox = z.infer<typeof inboxSchema>;
type SavedMessage = z.infer<typeof messageSchema>;
type SavedCandidate = z.infer<typeof candidateSchema>;
type Case = Pick<WorkspaceInfo, "id" | "path" | "name" | "displayName">;

export type SmsCandidate = SavedCandidate & Pick<DateCandidate, "sourceId" | "dedupeKey"> & {
  state: "pending" | "registered";
  reviewRequired: boolean;
  reviewReason: string | null;
};
export type StoredCourtSms = { sms: ParsedCourtSms; receivedAt: string; notes: string[] };
export type SmsMessageView = StoredCourtSms & {
  match: SmsMatterMatch;
  workspaceId?: string;
  candidates: SmsCandidate[];
};

const unique = (values: string[]) => [...new Set(values)];
const caseInboxPath = (workspace: Pick<Case, "path">) => projectLexorderPath(workspace.path, "lexorder", "court-sms.json");
const intakePath = (config: Pick<ServerConfig, "configPath">, account: string) => {
  const scope = createHash("sha256").update(account).digest("hex");
  return lexorderSettingsPath(config, `unassigned-court-sms-${scope}.json`);
};
const intakeLock = (config: Pick<ServerConfig, "configPath">) => lexorderSettingsPath(config, "court-sms-intake");
const messageView = (message: SavedMessage): StoredCourtSms => ({
  sms: parseNormalizedSms(message.rawText), receivedAt: message.receivedAt, notes: message.notes,
});
const candidateView = (candidate: SavedCandidate): SmsCandidate => ({
  ...candidate, state: candidate.version === candidate.registeredVersion ? "registered" : "pending", reviewRequired: false, reviewReason: null,
});

async function readInbox(path: string): Promise<Inbox> {
  const saved = await readJson(path);
  return saved === undefined ? { version: 1, messages: [], candidates: [] } : inboxSchema.parse(saved);
}

export async function listCourtSms(workspace: Pick<Case, "path">): Promise<StoredCourtSms[]> {
  return (await readInbox(await caseInboxPath(workspace))).messages.map(messageView);
}

export async function listUnassignedCourtSms(config: Pick<ServerConfig, "configPath">, account: string): Promise<StoredCourtSms[]> {
  return (await readInbox(intakePath(config, account))).messages.map(messageView);
}

export async function listCourtSmsCandidates(workspace: Pick<Case, "path">): Promise<SmsCandidate[]> {
  return (await readInbox(await caseInboxPath(workspace))).candidates.map(candidateView);
}

function caseMessageView(inbox: Inbox, message: SavedMessage, workspace: Case): SmsMessageView {
  const view = messageView(message);
  return {
    ...view, workspaceId: workspace.id,
    match: {
      kind: "matched", workspaceId: workspace.id, notes: [],
      candidates: [{
        workspaceId: workspace.id, name: workspace.displayName?.trim() || workspace.name,
        caseNumber: view.sms.caseNumber ?? "", court: view.sms.court ?? "", exact: false,
      }],
    },
    candidates: inbox.candidates.filter(candidate => candidate.sourceIds.includes(view.sms.sourceId)).map(candidateView),
  };
}

function stableId(key: string) {
  const digest = createHash("sha256").update(key).digest("hex");
  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-8${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
}

function mergeCandidate(inbox: Inbox, input: {
  workspaceId: string; kind: SavedCandidate["kind"]; discriminator: string; title: string; date: string | null;
  location?: string; basis?: string[]; sourceLinks?: string[]; notes?: string[]; serviceRecordId?: string; deadlineCandidate?: DateCandidate;
}, sms: ParsedCourtSms, now: string, previous?: SavedCandidate, historical = false) {
  const dedupeKey = previous?.dedupeKey ?? `court-sms:${input.workspaceId}:${input.kind}:${stableId(input.discriminator)}`;
  const sourceIds = unique([...(previous?.sourceIds ?? []), sms.sourceId]);
  const sourceLinks = unique([...(previous?.sourceLinks ?? []), ...sms.sourceLinks, ...(input.sourceLinks ?? [])]);
  const basis = unique([...(previous?.basis ?? []), ...sms.basis, ...(input.basis ?? [])]);
  if (previous && historical) {
    Object.assign(previous, { sourceIds, sourceLinks, basis, updatedAt: now });
    return;
  }
  const location = input.location ?? previous?.location;
  const changed = previous && (previous.date !== input.date || previous.location !== location || previous.title !== input.title);
  const history = previous?.history.slice() ?? [];
  if (changed) history.push({ date: previous.date, location: previous.location, sourceId: previous.sourceId, changedAt: now });
  const candidate: SavedCandidate = {
    id: previous?.id ?? stableId(dedupeKey), workspaceId: input.workspaceId, dedupeKey,
    sourceId: !previous || changed ? sms.sourceId : previous.sourceId, sourceIds, status: "draft", kind: input.kind,
    title: input.title, date: input.date, location, basis, sourceLinks,
    // Period notes belong to the SMS card and to their own drafts, not to every candidate.
    notes: unique([...sms.notes.filter(note => !note.startsWith("短信载明期限")), ...(input.notes ?? [])]),
    updatedAt: now, history, version: (previous?.version ?? 0) + (!previous || changed ? 1 : 0),
    registeredVersion: previous?.registeredVersion, calendarItemId: previous?.calendarItemId,
    serviceRecordId: input.serviceRecordId, deadlineCandidate: input.deadlineCandidate ?? previous?.deadlineCandidate,
  };
  if (previous) Object.assign(previous, candidate);
  else inbox.candidates.push(candidate);
}

function sameTime(left: string | null | undefined, right: string | null | undefined) {
  return !!left && !!right && Date.parse(left) === Date.parse(right);
}

function applyHearing(inbox: Inbox, sms: ParsedCourtSms, workspace: Case, now: string, notes: string[]) {
  const hearing = sms.hearing;
  if (!hearing) return;
  const hearings = inbox.candidates.filter(candidate => candidate.kind === "hearing");
  const start = hearing.startsAt ?? null;
  const same = hearings.filter(candidate => sameTime(candidate.date, start));
  const from = hearings.filter(candidate => sameTime(candidate.date, hearing.previousStartsAt));
  const old = hearings.filter(candidate => candidate.history.some(entry => sameTime(entry.date, start)));
  const unscheduled = hearings.filter(candidate => candidate.date === null);
  let previous: SavedCandidate | undefined;
  let historical = false;
  if (hearing.isRescheduled && from.length === 1 && (same.length === 0 || same[0] === from[0])) {
    [previous] = from;
  } else if (same.length === 1 && from.length === 0) {
    [previous] = same;
  } else if (old.length === 1 && same.length === 0) {
    [previous] = old;
    historical = true;
  } else if (hearing.isRescheduled || start === null || unscheduled.length) {
    const possible = hearing.previousStartsAt ? from : hearing.isRescheduled || start === null ? hearings : unscheduled;
    if (same.length || old.length || possible.length > 1 || hearing.isRescheduled && hearings.length && !possible.length) {
      notes.push("短信未能唯一确定对应的原开庭日程，请查阅原通知。已保留短信原文。");
      return;
    }
    [previous] = possible;
  }
  if (!start && previous?.date) historical = true;
  const location = previous && !hearing.isRescheduled && previous.location ? previous.location : hearing.location;
  mergeCandidate(inbox, {
    workspaceId: workspace.id, kind: "hearing", discriminator: start ?? sms.sourceId,
    title: sms.caseNumber ? `开庭 · ${sms.caseNumber}` : "开庭", date: start, location,
    notes: start ? [] : ["短信未提供可确认的开庭日期和时间。"],
  }, sms, now, previous, historical);
  if (!previous && hearing.isRescheduled && hearing.previousStartsAt && !sameTime(start, hearing.previousStartsAt)) {
    inbox.candidates.at(-1)?.history.push({ date: hearing.previousStartsAt, sourceId: sms.sourceId, changedAt: now });
  }
}

type DeliveryOutcome = {
  title: string; date: string | null; basis: string[]; sourceLinks: string[]; notes: string[];
  deadlineCandidate?: DateCandidate;
};

async function calculateDeliveryCandidate(
  config: ServerConfig, workspace: Case, sms: ParsedCourtSms, documentName: string,
  method: NonNullable<NonNullable<ParsedCourtSms["delivery"]>["method"]>, triggerDate: string | undefined, serviceRecordId: string,
): Promise<DeliveryOutcome> {
  const draft = { title: `核对期限 · ${documentName}`, date: null, basis: [], sourceLinks: [] };
  if (!triggerDate) return { ...draft, notes: ["短信缺少足以计算期限的明确送达日期。"] };
  const judgment = /^民事(?:一审)?判决书$/u.test(documentName) || documentName === "判决书";
  const complaint = /^(?:民事)?起诉状副本$/u.test(documentName);
  if (!judgment && !complaint) {
    return { ...draft, notes: ["请结合文书、法域、审级及适用情形确定期限规则。"] };
  }
  if (/境内无住所|(?:小额|一审)终审|不得上诉/u.test(sms.rawText)) {
    return { ...draft, notes: ["短信涉及特殊期限或终审情形，请按文书核对。"] };
  }
  const ruleId = judgment ? "civil-judgment-appeal-15d" : "civil-defense-15d";
  const notes = [
    "暂按短信载明的送达事实计算。登记前请核对送达回证、受送达人、文书的期限说明和特殊适用情形。",
    ...(complaint ? ["答辩期候选仅适用于被告收到起诉状副本的情形。"] : []),
  ];
  const basedDraft = { ...draft, title: judgment ? "民事一审判决上诉期" : "民事一审答辩期" };
  let result: Awaited<ReturnType<typeof calculateMatterCnDeadline>>;
  try { result = await calculateMatterCnDeadline(workspace, { ruleId, triggerDate, options: {
    serviceMethod: method === "electronic" ? "electronic" : method === "postal" ? "mail" : method === "direct" ? "personal" : "public-notice",
    ...(method === "electronic" ? { electronicServiceConfirmed: true } : {}),
  } }, await calendarStore(config), { serviceRecordId, sms: true }); }
  catch (error) {
    if (!(error instanceof ApiError) || error.status !== 422) throw error;
    // The preface describes a finished calculation; on a refusal only the reason is shown.
    return { ...basedDraft, notes: [error.message] };
  }
  if (result.status !== "calculated") return { ...basedDraft, notes: [...notes, result.message, ...result.missingFacts] };
  const provenance = { basis: result.receipt.trace, sourceLinks: result.receipt.sources, notes: [...notes, ...result.warnings] };
  if (!result.covered) return { ...basedDraft, ...provenance };
  const deadlineCandidate = await createDateCandidate(workspace.path, {
    workspaceId: workspace.id, ruleId: result.rule.id, triggerDate: result.triggerDate, title: result.rule.name,
    due: result.due, sourceKind: "sms", sourceId: sms.sourceId, calculatedAt: result.receipt.createdAt,
    calculationId: result.receipt.id, matterSnapshot: result.receipt.matterSnapshot,
    details: { ...result.details, steps: [...result.details.steps, ...notes.map(note => ({ label: "短信事实待核对", note }))] },
  });
  return { title: deadlineCandidate.title, date: deadlineCandidate.due, deadlineCandidate, ...provenance };
}

async function applyDelivery(config: ServerConfig, inbox: Inbox, sms: ParsedCourtSms, workspace: Case, now: string, notes: string[]) {
  const delivery = sms.delivery;
  if (!delivery) return;
  const method = delivery.method;
  const names = delivery.documentNames.length ? delivery.documentNames : ["待核对的送达文书"];
  if (!method) {
    const note = "短信的送达方式待核对，可在案件送达记录中补登。";
    notes.push(note);
    for (const documentName of names) {
      const title = `核对期限 · ${documentName}`;
      const previous = inbox.candidates.filter(candidate => candidate.kind === "deadline" && candidate.title === title && !candidate.serviceRecordId);
      if (previous.length <= 1) mergeCandidate(inbox, {
        workspaceId: workspace.id, kind: "deadline", discriminator: sms.sourceId + documentName, title, date: null, notes: [note],
      }, sms, now, previous[0]);
    }
    return;
  }
  const records = await listServiceRecords(workspace.path);
  for (const documentName of names) {
    const sameDocument = records.filter(record => record.method === method && record.documentName === documentName);
    const sameSource = sameDocument.find(record => record.sourceIds.includes(sms.sourceId));
    const sameLink = sameDocument.filter(record => delivery.url && record.sourceUrl === delivery.url);
    const sameDates = sameDocument.filter(record => (
      !!delivery.servedOn && record.serviceDate === delivery.servedOn || !!delivery.signedOn && record.signedDate === delivery.signedOn
    ));
    const compatible = sameDocument.filter(record => record.sourceIds.length &&
      (!record.sourceUrl || !delivery.url || record.sourceUrl === delivery.url) &&
      (!record.serviceDate || !delivery.servedOn || record.serviceDate === delivery.servedOn) &&
      (!record.signedDate || !delivery.signedOn || record.signedDate === delivery.signedOn));
    // Missing dates are common in the notice/receipt pair. Merge the only compatible SMS record.
    const existing = sameSource ?? (sameLink.length === 1 ? sameLink[0] : undefined)
      ?? (sameDates.length === 1 ? sameDates[0] : undefined) ?? (compatible.length === 1 ? compatible[0] : undefined);
    if (!existing && (sameLink.length > 1 || sameDates.length > 1 || compatible.length > 1)) {
      notes.push(`有多条可能对应“${documentName}”的送达记录，请查阅原文后补登。`);
      continue;
    }
    const conflicting = existing && (delivery.servedOn && existing.serviceDate && delivery.servedOn !== existing.serviceDate
      || delivery.signedOn && existing.signedDate && delivery.signedOn !== existing.signedDate);
    const alreadyLinked = existing?.sourceIds.includes(sms.sourceId);
    const record = await upsertServiceRecord(workspace.path, {
      id: existing?.id, dedupeKey: existing?.dedupeKey ?? `court-sms:${stableId(sms.sourceId + documentName)}`,
      documentName, method,
      serviceDate: conflicting ? undefined : delivery.servedOn,
      signedDate: conflicting ? undefined : delivery.signedOn,
      sourceUrl: delivery.url, sourceIds: [sms.sourceId],
      basis: alreadyLinked ? undefined : unique([existing?.basis ?? "", sms.basis.join("。") || `来源为法院短信 ${sms.sourceId}`]).filter(Boolean).join("。").slice(0, 2000),
      notes: alreadyLinked ? undefined : unique([
        existing?.notes ?? "", ...sms.notes, ...(conflicting ? ["两条短信的送达日期或签收日期不同，请核对回证。"] : []),
      ]).filter(Boolean).join(" ").slice(0, 4000),
    });
    const incomplete = inbox.candidates.filter(candidate => candidate.kind === "deadline" && candidate.title === `核对期限 · ${documentName}`
      && !candidate.serviceRecordId && candidate.sourceLinks.some(link => link === delivery.url));
    const previous = inbox.candidates.find(candidate => candidate.serviceRecordId === record.id)
      ?? (incomplete.length === 1 ? incomplete[0] : undefined);
    const triggerDate = record.serviceDate ?? (method === "postal" || method === "direct" ? record.signedDate : undefined);
    const outcome = previous?.date
      ? {
          title: previous.title, date: previous.date, basis: previous.basis, sourceLinks: previous.sourceLinks,
          notes: [...previous.notes, ...(conflicting ? ["两条短信的送达日期或签收日期不同，请核对回证。"] : [])],
          deadlineCandidate: previous.deadlineCandidate,
        }
      : await calculateDeliveryCandidate(config, workspace, sms, documentName, method, conflicting || method === "announcement" ? undefined : triggerDate, record.id);
    mergeCandidate(inbox, {
      ...outcome, workspaceId: workspace.id, kind: "deadline", discriminator: record.id, serviceRecordId: record.id,
    }, sms, now, previous);
  }
}

/** A stated period without a calculated due date stays visible as a date-less deadline draft. */
function applyPeriods(inbox: Inbox, sms: ParsedCourtSms, workspace: Case, now: string) {
  const calculated = inbox.candidates.filter(candidate => candidate.kind === "deadline" && candidate.date
    && candidate.sourceIds.includes(sms.sourceId));
  for (const due of sms.dueDates) {
    const discriminator = `${sms.sourceId}:due:${due.title}`;
    const dedupeKey = `court-sms:${workspace.id}:deadline:${stableId(discriminator)}`;
    mergeCandidate(inbox, {
      workspaceId: workspace.id, kind: "deadline", discriminator, title: due.title, date: due.day,
      basis: [`短信原文：${due.text}`], notes: ["到期日取自短信原文，请核对通知书后登记。"],
    }, sms, now, inbox.candidates.find(candidate => candidate.dedupeKey === dedupeKey));
  }
  for (const period of sms.periods) {
    if (/答辩/u.test(period.text) && calculated.some(candidate => /答辩期/u.test(candidate.title))) continue;
    const discriminator = `${sms.sourceId}:period:${period.text}`;
    const dedupeKey = `court-sms:${workspace.id}:deadline:${stableId(discriminator)}`;
    mergeCandidate(inbox, {
      workspaceId: workspace.id, kind: "deadline", discriminator, title: `核对期限 · ${period.text.length > 24 ? period.text.slice(0, 24) + "…" : period.text}`, date: null,
      notes: [`短信载明${period.days}日期限，尚未计算到期日。请核对起算日后在“计算期限”中计算并登记。`],
    }, sms, now, inbox.candidates.find(candidate => candidate.dedupeKey === dedupeKey));
  }
}

async function saveCaseMessage(config: ServerConfig, workspace: Case, sms: ParsedCourtSms, receivedAt: string): Promise<SmsMessageView> {
  const path = await caseInboxPath(workspace);
  return withFileWriteLock(path, async () => {
    const inbox = await readInbox(path);
    const saved = inbox.messages.find(message => message.rawText === sms.rawText);
    const message = saved ?? { rawText: sms.rawText, receivedAt, notes: [] };
    const now = new Date().toISOString();
    if (!saved) {
      applyHearing(inbox, sms, workspace, now, message.notes);
      inbox.messages.push(message);
    }
    const linked = inbox.candidates.filter(candidate => candidate.sourceIds.includes(sms.sourceId) && candidate.kind === "deadline");
    const retry = linked.some(candidate => candidate.date === null && candidate.sourceIds.at(-1) === sms.sourceId);
    if (saved && !retry) return caseMessageView(inbox, message, workspace);
    await applyDelivery(config, inbox, sms, workspace, now, message.notes);
    applyPeriods(inbox, sms, workspace, now);
    message.notes = unique(message.notes);
    await writeJson(path, inbox);
    return caseMessageView(inbox, message, workspace);
  });
}

function unassignedView(message: SavedMessage, match: (sms: ParsedCourtSms) => SmsMatterMatch): SmsMessageView {
  const view = messageView(message);
  return { ...view, match: match(view.sms), candidates: [] };
}

export async function ingestCourtSms(config: ServerConfig, workspaces: readonly Case[], input: {
  /** `assignHere`: pasted inside a matter, so it is filed in `workspaceId` whatever its case number says. */
  text: string; workspaceId?: string; account: string; reviewAssignment?: boolean; assignHere?: boolean;
}): Promise<{ messages: SmsMessageView[] }> {
  const incoming = parseCourtSms(input.text).map(normalizeSmsCourt);
  const path = intakePath(config, input.account);
  return withFileWriteLock(intakeLock(config), async () => {
    const intake = await readInbox(path);
    const [existingCases, matchSms] = await Promise.all([
      Promise.all(workspaces.map(async workspace => ({ workspace, messages: await listCourtSms(workspace) }))),
      createCourtSmsMatterMatcher(workspaces),
    ]);
    const bySource = new Map(existingCases.flatMap(({ workspace, messages }) => messages.map(({ sms }) => [sms.sourceId, workspace] as const)));
    const messages = new Map<string, SmsMessageView>();
    for (const sms of incoming) {
      if (messages.has(sms.sourceId)) continue;
      const unassigned = intake.messages.find(message => message.rawText === sms.rawText);
      const match = matchSms(sms, input.workspaceId);
      const workspace = bySource.get(sms.sourceId) ?? (input.reviewAssignment ? undefined : workspaces.find(item => item.id === (input.assignHere ? input.workspaceId : match.workspaceId)));
      const receivedAt = unassigned?.receivedAt ?? new Date().toISOString();
      const message = { rawText: sms.rawText, receivedAt, notes: [] };
      if (workspace) {
        const saved = await saveCaseMessage(config, workspace, sms, receivedAt);
        // A message saved by its case number keeps that match, so the reply can say it was assigned automatically.
        messages.set(sms.sourceId, bySource.has(sms.sourceId) ? saved : { ...saved, match });
        if (unassigned) intake.messages.splice(intake.messages.indexOf(unassigned), 1);
      } else {
        if (!unassigned) intake.messages.push(message);
        messages.set(sms.sourceId, { ...messageView(unassigned ?? message), match, candidates: [] });
      }
    }
    await writeJson(path, intake);
    return { messages: [...messages.values()] };
  });
}

export async function readCourtSmsInbox(config: ServerConfig, workspaces: readonly Case[], account: string, workspaceId?: string) {
  const selected = workspaceId ? workspaces.filter(workspace => workspace.id === workspaceId) : workspaces;
  const assigned = await Promise.all(selected.map(async workspace => {
    const inbox = await readInbox(await caseInboxPath(workspace));
    return inbox.messages.map(message => caseMessageView(inbox, message, workspace));
  }));
  const saved = (await readInbox(intakePath(config, account))).messages;
  const matchSms = await createCourtSmsMatterMatcher(workspaces);
  const unassigned = saved.map(message => unassignedView(message, sms => matchSms(sms, workspaceId)));
  const merged = new Map([...unassigned, ...assigned.flat()].map(message => [message.sms.sourceId, message]));
  const store = await calendarStore(config);
  const reviewedByCase = new Map(await Promise.all(workspaces.map(async workspace => {
    const pending = [...merged.values()].filter(message => message.workspaceId === workspace.id)
      .flatMap(message => message.candidates.filter(candidate => candidate.state !== "registered" && candidate.kind === "deadline")
        .flatMap(candidate => candidate.deadlineCandidate ? [candidate.deadlineCandidate] : []));
    const reviewed = pending.length ? await reviewCandidateStates(workspace.path, workspace.id, pending, store) : [];
    return [workspace.id, new Map(reviewed.map(candidate => [candidate.id, candidate]))] satisfies [string, Map<string, DateCandidate>];
  })));
  const messages = await Promise.all([...merged.values()].map(async message => {
    const workspace = workspaces.find(item => item.id === message.workspaceId);
    if (!workspace) return message;
    const candidates = await Promise.all(message.candidates.map(async candidate => {
      if (candidate.kind !== "deadline" || candidate.state === "registered") return candidate;
      if (!candidate.deadlineCandidate) return { ...candidate, reviewRequired: true, reviewReason: "送达事实或期限规则尚待核对，请先补充本案送达记录后重新计算。" };
      const checked = reviewedByCase.get(workspace.id)?.get(candidate.deadlineCandidate.id);
      return { ...candidate, reviewRequired: checked?.reviewRequired ?? false, reviewReason: checked?.reviewReason ?? null };
    }));
    return { ...message, candidates };
  }));
  return { messages: messages.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)) };
}

/** An explicit review uses the current saved delivery facts, retaining earlier receipts. */
export async function reviewCourtSmsCandidate(config: ServerConfig, workspace: WorkspaceInfo, candidateId: string) {
  if (!await calendarVisible(config, workspace)) throw new ApiError(403, "calendar_not_shared", "此案件的日历未共享。");
  const path = await caseInboxPath(workspace);
  return withFileWriteLock(path, async () => {
    const inbox = await readInbox(path);
    const candidate = inbox.candidates.find(item => item.id === candidateId && item.workspaceId === workspace.id);
    if (!candidate || candidate.kind !== "deadline") throw new ApiError(404, "lexorder_sms_candidate_missing", "找不到可复核的短信期限候选。");
    if (candidate.calendarItemId || candidate.registeredVersion !== undefined) throw new ApiError(409, "lexorder_deadline_already_registered", "这条期限已经登记，请在本案日历保留原条目并通过重新计算回执改期。");
    const record = (await listServiceRecords(workspace.path)).find(item => item.id === candidate.serviceRecordId);
    if (!record) throw new ApiError(422, "lexorder_sms_service_record_missing", "请先在本案送达记录中补全并核实送达材料，再重新计算。");
    const message = inbox.messages.find(item => parseSingleCourtSms(item.rawText).sourceId === candidate.sourceId);
    if (!message) throw new ApiError(422, "lexorder_sms_source_missing", "找不到原短信，请核对本案原始材料。");
    const sms = parseNormalizedSms(message.rawText);
    const oldDate = candidate.date;
    if (candidate.deadlineCandidate) {
      const result = await recalculateDateCandidate(workspace.path, workspace.id, candidate.deadlineCandidate.id, await calendarStore(config), undefined,
        { serviceRecordId: record.id, sms: true });
      if (result.status !== "calculated") throw new ApiError(422, "lexorder_sms_deadline_incomplete", result.message, { missingFacts: result.missingFacts });
      candidate.deadlineCandidate = result.candidate; candidate.date = result.due;
      candidate.basis = result.receipt.trace; candidate.sourceLinks = unique([...sms.sourceLinks, ...result.receipt.sources]);
    } else {
      const trigger = record.serviceDate ?? (["postal", "direct"].includes(record.method) ? record.signedDate : undefined);
      const outcome = await calculateDeliveryCandidate(config, workspace, sms, record.documentName, record.method, trigger, record.id);
      if (!outcome.deadlineCandidate) throw new ApiError(422, "lexorder_sms_deadline_incomplete", outcome.notes.join(" "));
      candidate.deadlineCandidate = outcome.deadlineCandidate; candidate.date = outcome.date; candidate.title = outcome.title;
      candidate.basis = outcome.basis; candidate.sourceLinks = outcome.sourceLinks; candidate.notes = outcome.notes;
    }
    const now = new Date().toISOString();
    candidate.history.push({ date: oldDate, sourceId: candidate.sourceId, changedAt: now });
    candidate.version += 1; candidate.updatedAt = now;
    await writeJson(path, inbox);
    announceSyncChange(config, "projects"); scheduleProjectSync(config, 500);
    return { candidate: candidateView(candidate) };
  });
}

export async function assignCourtSms(
  config: ServerConfig, workspaces: readonly Case[], workspace: Case, sourceId: string, account: string,
) {
  const path = intakePath(config, account);
  return withFileWriteLock(intakeLock(config), async () => {
    const intake = await readInbox(path);
    const unassigned = intake.messages.find(message => parseSingleCourtSms(message.rawText).sourceId === sourceId);
    for (const item of workspaces) {
      const inbox = await readInbox(await caseInboxPath(item));
      const assigned = inbox.messages.find(message => parseSingleCourtSms(message.rawText).sourceId === sourceId);
      if (!assigned) continue;
      if (item.id !== workspace.id) throw new ApiError(409, "lexorder_sms_assigned", "这条短信已归入另一个案件。");
      if (unassigned) {
        intake.messages.splice(intake.messages.indexOf(unassigned), 1);
        await writeJson(path, intake);
      }
      return { messages: [caseMessageView(inbox, assigned, item)] };
    }
    if (!unassigned) throw new ApiError(404, "lexorder_sms_missing", "找不到待归案的短信，请重新粘贴。");
    const message = await saveCaseMessage(config, workspace, parseNormalizedSms(unassigned.rawText), unassigned.receivedAt);
    intake.messages.splice(intake.messages.indexOf(unassigned), 1);
    await writeJson(path, intake);
    return { messages: [message] };
  });
}

export const UNASSIGN_REGISTERED_MESSAGE = "这条短信的日期已由你加入日历或保留。请先在本案日历中删除该条目，再撤销归案。";

/**
 * Takes a message out of its matter and back into the unassigned intake, reversing what saving it wrote.
 * Candidates other messages support stay. `release` runs first: it refuses when the lawyer acted on a
 * candidate only this message supports, and takes untouched automatic hearings off the calendar.
 */
export async function unassignCourtSms(
  config: ServerConfig, workspaces: readonly Case[], workspace: Case, sourceId: string, account: string,
  release: (candidates: SmsCandidate[]) => Promise<void>,
) {
  const path = intakePath(config, account);
  const inboxPath = await caseInboxPath(workspace);
  const own = (inbox: Inbox) => inbox.candidates.filter(candidate => candidate.sourceIds.includes(sourceId)
    && candidate.sourceIds.every(id => id === sourceId));
  const find = (inbox: Inbox) => inbox.messages.find(message => parseSingleCourtSms(message.rawText).sourceId === sourceId);
  return withFileWriteLock(intakeLock(config), async () => {
    const before = await readInbox(inboxPath);
    if (!find(before)) throw new ApiError(404, "lexorder_sms_missing", "这条短信不在此案件中，请刷新后重试。");
    await release(own(before).map(candidateView));
    const message = await withFileWriteLock(inboxPath, async () => {
      const inbox = await readInbox(inboxPath);
      const saved = find(inbox);
      if (!saved) throw new ApiError(404, "lexorder_sms_missing", "这条短信不在此案件中，请刷新后重试。");
      const dropped = own(inbox);
      if (dropped.some(candidate => candidate.registeredVersion !== undefined)) {
        throw new ApiError(409, "lexorder_sms_unassign_registered", UNASSIGN_REGISTERED_MESSAGE);
      }
      const store = await calendarStore(config);
      for (const candidate of dropped) {
        if (candidate.deadlineCandidate) {
          await deleteDateCandidate(workspace.path, workspace.id, candidate.deadlineCandidate.id, store, true).catch(error => {
            if (!(error instanceof ApiError) || error.status !== 404) throw error;
          });
        }
      }
      inbox.messages.splice(inbox.messages.indexOf(saved), 1);
      inbox.candidates = inbox.candidates.filter(candidate => !dropped.includes(candidate));
      for (const candidate of inbox.candidates) {
        if (!candidate.sourceIds.includes(sourceId)) continue;
        candidate.sourceIds = candidate.sourceIds.filter(id => id !== sourceId);
        if (candidate.sourceId === sourceId) candidate.sourceId = candidate.sourceIds[candidate.sourceIds.length - 1];
      }
      const dates = await listCaseDates(workspace.path, workspace.id, store);
      const referenced = new Set([
        ...inbox.candidates.flatMap(candidate => candidate.serviceRecordId ? [candidate.serviceRecordId] : []),
        ...[...dates.candidates, ...dates.registered.flatMap(row => row.candidate ? [row.candidate] : [])]
          .flatMap(candidate => candidate.matterSnapshot?.serviceRecord ? [candidate.matterSnapshot.serviceRecord.id] : []),
      ]);
      await unlinkServiceRecordSource(workspace.path, sourceId,
        record => record.dedupeKey === `court-sms:${stableId(sourceId + record.documentName)}`, referenced);
      await writeJson(inboxPath, inbox);
      return saved;
    });
    const intake = await readInbox(path);
    const back = { rawText: message.rawText, receivedAt: message.receivedAt, notes: [] };
    if (!find(intake)) intake.messages.push(back);
    await writeJson(path, intake);
    const match = await createCourtSmsMatterMatcher(workspaces);
    return { messages: [unassignedView(find(intake) ?? back, sms => match(sms))] };
  });
}

function movedEventEnd(start: string | null, end: string | null, newStart: string) {
  if (!start || !end || !start.includes("T") || !end.includes("T")) return null;
  const duration = Date.parse(end) - Date.parse(start);
  return Number.isFinite(duration) && duration > 0 ? new Date(Date.parse(newStart) + duration).toISOString() : null;
}

/** An undone automatic entry returns to the proposals; the calendar entry stays in the trash under the same identity. */
export async function unregisterCourtSmsCandidate(workspace: Pick<Case, "path">, candidateId: string) {
  const path = await caseInboxPath(workspace);
  return withFileWriteLock(path, async () => {
    const inbox = await readInbox(path);
    const candidate = inbox.candidates.find(item => item.id === candidateId);
    if (!candidate) throw new ApiError(404, "lexorder_sms_candidate_missing", "找不到短信候选。");
    candidate.registeredVersion = undefined;
    await writeJson(path, inbox);
  });
}

export async function registerCourtSmsCandidate(config: ServerConfig, workspace: WorkspaceInfo, candidateId: string,
  automatic?: { titleSuffix: string; reason: string }) {
  if (!await calendarVisible(config, workspace)) throw new ApiError(403, "calendar_not_shared", "此案件的日历未共享。");
  const path = await caseInboxPath(workspace);
  return withFileWriteLock(path, async () => {
    const inbox = await readInbox(path);
    const candidate = inbox.candidates.find(item => item.id === candidateId && item.workspaceId === workspace.id);
    if (!candidate) throw new ApiError(404, "lexorder_sms_candidate_missing", "找不到短信候选。");
    if (!candidate.date) throw new ApiError(400, "lexorder_sms_candidate_date", "候选日期待核对，暂时无法登记。");
    const store = await calendarStore(config);
    let calendarItemId: string;
    if (candidate.kind === "deadline") {
      if (!candidate.deadlineCandidate) throw new ApiError(400, "lexorder_sms_deadline_missing", "该期限缺少计算候选，请核对后重试。");
      const registered = await registerDateCandidate(workspace.path, workspace.id, candidate.deadlineCandidate.id, store);
      candidate.deadlineCandidate = registered.candidate;
      candidate.date = registered.registeredDate;
      calendarItemId = registered.calendarItemId;
    } else {
      const items = store.list(workspace.id, true);
      const exact = items.filter(item => item.kind === "event" && item.status === "active" && !item.deletedAt
        && item.title === candidate.title && sameTime(item.start, candidate.date));
      const establishedId = candidate.calendarItemId ?? candidate.id;
      const known = items.find(item => item.id === establishedId);
      const previous = known ?? (exact.length === 1 ? exact[0] : undefined);
      if (previous?.deletedAt) throw new ApiError(410, "lexorder_sms_calendar_deleted", "先在原生日历恢复此条目，再登记更新。");
      if (known && known.kind !== "event") throw new ApiError(409, "lexorder_sms_calendar_conflict", "原日历条目类型已变更，请在日历中核对。");
      const source = `court-sms:${candidate.sourceId}`;
      // The full SMS, retrieval code and private delivery URL stay in the case record.
      const origin = "来自法院短信，原文见本案“整理法院短信”。";
      const description = candidate.location ? `开庭地点 ${candidate.location}\n${origin}` : origin;
      const input = {
        title: (candidate.title + (automatic?.titleSuffix ?? "")).slice(0, 1000), description: description.slice(0, 20000),
        kind: "event", start: candidate.date, timeZone: CN_DEADLINE_TIME_ZONE, source, reason: automatic?.reason ?? "律师从法院短信登记。",
      };
      if (!previous) store.create(workspace.id, input, undefined, undefined, candidate.id);
      else if (known && candidate.registeredVersion !== candidate.version && (previous.start !== candidate.date || previous.description !== input.description)) {
        store.patch(workspace.id, previous.id, {
          revision: previous.revision, start: candidate.date, description: input.description,
          timeZone: CN_DEADLINE_TIME_ZONE, source, reason: "律师从法院短信登记更新。",
          end: movedEventEnd(previous.start, previous.end, candidate.date),
        });
      }
      calendarItemId = previous?.id ?? candidate.id;
    }
    // This upsert can be retried after a partial write because the native ID is stable.
    if (candidate.serviceRecordId) {
      const record = (await listServiceRecords(workspace.path)).find(item => item.id === candidate.serviceRecordId);
      if (record && !record.deadlineIds.includes(calendarItemId)) await upsertServiceRecord(workspace.path, {
        id: record.id, documentName: record.documentName, method: record.method, deadlineIds: [calendarItemId],
      });
    }
    candidate.calendarItemId = calendarItemId;
    candidate.registeredVersion = candidate.version;
    await writeJson(path, inbox);
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
    return { candidate: candidateView(candidate), calendarItemId };
  });
}
