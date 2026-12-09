import { z } from "zod";

const id = z.string().regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/);
const ids = z.array(id).optional();

/** What a jurisdiction turns on across the app. Every list names existing IDs; none installs content by itself. */
export const JurisdictionPracticeSchema = z.strictObject({
  matterTemplate: id.optional(),
  reviewPacks: ids,
  deadlineSkills: ids,
  skills: ids,
  researchSources: ids,
  documentStyles: ids,
  homeStarters: ids,
  projectEntries: ids,
});
export type JurisdictionPractice = z.infer<typeof JurisdictionPracticeSchema>;

export const EffectiveJurisdictionSourceSchema = z.enum(["matter", "personal", "organization", "product", "selected"]);

export const JurisdictionProfileViewSchema = z.object({
  jurisdiction: z.string().min(1),
  source: EffectiveJurisdictionSourceSchema,
  timeZone: z.string().nullable(),
  practice: JurisdictionPracticeSchema,
  /** Items other jurisdictions list that this one does not. They stay installed and only hide. */
  hidden: JurisdictionPracticeSchema,
});
export type JurisdictionProfileView = z.infer<typeof JurisdictionProfileViewSchema>;
