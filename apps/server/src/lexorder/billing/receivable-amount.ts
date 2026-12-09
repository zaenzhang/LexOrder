import { ApiError } from "../../errors.js";
import type { BillingReceivable, BillingReceivableCredit, BillingState } from "./schema.js";
import { minor } from "./money.js";

export function receivableCreditTotals(credits: readonly BillingReceivableCredit[]): Map<string, bigint> {
  const totals = new Map<string, bigint>();
  for (const credit of credits) if (credit.voidedOn === null)
    totals.set(credit.receivableId, (totals.get(credit.receivableId) ?? 0n) + minor(credit.amount));
  return totals;
}

export function netReceivableAmount(state: BillingState, id: string, totals = receivableCreditTotals(state.credits)): bigint {
  const item = state.receivables.find(row => row.id === id);
  if (!item) throw new ApiError(400, "billing_allocation_target", "应收项目不属于当前案件或已不存在。");
  return netReceivableValue(item, totals);
}

export function netReceivableValue(item: BillingReceivable, totals: ReadonlyMap<string, bigint>): bigint {
  if (item.voidedAt) return 0n;
  const net = minor(item.amount) - (totals.get(item.id) ?? 0n);
  if (net < 0n) throw new ApiError(409, "billing_credit_inconsistent", "应收冲减超过原金额，请核对冲减记录。");
  return net;
}
