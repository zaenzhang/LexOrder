import { z } from "zod";

export const LegalJurisdictionSchema = z.enum(["cn-mainland", "cn-hk"]);
export type LegalJurisdiction = z.infer<typeof LegalJurisdictionSchema>;
export const DEFAULT_LEGAL_JURISDICTION: LegalJurisdiction = "cn-mainland";

export const LegalContextInputSchema = z.strictObject({
  forum: LegalJurisdictionSchema.nullable(),
});

export const LegalContextSchema = z.object({
  version: z.literal(1),
  forum: LegalJurisdictionSchema.nullable(),
  governingLaw: z.array(z.string()),
  comparative: z.array(z.string()),
  asOf: z.iso.date().nullable(),
  history: z.array(z.object({
    at: z.iso.datetime(),
    from: LegalJurisdictionSchema.nullable(),
    to: LegalJurisdictionSchema.nullable(),
  })),
});
export type LegalContext = z.infer<typeof LegalContextSchema>;

export const LegalContextViewSchema = z.object({
  context: LegalContextSchema,
  calculationsNeedingReview: z.array(z.object({ id: z.string(), title: z.string() })),
});
export type LegalContextView = z.infer<typeof LegalContextViewSchema>;
