import { z } from "zod";
import { MatterFactsPatchSchema, MatterPartySchema } from "./lexorder-matter.js";

/** OA transports existing case facts; it does not define a second case model. */
export const OaMatterFieldSchema = z.enum([
  "caseNumber", "court", "cause", "instance", "judge", "lawyer", "parties",
  "procedureType", "receivedDate", "stage", "assignee", "internalNumber", "archiveNumber",
]);
export type OaMatterField = z.infer<typeof OaMatterFieldSchema>;
export const OaFieldValueSchema = z.union([z.string().max(500), z.array(MatterPartySchema).max(500), z.null()]);
export type OaFieldValue = z.infer<typeof OaFieldValueSchema>;
export const OaAuthKindSchema = z.enum(["none", "bearer", "basic", "header", "signature"]);
export type OaAuthKind = z.infer<typeof OaAuthKindSchema>;

const text = z.string().trim().max(2048);
const secret = z.string().max(8192);
const headerName = z.string().regex(/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/).max(100);
const authFields = {
  kind: OaAuthKindSchema,
  username: z.string().max(500).default(""),
  headerName: headerName.default("X-API-Key"),
  keyId: z.string().max(500).default(""),
  signatureHeader: headerName.default("X-OA-Signature"),
  timestampHeader: headerName.default("X-OA-Timestamp"),
};
/** Omit/leave secret empty to keep it when the authentication kind is unchanged. */
export const OaAuthInputSchema = z.strictObject({ ...authFields, secret: secret.optional() });
export type OaAuthInput = z.infer<typeof OaAuthInputSchema>;
export const OaAuthViewSchema = z.strictObject({ ...authFields, configured: z.boolean() });
export type OaAuthView = z.infer<typeof OaAuthViewSchema>;

export const OaSettingsFieldsSchema = z.strictObject({
  enabled: z.boolean(),
  baseUrl: text,
  pushPath: text,
  pullPath: text,
  pushMethod: z.enum(["POST", "PUT", "PATCH"]),
  pushEnabled: z.boolean(),
  pullEnabled: z.boolean(),
  intervalMinutes: z.number().int().min(1).max(1440),
  mappingId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/),
  timeoutSeconds: z.number().int().min(5).max(120),
  maxAttempts: z.number().int().min(1).max(8),
});
export const OaSettingsInputSchema = OaSettingsFieldsSchema.extend({
  expectedRevision: z.number().int().nonnegative(), auth: OaAuthInputSchema,
});
export type OaSettingsInput = z.infer<typeof OaSettingsInputSchema>;
export const OaSettingsViewSchema = OaSettingsFieldsSchema.extend({
  revision: z.number().int().nonnegative(), auth: OaAuthViewSchema,
});
export type OaSettingsView = z.infer<typeof OaSettingsViewSchema>;

const fieldPath = z.string().max(500).refine(value => !value || value.split(".").every(part =>
  part.length > 0 && !["__proto__", "prototype", "constructor"].includes(part)), "字段路径无效。");
export const OaMappingSchema = z.strictObject({
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(1000),
  pullRecordsPath: fieldPath,
  pushRecordPath: fieldPath,
  idPath: fieldPath.refine(Boolean),
  /** Optional cursor pagination. The adapter sends the cursor back as this query parameter. */
  pagination: z.strictObject({
    nextCursorPath: fieldPath.refine(Boolean),
    cursorParameter: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),
  }).optional(),
  fields: z.array(z.strictObject({
    source: fieldPath.refine(Boolean),
    target: OaMatterFieldSchema,
    direction: z.enum(["both", "pull", "push"]).default("both"),
    /** OA value -> case value; unknown values are rejected, never guessed. */
    enum: z.record(z.string().max(500), z.string().max(500)).optional(),
    /** Case value -> OA value; needed when the pull enum is many-to-one. */
    pushEnum: z.record(z.string().max(500), z.string().max(500)).optional(),
  })).min(1).max(50),
});
export type OaMapping = z.infer<typeof OaMappingSchema>;
export const OaMappingInfoSchema = OaMappingSchema.pick({ id: true, name: true, description: true });
export type OaMappingInfo = z.infer<typeof OaMappingInfoSchema>;
export const OaMappingsResponseSchema = z.strictObject({ mappings: z.array(OaMappingInfoSchema) });

export const OaConflictSchema = z.strictObject({
  id: z.uuid(), revision: z.number().int().nonnegative(),
  workspaceId: z.string().min(1).max(200), remoteId: z.string().min(1).max(500),
  field: OaMatterFieldSchema,
  local: OaFieldValueSchema, remote: OaFieldValueSchema, base: OaFieldValueSchema,
  createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
  state: z.enum(["open", "resolved"]), resolution: z.enum(["local", "remote", "equal"]).optional(),
});
export type OaConflict = z.infer<typeof OaConflictSchema>;
export const OaConflictsResponseSchema = z.strictObject({ conflicts: z.array(OaConflictSchema) });
export const OaResolveInputSchema = z.strictObject({
  expectedRevision: z.number().int().nonnegative(), choice: z.enum(["local", "remote"]),
});
export type OaResolveInput = z.infer<typeof OaResolveInputSchema>;

export const OaSyncRecordSchema = z.strictObject({
  id: z.uuid(), at: z.iso.datetime(), direction: z.enum(["push", "pull"]),
  trigger: z.enum(["manual", "scheduled", "change", "retry"]),
  status: z.enum(["success", "partial", "failed", "retrying", "skipped"]),
  workspaceId: z.string().max(200).optional(),
  attempt: z.number().int().nonnegative(),
  message: z.string().max(1000),
  changedFields: z.array(OaMatterFieldSchema), conflictCount: z.number().int().nonnegative(),
  httpStatus: z.number().int().optional(), nextRetryAt: z.iso.datetime().optional(),
});
export type OaSyncRecord = z.infer<typeof OaSyncRecordSchema>;
export const OaHistoryResponseSchema = z.strictObject({ records: z.array(OaSyncRecordSchema).max(20) });
export const OaSyncResultSchema = z.strictObject({ record: OaSyncRecordSchema });
export type OaSyncResult = z.infer<typeof OaSyncResultSchema>;

export const OaUnmatchedSchema = z.strictObject({
  remoteId: z.string().min(1).max(500), facts: MatterFactsPatchSchema,
  reason: z.string().max(500), updatedAt: z.iso.datetime(),
});
export type OaUnmatched = z.infer<typeof OaUnmatchedSchema>;
export const OaUnmatchedResponseSchema = z.strictObject({ records: z.array(OaUnmatchedSchema) });
export const OaBindInputSchema = z.strictObject({
  remoteId: z.string().min(1).max(500), workspaceId: z.string().min(1).max(200),
});
export type OaBindInput = z.infer<typeof OaBindInputSchema>;
export const OaPushInputSchema = z.strictObject({ workspaceId: z.string().min(1).max(200) });
