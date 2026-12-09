import { dayDate, dayInZone } from "../../calendar/dates.js";
import { ApiError } from "../../errors.js";
import {
  BillingPaymentInputSchema, BillingReconcileInputSchema,
  type BillingAllocation, type BillingPayment, type BillingPaymentInput,
  type BillingReceivable, type BillingReconciliation, type BillingState, type FapiaoRecord,
} from "./schema.js";
import { decimal, minor, nonnegative, positiveMoney, sumMoney } from "./money.js";
import { changeBillingState, duplicateBillingId, sameBillingRequest } from "./store.js";
import { effectiveFapiaoAmount } from "./fapiao.js";
import { netReceivableValue, receivableCreditTotals } from "./receivable-amount.js";

export { effectiveFapiaoAmount } from "./fapiao.js";

type AllocationAxis = "receivables" | "fapiao";
type PaymentChange = { payment: BillingPayment; previous?: BillingPayment };
type TargetIndex = { receivables: ReadonlyMap<string, BillingReceivable>; invoices: ReadonlyMap<string, FapiaoRecord> };
type ReceiptFamily = { receipt: BillingPayment; refunds: readonly BillingPayment[] };
const axes: readonly AllocationAxis[] = ["receivables", "fapiao"];
const zone = "Asia/Shanghai";

export function billingAsOf(value?: string): string {
  const day = value ?? dayInZone(new Date().toISOString(), zone);
  dayDate(day);
  return day;
}

function sortedAllocations(values: readonly BillingAllocation[]): BillingAllocation[] {
  return [...values].sort((a, b) => a.targetId.localeCompare(b.targetId));
}

function paymentRequest(payment: BillingPayment): BillingPaymentInput {
  const { createdAt: _createdAt, updatedAt: _updatedAt, ...input } = payment;
  return { ...input, receivables: sortedAllocations(input.receivables), fapiao: sortedAllocations(input.fapiao) };
}

function allocationTotals(payments: readonly BillingPayment[], axis: AllocationAxis): Map<string, bigint> {
  const totals = new Map<string, bigint>();
  for (const payment of payments) {
    const sign = payment.direction === "receipt" ? 1n : -1n;
    for (const item of payment[axis]) totals.set(item.targetId, (totals.get(item.targetId) ?? 0n) + sign * minor(item.amount));
  }
  return totals;
}

function targetCapacity(state: BillingState, axis: AllocationAxis, id: string): bigint {
  if (axis === "receivables") {
    const target = state.receivables.find(item => item.id === id);
    if (!target) throw new ApiError(400, "billing_allocation_target", "应收项目不属于当前案件或已不存在。");
    return netReceivableValue(target, receivableCreditTotals(state.credits));
  }
  const target = state.fapiao.find(item => item.id === id);
  if (!target) throw new ApiError(400, "billing_allocation_target", "发票不属于当前案件或已不存在。");
  return effectiveFapiaoAmount(target);
}

function validatePayment(state: BillingState, payment: BillingPayment, index?: TargetIndex): void {
  const amount = positiveMoney(payment.amount);
  if (payment.direction === "receipt" && payment.refundOf !== null)
    throw new ApiError(400, "billing_refund_reference", "收款记录不能引用原收款作为退款对象。");
  if (payment.direction === "refund" && payment.refundOf === null)
    throw new ApiError(400, "billing_refund_reference", "退款须选择本案的原收款。");
  for (const axis of axes) {
    const seen = new Set<string>();
    let allocated = 0n;
    for (const allocation of payment[axis]) {
      if (seen.has(allocation.targetId))
        throw new ApiError(400, "billing_duplicate_allocation", "同一次分配中，同一应收或发票只能出现一次。");
      seen.add(allocation.targetId);
      allocated += positiveMoney(allocation.amount);
      const target = index ? axis === "receivables" ? index.receivables.get(allocation.targetId) : index.invoices.get(allocation.targetId)
        : axis === "receivables" ? state.receivables.find(item => item.id === allocation.targetId)
        : state.fapiao.find(item => item.id === allocation.targetId);
      if (!target) throw new ApiError(400, "billing_allocation_target", "分配对象须为本案已有应收项目或发票。");
      if (target.currency !== payment.currency)
        throw new ApiError(400, "billing_currency_mismatch", "收退款与分配对象必须使用同一币种，系统不自动换汇。");
    }
    if (allocated > amount)
      throw new ApiError(400, "billing_allocation_amount", "应收分配及发票分配各自的合计均不能超过本次收退款金额。");
  }
}

function validateReceiptFamily(state: BillingState, changed: BillingPayment, indexed?: ReceiptFamily): void {
  const receipt = indexed?.receipt ?? (changed.direction === "receipt" ? changed : state.payments.find(item => item.id === changed.refundOf));
  if (!receipt || receipt.direction !== "receipt")
    throw new ApiError(400, "billing_refund_reference", "退款引用的原记录须为本案的收款记录。");
  const refunds = indexed?.refunds ?? state.payments.filter(item => item.direction === "refund" && item.refundOf === receipt.id);
  for (const refund of refunds) {
    if (refund.currency !== receipt.currency)
      throw new ApiError(400, "billing_currency_mismatch", "退款须与原收款使用同一币种。");
    if (refund.receivedOn < receipt.receivedOn)
      throw new ApiError(400, "billing_refund_date", "退款日期不能早于原收款日期。");
  }
  const netReceived = minor(receipt.amount) - sumMoney(refunds.map(item => item.amount));
  if (netReceived < 0n)
    throw new ApiError(400, "billing_refund_amount", "累计退款不能超过原收款金额。");
  for (const axis of axes) {
    const original = new Map(receipt[axis].map(item => [item.targetId, minor(item.amount)]));
    const reversed = new Map<string, bigint>();
    for (const refund of refunds) for (const allocation of refund[axis])
      reversed.set(allocation.targetId, (reversed.get(allocation.targetId) ?? 0n) + minor(allocation.amount));
    for (const [id, value] of reversed) if (value > (original.get(id) ?? 0n))
      throw new ApiError(400, "billing_refund_allocation", "某项目的累计退款分配超过该笔原收款对它的分配，不能冲销其他收款。");
    const originalTotal = sumMoney(receipt[axis].map(item => item.amount));
    const reversedTotal = [...reversed.values()].reduce((sum, value) => sum + value, 0n);
    if (originalTotal - reversedTotal > netReceived)
      throw new ApiError(400, "billing_refund_unallocated", "退款后净分配超过净实收，请同时调整对应应收和发票分配；不能把已分配款项当作未分配款退回。");
  }
}

function validateAffectedTargets(before: BillingState, after: BillingState, changes: readonly PaymentChange[]): void {
  for (const axis of axes) {
    const affected = new Set(changes.flatMap(({ payment, previous }) => [...payment[axis], ...(previous?.[axis] ?? [])].map(item => item.targetId)));
    if (!affected.size) continue;
    const oldTotals = allocationTotals(before.payments, axis);
    const newTotals = allocationTotals(after.payments, axis);
    for (const id of affected) {
      const value = newTotals.get(id) ?? 0n;
      const previousValue = oldTotals.get(id) ?? 0n;
      const capacity = targetCapacity(after, axis, id);
      if (value < 0n) throw new ApiError(400, "billing_allocation_negative", "退款分配不能使项目累计核销金额小于零。");
      // Red invoices preserve cash and may leave an older over-allocation. Permit
      // removing/reducing it, including in stages, but never creating or increasing it.
      if (value > capacity && (previousValue <= capacity || value > previousValue))
        throw new ApiError(400, "billing_allocation_exceeded", "累计净分配超过应收金额或净已开票金额，请减少分配金额。");
    }
  }
}

export async function recordBillingPayment(root: string, input: unknown): Promise<BillingState> {
  const parsed = BillingPaymentInputSchema.parse(input);
  const request: BillingPaymentInput = { ...parsed, receivables: sortedAllocations(parsed.receivables), fapiao: sortedAllocations(parsed.fapiao) };
  return changeBillingState(root, request.expectedRevision, state => {
    const previous = state.payments.find(item => item.id === request.id);
    if (previous) {
      if (sameBillingRequest(paymentRequest(previous), request)) return false;
      return duplicateBillingId();
    }
    const now = new Date().toISOString();
    const payment: BillingPayment = { ...request, createdAt: now, updatedAt: now };
    const next: BillingState = { ...state, payments: [...state.payments, payment] };
    validatePayment(next, payment);
    validateReceiptFamily(next, payment);
    validateAffectedTargets(state, next, [{ payment }]);
    state.payments = next.payments;
    return true;
  });
}

export async function reconcileBillingPayment(root: string, input: unknown): Promise<BillingState> {
  const parsed = BillingReconcileInputSchema.parse(input);
  const requests = [parsed, ...parsed.relatedPayments].map(item => ({
    paymentId: item.paymentId, receivables: sortedAllocations(item.receivables), fapiao: sortedAllocations(item.fapiao),
  }));
  return changeBillingState(root, parsed.expectedRevision, state => {
    const changes = new Map<string, PaymentChange>();
    const existing = new Map(state.payments.map(item => [item.id, item]));
    const now = new Date().toISOString();
    for (const request of requests) {
      const previous = existing.get(request.paymentId);
      if (!previous) throw new ApiError(404, "billing_payment_missing", "未找到该收退款记录，请刷新后重试。");
      if (sameBillingRequest({
        expectedRevision: parsed.expectedRevision, paymentId: previous.id,
        receivables: sortedAllocations(previous.receivables), fapiao: sortedAllocations(previous.fapiao),
      }, { expectedRevision: parsed.expectedRevision, ...request })) continue;
      changes.set(previous.id, {
        previous, payment: { ...previous, receivables: request.receivables, fapiao: request.fapiao, updatedAt: now },
      });
    }
    if (changes.size === 0) return false;
    // Replace the whole requested set before checking any family. This lets a
    // fully refunded receipt and its refunds be unallocated or moved atomically.
    const next: BillingState = { ...state, payments: state.payments.map(item => changes.get(item.id)?.payment ?? item) };
    const checkedFamilies = new Set<string>();
    for (const { payment } of changes.values()) {
      validatePayment(next, payment);
      const receiptId = payment.direction === "receipt" ? payment.id : payment.refundOf;
      if (receiptId === null || checkedFamilies.has(receiptId)) continue;
      validateReceiptFamily(next, payment);
      checkedFamilies.add(receiptId);
    }
    validateAffectedTargets(state, next, [...changes.values()]);
    state.payments = next.payments;
    return true;
  });
}

function fapiaoStatusAt(record: FapiaoRecord, asOf: string): FapiaoRecord["status"] {
  const voidDate = record.history.find(item => item.action === "void")?.occurredOn
    ?? (record.status === "void" ? dayInZone(record.updatedAt, zone) : null);
  if (voidDate && voidDate <= asOf) return "void";
  if (!record.issuedOn || record.issuedOn > asOf) return "pending";
  return record.redRecords.some(item => item.issuedOn <= asOf) ? "red" : "issued";
}

function validateSnapshotLinks(state: BillingState): void {
  const receivables = new Map(state.receivables.map(item => [item.id, item]));
  const invoices = new Map(state.fapiao.map(item => [item.id, item]));
  const payments = new Map(state.payments.map(item => [item.id, item]));
  if (receivables.size !== state.receivables.length || invoices.size !== state.fapiao.length || payments.size !== state.payments.length)
    throw new ApiError(409, "billing_records_inconsistent", "账务文件包含重复编号，不能据此汇总余额。");
  const creditIds = new Set<string>();
  for (const credit of state.credits) {
    const target = receivables.get(credit.receivableId);
    if (creditIds.has(credit.id) || !target || credit.currency !== target.currency || credit.occurredOn < target.issuedOn ||
      credit.voidedOn !== null && credit.voidedOn < credit.occurredOn)
      throw new ApiError(409, "billing_records_inconsistent", "应收冲减的编号、关联、币种或业务日期无效。");
    positiveMoney(credit.amount);
    creditIds.add(credit.id);
  }
  const credits = receivableCreditTotals(state.credits);
  for (const target of receivables.values()) netReceivableValue(target, credits);
  const refundFamilies = new Map<string, BillingPayment[]>();
  for (const payment of state.payments) {
    validatePayment(state, payment, { receivables, invoices });
    if (payment.direction === "refund") {
      const original = payment.refundOf ? payments.get(payment.refundOf) : undefined;
      if (!original || original.direction !== "receipt" || original.currency !== payment.currency || original.receivedOn > payment.receivedOn)
        throw new ApiError(409, "billing_records_inconsistent", "退款的原收款关联、币种或业务日期无效，不能据此汇总余额。");
      const family = refundFamilies.get(original.id) ?? [];
      family.push(payment);
      refundFamilies.set(original.id, family);
    }
  }
  // A bad refund family must not be hidden by unrelated receipts in case totals.
  // Do not validate target capacity here: red invoices legitimately need review.
  for (const receipt of state.payments) if (receipt.direction === "receipt")
    validateReceiptFamily(state, receipt, { receipt, refunds: refundFamilies.get(receipt.id) ?? [] });
}

/** Business-date projection; later manual reallocation is not a historical audit replay. */
export function billingSnapshotAt(state: BillingState, asOf: string): BillingState {
  dayDate(asOf);
  // Distinguish a valid future target from a broken reference before date filtering.
  validateSnapshotLinks(state);
  const receivables = state.receivables.filter(item => item.issuedOn <= asOf).map(item => ({
    ...item, voidedAt: item.voidedAt && dayInZone(item.voidedAt, zone) <= asOf ? item.voidedAt : null,
  }));
  // An existing tax invoice can be entered later; its real issue date takes
  // precedence over the date on which the local application was recorded.
  const fapiao = state.fapiao.filter(item => item.request.requestedOn <= asOf || (item.issuedOn !== null && item.issuedOn <= asOf)).map((item): FapiaoRecord => ({
    ...item, status: fapiaoStatusAt(item, asOf),
    issuedOn: item.issuedOn && item.issuedOn <= asOf ? item.issuedOn : null,
    redRecords: item.redRecords.filter(red => red.issuedOn <= asOf),
    history: item.history.filter(event => event.occurredOn <= asOf),
  }));
  const receivableIds = new Set(receivables.map(item => item.id));
  const credits = state.credits.filter(item => item.occurredOn <= asOf).map(item => ({
    ...item, voidedOn: item.voidedOn && item.voidedOn <= asOf ? item.voidedOn : null,
  }));
  const fapiaoIds = new Set(fapiao.filter(item => item.issuedOn !== null).map(item => item.id));
  const payments = state.payments.filter(item => item.receivedOn <= asOf).map(item => ({
    ...item,
    receivables: item.receivables.filter(allocation => receivableIds.has(allocation.targetId)),
    fapiao: item.fapiao.filter(allocation => fapiaoIds.has(allocation.targetId)),
  }));
  return { ...state, receivables, fapiao, payments, credits };
}

export function billingReconciliation(state: BillingState, asOf?: string): BillingReconciliation {
  const day = billingAsOf(asOf);
  const snapshot = billingSnapshotAt(state, day);
  const receivableAllocations = allocationTotals(snapshot.payments, "receivables");
  const fapiaoAllocations = allocationTotals(snapshot.payments, "fapiao");
  const credits = receivableCreditTotals(snapshot.credits);
  const refundFamilies = new Map<string, BillingPayment[]>();
  for (const payment of snapshot.payments) if (payment.direction === "refund" && payment.refundOf) {
    const family = refundFamilies.get(payment.refundOf) ?? [];
    family.push(payment);
    refundFamilies.set(payment.refundOf, family);
  }
  return {
    receivables: snapshot.receivables.map(item => {
      const amount = netReceivableValue(item, credits);
      const allocated = receivableAllocations.get(item.id) ?? 0n;
      const outstanding = nonnegative(amount - allocated);
      const overdueDays = item.dueOn === null ? null : outstanding === 0n ? 0
        : Math.max(0, Math.round((dayDate(day).getTime() - dayDate(item.dueOn).getTime()) / 86400000));
      return { id: item.id, amount: decimal(amount), allocated: decimal(allocated), outstanding: decimal(outstanding), overdueDays };
    }),
    fapiao: snapshot.fapiao.map(item => {
      const issued = effectiveFapiaoAmount(item);
      const allocated = fapiaoAllocations.get(item.id) ?? 0n;
      const outstanding = nonnegative(issued - allocated);
      const overAllocated = nonnegative(allocated - issued);
      const status: BillingReconciliation["fapiao"][number]["status"] = overAllocated > 0n || allocated < 0n ? "review"
        : item.status === "pending" || item.status === "void" ? item.status
        : outstanding === 0n ? "settled" : allocated === 0n ? "unpaid" : "partial";
      return { id: item.id, issued: decimal(issued), allocated: decimal(allocated), outstanding: decimal(outstanding), overAllocated: decimal(overAllocated), status };
    }),
    unallocatedPayments: snapshot.payments.filter(item => item.direction === "receipt").map(item => {
      const refunds = refundFamilies.get(item.id) ?? [];
      const netReceived = minor(item.amount) - sumMoney(refunds.map(refund => refund.amount));
      const remaining = (axis: AllocationAxis) => netReceived - sumMoney(item[axis].map(allocation => allocation.amount))
        + refunds.reduce((sum, refund) => sum + sumMoney(refund[axis].map(allocation => allocation.amount)), 0n);
      return { id: item.id, currency: item.currency, receivableBalance: decimal(remaining("receivables")), fapiaoBalance: decimal(remaining("fapiao")) };
    }).filter(item => item.receivableBalance !== "0.00" || item.fapiaoBalance !== "0.00"),
  };
}
