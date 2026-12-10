import { z } from "zod";

export const CaseCategorySchema = z.enum(["民事", "刑事", "行政", "执行", "执行实施", "国家赔偿", "调解"]);

export const CaseRelatedStatuteSchema = z.object({ law: z.string().min(1), articles: z.array(z.string().min(1)) });

/** One entry of cases/index.json in the lexorder-law-data repository. */
export const CaseIndexEntrySchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9._-]+$/),
  title: z.string().min(1),
  kind: z.string().min(1),
  isGuiding: z.boolean(),
  refNo: z.string().nullable().optional(),
  court: z.string().nullable().optional(),
  caseNo: z.string().nullable().optional(),
  cause: z.string().nullable().optional(),
  judgeDate: z.string().nullable().optional(),
  entryDate: z.string().nullable().optional(),
  category: z.string().min(1),
  subCategory: z.string().nullable().optional(),
  region: z.string().nullable().optional(),
  instance: z.string().nullable().optional(),
  keywords: z.array(z.string()).default([]),
  holding: z.string().default(""),
  relatedStatutes: z.array(CaseRelatedStatuteSchema).default([]),
  charCount: z.number().int().nonnegative().optional(),
  file: z.string().regex(/^[^\\:*?"<>|]+\.json$/).refine(path => !path.split("/").includes("..")),
  sha256: z.string().optional(),
  paragraphCount: z.number().int().nonnegative().optional(),
});
export type CaseIndexEntry = z.infer<typeof CaseIndexEntrySchema>;

export const CaseIndexSchema = z.object({
  schemaVersion: z.literal(1),
  jurisdiction: z.string().min(1),
  source: z.unknown().optional(),
  cases: z.array(CaseIndexEntrySchema),
});

export const CaseParagraphSchema = z.object({
  kind: z.enum(["h2", "body"]),
  number: z.number().int().nonnegative().nullable().optional(),
  text: z.string(),
});

export const CaseDocumentSchema = CaseIndexEntrySchema.omit({ file: true }).extend({
  file: z.string().optional(),
  relatedIndex: z.string().nullable().optional(),
  paragraphs: z.array(CaseParagraphSchema),
});
export type CaseDocument = z.infer<typeof CaseDocumentSchema>;

/** Summary rows returned by search; the full text comes from the read endpoint. `partial` marks a row that matches only some of the words. */
export const CaseSummarySchema = CaseIndexEntrySchema.omit({ file: true, sha256: true }).extend({ partial: z.boolean().optional() });
export type CaseSummary = z.infer<typeof CaseSummarySchema>;

export const CaseSearchQuerySchema = z.strictObject({
  q: z.string().trim().max(200).optional(),
  category: z.string().trim().max(40).optional(),
  subCategory: z.string().trim().max(80).optional(),
  kind: z.string().trim().max(40).optional(),
  court: z.string().trim().max(80).optional(),
  region: z.string().trim().max(80).optional(),
  year: z.coerce.number().int().min(1949).max(2100).optional(),
  law: z.string().trim().max(200).optional(),
  article: z.string().trim().max(40).optional(),
  offset: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  /** With two or more words, also return cases that match at least half of them, after the full matches. */
  partial: z.union([z.boolean(), z.enum(["1", "true", "0", "false"]).transform(value => value === "1" || value === "true")]).optional(),
});
export type CaseSearchQuery = z.input<typeof CaseSearchQuerySchema>;

export const CaseSearchResultSchema = z.object({
  total: z.number().int().nonnegative(),
  offset: z.number().int().nonnegative(),
  items: z.array(CaseSummarySchema),
  facets: z.object({ categories: z.array(z.object({ value: z.string(), count: z.number().int() })) }),
});
export type CaseSearchResult = z.infer<typeof CaseSearchResultSchema>;
