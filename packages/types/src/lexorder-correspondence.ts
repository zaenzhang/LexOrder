import { z } from "zod";
import { EvidenceItemSchema } from "./lexorder-evidence.js";

export const CORRESPONDENCE_MAX_FILE_BYTES = 24 * 1024 * 1024;
export const CORRESPONDENCE_MAX_TOTAL_BYTES = 48 * 1024 * 1024;
export const CORRESPONDENCE_MAX_REQUEST_BYTES = 70 * 1024 * 1024;
export const CORRESPONDENCE_MAX_TEXT_LENGTH = 2_000_000;

const name = z.string().trim().min(1).max(255).refine(value => !value.includes("\0"));
const base64 = z.string().min(1).max(Math.ceil(CORRESPONDENCE_MAX_FILE_BYTES / 3) * 4)
  .regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/, "文件编码无效。");
export const CorrespondenceImportIdSchema = z.string().regex(/^(?:mail|wechat)-[a-f0-9]{64}$/);
export const CorrespondenceImportHistorySchema = z.strictObject({
  imports: z.array(z.strictObject({ importId: CorrespondenceImportIdSchema, title: z.string(), createdAt: z.iso.datetime(), legacy: z.boolean() })),
  nextCursor: CorrespondenceImportIdSchema.nullable(),
});
export const MailImportInputSchema = z.strictObject({
  rawBase64: base64,
  originalName: name.default("原始邮件.eml"),
  source: z.strictObject({
    accountId: z.string().min(1).max(200),
    mailbox: z.string().min(1).max(1000),
    uidValidity: z.string().regex(/^\d+$/),
    uid: z.number().int().positive(),
  }).optional(),
});
export type MailImportInput = z.input<typeof MailImportInputSchema>;

export const CorrespondenceOcrLanguagesSchema = z.array(z.string().min(2).max(64).refine(value => {
  try { return Intl.getCanonicalLocales(value).length === 1; } catch { return false; }
}, "请填写有效的材料语言代码。")).min(1).max(8).default(["zh-CN"]);

export const WechatFileInputSchema = z.strictObject({
  name,
  base64,
  /** Optional transcription explicitly supplied by the user; never asserted to be native OCR. */
  ocrText: z.string().max(CORRESPONDENCE_MAX_TEXT_LENGTH).optional(),
});
export const WechatImportInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(300).default("微信聊天记录"),
  text: z.string().max(CORRESPONDENCE_MAX_TEXT_LENGTH).optional(),
  files: z.array(WechatFileInputSchema).max(40).default([]),
  languages: CorrespondenceOcrLanguagesSchema,
}).refine(value => Boolean(value.text?.trim()) || value.files.length > 0, "请粘贴聊天文字或选择文件。");
export type WechatImportInput = z.input<typeof WechatImportInputSchema>;
export const WechatReextractInputSchema = z.strictObject({
  importId: CorrespondenceImportIdSchema,
  requestId: z.uuid(),
  languages: CorrespondenceOcrLanguagesSchema,
});
export type WechatReextractInput = z.input<typeof WechatReextractInputSchema>;

export const CorrespondenceSourceSchema = z.strictObject({
  path: z.string().min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  page: z.number().int().positive().optional(),
  imageBundlePage: z.number().int().positive().optional(),
  lineStart: z.number().int().positive().optional(),
  lineEnd: z.number().int().positive().optional(),
  entryIndex: z.number().int().nonnegative().optional(),
});
export type CorrespondenceSource = z.infer<typeof CorrespondenceSourceSchema>;

export const CorrespondenceRecordSchema = z.strictObject({
  id: z.string().min(1),
  speaker: z.string().max(2000).nullable(),
  sentAt: z.iso.datetime({ offset: true }).nullable(),
  sentAtText: z.string().max(2000),
  text: z.string().max(CORRESPONDENCE_MAX_TEXT_LENGTH),
  source: CorrespondenceSourceSchema,
  extraction: z.enum(["mail", "text", "structured", "ocr", "user-transcription", "unread"]),
  needsOcr: z.boolean(),
  notes: z.array(z.string()),
});
export type CorrespondenceRecord = z.infer<typeof CorrespondenceRecordSchema>;

export const CorrespondenceOriginalSchema = z.strictObject({
  name: z.string(),
  path: z.string().min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  byteLength: z.number().int().nonnegative(),
  mediaType: z.string(),
  role: z.enum(["message", "attachment", "text", "forwarded", "screenshot", "transcription"]),
});
export type CorrespondenceOriginal = z.infer<typeof CorrespondenceOriginalSchema>;

export const CorrespondenceChronologyCandidateSchema = z.strictObject({
  id: z.string(),
  status: z.literal("draft"),
  title: z.string(),
  occurredAt: z.iso.datetime({ offset: true }).nullable(),
  occurredAtText: z.string(),
  speaker: z.string().nullable(),
  excerpt: z.string(),
  source: CorrespondenceSourceSchema,
  notes: z.array(z.string()),
});
export type CorrespondenceChronologyCandidate = z.infer<typeof CorrespondenceChronologyCandidateSchema>;

export const CorrespondenceImportResultSchema = z.strictObject({
  version: z.literal(1),
  status: z.literal("draft"),
  importId: CorrespondenceImportIdSchema,
  kind: z.enum(["mail", "wechat"]),
  title: z.string(),
  createdAt: z.iso.datetime(),
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  folder: z.string(),
  transcriptPath: z.string(),
  htmlPath: z.string(),
  transcriptPdfPath: z.string().nullable(),
  imagePdfPath: z.string().nullable(),
  manifestPath: z.string(),
  originals: z.array(CorrespondenceOriginalSchema),
  generatedFiles: z.array(z.strictObject({ path: z.string().min(1), sha256: z.string().regex(/^[a-f0-9]{64}$/), byteLength: z.number().int().nonnegative() })),
  records: z.array(CorrespondenceRecordSchema).max(10_000),
  chronologyCandidates: z.array(CorrespondenceChronologyCandidateSchema).max(10_000),
  evidenceCandidates: z.array(EvidenceItemSchema),
  notes: z.array(z.string()),
  mail: z.strictObject({
    from: z.string(), to: z.array(z.string()), cc: z.array(z.string()),
    subject: z.string(), messageId: z.string().nullable(),
    date: z.iso.datetime({ offset: true }).nullable(), dateText: z.string(),
    accountId: z.string().optional(), mailbox: z.string().optional(),
    uidValidity: z.string().optional(), uid: z.number().int().positive().optional(),
  }).optional(),
});
export type CorrespondenceImportResult = z.infer<typeof CorrespondenceImportResultSchema>;

export const CorrespondenceEvidenceInputSchema = z.strictObject({
  importId: CorrespondenceImportIdSchema,
  revision: z.number().int().nonnegative(),
});
export type CorrespondenceEvidenceInput = z.infer<typeof CorrespondenceEvidenceInputSchema>;
