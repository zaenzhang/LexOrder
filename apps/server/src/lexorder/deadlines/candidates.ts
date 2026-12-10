import { createHash, randomUUID } from "node:crypto";
import type { CalendarItem, DeadlineCalculation } from "@legalwork/types/calendar";
import {
  CN_DEADLINE_TIME_ZONE,
  DateCandidateInputSchema,
  DateCandidateSchema,
  RescheduleDateCandidateInputSchema,
  type CaseDates,
  type DateCandidate,
  type DateCandidateInput,
  type RegisterDeadlineResult,
  type RegisteredDeadline,
  type RescheduleDateCandidateInput,
  type RescheduleDateCandidateResult,
} from "../schema.js";
import { z } from "zod";
import type { CalendarStore } from "../../calendar/store.js";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { assertMatterDeadlineReceiptCurrent, calculateMatterCnDeadline, matterDeadlineReceiptReviewer, receiptCalendarItem } from "./matter-service.js";
import { assertDeadlineSnapshotCurrent, deadlineMatterSnapshotReader, withDeadlineMatter, type DeadlineMatterSource } from "./matter-context.js";
import { CnDeadlineRequestSchema, type CnDeadlineInput } from "./service.js";

const CandidateFileSchema = z.object({
  version: z.literal(1),
  candidates: z.array(DateCandidateSchema),
});

function candidatePath(root: string) {
  return projectLexorderPath(root, "lexorder", "date-candidates.json");
}

async function readCandidates(path: string): Promise<DateCandidate[]> {
  const saved = await readJson(path);
  if (saved === undefined) return [];
  const parsed = CandidateFileSchema.safeParse(saved);
  if (!parsed.success) {
    throw new ApiError(500, "lexorder_candidate_store_invalid", "无法读取期限候选，请核对案件的候选记录。");
  }
  return parsed.data.candidates;
}

function writeCandidates(path: string, candidates: DateCandidate[]) {
  return writeJson(path, { version: 1, candidates });
}

function findCandidate(candidates: DateCandidate[], workspaceId: string, candidateId: string): DateCandidate {
  const candidate = candidates.find(row => row.workspaceId === workspaceId && row.id === candidateId);
  if (!candidate) throw new ApiError(404, "lexorder_candidate_not_found", "本案件没有这条期限候选。");
  return candidate;
}

/** Reuse the same native identity if its database write succeeds before the JSON write. */
function nativeId(dedupeKey: string): string {
  const hex = createHash("sha256").update("lexorder-deadline\0").update(dedupeKey).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function nativeItem(store: CalendarStore, workspaceId: string, id: string): CalendarItem | undefined {
  try {
    return store.get(workspaceId, id);
  } catch (error) {
    if (error instanceof ApiError && error.code === "calendar_not_found") return undefined;
    throw error;
  }
}

function matchesSource(candidate: DateCandidate, item: CalendarItem): boolean {
  const source = item.provenance;
  if (source.kind === "calculated") return source.calculation.id === (candidate.calculationId ?? (candidate.sourceKind === "calculation" ? candidate.sourceId : undefined));
  return source.kind === "manual" && source.source === candidate.sourceId;
}

function linkedTo(candidate: DateCandidate, item: CalendarItem): boolean {
  return candidate.calendarItemId === item.id || (matchesSource(candidate, item)
    && (nativeId(candidate.dedupeKey) === item.id || item.provenance.kind === "calculated"));
}

function assertNativeDeadline(item: CalendarItem): asserts item is CalendarItem & { start: string } {
  if (item.deletedAt) {
    throw new ApiError(410, "calendar_deleted", "这条期限已从日历删除，请先在案件日历恢复。");
  }
  if (item.kind !== "deadline" || !item.start) {
    throw new ApiError(409, "lexorder_calendar_link_conflict", "这条候选关联的日历条目已更改，请在案件日历核对。");
  }
}

function describeCandidate(candidate: DateCandidate): string {
  const details = candidate.details;
  if (!details) return "";
  const lines = [
    !details.covered ? "日历未覆盖，请人工核对" : "",
    `规则版本 ${details.ruleVersion} · 法域档案 ${details.profileVersion}`,
    ...details.basis.map(basis => `${basis.law}${basis.article} ${basis.url}`),
    ...details.steps.map(step => [step.label, step.date, step.note].filter(Boolean).join(" ")),
  ];
  return lines.filter(Boolean).join("\n").slice(0, 20_000);
}

export async function createDateCandidate(root: string, raw: DateCandidateInput): Promise<DateCandidate> {
  const input = DateCandidateInputSchema.parse(raw);
  const path = await candidatePath(root);
  // Two court-designated periods of different length from one day are different deadlines.
  const dedupeKey = JSON.stringify([input.workspaceId, input.ruleId, input.triggerDate, ...(input.amount ? [input.amount] : [])]);
  return withFileWriteLock(path, async () => {
    const candidates = await readCandidates(path);
    const existing = candidates.find(candidate =>
      candidate.dedupeKey === dedupeKey && candidate.sourceKind === input.sourceKind && candidate.sourceId === input.sourceId,
    );
    if (existing) return existing;

    const now = new Date().toISOString();
    // Calculating the same rule from the same trigger date again replaces the pending result;
    // every run has a new receipt, so matching on the receipt piled up identical candidates.
    const pending = input.sourceKind === "calculation" ? candidates.find(candidate =>
      candidate.dedupeKey === dedupeKey && candidate.sourceKind === "calculation" && !candidate.calendarItemId) : undefined;
    if (pending) {
      Object.assign(pending, input, { updatedAt: now, history: [], reviewRequired: undefined, reviewReason: undefined });
      await writeCandidates(path, candidates);
      return pending;
    }
    const candidate: DateCandidate = {
      ...input, kind: "candidate", id: randomUUID(), dedupeKey, timeZone: CN_DEADLINE_TIME_ZONE,
      calendarItemId: null, createdAt: now, updatedAt: now, history: [],
    };
    await writeCandidates(path, [...candidates, candidate]);
    return candidate;
  });
}

/** Removes a pending candidate. The calculation receipt and any calendar item stay. */
/** `fromSms` is set only when a court SMS leaves its matter and takes its own unregistered drafts with it. */
export async function deleteDateCandidate(root: string, workspaceId: string, candidateId: string, store: CalendarStore, fromSms = false): Promise<void> {
  const path = await candidatePath(root);
  return withFileWriteLock(path, async () => {
    const candidates = await readCandidates(path);
    const candidate = findCandidate(candidates, workspaceId, candidateId);
    if (candidate.sourceKind === "sms" && !fromSms) throw new ApiError(409, "lexorder_candidate_sms", "这条候选来自法院短信，请在本案短信记录中核对。");
    const registered = nativeItem(store, workspaceId, candidate.calendarItemId ?? nativeId(candidate.dedupeKey));
    if (candidate.calendarItemId || registered && linkedTo(candidate, registered)) {
      throw new ApiError(409, "lexorder_deadline_already_registered", "这条期限已经登记，请在本案日历中处理。");
    }
    await writeCandidates(path, candidates.filter(row => row !== candidate));
  });
}

export async function listCaseDates(root: string, workspaceId: string, store: CalendarStore): Promise<CaseDates> {
  const path = await candidatePath(root);
  return withFileWriteLock(path, async () => {
    const candidates = (await readCandidates(path)).filter(candidate => candidate.workspaceId === workspaceId);
    const items = new Map(store.list(workspaceId, true).map(item => [item.id, item]));
    const byItem = new Map<string, DateCandidate[]>();
    const pending: DateCandidate[] = [];
    for (const candidate of candidates) {
      const receiptId = candidate.calculationId ?? (candidate.sourceKind === "calculation" ? candidate.sourceId : undefined);
      const item = items.get(candidate.calendarItemId ?? nativeId(candidate.dedupeKey)) ?? (receiptId ? receiptCalendarItem(store, workspaceId, receiptId) : undefined);
      if (item && linkedTo(candidate, item)) {
        const linked = { ...candidate, calendarItemId: item.id };
        byItem.set(item.id, [...(byItem.get(item.id) ?? []), linked]);
      } else {
        pending.push({ ...candidate, calendarItemId: null });
      }
    }

    const registered: RegisteredDeadline[] = [];
    for (const item of items.values()) {
      if (item.kind !== "deadline" || !item.start || item.deletedAt) continue;
      const links = byItem.get(item.id) ?? [];
      links.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const candidate = links.find(row => row.due === item.start && matchesSource(row, item))
        ?? links.find(row => row.due === item.start)
        ?? links[0] ?? null;
      const receipt = item.provenance.kind === "calculated" ? item.provenance.calculation : null;
      registered.push({
        kind: "registered-deadline", calendarItemId: item.id, title: item.title, date: item.start,
        timeZone: item.timeZone, revision: item.revision, createdAt: item.createdAt,
        calculatedAt: receipt?.createdAt ?? (candidate?.sourceKind === "calculation" ? candidate.calculatedAt ?? candidate.createdAt : null),
        calculation: receipt ? { sourceId: receipt.id, version: receipt.version, trace: receipt.trace, sources: receipt.sources } : null,
        candidate,
      });
    }
    const reviewed = await reviewCandidateStates(root, workspaceId, pending, store);
    return {
      candidates: reviewed.sort((a, b) => a.due.localeCompare(b.due) || b.createdAt.localeCompare(a.createdAt)),
      registered: registered.sort((a, b) => a.date.localeCompare(b.date) || a.calendarItemId.localeCompare(b.calendarItemId)),
    };
  });
}

export async function reviewCandidateStates(root: string, workspaceId: string, candidates: DateCandidate[], store: CalendarStore): Promise<DateCandidate[]> {
  if (!candidates.length) return [];
  const workspace = { path: root, id: workspaceId };
  return withDeadlineMatter(workspace, async () => {
    const readSnapshot = deadlineMatterSnapshotReader(workspace), checkReceipt = matterDeadlineReceiptReviewer(workspace, readSnapshot);
    return Promise.all(candidates.map(async candidate => {
      try {
        const calculationId = candidate.calculationId ?? (candidate.sourceKind === "calculation" ? candidate.sourceId : undefined);
        if (calculationId) await checkReceipt(store.calculation(workspaceId, calculationId));
        else await assertDeadlineSnapshotCurrent(workspace, candidate.matterSnapshot, readSnapshot);
        return { ...candidate, reviewRequired: false, reviewReason: null };
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        return { ...candidate, reviewRequired: true, reviewReason: error.message };
      }
    }));
  });
}

export async function registerDateCandidate(
  root: string, workspaceId: string, candidateId: string, store: CalendarStore,
): Promise<RegisterDeadlineResult> {
  const path = await candidatePath(root);
  return withFileWriteLock(path, () => withDeadlineMatter({ path: root, id: workspaceId }, async () => {
    const candidates = await readCandidates(path);
    const candidate = findCandidate(candidates, workspaceId, candidateId);
    const receiptId = candidate.calculationId ?? (candidate.sourceKind === "calculation" ? candidate.sourceId : undefined);
    const id = candidate.calendarItemId ?? nativeId(candidate.dedupeKey);
    const existing = nativeItem(store, workspaceId, id) ?? (receiptId ? receiptCalendarItem(store, workspaceId, receiptId) : undefined);
    if (existing && !linkedTo(candidate, existing)) throw new ApiError(409, "lexorder_calendar_link_conflict", "同一日期已有另一来源的期限，请先核对原条目，不能将当前候选冒充其来源。");
    if (!existing) {
      if (receiptId) await assertMatterDeadlineReceiptCurrent({ path: root, id: workspaceId }, store.calculation(workspaceId, receiptId));
      else await assertDeadlineSnapshotCurrent({ path: root, id: workspaceId }, candidate.matterSnapshot);
    }
    const calculationId = !candidate.history.length ? receiptId : undefined;
    const item = existing ?? store.create(workspaceId, {
      kind: "deadline", title: candidate.title, start: candidate.due, timeZone: candidate.timeZone,
      description: describeCandidate(candidate), source: candidate.sourceId, reason: candidate.history.at(-1)?.reason,
      reminders: candidate.details?.remindDays.map(days => days * 1440),
    }, calculationId, undefined, id);
    assertNativeDeadline(item);

    if (candidate.calendarItemId !== item.id) {
      candidate.calendarItemId = item.id;
      candidate.updatedAt = new Date().toISOString();
      await writeCandidates(path, candidates);
    }
    return { candidate, calendarItemId: item.id, registeredDate: item.start, timeZone: item.timeZone, reused: existing !== undefined };
  }));
}

/** Review is explicit and retains the old receipt; reading an old candidate never upgrades it. */
export async function recalculateDateCandidate(
  root: string, workspaceId: string, candidateId: string, store: CalendarStore, override?: Omit<CnDeadlineInput, "workspaceId">,
  sourceOverride?: DeadlineMatterSource,
) {
  const path = await candidatePath(root);
  return withFileWriteLock(path, async () => {
    const candidates = await readCandidates(path);
    const candidate = findCandidate(candidates, workspaceId, candidateId);
    const registered = nativeItem(store, workspaceId, candidate.calendarItemId ?? nativeId(candidate.dedupeKey));
    if (registered && linkedTo(candidate, registered)) throw new ApiError(409, "lexorder_deadline_already_registered", "这条期限已经登记，请在本案日历保留原条目并通过重新计算回执改期。");
    const receiptId = candidate.calculationId ?? (candidate.sourceKind === "calculation" ? candidate.sourceId : undefined);
    let previous: DeadlineCalculation | undefined;
    try { previous = receiptId ? store.calculation(workspaceId, receiptId) : undefined; }
    catch (error) { if (!(error instanceof ApiError) || error.code !== "calculation_not_found") throw error; }
    const originalFacts = CnDeadlineRequestSchema.parse({
      ruleId: typeof previous?.input.requestedRuleId === "string" ? previous.input.requestedRuleId : candidate.ruleId,
      triggerDate: candidate.triggerDate, options: previous?.input.options,
    });
    const facts = CnDeadlineRequestSchema.parse({ ...originalFacts, ...override });
    if (candidate.sourceKind === "sms" && !candidate.matterSnapshot?.serviceRecord && !sourceOverride?.serviceRecordId) {
      throw new ApiError(409, "lexorder_deadline_sms_review_required", "旧短信候选尚未绑定送达事实，请从原短信的“核对并重新计算”继续。");
    }
    const result = await calculateMatterCnDeadline({ path: root, id: workspaceId }, facts, store, {
      serviceRecordId: sourceOverride?.serviceRecordId ?? candidate.matterSnapshot?.serviceRecord?.id, sms: candidate.sourceKind === "sms",
    });
    if (result.status !== "calculated") return result;
    candidate.reviewHistory = [...candidate.reviewHistory ?? [], { reviewedAt: new Date().toISOString(), due: candidate.due,
      calculationId: receiptId, matterSnapshot: candidate.matterSnapshot }];
    candidate.ruleId = result.rule.id; candidate.triggerDate = result.triggerDate; candidate.due = result.due;
    candidate.title = result.rule.name; candidate.calculationId = result.receipt.id;
    if (candidate.sourceKind === "calculation") candidate.sourceId = result.receipt.id;
    candidate.matterSnapshot = result.receipt.matterSnapshot; candidate.details = result.details;
    candidate.calculatedAt = result.receipt.createdAt; candidate.updatedAt = new Date().toISOString();
    candidate.reviewRequired = false; candidate.reviewReason = null;
    // Recalculation replaces a pending manual override with a new tested receipt.
    candidate.history = [];
    await writeCandidates(path, candidates);
    return { ...result, candidate };
  });
}

export async function rescheduleDateCandidate(
  root: string, workspaceId: string, candidateId: string, raw: RescheduleDateCandidateInput, store: CalendarStore,
): Promise<RescheduleDateCandidateResult> {
  const { due, reason = "律师改期" } = RescheduleDateCandidateInputSchema.parse(raw);
  const path = await candidatePath(root);
  return withFileWriteLock(path, async () => {
    const candidates = await readCandidates(path);
    const candidate = findCandidate(candidates, workspaceId, candidateId);
    const existing = nativeItem(store, workspaceId, candidate.calendarItemId ?? nativeId(candidate.dedupeKey));
    const item = existing && linkedTo(candidate, existing) ? existing : undefined;
    if (item) assertNativeDeadline(item);
    const shouldPatch = item && (item.start !== due || item.timeZone !== candidate.timeZone);
    // If SQLite saved before the candidate write, retry only the candidate update.
    if (shouldPatch) {
      store.patch(workspaceId, item.id, {
        revision: item.revision, start: due, end: null, timeZone: candidate.timeZone, source: candidate.sourceId, reason,
      });
    }
    if (due !== candidate.due || shouldPatch || (item && candidate.calendarItemId !== item.id)) {
      const changedAt = new Date().toISOString();
      if (due !== candidate.due || shouldPatch) {
        candidate.history.push({ previousDue: candidate.due, due, reason, changedAt });
      }
      candidate.due = due;
      candidate.updatedAt = changedAt;
      if (item) candidate.calendarItemId = item.id;
      await writeCandidates(path, candidates);
    }
    return { candidate, calendarItemId: candidate.calendarItemId };
  });
}
