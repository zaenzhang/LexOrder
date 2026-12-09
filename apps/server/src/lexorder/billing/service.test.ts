import { afterEach, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import type { WorkspaceInfo } from "../../types.js";
import { assessFeeArrangement, saveFeeArrangement, voidBillingReceivable } from "./fee-arrangements.js";
import { formatChineseInvoiceAmount, renderChineseInvoice, type ChineseInvoiceInput } from "./invoice-template.js";
import type { FeeArrangementInput } from "./schema.js";
import { exportBillingInvoice } from "./service.js";
import { writeBillingSettings } from "./settings.js";
import { readBillingState } from "./store.js";
import { creditBillingReceivable } from "./adjustments.js";

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-p8-invoice-"));
  roots.push(root);
  const workspace: WorkspaceInfo = {
    id: randomUUID(), name: "Synthetic matter", path: root, preset: "default", workspaceType: "local",
  };
  return { root, workspace, config: { configPath: join(root, "profile", "config.json") } };
}

async function receivable(root: string, overrides: Partial<FeeArrangementInput> = {}) {
  const current = await readBillingState(root);
  const terms: FeeArrangementInput = {
    id: randomUUID(), title: "Synthetic fee agreement", clientName: "Synthetic client & partner", currency: "CNY",
    mode: "hourly", hourly: { rate: "60.00" }, fixed: null, contingency: null, signedOn: "2026-03-01", notes: "",
    ...overrides,
  };
  await saveFeeArrangement(root, { expectedRevision: current.revision, arrangement: terms });
  const id = randomUUID();
  await assessFeeArrangement(root, {
    id, expectedRevision: current.revision + 1, arrangementId: terms.id, description: "Synthetic service <A>",
    issuedOn: "2026-03-02", dueOn: null, totalMinutes: 60, completedStageIds: [], resultAmount: "0.00",
    triggerMet: false, referenceRealizedAmount: null, otherServiceFees: "0.00",
  }, "CN-34");
  return id;
}

function request(receivableIds: string[], clientName = "Synthetic client & partner") {
  return { receivableIds, number: "SYNTHETIC-BILL-001", date: "2026-03-03", clientName, clientAddress: "Synthetic address" };
}

test("P8: exporting an actual DOCX uses selected receivables, escapes text and does not record money or tax facts", async () => {
  const { root, config, workspace } = await fixture();
  const first = await receivable(root);
  const second = await receivable(root);
  await writeBillingSettings(config, {
    firmName: "Synthetic law firm", accountName: "Synthetic payee", bankName: "Synthetic bank", bankAccount: "SYNTHETIC-ACCOUNT",
  });
  const before = await readBillingState(root);
  const result = await exportBillingInvoice(config, workspace, request([first, second]));
  expect(result.filename).toBe("法律服务账单-2026-03-03.docx");
  expect(result.contentType).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  const document = unzipSync(Buffer.from(result.base64, "base64"))["word/document.xml"];
  if (!document) throw new Error("Expected a Word document in the generated invoice");
  const xml = strFromU8(document);
  expect(xml).toContain("SYNTHETIC-BILL-001");
  expect(xml).toContain("Synthetic client &amp; partner");
  expect(xml).toContain("Synthetic service &lt;A");
  expect(xml).toContain("120.00");
  expect(xml).not.toContain("{{");
  expect(await readBillingState(root)).toEqual(before);
  expect(before.payments).toEqual([]);
  expect(before.fapiao).toEqual([]);
});

test("Word bill applies only credits effective on its date and retains original gross context", async () => {
  const { root, config, workspace } = await fixture();
  const id = await receivable(root);
  await writeBillingSettings(config, { firmName: "Synthetic firm", accountName: "Synthetic payee", bankName: "Synthetic bank", bankAccount: "QA-ACCOUNT" });
  const state = await creditBillingReceivable(root, { id: randomUUID(), expectedRevision: 2, receivableId: id, amount: "10.00", occurredOn: "2026-03-04", reason: "Synthetic credit" });
  const later = await exportBillingInvoice(config, workspace, { ...request([id]), date: "2026-03-04" });
  const xml = strFromU8(unzipSync(Buffer.from(later.base64, "base64"))["word/document.xml"]);
  expect(xml).toContain("50.00");
  expect(xml).toContain("原应收 60.00；已冲减 10.00");
  const prior = await exportBillingInvoice(config, workspace, request([id]));
  expect(strFromU8(unzipSync(Buffer.from(prior.base64, "base64"))["word/document.xml"])).not.toContain("已冲减");
  expect(await readBillingState(root)).toEqual(state);
});

test("P8: duplicate, voided and other-matter receivable selections cannot be exported", async () => {
  const first = await fixture();
  const second = await fixture();
  const id = await receivable(first.root);
  await expect(exportBillingInvoice(first.config, first.workspace, request([id, id])))
    .rejects.toMatchObject({ status: 400, code: "billing_invoice_duplicates" });
  await expect(exportBillingInvoice(second.config, second.workspace, request([id])))
    .rejects.toMatchObject({ status: 404, code: "billing_invoice_receivable" });
  const corrected = await voidBillingReceivable(first.root, { expectedRevision: 2, id, reason: "Synthetic correction" });
  await expect(exportBillingInvoice(first.config, first.workspace, request([id])))
    .rejects.toMatchObject({ status: 404, code: "billing_invoice_receivable" });
  expect(await readBillingState(first.root)).toEqual(corrected);
  expect((await readBillingState(second.root)).revision).toBe(0);
});

test("P8: an invoice requires one client, one currency and configured collection details", async () => {
  const { root, config, workspace } = await fixture();
  const first = await receivable(root);
  const euro = await receivable(root, { currency: "EUR" });
  const otherClient = await receivable(root, { clientName: "Synthetic other client" });
  const before = await readBillingState(root);
  await expect(exportBillingInvoice(config, workspace, request([first, euro])))
    .rejects.toMatchObject({ status: 400, code: "billing_invoice_currency" });
  await expect(exportBillingInvoice(config, workspace, request([first, otherClient])))
    .rejects.toMatchObject({ status: 400, code: "billing_invoice_client" });
  await expect(exportBillingInvoice(config, workspace, request([first], "Synthetic wrong heading")))
    .rejects.toMatchObject({ status: 400, code: "billing_invoice_client" });
  await expect(exportBillingInvoice(config, workspace, request([first])))
    .rejects.toMatchObject({ status: 400, code: "billing_invoice_settings" });
  await expect(exportBillingInvoice(config, workspace, request([]))).rejects.toThrow();
  expect(await readBillingState(root)).toEqual(before);
});

test("P8: invoice formatting preserves the last fen and mismatched totals fail before rendering", async () => {
  expect(formatChineseInvoiceAmount("999999999999.99", "CNY")).toContain("999,999,999,999.99");
  const invalidTotal: ChineseInvoiceInput = {
    number: "SYNTHETIC-BILL-002", date: "2026-03-03", firmName: "Synthetic law firm", clientName: "Synthetic client",
    clientAddress: "", caseName: "Synthetic matter", currency: "CNY", accountName: "Synthetic payee", bankName: "Synthetic bank",
    bankAccount: "SYNTHETIC-ACCOUNT", lines: [
      { date: "2026-03-02", description: "Synthetic service A", amount: "0.10" },
      { date: "2026-03-02", description: "Synthetic service B", amount: "0.20" },
    ], totalAmount: "0.31",
  };
  await expect(renderChineseInvoice(invalidTotal))
    .rejects.toMatchObject({ status: 422, code: "lexorder_invoice_total_mismatch" });
});
