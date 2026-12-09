import { afterEach, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creditBillingReceivable, terminateFeeArrangement, voidBillingReceivableCredit } from "./adjustments.js";
import { assessFeeArrangement, previewFeeArrangement, saveFeeArrangement } from "./fee-arrangements.js";
import { requestFapiao, recordFapiaoAction } from "./fapiao.js";
import { billingReconciliation, recordBillingPayment } from "./reconciliation.js";
import { readBillingState } from "./store.js";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
async function setup() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-fee-adjustment-")); roots.push(root);
  const arrangement = { id: randomUUID(), title: "Synthetic agreement", clientName: "Synthetic client", currency: "CNY", mode: "hourly",
    hourly: { rate: "1000.00" }, fixed: null, contingency: null, signedOn: "2026-03-01", notes: "Synthetic terms" };
  await saveFeeArrangement(root, { expectedRevision: 0, arrangement });
  const request = { id: randomUUID(), expectedRevision: 1, arrangementId: arrangement.id, description: "Synthetic services", issuedOn: "2026-03-02", dueOn: "2026-03-10",
    totalMinutes: 60, completedStageIds: [], resultAmount: "0.00", triggerMet: false, referenceRealizedAmount: null, otherServiceFees: "0.00" };
  await assessFeeArrangement(root, request, "CN-34");
  return { root, arrangement, request, credit: { id: randomUUID(), expectedRevision: 2, receivableId: request.id, amount: "200.00", occurredOn: "2026-03-04", reason: "Synthetic agreed reduction" } };
}

test("agreement edits preserve actual revisions; termination preserves debt and blocks new assessments", async () => {
  const { root, arrangement, request } = await setup();
  const original = (await readBillingState(root)).arrangements[0];
  const changed = await saveFeeArrangement(root, { expectedRevision: 2, arrangement: { ...arrangement, hourly: { rate: "1200.00" } } });
  expect(changed.arrangementHistory).toEqual([original]);
  expect(changed.receivables[0].arrangementSnapshot).toEqual(original);
  const action = { id: randomUUID(), expectedRevision: 3, arrangementId: arrangement.id, occurredOn: "2026-03-05", reason: "Synthetic termination" };
  const stopped = await terminateFeeArrangement(root, action);
  expect(stopped.terminations[0].arrangementRevision).toBe(2);
  expect(stopped.receivables).toEqual(changed.receivables);
  expect(await terminateFeeArrangement(root, { ...action, expectedRevision: 0 })).toEqual(stopped);
  await expect(previewFeeArrangement(root, { ...request, totalMinutes: 120 }, "CN-34")).rejects.toMatchObject({ code: "fee_arrangement_terminated" });
  await expect(saveFeeArrangement(root, { expectedRevision: 4, arrangement })).rejects.toMatchObject({ code: "fee_arrangement_terminated" });
  expect(await readBillingState(root)).toEqual(stopped);
});

test("credits and reversal project effective dates, preserve cash and do not rebill waived usage", async () => {
  const { root, credit, request } = await setup();
  const reduced = await creditBillingReceivable(root, credit);
  expect(reduced.payments).toEqual([]);
  expect(reduced.fapiao).toEqual([]);
  expect(billingReconciliation(reduced, "2026-03-03").receivables[0].amount).toBe("1000.00");
  expect(billingReconciliation(reduced, "2026-03-04").receivables[0]).toMatchObject({ amount: "800.00", outstanding: "800.00" });
  expect(await creditBillingReceivable(root, { ...credit, expectedRevision: 0 })).toEqual(reduced);
  expect((await previewFeeArrangement(root, request, "CN-34")).incrementalAmount).toBe("0.00");
  const reversed = await voidBillingReceivableCredit(root, { id: credit.id, expectedRevision: 3, occurredOn: "2026-03-06", reason: "Synthetic wrong credit" });
  expect(billingReconciliation(reversed, "2026-03-05").receivables[0].amount).toBe("800.00");
  expect(billingReconciliation(reversed, "2026-03-06").receivables[0].amount).toBe("1000.00");
  expect(reversed.credits[0]).toMatchObject({ amount: "200.00", reason: credit.reason, voidedOn: "2026-03-06", voidReason: "Synthetic wrong credit" });
});

test("credit boundaries reject stale, foreign, excessive and received reductions without mutating saved state", async () => {
  const { root, credit, request } = await setup();
  for (const [input, code] of [
    [{ ...credit, expectedRevision: 0 }, "billing_revision_conflict"],
    [{ ...credit, receivableId: randomUUID() }, "fee_receivable_missing"],
    [{ ...credit, amount: "1000.01" }, "billing_credit_amount"],
    [{ ...credit, occurredOn: "2026-03-01" }, "billing_credit_date"],
  ]) await expect(creditBillingReceivable(root, input)).rejects.toMatchObject({ code });
  const cash = await recordBillingPayment(root, { id: randomUUID(), expectedRevision: 2, direction: "receipt", refundOf: null, amount: "900.00", currency: "CNY", receivedOn: "2026-03-03", payer: "Synthetic", reference: "QA", notes: "", receivables: [{ targetId: request.id, amount: "900.00" }], fapiao: [] });
  await expect(creditBillingReceivable(root, { ...credit, expectedRevision: 3 })).rejects.toMatchObject({ code: "billing_credit_received" });
  expect(await readBillingState(root)).toEqual(cash);
  const reduced = await creditBillingReceivable(root, { ...credit, expectedRevision: 3, amount: "100.00" });
  expect(billingReconciliation(reduced, "2026-03-04").receivables[0]).toMatchObject({ amount: "900.00", allocated: "900.00", outstanding: "0.00" });
  await expect(recordBillingPayment(root, { id: randomUUID(), expectedRevision: 4, direction: "receipt", refundOf: null, amount: "1.00", currency: "CNY", receivedOn: "2026-03-04", payer: "Synthetic", reference: "QA2", notes: "", receivables: [{ targetId: request.id, amount: "1.00" }], fapiao: [] })).rejects.toMatchObject({ code: "billing_allocation_exceeded" });
});

test("issued tax amount must be corrected before a credit; red tax records remain independent", async () => {
  const { root, credit, request } = await setup();
  const invoice = { id: randomUUID(), expectedRevision: 2, kind: "digital-ordinary", buyerKind: "individual", buyerTitle: "Synthetic client", buyerTaxId: "", sellerTitle: "Synthetic firm", sellerTaxId: "", itemName: "Services", amount: "1000.00", taxRateBps: 0, taxTreatment: "exempt", requestedOn: "2026-03-03", receivables: [{ targetId: request.id, amount: "1000.00" }], notes: "" };
  await requestFapiao(root, invoice);
  await expect(creditBillingReceivable(root, { ...credit, expectedRevision: 3 })).rejects.toMatchObject({ code: "billing_credit_invoice" });
  await recordFapiaoAction(root, { action: "issue", id: invoice.id, expectedRevision: 3, number: "20000000000000000001", code: "", issuedOn: "2026-03-03", issuer: "Synthetic" });
  await expect(creditBillingReceivable(root, { ...credit, expectedRevision: 4 })).rejects.toMatchObject({ code: "billing_credit_invoice" });
  const red = await recordFapiaoAction(root, { action: "red", id: invoice.id, expectedRevision: 4, redId: randomUUID(), number: "20000000000000000002", code: "", amount: "200.00", issuedOn: "2026-03-04", reason: "Synthetic reduction" });
  const reduced = await creditBillingReceivable(root, { ...credit, expectedRevision: 5 });
  expect(reduced.fapiao).toEqual(red.fapiao);
  expect(billingReconciliation(reduced, "2026-03-04").receivables[0].amount).toBe("800.00");
  const corrupted = structuredClone(reduced); corrupted.credits[0].receivableId = randomUUID();
  expect(() => billingReconciliation(corrupted, "2026-03-04")).toThrow();
});
