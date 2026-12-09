import { z } from "zod";

/** Decimal major units on the wire; the server calculates with integer minor units. */
export const BillingMoneySchema = z.string().trim().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/, "金额须非负、最多两位小数。")
  .transform(value => { const [whole, fraction = ""] = value.split("."); return whole + "." + fraction.padEnd(2, "0"); });
export const BillingCurrencySchema = z.enum(["CNY", "EUR", "USD", "HKD", "GBP"]);
const text = z.string().trim().max(2000);
const title = z.string().trim().min(1).max(500);
const revision = z.number().int().nonnegative();
const date = z.iso.date();
export const BillingSettingsSchema = z.strictObject({
  version: z.literal(1).default(1), defaultCurrency: BillingCurrencySchema.default("CNY"),
  firmName: text.default(""), firmTaxId: text.default(""), provinceCode: z.string().trim().max(30).default("CN-34"),
  accountName: text.default(""), bankName: text.default(""), bankAccount: text.default(""),
  invoiceItemName: title.default("法律服务费"),
});
export type BillingSettings = z.infer<typeof BillingSettingsSchema>;

export const FeeTierSchema = z.strictObject({ upTo: BillingMoneySchema.nullable(), rateBps: z.number().int().min(0).max(10000) });
export type FeeTier = z.infer<typeof FeeTierSchema>;
export const HourlyFeeTermsSchema = z.strictObject({ rate: BillingMoneySchema });
export const FixedFeeTermsSchema = z.strictObject({
  scope: z.enum(["matter", "stages"]),
  stages: z.array(z.strictObject({ id: z.string().trim().min(1).max(100), title, amount: BillingMoneySchema })).min(1).max(50),
});
export const ContingencyTermsSchema = z.strictObject({
  baseFee: BillingMoneySchema, basis: z.enum(["received", "judgment", "debt-reduction"]),
  triggerCondition: title, tiers: z.array(FeeTierSchema).min(1).max(30),
});
export type ContingencyTerms = z.infer<typeof ContingencyTermsSchema>;
const arrangementFields = {
  id: z.uuid(), title, clientName: title, currency: BillingCurrencySchema,
  mode: z.enum(["hourly", "fixed", "contingency", "mixed"]),
  hourly: HourlyFeeTermsSchema.nullable(), fixed: FixedFeeTermsSchema.nullable(), contingency: ContingencyTermsSchema.nullable(),
  signedOn: date.nullable(), notes: text,
};
export const FeeArrangementInputSchema = z.strictObject(arrangementFields).superRefine((value, ctx) => {
  const kinds = [value.hourly && "hourly", value.fixed && "fixed", value.contingency && "contingency"].filter(Boolean);
  if (value.mode === "mixed" ? kinds.length < 2 : kinds.length !== 1 || kinds[0] !== value.mode)
    ctx.addIssue({ code: "custom", message: "收费方式与计费条款不一致。" });
  if (value.fixed && new Set(value.fixed.stages.map(stage => stage.id)).size !== value.fixed.stages.length)
    ctx.addIssue({ code: "custom", path: ["fixed", "stages"], message: "收费阶段编号不能重复。" });
  if (value.fixed?.scope === "matter" && value.fixed.stages.length !== 1)
    ctx.addIssue({ code: "custom", path: ["fixed", "stages"], message: "整案按件收费应填写一个整案项目。" });
});
export type FeeArrangementInput = z.infer<typeof FeeArrangementInputSchema>;
export const FeeArrangementSchema = FeeArrangementInputSchema.safeExtend({ revision, createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() });
export type FeeArrangement = z.infer<typeof FeeArrangementSchema>;
export const SaveFeeArrangementSchema = z.strictObject({ expectedRevision: revision, arrangement: FeeArrangementInputSchema });
export type SaveFeeArrangement = z.infer<typeof SaveFeeArrangementSchema>;

export const TerminateFeeArrangementSchema = z.strictObject({
  id: z.uuid(), expectedRevision: revision, arrangementId: z.uuid(), occurredOn: date, reason: title,
});
export type TerminateFeeArrangement = z.infer<typeof TerminateFeeArrangementSchema>;
export const FeeArrangementTerminationSchema = TerminateFeeArrangementSchema.omit({ expectedRevision: true }).extend({
  arrangementRevision: revision, createdAt: z.iso.datetime(),
});

export const CreditReceivableSchema = z.strictObject({
  id: z.uuid(), expectedRevision: revision, receivableId: z.uuid(), amount: BillingMoneySchema, occurredOn: date, reason: title,
});
export type CreditReceivable = z.infer<typeof CreditReceivableSchema>;
export const BillingReceivableCreditSchema = CreditReceivableSchema.omit({ expectedRevision: true }).extend({
  currency: BillingCurrencySchema, createdAt: z.iso.datetime(), voidedOn: date.nullable(), voidReason: text,
});
export type BillingReceivableCredit = z.infer<typeof BillingReceivableCreditSchema>;
export const VoidReceivableCreditSchema = z.strictObject({
  expectedRevision: revision, id: z.uuid(), occurredOn: date, reason: title,
});
export type VoidReceivableCredit = z.infer<typeof VoidReceivableCreditSchema>;

export const ContingencyCalculationInputSchema = z.strictObject({
  terms: ContingencyTermsSchema, currency: BillingCurrencySchema,
  resultAmount: BillingMoneySchema, triggerMet: z.boolean(),
  referenceRealizedAmount: BillingMoneySchema.nullable(), otherServiceFees: BillingMoneySchema,
  provinceCode: z.string().trim().max(30),
});
export type ContingencyCalculationInput = z.infer<typeof ContingencyCalculationInputSchema>;
export const FeeSliceSchema = z.object({ label: z.string(), base: z.string(), rateBps: z.number().nullable(), amount: z.string(), formula: z.string() });
export type FeeSlice = z.infer<typeof FeeSliceSchema>;
export type BillingBasis = { law: string; article: string; url: string };
export type BillingGuidance = {
  status: "draft"; checkedOn: string;
  national: { id: string; title: string; law: string; article: string; url: string; notes: string[]; tiers: FeeTier[] };
  province: { code: string; name: string; title: string; url: string; notes: string[]; status: "draft"; basis: BillingBasis[] };
  restrictions: { status: "draft"; label: string; basis: BillingBasis[]; notes: string[] }[];
  fapiaoBasis: (BillingBasis & { status: "draft"; notes: string[] })[];
};
export type ContingencyCalculation = {
  status: "draft"; currency: z.infer<typeof BillingCurrencySchema>; basis: ContingencyTerms["basis"];
  triggerMet: boolean; resultAmount: string; baseFee: string; variableFee: string; total: string; slices: FeeSlice[];
  reference: { realizedAmount: string | null; limit: string | null; comparedServiceFees: string; exceeds: boolean | null; slices: FeeSlice[] };
  guidance: BillingGuidance; notes: string[];
};

/** All usage/result values are cumulative for this arrangement, not the current instalment. */
export const FeeAssessmentInputSchema = z.strictObject({
  id: z.uuid(), expectedRevision: revision, arrangementId: z.uuid(),
  description: title, issuedOn: date, dueOn: date.nullable(),
  totalMinutes: z.number().int().min(0).max(100_000_000), completedStageIds: z.array(z.string().min(1).max(100)).max(50),
  resultAmount: BillingMoneySchema, triggerMet: z.boolean(), referenceRealizedAmount: BillingMoneySchema.nullable(),
  otherServiceFees: BillingMoneySchema,
});
export type FeeAssessmentInput = z.infer<typeof FeeAssessmentInputSchema>;
export type FeeQuote = {
  currency: z.infer<typeof BillingCurrencySchema>; lines: FeeSlice[]; total: string;
  previouslyAssessed: string; incrementalAmount: string; contingency: ContingencyCalculation | null; notes: string[];
};
export const BillingReceivableSchema = z.strictObject({
  id: z.uuid(), arrangementId: z.uuid(), arrangementRevision: revision,
  arrangementSnapshot: FeeArrangementSchema,
  description: title, currency: BillingCurrencySchema, amount: BillingMoneySchema,
  issuedOn: date, dueOn: date.nullable(), createdAt: z.iso.datetime(),
  calculation: z.object({ total: BillingMoneySchema, previouslyAssessed: BillingMoneySchema, lines: z.array(FeeSliceSchema), notes: z.array(z.string()) }),
  request: FeeAssessmentInputSchema,
  voidedAt: z.iso.datetime().nullable(), voidReason: text,
});
export type BillingReceivable = z.infer<typeof BillingReceivableSchema>;

export const BillingAllocationSchema = z.strictObject({ targetId: z.uuid(), amount: BillingMoneySchema });
export type BillingAllocation = z.infer<typeof BillingAllocationSchema>;
export const FapiaoRequestInputSchema = z.strictObject({
  id: z.uuid(), expectedRevision: revision, kind: z.enum(["digital-ordinary", "digital-special", "paper-ordinary", "paper-special", "other"]),
  buyerKind: z.enum(["enterprise", "individual", "other"]), buyerTitle: title, buyerTaxId: text,
  sellerTitle: title, sellerTaxId: text, itemName: title, amount: BillingMoneySchema,
  taxRateBps: z.number().int().min(0).max(10000), taxTreatment: z.enum(["taxable", "exempt", "non-taxable"]),
  requestedOn: date, receivables: z.array(BillingAllocationSchema).max(100), notes: text,
}).superRefine((value, ctx) => {
  if (value.buyerKind === "enterprise" && !value.buyerTaxId)
    ctx.addIssue({ code: "custom", path: ["buyerTaxId"], message: "企业购买方请填写纳税人识别号或统一社会信用代码。" });
  if (value.taxTreatment !== "taxable" && value.taxRateBps !== 0)
    ctx.addIssue({ code: "custom", path: ["taxRateBps"], message: "免税或不征税项目请填零税率并注明原因。" });
});
export type FapiaoRequestInput = z.infer<typeof FapiaoRequestInputSchema>;
export const FapiaoActionInputSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("issue"), expectedRevision: revision, id: z.uuid(), number: title, code: text, issuedOn: date, issuer: text }),
  z.strictObject({ action: z.literal("void"), expectedRevision: revision, id: z.uuid(), reason: title, occurredOn: date }),
  z.strictObject({ action: z.literal("red"), expectedRevision: revision, id: z.uuid(), redId: z.uuid(), number: title, code: text, issuedOn: date, amount: BillingMoneySchema, reason: title }),
]);
export type FapiaoActionInput = z.infer<typeof FapiaoActionInputSchema>;
export const FapiaoRecordSchema = z.strictObject({
  id: z.uuid(), request: FapiaoRequestInputSchema, currency: z.literal("CNY"),
  amount: BillingMoneySchema, netAmount: BillingMoneySchema, taxAmount: BillingMoneySchema,
  status: z.enum(["pending", "issued", "void", "red"]), number: z.string(), code: z.string(), issuedOn: date.nullable(), issuer: z.string(),
  createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
  redRecords: z.array(z.strictObject({ id: z.uuid(), number: title, code: text, issuedOn: date, amount: BillingMoneySchema, reason: title, createdAt: z.iso.datetime() })),
  history: z.array(z.strictObject({ action: z.enum(["request", "issue", "void", "red"]), at: z.iso.datetime(), occurredOn: date, note: z.string() })),
});
export type FapiaoRecord = z.infer<typeof FapiaoRecordSchema>;

export const BillingPaymentInputSchema = z.strictObject({
  id: z.uuid(), expectedRevision: revision, direction: z.enum(["receipt", "refund"]), refundOf: z.uuid().nullable(),
  amount: BillingMoneySchema, currency: BillingCurrencySchema, receivedOn: date, payer: title, reference: text, notes: text,
  receivables: z.array(BillingAllocationSchema).max(100), fapiao: z.array(BillingAllocationSchema).max(100),
});
export type BillingPaymentInput = z.infer<typeof BillingPaymentInputSchema>;
export const BillingPaymentSchema = BillingPaymentInputSchema.extend({ createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() });
export type BillingPayment = z.infer<typeof BillingPaymentSchema>;
export const BillingReconcileInputSchema = z.strictObject({
  expectedRevision: revision, paymentId: z.uuid(), receivables: z.array(BillingAllocationSchema).max(100), fapiao: z.array(BillingAllocationSchema).max(100),
  relatedPayments: z.array(z.strictObject({
    paymentId: z.uuid(), receivables: z.array(BillingAllocationSchema).max(100), fapiao: z.array(BillingAllocationSchema).max(100),
  })).max(100).default([]),
}).superRefine((value, ctx) => {
  const seen = new Set([value.paymentId]);
  value.relatedPayments.forEach((payment, index) => {
    if (seen.has(payment.paymentId)) ctx.addIssue({
      code: "custom", path: ["relatedPayments", index, "paymentId"], message: "同次核销调整不能重复包含同一收退款记录。",
    });
    seen.add(payment.paymentId);
  });
});
export type BillingReconcileInput = z.infer<typeof BillingReconcileInputSchema>;
export const BillingStateSchema = z.strictObject({
  version: z.literal(1), revision,
  arrangements: z.array(FeeArrangementSchema).max(1000), receivables: z.array(BillingReceivableSchema).max(10000),
  fapiao: z.array(FapiaoRecordSchema).max(10000), payments: z.array(BillingPaymentSchema).max(10000),
  arrangementHistory: z.array(FeeArrangementSchema).max(10000).default([]),
  terminations: z.array(FeeArrangementTerminationSchema).max(1000).default([]),
  credits: z.array(BillingReceivableCreditSchema).max(10000).default([]),
});
export type BillingState = z.infer<typeof BillingStateSchema>;
export type BillingReconciliation = {
  receivables: { id: string; amount: string; allocated: string; outstanding: string; overdueDays: number | null }[];
  fapiao: { id: string; issued: string; allocated: string; outstanding: string; overAllocated: string; status: "pending" | "void" | "unpaid" | "partial" | "settled" | "review" }[];
  unallocatedPayments: { id: string; currency: string; receivableBalance: string; fapiaoBalance: string }[];
};
export type BillingCaseView = { state: BillingState; reconciliation: BillingReconciliation; settings: BillingSettings; guidance: BillingGuidance };
export type FinanceAging = { undated: string; notDue: string; days1to30: string; days31to60: string; days61to90: string; over90: string };
export type FinanceLedgerRow = {
  workspaceId: string; name: string; caseNumber: string; clientNames: string[]; currency: string;
  receivable: string; invoiced: string; received: string; allocated: string; outstanding: string; unallocated: string;
  overdueDays: number | null; aging: FinanceAging; notes: string[];
};
export type FinanceLedgerResponse = {
  asOf: string; rows: FinanceLedgerRow[]; totals: (Omit<FinanceLedgerRow, "workspaceId" | "name" | "caseNumber" | "clientNames" | "overdueDays" | "notes">)[];
  issues: { workspaceId: string; name: string; message: string }[];
};
export type BillingFileDownload = { filename: string; contentType: string; base64: string };
