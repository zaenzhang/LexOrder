import { z } from "zod";

const PackIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64);
export const LexorderReviewPackVersionSchema = z.string().regex(/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/).max(40);
const text = (max: number) => z.string().trim().min(1).max(max);

export const LexorderReviewCitationSchema = z.strictObject({
  law: text(300),
  article: text(200),
  url: z.url({ protocol: /^https?$/ }).max(2000),
  effectiveDate: z.iso.date().optional(),
  version: text(200).optional(),
  retrievedDate: z.iso.date(),
  notes: text(1500).optional(),
});

export const LexorderReviewColumnSchema = z.strictObject({
  key: PackIdSchema,
  title: text(160),
  question: text(4000),
  options: z.array(z.enum(["未找到", "不适用", "不明确"])).length(3)
    .refine(options => new Set(options).size === 3, "Each fallback option must occur exactly once."),
  citations: z.array(LexorderReviewCitationSchema).min(1),
});

export const LexorderReviewPackSchema = z.strictObject({
  id: PackIdSchema,
  version: LexorderReviewPackVersionSchema,
  jurisdiction: z.literal("cn-mainland"),
  jurisdictionVersion: LexorderReviewPackVersionSchema,
  language: z.literal("zh-Hans"),
  status: z.literal("draft"),
  title: text(180),
  description: text(1100),
  columns: z.array(LexorderReviewColumnSchema).min(7).max(12)
    .refine(columns => new Set(columns.map(column => column.key)).size === columns.length, "Column keys must be unique."),
  reviewHistory: z.array(z.strictObject({
    date: z.iso.date(),
    status: z.literal("draft"),
    notes: text(2000),
  })).min(1),
  notes: text(2000).optional(),
});

export const LexorderReviewPackImportSchema = z.strictObject({
  packId: PackIdSchema.optional().describe("Omit to import every bundled review pack."),
});

const LexorderReviewPackSummarySchema = LexorderReviewPackSchema.pick({
  id: true,
  title: true,
  version: true,
  status: true,
}).extend({
  installedVersion: LexorderReviewPackVersionSchema.nullable(),
  installedLibraryId: z.string().nullable(),
  state: z.enum(["available", "installed", "edited", "removed", "update-available"]),
});

export const LexorderReviewPackListSchema = z.strictObject({
  packs: z.array(LexorderReviewPackSummarySchema),
});

export type LexorderReviewPack = z.infer<typeof LexorderReviewPackSchema>;
export type LexorderReviewPackImport = z.infer<typeof LexorderReviewPackImportSchema>;
export type LexorderReviewPackList = z.infer<typeof LexorderReviewPackListSchema>;
