import { z } from "zod";
import { LegalJurisdictionSchema } from "./lexorder-legal-context.js";

/** This preference suggests resources outside a matter; it never changes a matter. */
export const PersonalLegalPreferenceUpdateSchema = z.strictObject({
  forum: LegalJurisdictionSchema.nullable(),
  hasOwnForum: z.boolean(),
  expectedRevision: z.number().int().nonnegative().safe(),
});
export type PersonalLegalPreferenceUpdate = z.infer<typeof PersonalLegalPreferenceUpdateSchema>;

export const PersonalLegalPreferenceViewSchema = z.object({
  forum: LegalJurisdictionSchema.nullable(),
  hasOwnForum: z.boolean(),
  source: z.enum(["personal", "organization", "product"]),
  revision: z.number().int().nonnegative().safe(),
  writable: z.boolean(),
  reason: z.string().nullable(),
});
export type PersonalLegalPreferenceView = z.infer<typeof PersonalLegalPreferenceViewSchema>;
