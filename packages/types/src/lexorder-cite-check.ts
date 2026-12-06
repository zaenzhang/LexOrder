import { z } from "zod";

export const CITE_CHECK_MAX_TEXT = 200_000;
export const CITE_CHECK_MAX_DOCX_BYTES = 8 * 1024 * 1024;
export const CITE_CHECK_MAX_REQUEST_BYTES = 4 * Math.ceil(CITE_CHECK_MAX_DOCX_BYTES / 3) + 32 * 1024;
export const CITE_CHECK_XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const text = z.string().max(CITE_CHECK_MAX_TEXT).refine(value => /\S/u.test(value), "请输入要核对的文字。");
const asOf = z.iso.date().optional();
const textInput = z.strictObject({ kind: z.literal("text"), text, asOf });
const docxInput = z.strictObject({
  kind: z.literal("docx"),
  base64: z.base64().min(4).max(4 * Math.ceil(CITE_CHECK_MAX_DOCX_BYTES / 3)),
  asOf,
});
export const CiteCheckInputSchema = z.discriminatedUnion("kind", [textInput, docxInput]);
export const CiteCheckToolInputSchema = textInput.omit({ kind: true });
export const CiteCheckMarkInputSchema = z.strictObject({ reportId: z.uuid(), misidentified: z.boolean() });

const positive = z.int().positive();
const location = z.object({
  paragraph: positive,
  page: positive.optional(),
  part: z.enum(["footnotes", "endnotes"]).optional(),
  start: z.int().nonnegative(),
  end: positive,
});
const citationFields = { raw: z.string().min(1), location };
const citation = z.discriminatedUnion("kind", [
  z.object({
    ...citationFields,
    kind: z.literal("statute"),
    law: z.string().optional(),
    article: positive.optional(),
    articleSuffix: positive.optional(),
    paragraph: positive.optional(),
    item: positive.optional(),
    relative: z.enum(["same_law", "same_article", "previous_paragraph"]).optional(),
    quote: z.string().optional(),
    edition: z.string().optional(),
  }),
  z.object({
    ...citationFields,
    kind: z.literal("case_number"),
    caseNumber: z.string().min(1),
    caseType: z.enum(["docket", "guiding"]).optional(),
  }),
]);
const validity = z.enum(["current", "historical", "not_yet_effective", "unknown"]);
const verification = z.object({
  lawStatus: z.enum(["found", "law_not_found", "unresolved", "not_applicable"]),
  articleStatus: z.enum(["found", "article_not_found", "unresolved", "not_applicable"]),
  quote: z.object({
    status: z.enum(["not_quoted", "matches", "differs", "unavailable", "not_applicable"]),
    expected: z.string().optional(),
    differences: z.array(z.object({ expected: z.string(), actual: z.string() })).optional(),
  }),
  version: z.object({
    id: z.string(),
    title: z.string(),
    sourceUrl: z.url(),
    publishedOn: z.iso.date().optional(),
    effectiveFrom: z.iso.date(),
    effectiveTo: z.iso.date().optional(),
    status: validity,
    asOfStatus: validity,
    draft: z.boolean().optional(),
  }).optional(),
  relevance: z.literal("待律师判断"),
  notes: z.array(z.string()),
});
const row = z.object({ id: z.string().min(1), citation, verification, misidentified: z.boolean() });
const checkedFields = {
  id: z.uuid(),
  checkedAt: z.iso.datetime(),
  asOf: z.iso.date(),
  source: z.enum(["text", "docx"]),
};
export const CiteCheckReportSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("unchecked"), rows: z.tuple([]) }),
  z.object({ status: z.literal("no_references"), ...checkedFields, rows: z.tuple([]) }),
  z.object({ status: z.literal("checked"), ...checkedFields, rows: z.array(row).min(1) }),
]);
export const CiteCheckExportSchema = z.object({
  fileName: z.string().min(1),
  mimeType: z.literal(CITE_CHECK_XLSX_MIME),
  base64: z.base64(),
});

export type CiteCheckInput = z.infer<typeof CiteCheckInputSchema>;
export type CiteCheckMarkInput = z.infer<typeof CiteCheckMarkInputSchema>;
export type CiteCheckLocation = z.infer<typeof location>;
export type CiteCheckCitation = z.infer<typeof citation>;
export type CiteCheckVerification = z.infer<typeof verification>;
export type CiteCheckRow = z.infer<typeof row>;
export type CiteCheckReport = z.infer<typeof CiteCheckReportSchema>;
export type CiteCheckExport = z.infer<typeof CiteCheckExportSchema>;
