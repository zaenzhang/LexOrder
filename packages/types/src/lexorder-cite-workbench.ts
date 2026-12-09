import { z } from "zod";
import {
  CITE_CHECK_MAX_DOCX_BYTES, CITE_CHECK_MAX_REQUEST_BYTES, CITE_CHECK_MAX_TEXT, CITE_CHECK_XLSX_MIME,
} from "./lexorder-cite-check.js";
import { MultiJurisdictionCiteCheckReportSchema } from "./lexorder-multi-cite-check.js";
import { SourcePagePreviewSchema } from "./file-source.js";
import { citeEntry } from "./lexorder-cite-tauri.js";
export * from "./lexorder-cite-tauri.js";

export const CITE_WORKBENCH_MAX_FILE_BYTES = CITE_CHECK_MAX_DOCX_BYTES;
export const CITE_WORKBENCH_MAX_REQUEST_BYTES = CITE_CHECK_MAX_REQUEST_BYTES;
export const CITE_WORKBENCH_MAX_DOCUMENT_TEXT = 2_000_000;
export const CITE_WORKBENCH_MAX_NOTE = 4_000;
export const CITE_WORKBENCH_DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const documentId = z.string().regex(/^[a-f0-9]{64}$/u);
const identity = { documentId, reportId: z.uuid() };
const inputFields = {
  title: z.string().trim().min(1).max(200),
  asOf: z.iso.date().optional(),
  expectedReportId: z.uuid().nullable(),
};
const fileInput = {
  ...inputFields,
  base64: z.base64().min(4).max(4 * Math.ceil(CITE_WORKBENCH_MAX_FILE_BYTES / 3)),
};
export const CiteWorkbenchInputSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...inputFields, kind: z.literal("text"),
    text: z.string().max(CITE_CHECK_MAX_TEXT).refine(value => /\S/u.test(value), "请输入要核对的文字。") }),
  z.strictObject({ ...fileInput, kind: z.literal("docx") }),
  z.strictObject({ ...fileInput, kind: z.literal("pdf") }),
  z.strictObject({ ...inputFields, kind: z.literal("project_file"), path: z.string().min(1).max(4096), expectedSha256: documentId }),
]);

// Positions in CiteCheckCitation.location are UTF-16 offsets into this exact block text.
// Empty paragraphs and source-page boundaries are retained, never trimmed or renumbered.
export const CiteWorkbenchBlockSchema = z.object({
  id: z.string().min(1), paragraph: z.int().positive(), section: z.int().nonnegative(),
  page: z.int().positive().optional(), part: z.enum(["footnotes", "endnotes"]).optional(),
  text: z.string().max(CITE_WORKBENCH_MAX_DOCUMENT_TEXT),
});
export const CiteWorkbenchDocumentSchema = z.object({
  id: documentId, title: z.string().min(1).max(200), kind: z.enum(["text", "docx", "pdf"]),
  blocks: z.array(CiteWorkbenchBlockSchema), pageCount: z.int().positive().optional(), notes: z.array(z.string()),
});
export const CiteWorkbenchArchiveSchema = z.strictObject({
  version: z.literal(1), workspaceId: z.string().min(1), sessionId: z.string().min(1),
  reportId: z.uuid(), id: z.uuid(), kind: z.enum(["text", "docx", "pdf"]),
  path: z.string().min(1), sha256: documentId, byteLength: z.int().positive().max(CITE_WORKBENCH_MAX_FILE_BYTES),
  createdAt: z.iso.datetime(),
  source: z.strictObject({ kind: z.literal("project_file"), path: z.string().min(1).max(4096), expectedSha256: documentId }).optional(),
});
export const CiteCheckMarkStatusSchema = z.enum(["confirmed", "needs_change", "uncertain"]);
export const CiteCheckMarkActorSchema = z.enum(["lawyer", "assistant"]);
export const CiteCheckActorIdentitySchema = z.strictObject({ type: z.enum(["host", "remote", "agent"]),
  clientId: z.string().max(255).optional(), sessionId: z.string().max(255).optional(), scope: z.string().max(100).optional() });
export const CiteCheckMarkValueSchema = z.object({
  status: CiteCheckMarkStatusSchema.nullable(), note: z.string().max(CITE_WORKBENCH_MAX_NOTE),
});
export const CiteCheckLawyerMarkSchema = CiteCheckMarkValueSchema.extend({
  rowId: z.string().min(1).max(200), revision: z.int().positive(),
  updatedAt: z.iso.datetime(), actor: CiteCheckMarkActorSchema,
  actorIdentity: CiteCheckActorIdentitySchema.optional(),
});
export const CiteCheckMarkRevisionSchema = z.object({
  id: z.uuid(), rowId: z.string().min(1).max(200), revision: z.int().positive(),
  at: z.iso.datetime(), actor: CiteCheckMarkActorSchema,
  actorIdentity: CiteCheckActorIdentitySchema.optional(),
  before: CiteCheckMarkValueSchema, after: CiteCheckMarkValueSchema,
});
export const CiteCheckMarksSnapshotSchema = z.object({
  ...identity, marks: z.array(CiteCheckLawyerMarkSchema), revisions: z.array(CiteCheckMarkRevisionSchema),
});
// The server supplies actor from the authenticated caller, never from request JSON.
export const CiteCheckLawyerMarkInputSchema = z.strictObject({
  ...identity, expectedRevision: z.int().nonnegative(),
  status: CiteCheckMarkStatusSchema.nullable(), note: z.string().max(CITE_WORKBENCH_MAX_NOTE),
});
export const CiteWorkbenchReportSchema = z.discriminatedUnion("status", [
  MultiJurisdictionCiteCheckReportSchema.options[1], MultiJurisdictionCiteCheckReportSchema.options[2],
]);
export const CiteWorkbenchResultSchema = z.object({
  // Result-provider slot; report.source continues to describe text/DOCX input.
  source: z.enum(["ts", "engine"]).optional(),
  document: CiteWorkbenchDocumentSchema, report: CiteWorkbenchReportSchema,
  originals: z.record(z.string(), z.string()),
  inputArchive: CiteWorkbenchArchiveSchema.optional(),
});
export const CiteWorkbenchViewSchema = z.object({
  result: CiteWorkbenchResultSchema.nullable(), marks: CiteCheckMarksSnapshotSchema.nullable(),
}).refine(value => value.result === null ? value.marks === null
  : value.marks?.documentId === value.result.document.id && value.marks.reportId === value.result.report.id,
"标记与核对结果不一致，请重新打开工作屏。");
export const CiteWorkbenchExportQuerySchema = z.strictObject({
  ...identity, format: z.enum(["docx", "xlsx"]),
});
export const CiteWorkbenchExportSchema = z.object({
  fileName: z.string().min(1), mimeType: z.enum([CITE_WORKBENCH_DOCX_MIME, CITE_CHECK_XLSX_MIME]), base64: z.base64(),
});

export type CiteWorkbenchInput = z.infer<typeof CiteWorkbenchInputSchema>;
export type CiteWorkbenchBlock = z.infer<typeof CiteWorkbenchBlockSchema>;
export type CiteWorkbenchDocument = z.infer<typeof CiteWorkbenchDocumentSchema>;
export type CiteCheckMarkStatus = z.infer<typeof CiteCheckMarkStatusSchema>;
export type CiteCheckMarkActor = z.infer<typeof CiteCheckMarkActorSchema>;
export type CiteCheckMarkValue = z.infer<typeof CiteCheckMarkValueSchema>;
export type CiteCheckLawyerMark = z.infer<typeof CiteCheckLawyerMarkSchema>;
export type CiteCheckMarkRevision = z.infer<typeof CiteCheckMarkRevisionSchema>;
export type CiteCheckMarksSnapshot = z.infer<typeof CiteCheckMarksSnapshotSchema>;
export type CiteCheckLawyerMarkInput = z.infer<typeof CiteCheckLawyerMarkInputSchema>;
export type CiteWorkbenchResult = z.infer<typeof CiteWorkbenchResultSchema>;
export type CiteWorkbenchView = z.infer<typeof CiteWorkbenchViewSchema>;
export type CiteWorkbenchExportQuery = z.infer<typeof CiteWorkbenchExportQuerySchema>;
export type CiteWorkbenchExport = z.infer<typeof CiteWorkbenchExportSchema>;

export const CiteWorkbenchHistorySchema = z.object({
  latestReportId: z.uuid().nullable(),
  items: z.array(z.object({ reportId: z.uuid(), documentId, title: z.string(), kind: z.enum(["text", "docx", "pdf"]),
    checkedAt: z.iso.datetime(), asOf: z.iso.date(), rowCount: z.int().nonnegative(), inputArchive: CiteWorkbenchArchiveSchema.optional() })),
});
export const CiteWorkbenchArchiveFileSchema = z.strictObject({
  path: z.string().min(1), sha256: documentId, byteLength: z.int().positive(),
  mimeType: z.enum(["text/plain;charset=utf-8", "application/pdf", CITE_WORKBENCH_DOCX_MIME]), base64: z.base64(),
  preview: SourcePagePreviewSchema.optional(),
});
export const CiteWorkbenchSourceSchema = z.object({
  id: z.uuid(), rowIds: z.array(z.string().min(1)), title: z.string().min(1).max(200),
  origin: z.enum(["library", "upload", "submitted_text", "project_file"]),
  url: z.url({ protocol: /^https?$/u }).optional(), publisher: z.string().max(500),
  version: z.string().max(500), versionDate: z.string().max(100), partial: z.boolean(), readable: z.boolean(),
  archive: CiteWorkbenchArchiveSchema, createdAt: z.iso.datetime(), actor: CiteCheckMarkActorSchema,
  actorIdentity: CiteCheckActorIdentitySchema.optional(),
});
export const CiteWorkbenchSourceDocumentSchema = z.object({ source: CiteWorkbenchSourceSchema, document: CiteWorkbenchDocumentSchema });
const sourceInputFields = { ...identity, sourceId: z.uuid(), rowId: z.string().min(1).max(200),
  title: z.string().trim().min(1).max(200), url: z.url({ protocol: /^https?$/u }).optional(),
  publisher: z.string().max(500), version: z.string().max(500), versionDate: z.string().max(100), partial: z.boolean() };
export const CiteWorkbenchSourceInputSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...sourceInputFields, kind: z.literal("text"), text: z.string().max(CITE_CHECK_MAX_TEXT).refine(value => /\S/u.test(value)) }),
  z.strictObject({ ...sourceInputFields, kind: z.literal("docx"), base64: fileInput.base64 }),
  z.strictObject({ ...sourceInputFields, kind: z.literal("pdf"), base64: fileInput.base64 }),
  z.strictObject({ ...sourceInputFields, kind: z.literal("project_file"), path: z.string().min(1).max(4096), expectedSha256: documentId }),
]);
export const CiteWorkbenchEvidenceSchema = z.strictObject({
  sourceId: z.uuid(), sha256: documentId, blockId: z.string().min(1),
  page: z.int().positive().nullable(), paragraph: z.int().positive(), section: z.int().nonnegative(),
  part: z.enum(["footnotes", "endnotes"]).optional(),
  start: z.int().nonnegative(), end: z.int().positive(), quote: z.string().min(1).max(800),
}).refine(value => value.end > value.start && value.quote.length === value.end - value.start, "依据片段与位置不一致。");
export const CiteWorkbenchIssueSchema = z.enum(["missing_source", "identity", "quotation", "pinpoint", "support", "format", "cross_reference", "version"]);
export const CiteWorkbenchSupportSchema = z.enum(["unreviewed", "supports_directly", "supports_with_inference", "supports_by_analogy", "supports_partly", "background_only", "contradicts", "wrong_pincite", "does_not_support", "cannot_verify"]);
export const CiteWorkbenchReviewValueSchema = z.strictObject({
  sourceId: z.uuid().nullable(), proposition: z.string().max(4000), manuscriptQuote: z.string().max(4000),
  claimedPin: z.string().max(200), observedPin: z.string().max(200),
  authenticity: z.enum(["unreviewed", "verified", "mismatch", "not_found", "unavailable"]),
  quotation: z.enum(["unreviewed", "not_quoted", "matches", "differs", "unavailable"]),
  pinpoint: z.enum(["unreviewed", "not_provided", "matches", "wrong_page", "unavailable"]),
  support: CiteWorkbenchSupportSchema, evidence: CiteWorkbenchEvidenceSchema.nullable(),
  issues: z.array(CiteWorkbenchIssueSchema), reason: z.string().max(4000),
});
export const CiteWorkbenchReviewSchema = z.object({ rowId: z.string(), revision: z.int().positive(),
  at: z.iso.datetime(), actor: CiteCheckMarkActorSchema, actorIdentity: CiteCheckActorIdentitySchema.optional(), value: CiteWorkbenchReviewValueSchema });
export const CiteWorkbenchReviewRevisionSchema = CiteWorkbenchReviewSchema.extend({ id: z.uuid(), before: CiteWorkbenchReviewValueSchema });
export const CiteWorkbenchReviewInputSchema = z.strictObject({ ...identity, expectedRevision: z.int().nonnegative(), value: CiteWorkbenchReviewValueSchema });
export const CiteWorkbenchLookupSchema = z.object({ id: z.uuid(), rowId: z.string(), query: z.string().min(1).max(1000),
  provider: z.string().min(1).max(500), url: z.url({ protocol: /^https?$/u }).optional(),
  outcome: z.enum(["found", "not_found", "unavailable", "opened"]), note: z.string().max(4000),
  at: z.iso.datetime(), actor: CiteCheckMarkActorSchema, method: z.enum(["library", "manual"]) });
export const CiteWorkbenchLookupRecordSchema = CiteWorkbenchLookupSchema.extend({ actorIdentity: CiteCheckActorIdentitySchema.optional() });
export const CiteWorkbenchLookupInputSchema = CiteWorkbenchLookupSchema.omit({ id: true, at: true, actor: true, method: true }).extend(identity);
export const CiteWorkbenchEntryRevisionSchema = z.object({ id: z.string().min(1).max(200), revision: z.int().positive(),
  baseMarkRevision: z.int().nonnegative(), baseReviewRevision: z.int().nonnegative(), at: z.iso.datetime(), actor: CiteCheckMarkActorSchema, actorIdentity: CiteCheckActorIdentitySchema.optional(), importedResult: z.boolean().optional(), requestId: z.uuid().optional(), requestDigest: documentId.optional(), entry: citeEntry });
const layoutZones = z.enum(["BODY", "HEADING", "CAPTION", "TOC", "TOA", "SIGNATURE", "CERTIFICATE", "FOOTNOTE"]);
export const CiteWorkbenchReadingLayoutSchema = z.object({ scope: z.object({ version: z.literal(1), state: z.enum(["READY", "PARTIAL"]),
  bodyParagraphs: z.int().nonnegative(), footnotes: z.int().nonnegative(), skippedBlocks: z.int().nonnegative(),
  byZone: z.object({ BODY: z.int(), HEADING: z.int(), CAPTION: z.int(), TOC: z.int(), TOA: z.int(), SIGNATURE: z.int(), CERTIFICATE: z.int(), FOOTNOTE: z.int() }),
  unreadPages: z.array(z.int().positive()), unmappedLines: z.int().nonnegative(), unverifiedPages: z.array(z.int().positive()), uncertainNoteBands: z.int().nonnegative() }),
  units: z.array(z.object({ zone: layoutZones, number: z.int().nonnegative(), page: z.int().positive(), ranges: z.array(z.object({ anchorId: z.string(), start: z.int().nonnegative(), end: z.int().positive() })) })) });
export const CiteWorkbenchResearchSchema = z.object({ documentId, reportId: z.uuid(),
  sources: z.array(CiteWorkbenchSourceSchema), reviews: z.array(CiteWorkbenchReviewSchema),
  revisions: z.array(CiteWorkbenchReviewRevisionSchema), lookups: z.array(CiteWorkbenchLookupRecordSchema), entries: z.array(CiteWorkbenchEntryRevisionSchema).default([]), readingLayout: CiteWorkbenchReadingLayoutSchema.optional() });
export const CiteWorkbenchFindSourcesSchema = z.object({ research: CiteWorkbenchResearchSchema,
  providers: z.array(z.object({ id: z.string(), name: z.string(), url: z.url(), requiresLogin: z.boolean(),
    capabilities: z.object({ open: z.string(), search: z.string(), fullText: z.string() }), notes: z.string() })),
  notes: z.array(z.string()) });

export type CiteWorkbenchArchive = z.infer<typeof CiteWorkbenchArchiveSchema>;
export type CiteWorkbenchArchiveFile = z.infer<typeof CiteWorkbenchArchiveFileSchema>;
export type CiteWorkbenchHistory = z.infer<typeof CiteWorkbenchHistorySchema>;
export type CiteWorkbenchSource = z.infer<typeof CiteWorkbenchSourceSchema>;
export type CiteWorkbenchSourceDocument = z.infer<typeof CiteWorkbenchSourceDocumentSchema>;
export type CiteWorkbenchSourceInput = z.infer<typeof CiteWorkbenchSourceInputSchema>;
export type CiteWorkbenchReviewValue = z.infer<typeof CiteWorkbenchReviewValueSchema>;
export type CiteWorkbenchReviewInput = z.infer<typeof CiteWorkbenchReviewInputSchema>;
export type CiteWorkbenchResearch = z.infer<typeof CiteWorkbenchResearchSchema>;
export type CiteWorkbenchFindSources = z.infer<typeof CiteWorkbenchFindSourcesSchema>;
export type CiteWorkbenchLookupInput = z.infer<typeof CiteWorkbenchLookupInputSchema>;
export type CiteCheckActorIdentity = z.infer<typeof CiteCheckActorIdentitySchema>;
