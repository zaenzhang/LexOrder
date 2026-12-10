import { z } from "zod";
import { MatterFactsSchema } from "@legalwork/types/lexorder-matter";

const text = z.string().trim();
const revision = z.int().nonnegative();
export const EvidencePageNumberPositionSchema = z.enum(["center", "right"]);

export const EvidenceItemSchema = z.strictObject({
  id: text.min(1).max(200),
  path: z.string().min(1).max(8192).refine(value => !value.includes("\0"), "材料路径不能包含空字符。"),
  name: text.min(1, "请填写证据名称。").max(500),
  source: text.max(2000),
  purpose: text.max(12000),
  isOriginal: z.boolean().nullable(),
  group: text.max(500),
  generatedByAi: z.boolean().optional(),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

const items = z.array(EvidenceItemSchema).refine(
  value => new Set(value.map(item => item.id)).size === value.length,
  "证据编号不能重复。",
);
export const EvidenceListInputSchema = z.strictObject({
  items,
  pageNumberPosition: EvidencePageNumberPositionSchema,
  includeSeparators: z.boolean().optional(),
});
export type EvidenceListInput = z.infer<typeof EvidenceListInputSchema>;

export const EvidenceListSchema = EvidenceListInputSchema.extend({
  version: z.literal(1),
  revision,
  updatedAt: z.union([z.literal(""), z.iso.datetime()]),
});
export type EvidenceList = z.infer<typeof EvidenceListSchema>;

export const EvidenceListWriteSchema = EvidenceListInputSchema.extend({ revision });
export type EvidenceListWrite = z.infer<typeof EvidenceListWriteSchema>;

export const EvidenceBundleEntrySchema = EvidenceItemSchema.extend({
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  byteLength: z.int().nonnegative(),
  pageCount: z.int().positive(),
  separatorPage: z.int().positive().optional(),
  startPage: z.int().positive(),
  endPage: z.int().positive(),
  pages: z.array(z.strictObject({ sourcePage: z.int().positive(), bundlePage: z.int().positive() })),
});
export type EvidenceBundleEntry = z.infer<typeof EvidenceBundleEntrySchema>;

export const EvidenceBundleMapSchema = z.strictObject({
  version: z.literal(1),
  exportId: z.string().min(1),
  createdAt: z.iso.datetime(),
  listRevision: revision,
  pageCount: z.int().positive(),
  pageNumberPosition: EvidencePageNumberPositionSchema,
  pdfPath: z.string().min(1),
  catalogPath: z.string().min(1),
  // Older exports remain readable before their first Excel catalog is downloaded.
  excelPath: z.string().min(1).optional(),
  mapPath: z.string().min(1),
  matter: MatterFactsSchema,
  entries: z.array(EvidenceBundleEntrySchema).min(1),
  warnings: z.array(z.string()).optional(),
}).superRefine((map, context) => {
  let nextPage = 1;
  const hasSeparators = map.entries[0]?.separatorPage !== undefined;
  const ids = new Set<string>();
  for (const [index, entry] of map.entries.entries()) {
    const expectedSeparator = hasSeparators ? nextPage++ : undefined;
    if (ids.has(entry.id) || entry.startPage !== nextPage || entry.endPage !== nextPage + entry.pageCount - 1
      || entry.separatorPage !== expectedSeparator
      || entry.pages.length !== entry.pageCount
      || entry.pages.some((page, offset) => page.sourcePage !== offset + 1 || page.bundlePage !== nextPage + offset)) {
      context.addIssue({ code: "custom", path: ["entries", index], message: "证据页码映射不连续或不完整。" });
    }
    ids.add(entry.id);
    nextPage += entry.pageCount;
  }
  if (map.pageCount !== nextPage - 1) {
    context.addIssue({ code: "custom", path: ["pageCount"], message: "合订本总页数与页码映射不一致。" });
  }
});
export type EvidenceBundleMap = z.infer<typeof EvidenceBundleMapSchema>;

export const EvidenceExportProgressSchema = z.strictObject({
  stage: z.enum(["reading", "checking", "merging", "numbering", "writing"]),
  completed: z.int().nonnegative(),
  total: z.int().positive(),
}).refine(progress => progress.completed <= progress.total);
export type EvidenceExportProgress = z.infer<typeof EvidenceExportProgressSchema>;

export const EvidenceExportErrorSchema = z.strictObject({ code: z.string(), message: z.string() });
const exportJob = z.strictObject({ id: z.string().min(1), listRevision: revision });
export const EvidenceExportJobSchema = z.discriminatedUnion("status", [
  exportJob.extend({ status: z.literal("queued") }),
  exportJob.extend({ status: z.literal("running"), progress: EvidenceExportProgressSchema }),
  exportJob.extend({ status: z.literal("complete"), bundle: EvidenceBundleMapSchema }),
  exportJob.extend({ status: z.literal("failed"), error: EvidenceExportErrorSchema }),
]);
export type EvidenceExportJob = z.infer<typeof EvidenceExportJobSchema>;

export const EvidenceViewSchema = z.strictObject({
  list: EvidenceListSchema,
  latestBundle: EvidenceBundleMapSchema.nullable(),
  sources: z.array(z.strictObject({
    id: z.string(),
    status: z.enum(["current", "changed", "missing", "unexported"]),
    message: z.string().optional(),
  })),
});
export type EvidenceView = z.infer<typeof EvidenceViewSchema>;

export const EvidenceCatalogDownloadSchema = z.strictObject({
  fileName: z.string().min(1),
  mimeType: z.enum([
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ]),
  base64: z.string(),
  exportId: z.string().min(1),
  listRevision: revision,
  createdAt: z.iso.datetime(),
  warnings: z.array(z.string()).optional(),
});
export type EvidenceCatalogDownload = z.infer<typeof EvidenceCatalogDownloadSchema>;
