import { ApiError } from "../../errors.js";
import { roundFen } from "../calc/cn-amount.js";
import { decimal, minor, positiveMoney, sumMoney } from "./money.js";
import { FapiaoActionInputSchema, FapiaoRequestInputSchema, type BillingState, type FapiaoRecord } from "./schema.js";
import { changeBillingState, duplicateBillingId, sameBillingRequest } from "./store.js";
import { netReceivableAmount } from "./receivable-amount.js";

export function effectiveFapiaoAmount(record: FapiaoRecord, asOf?: string): bigint {
  if (record.status === "pending" || !record.issuedOn || asOf && record.issuedOn > asOf) return 0n;
  if (record.status === "void" && (!asOf || record.history.some(item => item.action === "void" && item.occurredOn <= asOf))) return 0n;
  const amount = minor(record.amount) - sumMoney(record.redRecords.filter(item => !asOf || item.issuedOn <= asOf).map(item => item.amount));
  if (amount < 0n) throw new ApiError(409, "billing_fapiao_inconsistent", "红冲金额超过原票金额，请核对发票记录。");
  return amount;
}

function uniqueInvoiceNumber(state: BillingState, number: string, code: string, exceptId?: string): void {
  // Voided numbers remain reserved: they still identify a real, historical tax document.
  if (state.fapiao.some(item => (item.id !== exceptId && item.number === number && item.code === code) || item.redRecords.some(red => red.number === number && red.code === code)))
    throw new ApiError(409, "fapiao_duplicate_number", "本案已有相同发票号码，请核对后登记。");
}

function validateNumber(record: FapiaoRecord, number: string, code: string): void {
  if (record.request.kind.startsWith("digital-") && !/^\d{20}$/.test(number))
    throw new ApiError(400, "fapiao_number", "数电发票号码应按实际票面填写20位数字。");
  if (record.request.kind.startsWith("digital-") && code) throw new ApiError(400, "fapiao_code", "数电发票使用20位号码，发票代码请留空。");
  if (record.request.kind.startsWith("paper-") && !code) throw new ApiError(400, "fapiao_code", "纸质发票请同时填写票面发票代码和号码。");
}

export async function requestFapiao(root: string, input: unknown): Promise<BillingState> {
  const request = FapiaoRequestInputSchema.parse(input);
  const gross = positiveMoney(request.amount);
  const seen = new Set<string>();
  for (const link of request.receivables) {
    if (seen.has(link.targetId)) throw new ApiError(400, "fapiao_link", "一张票对同一应收只能分配一次。");
    positiveMoney(link.amount); seen.add(link.targetId);
  }
  if (sumMoney(request.receivables.map(link => link.amount)) > gross)
    throw new ApiError(400, "fapiao_link", "发票关联应收合计不能大于价税合计。");
  return changeBillingState(root, request.expectedRevision, state => {
    const old = state.fapiao.find(item => item.id === request.id);
    if (old) { if (sameBillingRequest(old.request, request)) return false; duplicateBillingId(); }
    for (const link of request.receivables) {
      const target = state.receivables.find(item => item.id === link.targetId && !item.voidedAt);
      if (!target || target.currency !== "CNY") throw new ApiError(400, "fapiao_link", "开票关联须为本案有效人民币应收。");
      if (minor(link.amount) > netReceivableAmount(state, target.id))
        throw new ApiError(400, "fapiao_link", "单张发票关联的应收金额不能大于该笔应收。");
      // These are traceability links, not cash allocations or a reservation of the receivable.
      // Reissued invoices keep the original links; issued totals use actual red-letter amounts.
    }
    const net = request.taxTreatment === "taxable" ? roundFen(gross * 10000n, 10000n + BigInt(request.taxRateBps)) : gross;
    const at = new Date().toISOString();
    state.fapiao.push({ id: request.id, request, currency: "CNY", amount: request.amount, netAmount: decimal(net), taxAmount: decimal(gross - net),
      status: "pending", number: "", code: "", issuedOn: null, issuer: "", redRecords: [], createdAt: at, updatedAt: at,
      history: [{ action: "request", at, occurredOn: request.requestedOn, note: "登记开票申请；尚未在税务系统开具发票。" }],
    });
    return true;
  });
}

export async function recordFapiaoAction(root: string, input: unknown): Promise<BillingState> {
  const request = FapiaoActionInputSchema.parse(input);
  return changeBillingState(root, request.expectedRevision, state => {
    const record = state.fapiao.find(item => item.id === request.id);
    if (!record) throw new ApiError(404, "fapiao_missing", "找不到开票记录。");
    const at = new Date().toISOString();
    if (request.action === "issue") {
      if (record.status === "issued" && record.number === request.number && record.issuedOn === request.issuedOn && record.code === request.code && record.issuer === request.issuer) return false;
      if (record.status !== "pending") throw new ApiError(409, "fapiao_state", "仅待开申请可以回填蓝字发票；原票变更请登记作废或红冲事实。");
      validateNumber(record, request.number, request.code); uniqueInvoiceNumber(state, request.number, request.code, record.id);
      record.status = "issued"; record.number = request.number; record.code = request.code; record.issuedOn = request.issuedOn; record.issuer = request.issuer;
      record.history.push({ action: "issue", at, occurredOn: request.issuedOn, note: `回填实际发票号码 ${request.number}` });
    } else if (request.action === "void") {
      if (record.status === "void") {
        const action = record.history.at(-1);
        if (action?.occurredOn === request.occurredOn && action.note === request.reason) return false;
        throw new ApiError(409, "fapiao_state", "该记录已作废，原有原因和日期保持留存。");
      }
      if (record.redRecords.length) throw new ApiError(400, "fapiao_state", "已有红冲记录的原票请继续按实际红字票登记。");
      if (record.status === "issued" && record.request.kind.startsWith("digital-"))
        throw new ApiError(400, "fapiao_digital_red", "已开数电票不能税务作废，请按实际开具的红字发票登记红冲；待开申请可撤销。");
      if (record.issuedOn && request.occurredOn < record.issuedOn) throw new ApiError(400, "fapiao_date", "作废事实日期不能早于开票日期。");
      record.status = "void";
      record.history.push({ action: "void", at, occurredOn: request.occurredOn, note: request.reason });
    } else {
      const previous = record.redRecords.find(item => item.id === request.redId);
      if (previous) {
        if (previous.number === request.number && previous.code === request.code && previous.issuedOn === request.issuedOn && previous.amount === request.amount && previous.reason === request.reason) return false;
        duplicateBillingId();
      }
      if ((record.status !== "issued" && record.status !== "red") || !record.issuedOn)
        throw new ApiError(400, "fapiao_state", "请先登记原蓝字发票的号码和日期，再登记实际红字票。");
      validateNumber(record, request.number, request.code);
      if (request.number === record.number && request.code === record.code) throw new ApiError(400, "fapiao_number", "红字票的代码和号码应与原蓝字票不同。");
      uniqueInvoiceNumber(state, request.number, request.code);
      if (request.issuedOn < record.issuedOn) throw new ApiError(400, "fapiao_date", "红字票日期不能早于原蓝字票日期。");
      if (positiveMoney(request.amount) > effectiveFapiaoAmount(record)) throw new ApiError(400, "fapiao_red_amount", "本次红冲金额不能超过原票尚未红冲的价税合计。");
      record.redRecords.push({ id: request.redId, number: request.number, code: request.code, issuedOn: request.issuedOn, amount: request.amount, reason: request.reason, createdAt: at });
      record.status = "red";
      record.history.push({ action: "red", at, occurredOn: request.issuedOn, note: `${request.reason}；红字票 ${request.number}，价税合计 ${request.amount} 元` });
    }
    record.updatedAt = at;
    return true;
  });
}
