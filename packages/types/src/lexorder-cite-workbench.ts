import { z } from "zod";
import {
  CITE_CHECK_MAX_DOCX_BYTES, CITE_CHECK_MAX_REQUEST_BYTES, CITE_CHECK_MAX_TEXT, CITE_CHECK_XLSX_MIME,
} from "./lexorder-cite-check.js";
import { MultiJurisdictionCiteCheckReportSchema } from "./lexorder-multi-cite-check.js";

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
export const CiteCheckMarkStatusSchema = z.enum(["confirmed", "needs_change", "uncertain"]);
export const CiteCheckMarkActorSchema = z.enum(["lawyer", "assistant"]);
export const CiteCheckMarkValueSchema = z.object({
  status: CiteCheckMarkStatusSchema.nullable(), note: z.string().max(CITE_WORKBENCH_MAX_NOTE),
});
export const CiteCheckLawyerMarkSchema = CiteCheckMarkValueSchema.extend({
  rowId: z.string().min(1).max(200), revision: z.int().positive(),
  updatedAt: z.iso.datetime(), actor: CiteCheckMarkActorSchema,
});
export const CiteCheckMarkRevisionSchema = z.object({
  id: z.uuid(), rowId: z.string().min(1).max(200), revision: z.int().positive(),
  at: z.iso.datetime(), actor: CiteCheckMarkActorSchema,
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
