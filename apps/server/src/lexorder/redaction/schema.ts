import { z } from "zod";
import type { RedactionApplyRequest, RedactionPreview, RedactionPreviewRequest, RedactionRestoreRequest } from "@legalwork/types/lexorder-redaction";

export const REDACTION_MAX_FILES = 50;
export const REDACTION_MAX_CANDIDATES = 20_000;
export const REDACTION_MAX_TEXT = 2_000_000;
export const REDACTION_MAX_REQUEST_BYTES = 16 * 1024 * 1024;
const id = z.uuid();
const replacement = z.string().min(1).max(1024).refine(value => Boolean(value.trim()) && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value), "代称不能为空或包含不可见控制字符。");
export const RedactionPreviewRequestSchema: z.ZodType<RedactionPreviewRequest> = z.strictObject({
  paths: z.array(z.string().trim().min(1).max(4096)).min(1).max(REDACTION_MAX_FILES),
  nameModelId: z.string().min(1).max(1024).optional(),
  ocrEngineId: z.string().min(1).max(255).optional(),
  sessionId: z.string().min(1).max(200).optional(),
});
export const RedactionApplyRequestSchema: z.ZodType<RedactionApplyRequest> = z.strictObject({
  previewId: id, mapRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  selections: z.array(z.strictObject({ candidateId: z.string().min(1).max(200), selected: z.boolean(), replacement })).max(REDACTION_MAX_CANDIDATES),
});
export const RedactionRestoreRequestSchema: z.ZodType<RedactionRestoreRequest> = z.strictObject({ batchId: id });
const box = z.strictObject({ x: z.number().finite().min(0).max(1), y: z.number().finite().min(0).max(1),
  width: z.number().finite().positive().max(1), height: z.number().finite().positive().max(1),
}).refine(value => value.x + value.width <= 1.000001 && value.y + value.height <= 1.000001);
export const RedactionSegmentSchema = z.strictObject({
  id: z.string().min(1).max(1000), documentId: z.string().min(1).max(1000), text: z.string().max(REDACTION_MAX_TEXT),
  label: z.string().max(1000), page: z.number().int().positive().optional(), part: z.string().max(4096).optional(),
  source: z.enum(["text", "docx", "pdf-text", "ocr", "metadata"]),
  regions: z.array(z.strictObject({ start: z.number().int().nonnegative(), end: z.number().int().positive(), box })).max(200_000).optional(),
});
const destination = z.strictObject({ id: z.string(), label: z.string(), execution: z.enum(["local", "remote"]), destination: z.string(), model: z.string() });
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const RedactionPreviewSchema: z.ZodType<RedactionPreview> = z.strictObject({
  previewId: id, createdAt: z.string().datetime({ offset: true }), mapRevision: z.number().int().nonnegative(),
  documents: z.array(z.strictObject({ id: z.string(), path: z.string(), format: z.enum(["text", "docx", "pdf"]), sha256: digest,
    segments: z.array(RedactionSegmentSchema).max(100_000), warnings: z.array(z.string()),
  })).min(1).max(REDACTION_MAX_FILES),
  candidates: z.array(z.strictObject({
    id: z.string(), documentId: z.string(), segmentId: z.string(), start: z.number().int().nonnegative(), end: z.number().int().positive(),
    kind: z.enum(["person", "organization", "resident_id", "mobile", "landline", "bank_card", "credit_code", "passport", "plate", "email", "wechat", "address"]),
    original: z.string().min(1).max(10000), mappingId: z.string(), replacement,
    confidence: z.enum(["high", "medium", "low"]), source: z.enum(["pattern", "dictionary", "model"]), notes: z.array(z.string()).optional(),
  })).max(REDACTION_MAX_CANDIDATES), destinations: z.array(destination), warnings: z.array(z.string()),
});
export const RedactionStoredPlanSchema = z.strictObject({
  version: z.literal(1), preview: RedactionPreviewSchema,
  pdf: z.array(z.strictObject({ documentId: z.string(), sourceSha256: digest, pageCount: z.number().int().positive().max(1000),
    pages: z.array(z.strictObject({ page: z.number().int().positive(), width: z.number().finite().positive(), height: z.number().finite().positive() })).max(1000),
    segments: z.array(RedactionSegmentSchema).max(100_000), warnings: z.array(z.string()),
  })).max(REDACTION_MAX_FILES),
});
