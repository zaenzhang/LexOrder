import { MAINLAND_JURISDICTION } from "../mainland.js";
import type { CalendarItem, DeadlineCalculation } from "@legalwork/types/calendar";
import { DEADLINE_RULE_VERSION, DEADLINE_SKILLS, DeadlineInputSchema } from "../../calendar/deadline-rules.js";
import { calculateWithSkill, reviewedDeadlineCodeHash } from "../../calendar/skills.js";
import type { CalendarStore } from "../../calendar/store.js";
import { ApiError } from "../../errors.js";
import { jurisdictionProvider } from "../jurisdiction-provider.js";
import { assertDeadlineMatterApplies, assertDeadlineProcedure, assertCnDeadlineProcedure, assertDeadlineSnapshotCurrent, assertSmsDeadlineFacts,
  readDeadlineMatterSnapshot, deadlineMatterSnapshotReader, withDeadlineMatter, type DeadlineMatter, type DeadlineMatterSource } from "./matter-context.js";
import { normalizeJurisdictionCode } from "../multi-jurisdiction-schema.js";
import { calculateCnDeadline, CnDeadlineRequestSchema, listCnDeadlineRules, type CnDeadlineInput } from "./service.js";

async function selectedDeadlineSkill(forum: string) {
  const scope = await jurisdictionProvider.forSelection([forum]);
  return scope.profiles[0]?.deadlineSkill;
}

async function requireSelectedDeadlineSkill(forum: string, skill: string) {
  if (await selectedDeadlineSkill(forum) !== skill)
    throw new ApiError(422, "lexorder_deadline_skill_unavailable", "本案程序法域档案未启用所选期限规则，请核对可用规则。");
}

/**
 * What the matter's forum offers for a deadline: its own rule table, the skill the assistant calculates with, or neither.
 * Another jurisdiction's rules are never listed for the matter.
 */
export async function listMatterDeadlineRules(workspace: DeadlineMatter) {
  const scope = await jurisdictionProvider.forWorkspace(workspace, "procedure");
  const forum = scope.context.forum ?? null;
  const table = jurisdictionProvider.resources(scope, "deadlineRules").length ? await listCnDeadlineRules() : null;
  const own = table !== null && forum !== null && normalizeJurisdictionCode(forum) === table.jurisdiction;
  return { forum, skill: scope.profiles[0]?.deadlineSkill ?? null, ...(own ? table : { rules: [] }) };
}

export async function calculateMatterCnDeadline(
  workspace: DeadlineMatter, raw: Omit<CnDeadlineInput, "workspaceId">, store: CalendarStore, source: DeadlineMatterSource = {},
) {
  const input = CnDeadlineRequestSchema.parse(raw);
  return withDeadlineMatter(workspace, async () => {
    const snapshot = await readDeadlineMatterSnapshot(workspace, source);
    assertDeadlineMatterApplies(snapshot, MAINLAND_JURISDICTION);
    await requireSelectedDeadlineSkill(snapshot.forum, "cn-civil-deadlines");
    assertSmsDeadlineFacts(snapshot, input.ruleId);
    const record = snapshot.serviceRecord;
    const confirmed = record ? { ...input,
      triggerDate: record.serviceDate ?? (["postal", "direct"].includes(record.method) ? record.signedDate ?? undefined : undefined),
      options: { ...input.options, serviceMethod: record.method === "electronic" ? "electronic" : record.method === "postal" ? "mail" : record.method === "direct" ? "personal" : "public-notice",
        ...(record.method === "electronic" ? { electronicServiceConfirmed: true } : {}) },
    } : input;
    return calculateCnDeadline({ ...CnDeadlineRequestSchema.parse(confirmed), workspaceId: workspace.id }, store, snapshot);
  });
}

/** Both the native Agent endpoint and the desktop endpoint consume the same matter checks. */
export async function calculateMatterSkillDeadline(workspace: DeadlineMatter, skillName: string, raw: unknown, store: CalendarStore, showSkill?: (name: string) => Promise<void>): Promise<DeadlineCalculation> {
  if (skillName === "cn-civil-deadlines") {
    const result = await calculateMatterCnDeadline(workspace, CnDeadlineRequestSchema.parse(raw), store);
    if (result.status !== "calculated") throw new ApiError(422, "lexorder_deadline_" + result.status, result.message, { missingFacts: result.missingFacts });
    return result.receipt;
  }
  const input = DeadlineInputSchema.parse(raw);
  const skill = DEADLINE_SKILLS.find(item => item.name === skillName && item.rules.includes(input.rule));
  if (!skill) throw new ApiError(422, "unsupported_rule", "所选工作流未提供该期限规则的执行实现。");
  return withDeadlineMatter(workspace, async () => {
    const snapshot = await readDeadlineMatterSnapshot(workspace);
    assertDeadlineMatterApplies(snapshot, skill.jurisdiction);
    assertDeadlineProcedure(snapshot);
    await requireSelectedDeadlineSkill(snapshot.forum, skill.name);
    const result = await calculateWithSkill(workspace, skillName, input).catch(async (error: unknown) => {
      if (!(error instanceof ApiError) || error.code !== "deadline_skill_missing") throw error;
      // The usual practice region hides other regions' rules; the matter's forum has already been checked, so show them and calculate.
      await showSkill?.(skillName);
      return calculateWithSkill(workspace, skillName, input).catch((again: unknown) => {
        if (again instanceof ApiError && again.code === "deadline_skill_missing")
          throw new ApiError(422, again.code, "本案法院地的期限规则当前未显示。请在设置的“常用办案地区”中显示该地区的内容后再计算。");
        throw again;
      });
    });
    return store.recordCalculation(workspace.id, { ...result, matterSnapshot: snapshot }, result.codeHash);
  });
}

/** Call while holding withDeadlineMatter until the actual calendar mutation has finished. */
export function matterDeadlineReceiptReviewer(workspace: DeadlineMatter, readSnapshot = deadlineMatterSnapshotReader(workspace)) {
  let cnResources: ReturnType<typeof listCnDeadlineRules> | undefined;
  let declaredSkill: ReturnType<typeof selectedDeadlineSkill> | undefined;
  return async (receipt: DeadlineCalculation): Promise<void> => {
    await assertDeadlineSnapshotCurrent(workspace, receipt.matterSnapshot, readSnapshot);
    if (receipt.matterSnapshot && await (declaredSkill ??= selectedDeadlineSkill(receipt.matterSnapshot.forum)) !== receipt.skill)
      throw new ApiError(409, "lexorder_deadline_review_required", "本案程序法域档案的期限规则已变化，请核对后重新计算。");
    if (receipt.skill === "cn-civil-deadlines") {
      const resources = await (cnResources ??= listCnDeadlineRules());
      if (receipt.input.ruleVersion !== resources.version || receipt.input.profileVersion !== resources.profileVersion) {
        throw new ApiError(409, "lexorder_deadline_review_required", "期限规则或法域档案已更新，请按当前资料重新计算后登记。");
      }
      const ruleId = receipt.input.ruleId;
      const rule = resources.rules.find(item => item.id === ruleId);
      if (!rule) throw new ApiError(409, "lexorder_deadline_review_required", "原期限规则已不可用，请核对后选择现有规则重新计算。");
      if (receipt.matterSnapshot) {
        assertDeadlineMatterApplies(receipt.matterSnapshot, MAINLAND_JURISDICTION);
        assertCnDeadlineProcedure(receipt.matterSnapshot, rule.id, rule.parameters?.institutionalCalendar !== undefined);
      }
      return;
    }
    const skill = DEADLINE_SKILLS.find(item => item.name === receipt.skill && item.rules.includes(receipt.rule));
    if (!skill) throw new ApiError(409, "lexorder_deadline_review_required", "原期限执行规则已不可用，请核对后选择现有规则重新计算。");
    if (!receipt.version.startsWith(DEADLINE_RULE_VERSION + " [") || !reviewedDeadlineCodeHash(receipt.codeHash)) {
      throw new ApiError(409, "lexorder_deadline_review_required", "期限执行版本已变化，请重新加载现有规则计算后登记。");
    }
    if (receipt.matterSnapshot) { assertDeadlineMatterApplies(receipt.matterSnapshot, skill.jurisdiction); assertDeadlineProcedure(receipt.matterSnapshot); }
  };
}

export function assertMatterDeadlineReceiptCurrent(workspace: DeadlineMatter, receipt: DeadlineCalculation): Promise<void> {
  return matterDeadlineReceiptReviewer(workspace)(receipt);
}

/** Community calculations keep their existing contracts; the built-in legal deadline paths require a case snapshot. */
export function isMatterDeadlineReceipt(receipt: DeadlineCalculation): boolean {
  return receipt.skill === "cn-civil-deadlines" || DEADLINE_SKILLS.some(item => item.name === receipt.skill);
}

/** A retry through another client still refers to the same saved receipt and native item. */
export function receiptCalendarItem(store: CalendarStore, workspaceId: string, receiptId: string): CalendarItem | undefined {
  const items = store.list(workspaceId, true).filter(item => item.provenance.kind === "calculated" && item.provenance.calculation.id === receiptId);
  if (items.length > 1) throw new ApiError(409, "lexorder_deadline_receipt_ambiguous", "该回执已关联多条日历记录，请在本案日历核对后继续，不能再新增重复条目。");
  return items[0];
}
