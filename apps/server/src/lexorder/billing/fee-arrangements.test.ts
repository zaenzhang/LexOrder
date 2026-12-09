import { afterEach, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assessFeeArrangement,
  previewFeeArrangement,
  saveFeeArrangement,
  voidBillingReceivable,
} from "./fee-arrangements.js";
import type { FeeArrangementInput, FeeAssessmentInput } from "./schema.js";
import { readBillingState } from "./store.js";

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

async function matter() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-p8-fees-"));
  roots.push(root);
  return root;
}

function arrangement(overrides: Partial<FeeArrangementInput> = {}): FeeArrangementInput {
  return {
    id: randomUUID(), title: "Synthetic hourly agreement", clientName: "Synthetic client A",
    currency: "CNY", mode: "hourly", hourly: { rate: "60.00" }, fixed: null, contingency: null,
    signedOn: "2026-03-01", notes: "Synthetic test data", ...overrides,
  };
}

function assessment(arrangementId: string, expectedRevision: number, overrides: Partial<FeeAssessmentInput> = {}): FeeAssessmentInput {
  return {
    id: randomUUID(), expectedRevision, arrangementId, description: "Synthetic service",
    issuedOn: "2026-03-02", dueOn: "2026-03-10", totalMinutes: 60, completedStageIds: [],
    resultAmount: "0.00", triggerMet: false, referenceRealizedAmount: null, otherServiceFees: "0.00",
    ...overrides,
  };
}

test("P8: reading a new matter returns empty billing without creating metadata", async () => {
  const root = await matter();
  expect(await readBillingState(root)).toEqual({
    version: 1, revision: 0, arrangements: [], arrangementHistory: [], terminations: [], credits: [], receivables: [], fapiao: [], payments: [],
  });
  expect(await readdir(root)).toEqual([]);
});

test("P8: cumulative assessments add only the difference and preserve signed term snapshots", async () => {
  const root = await matter();
  const terms = arrangement();
  await saveFeeArrangement(root, { expectedRevision: 0, arrangement: terms });
  const firstRequest = assessment(terms.id, 1);
  const first = await assessFeeArrangement(root, firstRequest, "CN-34");
  expect(first.revision).toBe(2);
  expect(first.receivables[0]).toMatchObject({
    amount: "60.00", arrangementRevision: 1,
    calculation: { total: "60.00", previouslyAssessed: "0.00" },
  });
  expect(await assessFeeArrangement(root, { ...firstRequest, expectedRevision: 0 }, "CN-34")).toEqual(first);

  await saveFeeArrangement(root, { expectedRevision: 2, arrangement: { ...terms, title: "Synthetic revised title" } });
  const nextRequest = assessment(terms.id, 3, { totalMinutes: 120, issuedOn: "2026-03-03" });
  expect(await previewFeeArrangement(root, nextRequest, "CN-34")).toMatchObject({
    total: "120.00", previouslyAssessed: "60.00", incrementalAmount: "60.00",
  });
  expect((await readBillingState(root)).revision).toBe(3);
  const next = await assessFeeArrangement(root, nextRequest, "CN-34");
  expect(next.revision).toBe(4);
  expect(next.receivables.map(item => item.amount)).toEqual(["60.00", "60.00"]);
  expect(next.receivables[0]?.arrangementSnapshot.title).toBe(terms.title);
  expect(next.receivables[1]?.arrangementSnapshot.title).toBe("Synthetic revised title");
  expect(await readBillingState(root)).toEqual(next);
});

test("P8: duplicate IDs, zero increments and backdated assessments preserve the saved ledger", async () => {
  const root = await matter();
  const terms = arrangement();
  await saveFeeArrangement(root, { expectedRevision: 0, arrangement: terms });
  const request = assessment(terms.id, 1);
  const saved = await assessFeeArrangement(root, request, "CN-34");
  await expect(assessFeeArrangement(root, { ...request, expectedRevision: 2, totalMinutes: 120 }, "CN-34"))
    .rejects.toMatchObject({ status: 409, code: "billing_duplicate_id" });
  await expect(assessFeeArrangement(root, assessment(terms.id, 2), "CN-34"))
    .rejects.toMatchObject({ status: 400, code: "fee_no_increment" });
  await expect(assessFeeArrangement(root, assessment(terms.id, 2, { totalMinutes: 120, issuedOn: "2026-03-01" }), "CN-34"))
    .rejects.toMatchObject({ status: 400, code: "fee_date_order" });
  expect(await readBillingState(root)).toEqual(saved);
});

test("P8: fixed stages reject duplicate and foreign selections and hourly usage", async () => {
  const root = await matter();
  const terms = arrangement({
    mode: "fixed", hourly: null,
    fixed: { scope: "stages", stages: [
      { id: "prepare", title: "Synthetic preparation", amount: "20.00" },
      { id: "hearing", title: "Synthetic hearing", amount: "30.00" },
    ] },
  });
  const saved = await saveFeeArrangement(root, { expectedRevision: 0, arrangement: terms });
  const request = assessment(terms.id, 1, { totalMinutes: 0, completedStageIds: ["prepare", "hearing"] });
  expect(await previewFeeArrangement(root, request, "CN-34")).toMatchObject({ total: "50.00", incrementalAmount: "50.00" });
  for (const completedStageIds of [["prepare", "prepare"], ["other-matter-stage"]]) {
    await expect(assessFeeArrangement(root, { ...request, completedStageIds }, "CN-34"))
      .rejects.toMatchObject({ status: 400, code: "fee_stage" });
  }
  await expect(assessFeeArrangement(root, { ...request, totalMinutes: 1 }, "CN-34"))
    .rejects.toMatchObject({ status: 400, code: "fee_usage" });
  expect(await readBillingState(root)).toEqual(saved);
});

test("P8: money and minute schema boundaries reject invalid input before creating a ledger", async () => {
  const root = await matter();
  const terms = arrangement();
  for (const rate of ["-1.00", "0.001", "01.00", "1000000000000.00", "NaN"]) {
    await expect(saveFeeArrangement(root, { expectedRevision: 0, arrangement: { ...terms, hourly: { rate } } })).rejects.toThrow();
  }
  expect((await readBillingState(root)).revision).toBe(0);
  await saveFeeArrangement(root, { expectedRevision: 0, arrangement: terms });
  for (const totalMinutes of [-1, 0.5, 100_000_001]) {
    await expect(assessFeeArrangement(root, assessment(terms.id, 1, { totalMinutes }), "CN-34")).rejects.toThrow();
  }
  const oneMinute = await assessFeeArrangement(root, assessment(terms.id, 1, { totalMinutes: 1 }), "CN-34");
  expect(oneMinute.receivables[0]?.amount).toBe("1.00");
  expect(oneMinute.revision).toBe(2);
});

test("P8: competing writers sharing a revision cannot lose the successful agreement", async () => {
  const root = await matter();
  const first = arrangement({ title: "Synthetic concurrent A" });
  const second = arrangement({ title: "Synthetic concurrent B" });
  const results = await Promise.allSettled([
    saveFeeArrangement(root, { expectedRevision: 0, arrangement: first }),
    saveFeeArrangement(root, { expectedRevision: 0, arrangement: second }),
  ]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(results.filter(result => result.status === "rejected")).toHaveLength(1);
  for (const result of results) {
    if (result.status === "rejected") {
      expect(result.reason).toMatchObject({ status: 409, code: "billing_revision_conflict", details: { currentRevision: 1 } });
    } else {
      expect(await readBillingState(root)).toEqual(result.value);
    }
  }
  const saved = await readBillingState(root);
  expect(saved.revision).toBe(1);
  expect(saved.arrangements).toHaveLength(1);
});

test("P8: simultaneous identical assessment retries create one receivable and one revision", async () => {
  const root = await matter();
  const terms = arrangement();
  await saveFeeArrangement(root, { expectedRevision: 0, arrangement: terms });
  const request = assessment(terms.id, 1);
  const [first, retry] = await Promise.all([
    assessFeeArrangement(root, request, "CN-34"),
    assessFeeArrangement(root, request, "CN-34"),
  ]);
  expect(retry).toEqual(first);
  expect(first.revision).toBe(2);
  expect(first.receivables).toHaveLength(1);
  expect(await readBillingState(root)).toEqual(first);
});

test("P8: arrangement IDs and revisions are isolated by matter directory", async () => {
  const firstRoot = await matter();
  const secondRoot = await matter();
  const firstTerms = arrangement();
  const first = await saveFeeArrangement(firstRoot, { expectedRevision: 0, arrangement: firstTerms });
  await expect(assessFeeArrangement(secondRoot, assessment(firstTerms.id, 0), "CN-34"))
    .rejects.toMatchObject({ status: 404, code: "fee_arrangement_missing" });
  expect((await readBillingState(secondRoot)).revision).toBe(0);
  await saveFeeArrangement(secondRoot, {
    expectedRevision: 0,
    arrangement: { ...firstTerms, clientName: "Synthetic client B", hourly: { rate: "90.00" } },
  });
  const second = await assessFeeArrangement(secondRoot, assessment(firstTerms.id, 1), "CN-34");
  expect(second.receivables[0]?.amount).toBe("90.00");
  expect(second.receivables[0]?.arrangementSnapshot.clientName).toBe("Synthetic client B");
  expect(await readBillingState(firstRoot)).toEqual(first);
});

test("P8: correction proceeds from the last unused receivable and preserves original calculations", async () => {
  const root = await matter();
  const terms = arrangement();
  await saveFeeArrangement(root, { expectedRevision: 0, arrangement: terms });
  const firstRequest = assessment(terms.id, 1);
  await assessFeeArrangement(root, firstRequest, "CN-34");
  const secondRequest = assessment(terms.id, 2, { totalMinutes: 120, issuedOn: "2026-03-03" });
  const assessed = await assessFeeArrangement(root, secondRequest, "CN-34");
  await expect(voidBillingReceivable(root, { expectedRevision: 3, id: firstRequest.id, reason: "Synthetic correction" }))
    .rejects.toMatchObject({ status: 400, code: "fee_receivable_order" });
  await expect(voidBillingReceivable(root, { expectedRevision: 3, id: secondRequest.id, reason: "   " }))
    .rejects.toMatchObject({ status: 400, code: "fee_void_reason" });
  expect(await readBillingState(root)).toEqual(assessed);
  const corrected = await voidBillingReceivable(root, { expectedRevision: 3, id: secondRequest.id, reason: "  Synthetic correction  " });
  expect(corrected.receivables[1]?.voidReason).toBe("Synthetic correction");
  expect(corrected.receivables[1]?.voidedAt).toEqual(expect.any(String));
  expect(corrected.receivables[1]?.calculation).toEqual(assessed.receivables[1]?.calculation);
  expect(await voidBillingReceivable(root, { expectedRevision: 0, id: secondRequest.id, reason: "Synthetic correction" })).toEqual(corrected);
  expect(await previewFeeArrangement(root, assessment(terms.id, 4, { totalMinutes: 120 }), "CN-34"))
    .toMatchObject({ total: "120.00", previouslyAssessed: "60.00", incrementalAmount: "60.00" });
});

test("P8: malformed billing metadata is not silently replaced by an empty ledger", async () => {
  const root = await matter();
  const directory = join(root, ".legalwork", "lexorder");
  await mkdir(directory, { recursive: true });
  const path = join(directory, "billing.json");
  const original = "{\"version\":1,\"revision\":3,\"arrangements\":\"damaged\"}\n";
  await writeFile(path, original);
  await expect(readBillingState(root)).rejects.toThrow();
  await expect(saveFeeArrangement(root, { expectedRevision: 3, arrangement: arrangement() })).rejects.toThrow();
  expect(await readFile(path, "utf8")).toBe(original);
});
