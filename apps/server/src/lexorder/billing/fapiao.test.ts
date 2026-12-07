import { afterEach, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assessFeeArrangement, saveFeeArrangement, voidBillingReceivable } from "./fee-arrangements.js";
import { effectiveFapiaoAmount, recordFapiaoAction, requestFapiao } from "./fapiao.js";
import type { BillingState, FapiaoActionInput, FapiaoRequestInput } from "./schema.js";
import { readBillingState } from "./store.js";

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

async function matter() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-p8-fapiao-"));
  roots.push(root);
  return root;
}

function invoice(overrides: Partial<FapiaoRequestInput> = {}): FapiaoRequestInput {
  return {
    id: randomUUID(), expectedRevision: 0, kind: "digital-ordinary", buyerKind: "enterprise",
    buyerTitle: "Synthetic buyer", buyerTaxId: "SYNTHETIC-BUYER-TAX-ID",
    sellerTitle: "Synthetic law firm", sellerTaxId: "SYNTHETIC-SELLER-TAX-ID", itemName: "Synthetic legal service",
    amount: "106.00", taxRateBps: 600, taxTreatment: "taxable", requestedOn: "2026-03-02",
    receivables: [], notes: "Synthetic test data", ...overrides,
  };
}

function issue(id: string, expectedRevision: number, overrides: Partial<Extract<FapiaoActionInput, { action: "issue" }>> = {}): FapiaoActionInput {
  return { action: "issue", id, expectedRevision, number: "10000000000000000001", code: "", issuedOn: "2026-03-03", issuer: "Synthetic issuer", ...overrides };
}

function invoiceAt(state: BillingState, index = 0) {
  const record = state.fapiao[index];
  if (!record) throw new Error("Expected a synthetic invoice in the test fixture");
  return record;
}

async function receivable(root: string) {
  const arrangementId = randomUUID();
  await saveFeeArrangement(root, {
    expectedRevision: 0,
    arrangement: {
      id: arrangementId, title: "Synthetic agreement", clientName: "Synthetic buyer", currency: "CNY", mode: "hourly",
      hourly: { rate: "106.00" }, fixed: null, contingency: null, signedOn: "2026-03-01", notes: "",
    },
  });
  const id = randomUUID();
  const state = await assessFeeArrangement(root, {
    id, expectedRevision: 1, arrangementId, description: "Synthetic service", issuedOn: "2026-03-02", dueOn: null,
    totalMinutes: 60, completedStageIds: [], resultAmount: "0.00", triggerMet: false,
    referenceRealizedAmount: null, otherServiceFees: "0.00",
  }, "CN-34");
  return { id, state };
}

test("P8: requesting and issuing a tax invoice separates tax, pending status and idempotent facts", async () => {
  const root = await matter();
  const request = invoice();
  const pending = await requestFapiao(root, request);
  expect(pending.fapiao[0]).toMatchObject({ status: "pending", amount: "106.00", netAmount: "100.00", taxAmount: "6.00" });
  expect(effectiveFapiaoAmount(invoiceAt(pending))).toBe(0n);
  expect(await requestFapiao(root, request)).toEqual(pending);
  const action = issue(request.id, 1);
  const issued = await recordFapiaoAction(root, action);
  expect(issued.revision).toBe(2);
  expect(issued.fapiao[0]?.history.map(event => event.action)).toEqual(["request", "issue"]);
  expect(effectiveFapiaoAmount(invoiceAt(issued))).toBe(10600n);
  expect(await recordFapiaoAction(root, { ...action, expectedRevision: 0 })).toEqual(issued);
  expect(await readBillingState(root)).toEqual(issued);
});

test("P8: zero gross amounts and invalid tax settings never create a tax invoice", async () => {
  const root = await matter();
  await expect(requestFapiao(root, invoice({ amount: "0.00" })))
    .rejects.toMatchObject({ status: 400, code: "billing_amount" });
  await expect(requestFapiao(root, invoice({ taxTreatment: "exempt", taxRateBps: 600 }))).rejects.toThrow();
  await expect(requestFapiao(root, invoice({ buyerTaxId: "" }))).rejects.toThrow();
  expect((await readBillingState(root)).revision).toBe(0);
  const request = invoice({ amount: "0.01", buyerKind: "individual", buyerTaxId: "" });
  const saved = await requestFapiao(root, request);
  expect(saved.fapiao[0]).toMatchObject({ amount: "0.01", netAmount: "0.01", taxAmount: "0.00" });
  await expect(requestFapiao(root, { ...request, expectedRevision: 1, amount: "1.00" }))
    .rejects.toMatchObject({ status: 409, code: "billing_duplicate_id" });
  expect(await readBillingState(root)).toEqual(saved);
});

test("P8: digital and paper invoice identifiers are validated before status changes", async () => {
  const root = await matter();
  const digital = invoice();
  const paper = invoice({ expectedRevision: 1, kind: "paper-ordinary" });
  await requestFapiao(root, digital);
  const pending = await requestFapiao(root, paper);
  for (const number of ["1000000000000000000", "1000000000000000000X"]) {
    await expect(recordFapiaoAction(root, issue(digital.id, 2, { number })))
      .rejects.toMatchObject({ status: 400, code: "fapiao_number" });
  }
  await expect(recordFapiaoAction(root, issue(digital.id, 2, { code: "SYNTHETIC-CODE" })))
    .rejects.toMatchObject({ status: 400, code: "fapiao_code" });
  await expect(recordFapiaoAction(root, issue(paper.id, 2, { number: "00000001" })))
    .rejects.toMatchObject({ status: 400, code: "fapiao_code" });
  expect(await readBillingState(root)).toEqual(pending);
});

test("P8: partial and full red invoices retain business-date history and reject excess or reused red IDs", async () => {
  const root = await matter();
  const request = invoice();
  await requestFapiao(root, request);
  await recordFapiaoAction(root, issue(request.id, 1));
  const red: FapiaoActionInput = {
    action: "red", expectedRevision: 2, id: request.id, redId: randomUUID(), number: "10000000000000000002", code: "",
    issuedOn: "2026-03-05", amount: "6.00", reason: "Synthetic partial correction",
  };
  const partial = await recordFapiaoAction(root, red);
  expect(partial.revision).toBe(3);
  expect(effectiveFapiaoAmount(invoiceAt(partial), "2026-03-02")).toBe(0n);
  expect(effectiveFapiaoAmount(invoiceAt(partial), "2026-03-04")).toBe(10600n);
  expect(effectiveFapiaoAmount(invoiceAt(partial), "2026-03-05")).toBe(10000n);
  expect(await recordFapiaoAction(root, { ...red, expectedRevision: 0 })).toEqual(partial);
  await expect(recordFapiaoAction(root, { ...red, expectedRevision: 3, amount: "7.00" }))
    .rejects.toMatchObject({ status: 409, code: "billing_duplicate_id" });
  await expect(recordFapiaoAction(root, { ...red, expectedRevision: 3, redId: randomUUID(), number: "10000000000000000003", amount: "100.01" }))
    .rejects.toMatchObject({ status: 400, code: "fapiao_red_amount" });
  await expect(recordFapiaoAction(root, { ...red, expectedRevision: 3, redId: randomUUID(), number: "10000000000000000003", issuedOn: "2026-03-02" }))
    .rejects.toMatchObject({ status: 400, code: "fapiao_date" });
  expect(await readBillingState(root)).toEqual(partial);
  const full = await recordFapiaoAction(root, { ...red, expectedRevision: 3, redId: randomUUID(), number: "10000000000000000003", amount: "100.00", issuedOn: "2026-03-06" });
  expect(full.fapiao[0]?.redRecords).toHaveLength(2);
  expect(effectiveFapiaoAmount(invoiceAt(full))).toBe(0n);
  expect(full.fapiao[0]?.status).toBe("red");
});

test("P8: an issued digital invoice needs a red invoice while a pending request can be cancelled", async () => {
  const root = await matter();
  const first = invoice();
  await requestFapiao(root, first);
  const issued = await recordFapiaoAction(root, issue(first.id, 1));
  await expect(recordFapiaoAction(root, { action: "void", expectedRevision: 2, id: first.id, occurredOn: "2026-03-04", reason: "Synthetic cancellation" }))
    .rejects.toMatchObject({ status: 400, code: "fapiao_digital_red" });
  expect(await readBillingState(root)).toEqual(issued);
  const pending = invoice({ expectedRevision: 2 });
  await requestFapiao(root, pending);
  const action: FapiaoActionInput = { action: "void", expectedRevision: 3, id: pending.id, occurredOn: "2026-03-04", reason: "Synthetic cancelled request" };
  const cancelled = await recordFapiaoAction(root, action);
  expect(cancelled.fapiao[1]?.status).toBe("void");
  expect(effectiveFapiaoAmount(invoiceAt(cancelled, 1))).toBe(0n);
  expect(await recordFapiaoAction(root, { ...action, expectedRevision: 0 })).toEqual(cancelled);
});

test("P8: paper void dates and invoice numbers remain auditable after cancellation", async () => {
  const root = await matter();
  const first = invoice({ kind: "paper-ordinary" });
  await requestFapiao(root, first);
  await recordFapiaoAction(root, issue(first.id, 1, { number: "00000001", code: "SYNTHETIC-CODE" }));
  await expect(recordFapiaoAction(root, { action: "void", expectedRevision: 2, id: first.id, occurredOn: "2026-03-02", reason: "Synthetic correction" }))
    .rejects.toMatchObject({ status: 400, code: "fapiao_date" });
  const cancelled = await recordFapiaoAction(root, { action: "void", expectedRevision: 2, id: first.id, occurredOn: "2026-03-04", reason: "Synthetic correction" });
  expect(effectiveFapiaoAmount(invoiceAt(cancelled), "2026-03-03")).toBe(10600n);
  expect(effectiveFapiaoAmount(invoiceAt(cancelled), "2026-03-04")).toBe(0n);
  const second = invoice({ expectedRevision: 3, kind: "paper-ordinary" });
  const saved = await requestFapiao(root, second);
  await expect(recordFapiaoAction(root, issue(second.id, 4, { number: "00000001", code: "SYNTHETIC-CODE" })))
    .rejects.toMatchObject({ status: 409, code: "fapiao_duplicate_number" });
  expect(await readBillingState(root)).toEqual(saved);
});

test("P8: receivable links reject duplicate, excessive and other-matter allocations", async () => {
  const firstRoot = await matter();
  const secondRoot = await matter();
  const target = await receivable(firstRoot);
  const link = { targetId: target.id, amount: "106.00" };
  await expect(requestFapiao(firstRoot, invoice({ expectedRevision: 2, amount: "212.00", receivables: [link, link] })))
    .rejects.toMatchObject({ status: 400, code: "fapiao_link" });
  await expect(requestFapiao(firstRoot, invoice({ expectedRevision: 2, amount: "107.00", receivables: [{ ...link, amount: "107.00" }] })))
    .rejects.toMatchObject({ status: 400, code: "fapiao_link" });
  await expect(requestFapiao(secondRoot, invoice({ receivables: [link] })))
    .rejects.toMatchObject({ status: 400, code: "fapiao_link" });
  expect(await readBillingState(firstRoot)).toEqual(target.state);
  expect((await readBillingState(secondRoot)).fapiao).toEqual([]);
  const request = invoice({ expectedRevision: 2, receivables: [link] });
  const saved = await requestFapiao(firstRoot, request);
  await expect(recordFapiaoAction(secondRoot, issue(request.id, 0)))
    .rejects.toMatchObject({ status: 404, code: "fapiao_missing" });
  await expect(voidBillingReceivable(firstRoot, { expectedRevision: 3, id: target.id, reason: "Synthetic correction" }))
    .rejects.toMatchObject({ status: 400, code: "fee_receivable_used" });
  expect(await readBillingState(firstRoot)).toEqual(saved);
});

test("P8: concurrent issue requests cannot assign the same invoice number twice", async () => {
  const root = await matter();
  const first = invoice();
  const second = invoice({ expectedRevision: 1 });
  await requestFapiao(root, first);
  await requestFapiao(root, second);
  const results = await Promise.allSettled([
    recordFapiaoAction(root, issue(first.id, 2)),
    recordFapiaoAction(root, issue(second.id, 2)),
  ]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(results.filter(result => result.status === "rejected")).toHaveLength(1);
  for (const result of results) if (result.status === "rejected") {
    expect(result.reason).toMatchObject({ status: 409, code: "fapiao_duplicate_number" });
  }
  const saved = await readBillingState(root);
  expect(saved.revision).toBe(3);
  expect(saved.fapiao.filter(item => item.status === "issued")).toHaveLength(1);
  expect(saved.fapiao.filter(item => item.status === "pending")).toHaveLength(1);
});
