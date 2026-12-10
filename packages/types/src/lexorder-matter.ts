import { z } from "zod";
import { MatterLedgerFieldsSchema } from "@legalwork/types/lexorder-matter-ledger";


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

export const MatterProcedureTypeSchema = z.enum([
  "civil-litigation", "commercial-arbitration", "labor-arbitration",
  "administrative-litigation", "enforcement",
]);
export type MatterProcedureType = z.infer<typeof MatterProcedureTypeSchema>;

const MatterFactsFieldsSchema = z.strictObject({
  parties: z.array(MatterPartySchema),
  caseNumber: field,
  court: field,
  cause: field,
  instance: field,
  judge: field,
  lawyer: field,
  // Keep the existing scalar-field editor's string inference, with enum validation at runtime.
  procedureType: field.refine(value => value === "" || MatterProcedureTypeSchema.safeParse(value).success,
    "请选择有效的程序类型。")
    .describe("程序类型：civil-litigation（民事诉讼）、commercial-arbitration（商事仲裁）、labor-arbitration（劳动仲裁）、administrative-litigation（行政诉讼）、enforcement（执行）；空串清空，省略保留。")
    .optional(),
  ...MatterLedgerFieldsSchema.omit({ ledgerImport: true }).shape,
});
export const MatterFactsPatchSchema = MatterFactsFieldsSchema.partial();
export type MatterFactsPatch = z.infer<typeof MatterFactsPatchSchema>;
export const MatterFactsSchema = MatterFactsFieldsSchema.extend({
  version: z.literal(1),
  ledgerImport: MatterLedgerFieldsSchema.shape.ledgerImport,
});
export type MatterFacts = z.infer<typeof MatterFactsSchema>;
