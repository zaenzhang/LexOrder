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

/** Who last decided whether a profile-listed resource is present. Only auto-* states are changed by alignment. */
export const JurisdictionActivationStateSchema = z.enum(["auto-enabled", "auto-hidden", "user-enabled", "user-hidden"]);
export type JurisdictionActivationState = z.infer<typeof JurisdictionActivationStateSchema>;
export const JurisdictionActivationKindSchema = z.enum(["deadlineSkills", "skills", "reviewPacks"]);
export type JurisdictionActivationKind = z.infer<typeof JurisdictionActivationKindSchema>;

export const JurisdictionActivationViewSchema = z.object({
  jurisdiction: z.string().min(1),
  /** The last alignment: when it ran and why it failed, if it did. */
  lastRun: z.object({ at: z.string(), jurisdiction: z.string(), error: z.string().nullable() }).nullable(),
  writable: z.boolean(),
  items: z.array(z.object({
    kind: JurisdictionActivationKindSchema,
    id: id,
    /** Listed by the current jurisdiction's profile. */
    listed: z.boolean(),
    visible: z.boolean(),
    state: JurisdictionActivationStateSchema.nullable(),
  })),
});
export type JurisdictionActivationView = z.infer<typeof JurisdictionActivationViewSchema>;

export const JurisdictionActivationToggleSchema = z.strictObject({
  kind: JurisdictionActivationKindSchema, id, visible: z.boolean(),
});
export type JurisdictionActivationToggle = z.infer<typeof JurisdictionActivationToggleSchema>;
