import { MAINLAND_JURISDICTION } from "./mainland.js";
import { z } from "zod";

export const unstatedEffectiveNote = "数据源未标明该版本的施行日期，已按公布日期排序；核对日期附近可能存在新旧版本交替，请核对实际施行日期。";

export const metadata = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  shortName: z.string().min(1),
  citationTitle: z.string().min(1),
  publisher: z.string(),
  publishedOn: z.iso.date(),
  effectiveFrom: z.iso.date(),
  /** "publication" means the source gave no effective date and effectiveFrom repeats publishedOn. */
  effectiveFromBasis: z.enum(["stated", "publication"]).optional(),
  versionId: z.string().min(1),
  effectiveTo: z.iso.date().optional(),
  validity: z.enum(["current", "historical", "not_yet_effective"]).optional(),
  sourceId: z.string().optional(),
  sourceCommit: z.string().nullable().optional(),
  sourcePath: z.string().optional(),
  profileVersion: z.string().min(1),
  sourceUrl: z.url(),
  status: z.enum(["draft", "community", "verified"]).optional(),
  versionKind: z.literal("consolidated").optional(),
  consolidatedAsOf: z.iso.date().optional(),
  originalPublishedOn: z.iso.date().optional(),
  originalEffectiveFrom: z.iso.date().optional(),
  consolidationBasisPublishedOn: z.iso.date().optional(),
  consolidationBasisSourceUrl: z.url({ protocol: /^https?$/ }).optional(),
  notes: z.array(z.string()).optional(),
});
export const statuteIndex = z.object({
  schemaVersion: z.literal(1),
  jurisdiction: z.literal(MAINLAND_JURISDICTION),
  statutes: z.array(metadata.extend({
    file: z.string().regex(/^[^\\/:*?"<>|]+\.json$/),
    articleCount: z.int().positive(),
    aliases: z.array(z.string()).optional(),
  })),
});
export const statuteArticle = z.object({
  number: z.int().positive(),
  subNumber: z.int().positive().optional(),
  label: z.string().min(1),
  text: z.string().min(1),
  versionId: z.string().min(1),
  status: z.enum(["draft", "community", "verified"]).optional(),
  notes: z.array(z.string()).optional(),
  paragraphMapping: z.array(z.object({
    textParagraph: z.int().positive(),
    originalParagraph: z.int().positive(),
  })).nonempty().optional(),
  repealedParagraphs: z.array(z.object({
    number: z.int().positive(),
    effectiveTo: z.iso.date(),
    basis: z.string().min(1),
    sourceUrl: z.url({ protocol: /^https?$/ }),
  })).optional(),
});
export const statuteFile = metadata.extend({
  schemaVersion: z.literal(1),
  articles: z.array(statuteArticle),
});
