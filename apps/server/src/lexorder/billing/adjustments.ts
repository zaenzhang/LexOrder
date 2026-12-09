import { ApiError } from "../../errors.js";
import { effectiveFapiaoAmount } from "./fapiao.js";
import { positiveMoney, minor, sumMoney } from "./money.js";
import { netReceivableAmount } from "./receivable-amount.js";
import { CreditReceivableSchema, TerminateFeeArrangementSchema, VoidReceivableCreditSchema, type BillingState } from "./schema.js";
import { changeBillingState, duplicateBillingId, sameBillingRequest } from "./store.js";

export async function terminateFeeArrangement(root: string, input: unknown): Promise<BillingState> {
  const request = TerminateFeeArrangementSchema.parse(input);
  return changeBillingState(root, request.expectedRevision, state => {
    const previous = state.terminations.find(item => item.id === request.id);
    if (previous) {
      const { arrangementRevision: _revision, createdAt: _createdAt, ...saved } = previous;
      if (sameBillingRequest({ ...saved, expectedRevision: 0 }, request)) return false;
      duplicateBillingId();
    }
    const arrangement = state.arrangements.find(item => item.id === request.arrangementId);
    if (!arrangement) throw new ApiError(404, "fee_arrangement_missing", "找不到收费约定。");
    if (state.terminations.some(item => item.arrangementId === arrangement.id))
      throw new ApiError(409, "fee_arrangement_terminated", "这份约定已有终止记录，已有账务和历史仍保留。");
    if (arrangement.signedOn && request.occurredOn < arrangement.signedOn)
      throw new ApiError(400, "fee_termination_date", "终止日期不能早于记录的签署日期。");
    const { expectedRevision: _expected, ...fields } = request;
    state.terminations.push({ ...fields, arrangementRevision: arrangement.revision, createdAt: new Date().toISOString() });
    return true;
  });
}

/** A fee reduction changes the debt, independently of tax documents and actual cash. */
export async function creditBillingReceivable(root: string, input: unknown): Promise<BillingState> {
  const request = CreditReceivableSchema.parse(input);
  const amount = positiveMoney(request.amount);
  return changeBillingState(root, request.expectedRevision, state => {
    const previous = state.credits.find(item => item.id === request.id);
    if (previous) {
      const { currency: _currency, createdAt: _createdAt, voidedOn: _voidedOn, voidReason: _reason, ...saved } = previous;
      if (sameBillingRequest({ ...saved, expectedRevision: 0 }, request)) return false;
      duplicateBillingId();
    }
    const target = state.receivables.find(item => item.id === request.receivableId && !item.voidedAt);
    if (!target) throw new ApiError(404, "fee_receivable_missing", "找不到有效的本案应收记录。");
    if (request.occurredOn < target.issuedOn) throw new ApiError(400, "billing_credit_date", "冲减日期不能早于原应收登记日期。");
    const net = netReceivableAmount(state, target.id) - amount;
    if (net < 0n) throw new ApiError(400, "billing_credit_amount", "累计冲减不能超过原应收金额。");
    let allocated = 0n;
    for (const payment of state.payments) for (const link of payment.receivables) if (link.targetId === target.id)
      allocated += (payment.direction === "receipt" ? 1n : -1n) * minor(link.amount);
    if (net < allocated) throw new ApiError(400, "billing_credit_received", "冲减后金额小于净收款分配，请先记录实际退款或调整应收分配；冲减不会代替退款。");
    let invoiced = 0n;
    for (const invoice of state.fapiao) {
      const links = invoice.request.receivables.filter(link => link.targetId === target.id);
      if (!links.length || invoice.status === "void") continue;
      if (invoice.status === "pending") throw new ApiError(400, "billing_credit_invoice", "该应收仍有待开票登记，请先核对或撤销该登记。");
      const linked = sumMoney(links.map(link => link.amount));
      const effective = effectiveFapiaoAmount(invoice);
      // Partial reds have no per-receivable distribution in the saved tax record.
      // Do not guess which debt they reduced; a full red unambiguously releases it.
      invoiced += effective < linked ? effective : linked;
    }
    if (invoiced > net) throw new ApiError(400, "billing_credit_invoice", "冲减后金额小于仍关联的净开票额，请先核对实际红票；多项应收的部分红冲不推定分摊。");
    const { expectedRevision: _expected, ...fields } = request;
    state.credits.push({ ...fields, currency: target.currency, createdAt: new Date().toISOString(), voidedOn: null, voidReason: "" });
    return true;
  });
}

export async function voidBillingReceivableCredit(root: string, input: unknown): Promise<BillingState> {
  const request = VoidReceivableCreditSchema.parse(input);
  return changeBillingState(root, request.expectedRevision, state => {
    const credit = state.credits.find(item => item.id === request.id);
    if (!credit) throw new ApiError(404, "billing_credit_missing", "找不到这条冲减记录。");
    if (credit.voidedOn) {
      if (credit.voidedOn === request.occurredOn && credit.voidReason === request.reason) return false;
      throw new ApiError(409, "billing_credit_voided", "该冲减已撤销，请保留原更正记录。");
    }
    if (request.occurredOn < credit.occurredOn) throw new ApiError(400, "billing_credit_date", "撤销日期不能早于冲减日期。");
    credit.voidedOn = request.occurredOn; credit.voidReason = request.reason;
    return true;
  });
}
