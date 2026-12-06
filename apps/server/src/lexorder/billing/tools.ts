import { z } from "zod";
import {
  BillingPaymentInputSchema, BillingReconcileInputSchema, FeeAssessmentInputSchema,
  FapiaoActionInputSchema, FapiaoRequestInputSchema, SaveFeeArrangementSchema,
} from "./schema.js";

export const VoidBillingReceivableSchema = z.strictObject({
  expectedRevision: z.number().int().nonnegative(), id: z.uuid(), reason: z.string().trim().min(1).max(2000),
});
export const FeeArrangementToolSchema = z.discriminatedUnion("operation", [
  z.strictObject({ operation: z.literal("read") }),
  z.strictObject({ operation: z.literal("save"), input: SaveFeeArrangementSchema }),
  z.strictObject({ operation: z.literal("quote"), input: FeeAssessmentInputSchema }),
  z.strictObject({ operation: z.literal("assess"), input: FeeAssessmentInputSchema }),
  z.strictObject({ operation: z.literal("payment"), input: BillingPaymentInputSchema }),
  z.strictObject({ operation: z.literal("reconcile"), input: BillingReconcileInputSchema }),
  z.strictObject({ operation: z.literal("void-receivable"), input: VoidBillingReceivableSchema }),
]);
export const FapiaoToolSchema = z.discriminatedUnion("operation", [
  z.strictObject({ operation: z.literal("read") }),
  z.strictObject({ operation: z.literal("request"), input: FapiaoRequestInputSchema }),
  z.strictObject({ operation: z.literal("action"), input: FapiaoActionInputSchema }),
]);
export const FinanceLedgerToolSchema = z.strictObject({ asOf: z.iso.date().optional() });

export function feeToolRequest(input: z.infer<typeof FeeArrangementToolSchema>): { method: "GET" | "POST" | "PUT"; suffix: string; body?: unknown } {
  switch (input.operation) {
    case "read": return { method: "GET", suffix: "/billing" };
    case "save": return { method: "POST", suffix: "/billing/arrangements", body: input.input };
    case "quote": return { method: "POST", suffix: "/billing/quote", body: input.input };
    case "assess": return { method: "POST", suffix: "/billing/assess", body: input.input };
    case "payment": return { method: "POST", suffix: "/billing/payments", body: input.input };
    case "reconcile": return { method: "PUT", suffix: "/billing/reconciliation", body: input.input };
    case "void-receivable": return { method: "POST", suffix: "/billing/receivables/void", body: input.input };
  }
}

export function fapiaoToolRequest(input: z.infer<typeof FapiaoToolSchema>): { method: "GET" | "POST"; suffix: string; body?: unknown } {
  switch (input.operation) {
    case "read": return { method: "GET", suffix: "/billing" };
    case "request": return { method: "POST", suffix: "/billing/fapiao", body: input.input };
    case "action": return { method: "POST", suffix: "/billing/fapiao/action", body: input.input };
  }
}

