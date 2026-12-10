import { MAINLAND_JURISDICTION } from "./mainland.js";
import { z } from "zod";

export const unstatedEffectiveNote = "数据源未标明该版本的施行日期，已按公布日期排序；核对日期附近可能存在新旧版本交替，请核对实际施行日期。";

/** For a version whose effectiveFromBasis is "inherited": a later text that carries the original law's commencement date. */
export const inheritedEffectiveNote = (publishedOn: string) => `此为 ${publishedOn} 公布的文本，施行日期沿用原法，更早时点的条文可能不同。`;

/** The repeal recorded for a version, in the past or future tense as seen on `date`. */
export const repealNote = (effectiveTo: string, repealedBy: string, date: string) =>
  `${effectiveTo <= date ? "已于" : "将于"} ${effectiveTo} 废止（${repealedBy}）。`;

export const metadata = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  shortName: z.string().min(1),
  citationTitle: z.string().min(1),
  publisher: z.string(),
  publishedOn: z.iso.date(),
  effectiveFrom: z.iso.date(),
  /**
   * "publication" means the source gave no effective date and effectiveFrom repeats publishedOn. "inherited" means effectiveFrom is
   * the original law's commencement, carried by a later text published on publishedOn; that text may differ from the one in force then.
   */
  effectiveFromBasis: z.enum(["stated", "publication", "inherited"]).optional(),
  versionId: z.string().min(1),
  /** The day this version stopped (or will stop) applying, exclusive. */
  effectiveTo: z.iso.date().optional(),
  /** Where effectiveTo comes from: the source, a hand-checked value, a recorded repeal, or the next version's commencement. */
  effectiveToBasis: z.enum(["source", "curated", "repeal", "next-version"]).optional(),
  /** The provision that repealed this version, such as 《中华人民共和国民法典》第一千二百六十条. */
  repealedBy: z.string().optional(),
  /** How the dates were established, in plain words, for the reader. */
  basis: z.string().optional(),
  /** Headings copied from another version of the same law, and why they still fit this one. */
  headingsSource: z.object({ from: z.string(), basis: z.string() }).optional(),
  validity: z.enum(["current", "historical", "not_yet_effective"]).optional(),
  /** The source's own label: 已修改 and 已废止 versions are no longer the current text. */
  officialValidity: z.enum(["有效", "已修改", "已废止", "尚未生效"]).optional(),
  /** Level such as 法律 or 地方性法规, and the province of a local regulation. */
  level: z.string().optional(),
  region: z.string().optional(),
  /** "unnumbered" documents (批复、决定…) have no article numbers; their text is in `paragraphs`. */
  structure: z.enum(["articles", "unnumbered"]).optional(),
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
  /** Headings above the article, outermost first, such as 第三章 法律责任 / 第一节 一般规定 or 三、关于担保物权 / （一）一般规定. Recorded where the source has them. */
  chapter: z.string().optional(),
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
  paragraphs: z.array(z.string()).optional(),
});
