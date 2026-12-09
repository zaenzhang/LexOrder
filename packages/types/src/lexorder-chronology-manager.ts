/** The later Goose R20 manager's view contract, backed by this host's case fact record. */
import { z } from "zod";

const text = z.string().trim().min(1), revision = z.int().nonnegative();
const sha256 = z.string().regex(/^[a-f0-9]{64}$/u);
export const chronologyViewLimits = { rules: 12, ids: 1000, bytes: 65536 };
export const ChronologyManagerEventTypeSchema = z.enum(["correspondence", "meeting", "contract_change", "payment", "delivery_performance", "notice_demand", "ruling", "procedural_step", "other"]);
export type ChronologyEventType = z.infer<typeof ChronologyManagerEventTypeSchema>;
export const ChronologyReviewStateSchema = z.enum(["needs_review", "confirmed", "disputed", "rejected"]);
export type ChronologyReviewState = z.infer<typeof ChronologyReviewStateSchema>;
export const ChronologyFixedMaterialSchema = z.strictObject({ materialId: text.max(4000), versionId: text.max(4000), sha256 });
export type ChronologyFixedMaterial = z.infer<typeof ChronologyFixedMaterialSchema>;
export const ChronologyViewRuleSchema = z.discriminatedUnion("field", [
  z.strictObject({ field: z.literal("type"), op: z.enum(["in", "not_in"]), values: z.array(ChronologyManagerEventTypeSchema).min(1).max(9) }),
  z.strictObject({ field: z.literal("date"), op: z.literal("intersects"), window: z.strictObject({ from: z.iso.date(), to: z.iso.date() }) }),
  z.strictObject({ field: z.literal("material"), op: z.enum(["in", "not_in"]), values: z.array(ChronologyFixedMaterialSchema).min(1).max(1000) }),
  z.strictObject({ field: z.literal("reviewState"), op: z.enum(["in", "not_in"]), values: z.array(ChronologyReviewStateSchema).min(1).max(4) }),
  z.strictObject({ field: z.literal("isKey"), op: z.literal("eq"), value: z.boolean() }),
  z.strictObject({ field: z.literal("keyword"), op: z.literal("contains"), value: text.max(1000) }),
]);
export type ChronologyViewRule = z.infer<typeof ChronologyViewRuleSchema>;
export const ChronologyViewDraftSchema = z.strictObject({ name: text.max(200), focus: z.string().max(4000), mode: z.enum(["rules", "manual", "focus_pick"]),
  rules: z.array(ChronologyViewRuleSchema).max(chronologyViewLimits.rules), match: z.enum(["all", "any"]),
  includeEventIds: z.array(sha256).max(chronologyViewLimits.ids), excludeEventIds: z.array(sha256).max(chronologyViewLimits.ids),
}).refine(value => value.includeEventIds.length + value.excludeEventIds.length <= chronologyViewLimits.ids
  && new TextEncoder().encode(JSON.stringify(value)).byteLength <= chronologyViewLimits.bytes, "chronology.views.limit_exceeded");
export type ChronologyViewDraft = z.infer<typeof ChronologyViewDraftSchema>;
export type ChronologyViewMatch = ChronologyViewDraft["match"];
export type ChronologyViewMode = ChronologyViewDraft["mode"];
const viewCounts = z.strictObject({ total: revision, needsReview: revision, key: revision });
export const ChronologyViewListItemSchema = ChronologyViewDraftSchema.safeExtend({ viewId: z.uuid(), viewRevision: revision, deleted: z.boolean(), counts: viewCounts });
export type ChronologyViewListItem = z.infer<typeof ChronologyViewListItemSchema>;
export const ChronologyViewListResponseSchema = z.strictObject({ caseId: text, chronologyId: text, revision, views: z.array(ChronologyViewListItemSchema), outsideCount: revision });
export type ChronologyViewListResponse = z.infer<typeof ChronologyViewListResponseSchema>;
export const ChronologyCountsSchema = z.strictObject({ total: revision, dated: revision, undated: revision, pending: revision, needsReview: revision, confirmed: revision,
  disputed: revision, rejected: revision, key: revision, materialCount: revision, materialVersionCount: revision });
export type ChronologyCounts = z.infer<typeof ChronologyCountsSchema>;
export const ChronologySummarySchema = z.strictObject({ chronologyId: text, title: z.string(), revision, allCounts: ChronologyCountsSchema, updatedAt: z.string() });
export type ChronologySummary = z.infer<typeof ChronologySummarySchema>;
export const ChronologyPrimaryResponseSchema = z.strictObject({ caseId: text, revision, primaryChronologyId: text.nullable(), archivedChronologyIds: z.array(text),
  timelines: z.array(ChronologySummarySchema), unresolvedCounts: z.record(z.string(), revision) });
export type ChronologyPrimaryResponse = z.infer<typeof ChronologyPrimaryResponseSchema>;
export type ChronologyPrimaryAction = "set" | "archive" | "unarchive";
export const ChronologyMaterialStatusRowSchema = z.strictObject({ material: ChronologyFixedMaterialSchema,
  inclusion: z.enum(["included", "excluded", "not_yet", "superseded"]), readState: z.enum(["read", "partial", "processed_unproposed", "unread", "needs_ocr", "skipped_notice"]),
  generation: revision, eventCount: revision, reason: z.string().nullable().optional(), supersededBy: z.string().nullable().optional(),
  coverage: z.array(z.strictObject({ totalItems: revision, completedItems: revision, totalCandidates: revision, processedCandidates: revision, purpose: z.string(), runId: z.string(), parseRunId: z.string().nullable().optional() })),
  warnings: z.array(z.object({ code: z.string(), message: z.string(), messageKey: z.string().optional() })).optional(),
});
export type ChronologyMaterialStatusRow = z.infer<typeof ChronologyMaterialStatusRowSchema>;
export const ChronologyManagerMaterialSchema = ChronologyMaterialStatusRowSchema.extend({ name: z.string(), path: text.max(4000), currentSha256: sha256.nullable() });
export type ChronologyManagerMaterial = z.infer<typeof ChronologyManagerMaterialSchema>;
export const ChronologyManagerEventSchema = z.strictObject({ eventId: sha256, title: z.string(), dateDisplay: z.string(), type: ChronologyManagerEventTypeSchema, reviewState: ChronologyReviewStateSchema, isKey: z.boolean() });
export type ChronologyEventRow = z.infer<typeof ChronologyManagerEventSchema>;
export const ChronologyManagerReviewSchema = z.strictObject({ eventId: sha256, contentHash: sha256, materialVersionId: text, flag: z.enum(["source_superseded", "possible_duplicate", "possible_conflict"]),
  relatedEventIds: z.array(sha256), comparisonDigest: sha256, basis: z.string(), sourcePinIds: z.array(z.string()),
  title: z.string(), date: z.string(), materialName: z.string(), related: z.array(z.strictObject({ eventId: sha256, title: z.string(), date: z.string() })),
  sources: z.array(z.strictObject({ name: z.string(), page: z.int().positive().optional(), paragraph: z.int().positive().optional() })),
});
export type ChronologyManagerReview = z.infer<typeof ChronologyManagerReviewSchema>;
export const ChronologyManagerSnapshotSchema = z.strictObject({ caseId: text, revision, recordRevision: revision,
  primary: ChronologyPrimaryResponseSchema, views: ChronologyViewListResponseSchema, materials: z.array(ChronologyManagerMaterialSchema),
  reviews: z.array(ChronologyManagerReviewSchema), drafts: revision, spreads: z.record(z.string(), z.strictObject({ times: z.array(z.number()), undated: revision })),
  capabilities: z.strictObject({ focusPick: z.literal(false) }),
  unavailableMaterials: z.array(z.strictObject({ path: z.string(), message: z.string() })),
});
export type ChronologyManagerSnapshot = z.infer<typeof ChronologyManagerSnapshotSchema>;
export const ChronologyManagerTopicPutSchema = z.strictObject({ managerRevision: revision, expectedViewRevision: revision, view: ChronologyViewDraftSchema });
export const ChronologyManagerTopicDeleteSchema = z.strictObject({ managerRevision: revision, expectedViewRevision: revision });
export const ChronologyManagerScopeSchema = z.strictObject({ managerRevision: revision, recordRevision: revision,
  changes: z.array(z.strictObject({ material: ChronologyFixedMaterialSchema, included: z.boolean(), reason: text.max(2000) })).min(1).max(1000) });
export const ChronologyManagerRegisterMaterialsSchema = z.strictObject({ managerRevision: revision, recordRevision: revision,
  paths: z.array(text.max(4000)).min(1).max(1000), reason: text.max(2000) });
export const ChronologyManagerAckSchema = z.strictObject({ managerRevision: revision, recordRevision: revision, eventId: sha256, flag: z.enum(["source_superseded", "possible_duplicate", "possible_conflict"]),
  contentHash: sha256, materialVersionId: text, comparisonDigest: sha256, reason: text.max(2000) });
export const ChronologyManagerEventsInputSchema = z.strictObject({ viewId: z.uuid().optional(), outside: z.boolean().optional(), query: z.string().max(1000).optional(),
  draft: ChronologyViewDraftSchema.optional(), cursor: z.string().max(512).optional(), limit: z.int().min(1).max(100).default(20), allIds: z.boolean().optional() })
  .refine(value => Number(Boolean(value.viewId)) + Number(Boolean(value.draft)) + Number(Boolean(value.outside)) <= 1, "请选择单一专题或预览范围。");
export const ChronologyManagerEventsPageSchema = z.strictObject({ items: z.array(ChronologyManagerEventSchema), total: revision, nextCursor: z.string().nullable(),
  eventIds: z.array(sha256), managerRevision: revision, recordRevision: revision });
export type ChronologyManagerEventsPage = z.infer<typeof ChronologyManagerEventsPageSchema>;
/** Original optional engine progress shape. This host reports focusPick:false. */
export interface ChronologyFocusProgress { callsUsed: number; committedBatchIds: string[]; committedCandidateIds: string[]; labelKey: string; maxCalls: number; maxTokens: number;
  remainingCalls: number; remainingTokens?: number | null; status: string; tokensUsed?: number | null; unknownBatchIds: string[]; unprocessedEventIds: string[] }
