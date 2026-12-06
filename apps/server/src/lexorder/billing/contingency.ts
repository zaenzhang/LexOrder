import { ApiError } from "../../errors.js";
import { billingGuidance } from "./guidance.js";
import { decimal, minor, percentageMoney, rateLabel } from "./money.js";
import { ContingencyCalculationInputSchema, type ContingencyCalculation, type FeeSlice, type FeeTier } from "./schema.js";

export function validateFeeTiers(tiers: readonly FeeTier[]): void {
  let lower = 0n;
  for (const [index, tier] of tiers.entries()) {
    if (tier.upTo === null) {
      if (index !== tiers.length - 1) throw new ApiError(400, "fee_tiers", "无限上界只能放在最后一个收费分段。");
      continue;
    }
    const upper = minor(tier.upTo);
    if (upper <= lower) throw new ApiError(400, "fee_tiers", "收费分段上界须按金额递增。");
    lower = upper;
  }
  if (!tiers.length || tiers.at(-1)?.upTo !== null)
    throw new ApiError(400, "fee_tiers", "最后一个收费分段须覆盖以上全部金额（上界留空）。");
}

/** Each band is rounded to a minor unit, then added; thresholds are never counted twice. */
export function calculateFeeTiers(amount: bigint, tiers: readonly FeeTier[]): { amount: bigint; slices: FeeSlice[] } {
  validateFeeTiers(tiers);
  let lower = 0n;
  let total = 0n;
  const slices: FeeSlice[] = [];
  for (const tier of tiers) {
    const upper = tier.upTo === null ? amount : minor(tier.upTo);
    const end = amount < upper ? amount : upper;
    if (end > lower) {
      const base = end - lower;
      const fee = percentageMoney(base, tier.rateBps);
      total += fee;
      slices.push({ label: tier.upTo === null ? `${decimal(lower)} 元以上部分` : `${decimal(lower)} 元以上至 ${tier.upTo} 元部分`,
        base: decimal(base), rateBps: tier.rateBps, amount: decimal(fee), formula: `${decimal(base)} × ${rateLabel(tier.rateBps)} = ${decimal(fee)}` });
    }
    if (tier.upTo === null || amount <= upper) break;
    lower = upper;
  }
  return { amount: total, slices };
}

export function calculateContingency(input: unknown): ContingencyCalculation {
  const request = ContingencyCalculationInputSchema.parse(input);
  const guidance = billingGuidance(request.provinceCode);
  const base = minor(request.terms.baseFee);
  const variable = calculateFeeTiers(request.triggerMet ? minor(request.resultAmount) : 0n, request.terms.tiers);
  const total = base + variable.amount;
  const compared = total + minor(request.otherServiceFees);
  const reference = request.currency === "CNY" && request.referenceRealizedAmount !== null
    ? calculateFeeTiers(minor(request.referenceRealizedAmount), guidance.national.tiers) : null;
  const notes = [
    "按合同累计基数计算，基础费只计一次。未满足约定触发条件时，浮动费用为零。",
    "全国参考基数为最终实现的债权或者减免的债务金额，判决额不自动视为已实现额。",
    "参考比较包含本约定基础费、浮动服务费和另填的其他环节服务费；代付款、差旅费另列。",
    "此处仅展示约定与参考计算，不判断合同效力，也不自动限制或改写约定收费。",
  ];
  if (request.currency !== "CNY") notes.push("全国参考数值以人民币计，本次外币金额未作汇率换算，不能直接比较。");
  else if (request.referenceRealizedAmount === null) notes.push("尚未填写最终实现金额，参考限额未计算。");
  if (reference && compared > reference.amount) notes.push("累计服务费高于当前填写基数对应的全国参考限额，请结合合同、实现事实和当地指引核对。");
  return {
    status: "draft", currency: request.currency, basis: request.terms.basis, triggerMet: request.triggerMet,
    resultAmount: request.resultAmount, baseFee: decimal(base), variableFee: decimal(variable.amount), total: decimal(total), slices: variable.slices,
    reference: { realizedAmount: request.referenceRealizedAmount, limit: reference ? decimal(reference.amount) : null,
      comparedServiceFees: decimal(compared), exceeds: reference ? compared > reference.amount : null, slices: reference?.slices ?? [] },
    guidance, notes,
  };
}
