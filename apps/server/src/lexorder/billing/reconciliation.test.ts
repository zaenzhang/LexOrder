import { afterEach, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assessFeeArrangement, saveFeeArrangement } from "./fee-arrangements.js";
import { recordFapiaoAction, requestFapiao } from "./fapiao.js";
import { billingReconciliation, billingSnapshotAt, reconcileBillingPayment, recordBillingPayment } from "./reconciliation.js";
import type { BillingPaymentInput } from "./schema.js";
import { readBillingState } from "./store.js";

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

async function matter() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-p8-payments-"));
  roots.push(root);
  return root;
}

function payment(overrides: Partial<BillingPaymentInput> = {}): BillingPaymentInput {
  return {
    id: randomUUID(), expectedRevision: 0, direction: "receipt", refundOf: null,
    amount: "100.00", currency: "CNY", receivedOn: "2026-03-05", payer: "Synthetic payer",
    reference: "SYNTHETIC-TRANSFER", notes: "Synthetic test data", receivables: [], fapiao: [], ...overrides,
  };
}

async function targets(root: string) {
  const arrangementId = randomUUID();
  const receivableId = randomUUID();
  const fapiaoId = randomUUID();
  await saveFeeArrangement(root, {
    expectedRevision: 0,
    arrangement: {
      id: arrangementId, title: "Synthetic fee agreement", clientName: "Synthetic payer", currency: "CNY", mode: "hourly",
      hourly: { rate: "100.00" }, fixed: null, contingency: null, signedOn: "2026-03-01", notes: "",
    },
  });
  await assessFeeArrangement(root, {
    id: receivableId, expectedRevision: 1, arrangementId, description: "Synthetic service",
    issuedOn: "2026-03-02", dueOn: "2026-03-10", totalMinutes: 60, completedStageIds: [],
    resultAmount: "0.00", triggerMet: false, referenceRealizedAmount: null, otherServiceFees: "0.00",
  }, "CN-34");
  await requestFapiao(root, {
    id: fapiaoId, expectedRevision: 2, kind: "digital-ordinary", buyerKind: "individual",
    buyerTitle: "Synthetic payer", buyerTaxId: "", sellerTitle: "Synthetic law firm", sellerTaxId: "SYNTHETIC-TAX-ID",
    itemName: "Synthetic service", amount: "100.00", taxRateBps: 0, taxTreatment: "exempt", requestedOn: "2026-03-03",
    receivables: [{ targetId: receivableId, amount: "100.00" }], notes: "Synthetic exempt item",
  });
  const state = await recordFapiaoAction(root, {
    action: "issue", id: fapiaoId, expectedRevision: 3, number: "20000000000000000001", code: "",
    issuedOn: "2026-03-04", issuer: "Synthetic issuer",
  });
  const allocations = (amount: string) => ({
    receivables: [{ targetId: receivableId, amount }], fapiao: [{ targetId: fapiaoId, amount }],
  });
  return { receivableId, fapiaoId, state, allocations };
}

test("P8: receipts and refunds reconcile both axes and project business dates without mutating state", async () => {
  const root = await matter();
  const target = await targets(root);
  const receipt = payment({ expectedRevision: 4, amount: "60.00", ...target.allocations("60.00") });
  await recordBillingPayment(root, receipt);
  const refund = payment({
    expectedRevision: 5, direction: "refund", refundOf: receipt.id, amount: "20.00", receivedOn: "2026-03-06",
    ...target.allocations("20.00"),
  });
  const saved = await recordBillingPayment(root, refund);
  expect(billingReconciliation(saved, "2026-03-05").receivables).toEqual([
    { id: target.receivableId, amount: "100.00", allocated: "60.00", outstanding: "40.00", overdueDays: 0 },
  ]);
  expect(billingReconciliation(saved, "2026-03-16")).toEqual({
    receivables: [{ id: target.receivableId, amount: "100.00", allocated: "40.00", outstanding: "60.00", overdueDays: 6 }],
    fapiao: [{ id: target.fapiaoId, issued: "100.00", allocated: "40.00", outstanding: "60.00", overAllocated: "0.00", status: "partial" }],
    unallocatedPayments: [],
  });
  expect(billingSnapshotAt(saved, "2026-03-03").payments).toEqual([]);
  expect(billingSnapshotAt(saved, "2026-03-03").fapiao[0]?.status).toBe("pending");
  expect(await recordBillingPayment(root, { ...refund, expectedRevision: 0 })).toEqual(saved);
  expect(await readBillingState(root)).toEqual(saved);
});

test("P8: refunds can consume unallocated cash but cannot disguise refunds of allocated funds", async () => {
  const root = await matter();
  const target = await targets(root);
  const receipt = payment({ expectedRevision: 4, amount: "140.00", ...target.allocations("100.00") });
  await recordBillingPayment(root, receipt);
  const saved = await recordBillingPayment(root, payment({
    expectedRevision: 5, direction: "refund", refundOf: receipt.id, amount: "20.00", receivedOn: "2026-03-06",
  }));
  expect(billingReconciliation(saved, "2026-03-16").unallocatedPayments).toEqual([
    { id: receipt.id, currency: "CNY", receivableBalance: "20.00", fapiaoBalance: "20.00" },
  ]);
  await expect(recordBillingPayment(root, payment({
    expectedRevision: 6, direction: "refund", refundOf: receipt.id, amount: "30.00", receivedOn: "2026-03-07",
  }))).rejects.toMatchObject({ status: 400, code: "billing_refund_unallocated" });
  expect(await readBillingState(root)).toEqual(saved);
});

test("P8: invalid currency, duplicate targets and excessive allocations leave both balances unchanged", async () => {
  const root = await matter();
  const target = await targets(root);
  await expect(recordBillingPayment(root, payment({ expectedRevision: 4, currency: "EUR", ...target.allocations("100.00") })))
    .rejects.toMatchObject({ status: 400, code: "billing_currency_mismatch" });
  await expect(recordBillingPayment(root, payment({
    expectedRevision: 4, receivables: [{ targetId: target.receivableId, amount: "40.00" }, { targetId: target.receivableId, amount: "40.00" }],
  }))).rejects.toMatchObject({ status: 400, code: "billing_duplicate_allocation" });
  await expect(recordBillingPayment(root, payment({ expectedRevision: 4, amount: "99.99", ...target.allocations("100.00") })))
    .rejects.toMatchObject({ status: 400, code: "billing_allocation_amount" });
  await expect(recordBillingPayment(root, payment({ expectedRevision: 4, amount: "100.01", ...target.allocations("100.01") })))
    .rejects.toMatchObject({ status: 400, code: "billing_allocation_exceeded" });
  await expect(recordBillingPayment(root, payment({ expectedRevision: 4, amount: "0.00" })))
    .rejects.toMatchObject({ status: 400, code: "billing_amount" });
  expect(await readBillingState(root)).toEqual(target.state);
});

test("P8: refund families enforce original date, amount and target allocation limits", async () => {
  const root = await matter();
  const target = await targets(root);
  const receipt = payment({ expectedRevision: 4, ...target.allocations("60.00") });
  const saved = await recordBillingPayment(root, receipt);
  const refund = payment({ expectedRevision: 5, direction: "refund", refundOf: receipt.id, amount: "20.00", receivedOn: "2026-03-06" });
  await expect(recordBillingPayment(root, { ...refund, refundOf: null }))
    .rejects.toMatchObject({ status: 400, code: "billing_refund_reference" });
  await expect(recordBillingPayment(root, { ...refund, receivedOn: "2026-03-04" }))
    .rejects.toMatchObject({ status: 400, code: "billing_refund_date" });
  await expect(recordBillingPayment(root, { ...refund, amount: "100.01" }))
    .rejects.toMatchObject({ status: 400, code: "billing_refund_amount" });
  await expect(recordBillingPayment(root, { ...refund, amount: "70.00", ...target.allocations("70.00") }))
    .rejects.toMatchObject({ status: 400, code: "billing_refund_allocation" });
  expect(await readBillingState(root)).toEqual(saved);
});

test("P8: a fully refunded receipt and its refund can be unallocated only as one atomic family", async () => {
  const root = await matter();
  const target = await targets(root);
  const receipt = payment({ expectedRevision: 4, ...target.allocations("100.00") });
  await recordBillingPayment(root, receipt);
  const refund = payment({ expectedRevision: 5, direction: "refund", refundOf: receipt.id, receivedOn: "2026-03-06", ...target.allocations("100.00") });
  const saved = await recordBillingPayment(root, refund);
  await expect(reconcileBillingPayment(root, { expectedRevision: 6, paymentId: receipt.id, receivables: [], fapiao: [] }))
    .rejects.toMatchObject({ status: 400, code: "billing_refund_allocation" });
  expect(await readBillingState(root)).toEqual(saved);
  const change = {
    expectedRevision: 6, paymentId: receipt.id, receivables: [], fapiao: [],
    relatedPayments: [{ paymentId: refund.id, receivables: [], fapiao: [] }],
  };
  const cleared = await reconcileBillingPayment(root, change);
  expect(cleared.revision).toBe(7);
  expect(cleared.payments.map(item => ({ direction: item.direction, amount: item.amount, refundOf: item.refundOf }))).toEqual([
    { direction: "receipt", amount: "100.00", refundOf: null },
    { direction: "refund", amount: "100.00", refundOf: receipt.id },
  ]);
  expect(cleared.payments.every(item => item.receivables.length === 0 && item.fapiao.length === 0)).toBe(true);
  expect(await reconcileBillingPayment(root, { ...change, expectedRevision: 0 })).toEqual(cleared);
  expect(billingReconciliation(cleared, "2026-03-16").unallocatedPayments).toEqual([]);
});

test("P8: another matter cannot allocate its cash to this matter's receivables, invoices or receipts", async () => {
  const firstRoot = await matter();
  const secondRoot = await matter();
  const target = await targets(firstRoot);
  const receipt = payment({ expectedRevision: 4, ...target.allocations("100.00") });
  const saved = await recordBillingPayment(firstRoot, receipt);
  for (const allocation of [
    { receivables: [{ targetId: target.receivableId, amount: "100.00" }] },
    { fapiao: [{ targetId: target.fapiaoId, amount: "100.00" }] },
  ]) {
    await expect(recordBillingPayment(secondRoot, payment(allocation)))
      .rejects.toMatchObject({ status: 400, code: "billing_allocation_target" });
  }
  await expect(recordBillingPayment(secondRoot, payment({ direction: "refund", refundOf: receipt.id })))
    .rejects.toMatchObject({ status: 400, code: "billing_refund_reference" });
  await expect(reconcileBillingPayment(secondRoot, { expectedRevision: 0, paymentId: receipt.id, receivables: [], fapiao: [] }))
    .rejects.toMatchObject({ status: 404, code: "billing_payment_missing" });
  expect((await readBillingState(secondRoot)).revision).toBe(0);
  expect(await readBillingState(firstRoot)).toEqual(saved);
});

test("P8: competing payment writers conflict, and a refreshed retry preserves both payments", async () => {
  const root = await matter();
  const target = await targets(root);
  const requests = [
    payment({ expectedRevision: 4, amount: "40.00", ...target.allocations("40.00") }),
    payment({ expectedRevision: 4, amount: "40.00", ...target.allocations("40.00") }),
  ];
  const results = await Promise.allSettled(requests.map(request => recordBillingPayment(root, request)));
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(results.filter(result => result.status === "rejected")).toHaveLength(1);
  expect((await readBillingState(root)).revision).toBe(5);
  for (const [index, result] of results.entries()) if (result.status === "rejected") {
    expect(result.reason).toMatchObject({ status: 409, code: "billing_revision_conflict", details: { currentRevision: 5 } });
    const request = requests[index];
    if (!request) throw new Error("Expected the rejected synthetic payment request");
    await recordBillingPayment(root, { ...request, expectedRevision: 5 });
  }
  const saved = await readBillingState(root);
  expect(saved.revision).toBe(6);
  expect(saved.payments.map(item => item.id).sort()).toEqual(requests.map(item => item.id).sort());
  expect(billingReconciliation(saved, "2026-03-16").receivables[0]).toMatchObject({ allocated: "80.00", outstanding: "20.00" });
});

test("P8: red invoices preserve cash and allow staged reduction of over-allocation without increasing it", async () => {
  const root = await matter();
  const target = await targets(root);
  const receipt = payment({ expectedRevision: 4, ...target.allocations("100.00") });
  await recordBillingPayment(root, receipt);
  const red = await recordFapiaoAction(root, {
    action: "red", expectedRevision: 5, id: target.fapiaoId, redId: randomUUID(),
    number: "20000000000000000002", code: "", issuedOn: "2026-03-06", amount: "40.00", reason: "Synthetic price correction",
  });
  expect(red.payments[0]?.amount).toBe("100.00");
  expect(billingReconciliation(red, "2026-03-16").fapiao[0]).toMatchObject({
    issued: "60.00", allocated: "100.00", overAllocated: "40.00", status: "review",
  });
  const reduced = await reconcileBillingPayment(root, {
    expectedRevision: 6, paymentId: receipt.id, receivables: receipt.receivables,
    fapiao: [{ targetId: target.fapiaoId, amount: "80.00" }],
  });
  expect(billingReconciliation(reduced, "2026-03-16").fapiao[0]).toMatchObject({ overAllocated: "20.00", status: "review" });
  await expect(reconcileBillingPayment(root, {
    expectedRevision: 7, paymentId: receipt.id, receivables: receipt.receivables,
    fapiao: [{ targetId: target.fapiaoId, amount: "90.00" }],
  })).rejects.toMatchObject({ status: 400, code: "billing_allocation_exceeded" });
  expect(await readBillingState(root)).toEqual(reduced);
  const corrected = await reconcileBillingPayment(root, {
    expectedRevision: 7, paymentId: receipt.id, receivables: receipt.receivables,
    fapiao: [{ targetId: target.fapiaoId, amount: "60.00" }],
  });
  expect(billingReconciliation(corrected, "2026-03-16").fapiao[0]).toMatchObject({ issued: "60.00", allocated: "60.00", overAllocated: "0.00", status: "settled" });
  expect(corrected.payments[0]?.amount).toBe("100.00");
});

test("P8: snapshot validation reports duplicate saved records instead of double-counting cash", async () => {
  const root = await matter();
  const saved = await recordBillingPayment(root, payment());
  const damaged = { ...saved, payments: [...saved.payments, ...saved.payments] };
  let failure: unknown;
  try { billingSnapshotAt(damaged, "2026-03-16"); }
  catch (error) { failure = error; }
  expect(failure).toMatchObject({ status: 409, code: "billing_records_inconsistent" });
  expect(await readBillingState(root)).toEqual(saved);
});
