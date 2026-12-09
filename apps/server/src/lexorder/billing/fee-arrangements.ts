import { ApiError } from "../../errors.js";
import { roundFen } from "../calc/cn-amount.js";
import { calculateContingency, validateFeeTiers } from "./contingency.js";
import { decimal, minor, sumMoney } from "./money.js";
import {
  FeeAssessmentInputSchema, SaveFeeArrangementSchema,
  type BillingState, type FeeAssessmentInput, type FeeQuote, type FeeSlice,
} from "./schema.js";
import { changeBillingState, duplicateBillingId, readBillingState, sameBillingRequest } from "./store.js";

export async function saveFeeArrangement(root: string, input: unknown): Promise<BillingState> {
  const request = SaveFeeArrangementSchema.parse(input);
  if (request.arrangement.contingency) validateFeeTiers(request.arrangement.contingency.tiers);
  return changeBillingState(root, request.expectedRevision, state => {
    const previous = state.arrangements.find(item => item.id === request.arrangement.id);
    if (previous) {
      const { revision: _revision, createdAt: _createdAt, updatedAt: _updatedAt, ...terms } = previous;
      if (JSON.stringify(terms) === JSON.stringify(request.arrangement)) return false;
    }
    if (state.terminations.some(item => item.arrangementId === request.arrangement.id))
      throw new ApiError(400, "fee_arrangement_terminated", "这份收费约定已记录终止，请保留历史并新建另一份约定。");
    if (previous && previous.currency !== request.arrangement.currency && state.receivables.some(item => item.arrangementId === previous.id))
      throw new ApiError(400, "fee_currency", "此约定已有应收记录，变更币种请新建收费约定。");
    const at = new Date().toISOString();
    const saved = { ...request.arrangement, revision: (previous?.revision ?? 0) + 1, createdAt: previous?.createdAt ?? at, updatedAt: at };
    if (previous) state.arrangementHistory.push(previous);
    state.arrangements = previous ? state.arrangements.map(item => item.id === saved.id ? saved : item) : [...state.arrangements, saved];
    return true;
  });
}

export function quoteFeeArrangement(state: BillingState, request: FeeAssessmentInput, provinceCode: string): FeeQuote {
  const agreement = state.arrangements.find(item => item.id === request.arrangementId);
  if (!agreement) throw new ApiError(404, "fee_arrangement_missing", "找不到收费约定，请刷新后选择。");
  if (state.terminations.some(item => item.arrangementId === agreement.id))
    throw new ApiError(400, "fee_arrangement_terminated", "这份约定已记录终止，不能再新增累计应收；已有应收、冲减和票款仍保留。");
  const lines: FeeSlice[] = [];
  const notes: string[] = [];
  let total = 0n;
  if (agreement.hourly) {
    const amount = roundFen(minor(agreement.hourly.rate) * BigInt(request.totalMinutes), 60n);
    total += amount;
    lines.push({ label: "累计计时服务费", base: String(request.totalMinutes), rateBps: null, amount: decimal(amount),
      formula: `${request.totalMinutes} 分钟 ÷ 60 × ${agreement.hourly.rate} 元/小时 = ${decimal(amount)}` });
  } else if (request.totalMinutes !== 0) throw new ApiError(400, "fee_usage", "本约定没有计时条款，请将累计分钟填为零。");
  const completed = new Set(request.completedStageIds);
  if (completed.size !== request.completedStageIds.length) throw new ApiError(400, "fee_stage", "完成的收费阶段不能重复。");
  if (agreement.fixed) {
    for (const id of completed) if (!agreement.fixed.stages.some(stage => stage.id === id))
      throw new ApiError(400, "fee_stage", "选择的收费阶段不属于当前约定。");
    for (const stage of agreement.fixed.stages.filter(item => completed.has(item.id))) {
      total += minor(stage.amount);
      lines.push({ label: stage.title, base: stage.amount, rateBps: null, amount: stage.amount, formula: `${stage.title}：${stage.amount}` });
    }
  } else if (completed.size) throw new ApiError(400, "fee_stage", "本约定没有按件收费条款。");
  const contingency = agreement.contingency ? calculateContingency({
    terms: agreement.contingency, currency: agreement.currency, resultAmount: request.resultAmount,
    triggerMet: request.triggerMet, referenceRealizedAmount: request.referenceRealizedAmount,
    // Include the other components in a mixed arrangement when comparing all service fees.
    otherServiceFees: decimal(minor(request.otherServiceFees) + total), provinceCode,
  }) : null;
  if (contingency) {
    total += minor(contingency.total);
    lines.push({ label: "风险代理基础费用", base: contingency.baseFee, rateBps: null, amount: contingency.baseFee,
      formula: `约定基础费用：${contingency.baseFee}` }, ...contingency.slices);
    notes.push(...contingency.notes, `参考依据：${contingency.guidance.national.law}${contingency.guidance.national.article} ${contingency.guidance.national.url}`);
    if (!request.triggerMet) notes.push(`触发条件尚未满足：${agreement.contingency?.triggerCondition}`);
  }
  const previous = sumMoney(state.receivables.filter(item => item.arrangementId === agreement.id && !item.voidedAt).map(item => item.amount));
  const incremental = total - previous;
  if (incremental < 0n) notes.push("本次累计计算小于已登记应收；请先核对累计用量，必要时更正尚未收付或开票的原应收。");
  notes.push("只将累计应收超过已登记金额的差额新增为应收；同一累计结果不会重复入账。");
  return { currency: agreement.currency, lines, total: decimal(total), previouslyAssessed: decimal(previous), incrementalAmount: decimal(incremental), contingency, notes };
}

export async function previewFeeArrangement(root: string, input: unknown, provinceCode: string): Promise<FeeQuote> {
  const request = FeeAssessmentInputSchema.parse(input);
  return quoteFeeArrangement(await readBillingState(root), request, provinceCode);
}

export async function assessFeeArrangement(root: string, input: unknown, provinceCode: string): Promise<BillingState> {
  const request = FeeAssessmentInputSchema.parse(input);
  return changeBillingState(root, request.expectedRevision, state => {
    const previous = state.receivables.find(item => item.id === request.id);
    if (previous) { if (sameBillingRequest(previous.request, request)) return false; duplicateBillingId(); }
    const agreement = state.arrangements.find(item => item.id === request.arrangementId);
    if (!agreement) throw new ApiError(404, "fee_arrangement_missing", "找不到收费约定。");
    const earlier = state.receivables.filter(item => item.arrangementId === agreement.id && !item.voidedAt);
    if (earlier.some(item => item.issuedOn > request.issuedOn))
      throw new ApiError(400, "fee_date_order", "累计应收登记日期不能早于本约定已经登记的应收日期。");
    const quote = quoteFeeArrangement(state, request, provinceCode);
    if (quote.incrementalAmount.startsWith("-") || minor(quote.incrementalAmount) === 0n)
      throw new ApiError(400, "fee_no_increment", "累计金额没有新增应收，请检查用量；如需更正，请处理原应收记录。");
    state.receivables.push({
      id: request.id, arrangementId: agreement.id, arrangementRevision: agreement.revision, arrangementSnapshot: agreement,
      description: request.description, currency: agreement.currency, amount: quote.incrementalAmount,
      issuedOn: request.issuedOn, dueOn: request.dueOn, createdAt: new Date().toISOString(), request,
      calculation: { total: quote.total, previouslyAssessed: quote.previouslyAssessed, lines: quote.lines, notes: quote.notes },
      voidedAt: null, voidReason: "",
    });
    return true;
  });
}

/** Correct an unused receivable without deleting its original calculation or audit context. */
export async function voidBillingReceivable(root: string, input: { expectedRevision: number; id: string; reason: string }): Promise<BillingState> {
  if (!input.reason.trim()) throw new ApiError(400, "fee_void_reason", "请填写更正原因。");
  return changeBillingState(root, input.expectedRevision, state => {
    const target = state.receivables.find(item => item.id === input.id);
    if (!target) throw new ApiError(404, "fee_receivable_missing", "找不到应收记录。");
    if (target.voidedAt) return false;
    if (state.credits.some(item => item.receivableId === target.id && item.voidedOn === null))
      throw new ApiError(400, "fee_receivable_credited", "这笔应收已有有效冲减，请保留原债务与冲减记录；误录冲减可先撤销。");
    if (state.payments.some(item => item.receivables.some(link => link.targetId === target.id)) ||
      state.fapiao.some(item => item.status !== "void" && item.request.receivables.some(link => link.targetId === target.id)))
      throw new ApiError(400, "fee_receivable_used", "该应收已经关联收款或开票，请先核对并解除相关分配，保留原始票款记录。");
    if (state.receivables.slice(state.receivables.indexOf(target) + 1).some(item => item.arrangementId === target.arrangementId && !item.voidedAt))
      throw new ApiError(400, "fee_receivable_order", "本约定已有后续累计应收，请从最后一笔开始更正。");
    target.voidedAt = new Date().toISOString(); target.voidReason = input.reason.trim();
    return true;
  });
}
