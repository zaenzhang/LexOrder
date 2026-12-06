import { z } from "zod";
import { MatterLedgerFieldsSchema } from "./lexorder-matter-ledger.js";


export const MatterPartyRoleSchema = z.enum([
  "plaintiff", "defendant", "third-party", "appellant",
  "appellee", "applicant", "respondent",
]);

const name = z.string().trim().min(1).max(500);
const field = z.string().trim().max(500);
export const MatterPartySchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("person"), role: MatterPartyRoleSchema, name }),
  z.strictObject({ type: z.literal("organization"), role: MatterPartyRoleSchema, organizationName: name }),
]);
export type MatterParty = z.infer<typeof MatterPartySchema>;

const MatterFactsFieldsSchema = z.strictObject({
  parties: z.array(MatterPartySchema),
  caseNumber: field,
  court: field,
  cause: field,
  instance: field,
  judge: field,
  lawyer: field,
  ...MatterLedgerFieldsSchema.omit({ ledgerImport: true }).shape,
});
export const MatterFactsPatchSchema = MatterFactsFieldsSchema.partial();
export type MatterFactsPatch = z.infer<typeof MatterFactsPatchSchema>;
export const MatterFactsSchema = MatterFactsFieldsSchema.extend({
  version: z.literal(1),
  ledgerImport: MatterLedgerFieldsSchema.shape.ledgerImport,
});
export type MatterFacts = z.infer<typeof MatterFactsSchema>;
