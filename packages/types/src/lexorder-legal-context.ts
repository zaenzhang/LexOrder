import { z } from "zod";

// Recording a forum does not imply that a calculator or source collection covers it.
export const LegalJurisdictionSchema = z.enum([
  "cn-mainland", "cn-hk", "DE", "GB-EW", "GB-SCT", "GB-NIR", "GB", "EU",
  "FR", "JP", "SG", "US", "US-FED", "US-CA", "US-NY", "US-DE",
]);
export type LegalJurisdiction = z.infer<typeof LegalJurisdictionSchema>;
export const DEFAULT_LEGAL_JURISDICTION: LegalJurisdiction = "cn-mainland";

// `forum` keeps its existing jurisdiction meaning; the institution is a separate selection.
export const LegalForumKindSchema = z.enum(["court", "arbitration-institution"]);
export const LegalForumDetailsSchema = z.strictObject({
  kind: LegalForumKindSchema,
  institutionId: z.string().trim().max(100).optional(),
  institutionName: z.string().trim().max(500).optional(),
  rulesId: z.string().trim().max(150).optional(),
  rulesVersion: z.string().trim().max(500).optional(),
});
export type LegalForumDetails = z.infer<typeof LegalForumDetailsSchema>;

export const LegalContextInputSchema = z.strictObject({
  forum: LegalJurisdictionSchema.nullable(),
  forumDetails: LegalForumDetailsSchema.nullable().optional(),
});
export type LegalContextInput = z.infer<typeof LegalContextInputSchema>;

export const LegalContextSchema = z.object({
  version: z.literal(1),
  forum: LegalJurisdictionSchema.nullable(),
  forumDetails: LegalForumDetailsSchema.nullable().optional(),
  governingLaw: z.array(z.string()),
  comparative: z.array(z.string()),
  asOf: z.iso.date().nullable(),
  history: z.array(z.object({
    at: z.iso.datetime(),
    from: LegalJurisdictionSchema.nullable(),
    to: LegalJurisdictionSchema.nullable(),
    fromForumDetails: LegalForumDetailsSchema.nullable().optional(),
    toForumDetails: LegalForumDetailsSchema.nullable().optional(),
  })),
});
export type LegalContext = z.infer<typeof LegalContextSchema>;

/** Only facts used by deadline execution belong here; personal defaults and comparison law do not. */
export const DeadlineMatterSnapshotSchema = z.object({
  version: z.literal(1),
  workspaceId: z.string().min(1),
  forum: LegalJurisdictionSchema,
  forumDetails: LegalForumDetailsSchema.nullable(),
  smsFacts: z.object({ caseNumber: z.string(), instance: z.string() }).optional(),
  serviceRecord: z.object({
    id: z.string(), documentName: z.string(), method: z.string(),
    serviceDate: z.iso.date().nullable(), signedDate: z.iso.date().nullable(),
  }).optional(),
});
export type DeadlineMatterSnapshot = z.infer<typeof DeadlineMatterSnapshotSchema>;

export const LegalContextViewSchema = z.object({
  context: LegalContextSchema,
  calculationsNeedingReview: z.array(z.object({ id: z.string(), title: z.string() })),
});
export type LegalContextView = z.infer<typeof LegalContextViewSchema>;
