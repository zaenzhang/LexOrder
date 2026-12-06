import { z } from "zod";
import { LegalContextUpdateSchema } from "./lexorder-multi-jurisdiction.js";
import type { LegalContext } from "./lexorder-legal-context.js";
import type { OrgPolicyState } from "./org-policy-view.js";

/** Firm defaults seed new matters; they never determine an existing matter's law. */
export const LexorderOrgDefaultsSchema = z.strictObject({
  forum: LegalContextUpdateSchema.shape.forum.optional(),
  governingLaw: LegalContextUpdateSchema.shape.governingLaw,
  comparative: LegalContextUpdateSchema.shape.comparative,
}).refine(value => Object.values(value).some(item => item !== undefined), "请至少设置一项默认法域。");
export type LexorderOrgDefaults = z.infer<typeof LexorderOrgDefaultsSchema>;

export const LexorderInterfaceLanguageSchema = z.enum(["zh", "en", "de"]);
export type LexorderInterfaceLanguage = z.infer<typeof LexorderInterfaceLanguageSchema>;

/** The date belongs to the individual matter, so it is absent from firm defaults. */
export const NewMatterLegalContextChoiceSchema = z.strictObject({
  forum: LegalContextUpdateSchema.shape.forum.optional(),
  governingLaw: LegalContextUpdateSchema.shape.governingLaw,
  comparative: LegalContextUpdateSchema.shape.comparative,
  asOf: LegalContextUpdateSchema.shape.asOf,
});
export type NewMatterLegalContextChoice = z.infer<typeof NewMatterLegalContextChoiceSchema>;
export type NewMatterLegalContext = Pick<LegalContext, "forum" | "governingLaw" | "comparative" | "asOf">;

export const NewMatterLegalContextInitializationSchema = z.strictObject({
  explicit: NewMatterLegalContextChoiceSchema.optional(),
  member: LexorderOrgDefaultsSchema.optional(),
});
export type NewMatterLegalContextInitialization = z.infer<typeof NewMatterLegalContextInitializationSchema>;

export type LexorderOrgDefaultsView = {
  context: LexorderOrgDefaults | null;
  language: { value: LexorderInterfaceLanguage; mode: "default" | "enforced"; locked: boolean } | null;
  orgId: string | null;
  orgName: string | null;
  revision: number;
  state: OrgPolicyState;
  notes: string[];
};

export const LexorderOrgDefaultsViewSchema = z.object({
  context: LexorderOrgDefaultsSchema.nullable(),
  language: z.object({
    value: LexorderInterfaceLanguageSchema, mode: z.enum(["default", "enforced"]), locked: z.boolean(),
  }).nullable(),
  orgId: z.string().nullable(), orgName: z.string().nullable(),
  revision: z.number().int().nonnegative(), state: z.enum(["none", "active", "lapsed"]),
  notes: z.array(z.string()),
}) satisfies z.ZodType<LexorderOrgDefaultsView>;
