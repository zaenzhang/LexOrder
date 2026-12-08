import { z } from "zod";

const text = z.string().trim();
const revision = z.int().nonnegative();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const file = z.string().min(1).max(8192).refine(value => !value.includes("\0"), "材料路径不能包含空字符。");
const dateText = text.min(1).max(500);
const year = z.string().regex(/^(?!0000)\d{4}$/, "年份须为四位公历年份。");
const month = z.string().regex(/^(?!0000)\d{4}-(?:0[1-9]|1[0-2])$/, "年月须为有效的 YYYY-MM。");
const day = z.iso.date().refine(value => !value.startsWith("0000-"), "年份须大于零。");
const partialDate = z.union([year, month, day]);

/** These are calendar labels, not instants or completed dates. A month stays YYYY-MM. */
export const ChronologyDateSchema = z.discriminatedUnion("precision", [
  z.strictObject({ precision: z.literal("day"), text: dateText, start: day, end: z.null() }),
  z.strictObject({ precision: z.literal("month"), text: dateText, start: month, end: z.null() }),
  z.strictObject({ precision: z.literal("year"), text: dateText, start: year, end: z.null() }),
  z.strictObject({ precision: z.literal("range"), text: dateText, start: partialDate, end: partialDate }),
  z.strictObject({ precision: z.literal("unknown"), text: dateText, start: z.null(), end: z.null() }),
]).superRefine((value, context) => {
  if (value.precision === "range" && partialDateOrder(value.start, false) > partialDateOrder(value.end, true)) {
    context.addIssue({ code: "custom", path: ["end"], message: "日期区间的结束时间早于开始时间。" });
  }
});
export type ChronologyDate = z.infer<typeof ChronologyDateSchema>;

// Used only for ordering labels. These sentinels are never stored as event dates.
function partialDateOrder(value: string, last: boolean): string {
  const missing = last ? "99" : "00";
  return value.length === 4 ? `${value}-${missing}-${missing}` : value.length === 7 ? `${value}-${missing}` : value;
}

export function chronologyDateLabel(value: ChronologyDate): string {
  if (value.precision === "unknown") return value.text;
  return value.precision === "range" ? `${value.start} 至 ${value.end}` : value.start;
}

export const ChronologyDecisionSchema = z.enum(["pending", "included", "excluded"]);
export type ChronologyDecision = z.infer<typeof ChronologyDecisionSchema>;

const TextSourceSchema = z.strictObject({
  path: file,
  sha256: digest,
  page: z.int().positive().nullable(),
  section: z.int().positive(),
  sectionLabel: text.max(500),
  paragraph: z.int().positive(),
  start: z.int().nonnegative(),
  end: z.int().positive(),
  quote: z.string().min(1).max(6000),
  extraction: z.enum(["native", "ocr"]),
  complete: z.boolean(),
}).refine(value => value.end > value.start && value.quote.length === value.end - value.start, {
  message: "出处文本与位置不一致。",
});
/** Communication excerpts are decoded records, not offsets into an original page's text. */
const CorrespondenceSourceSchema = z.strictObject({
  kind: z.literal("correspondence"),
  path: file, sha256: digest, page: z.int().positive().nullable(),
  importId: z.string().regex(/^(?:mail|wechat)-[a-f0-9]{64}$/),
  recordId: z.string().min(1),
  transcript: z.strictObject({ path: file, sha256: digest }),
  lineStart: z.int().positive().optional(), lineEnd: z.int().positive().optional(),
  entryIndex: z.int().nonnegative().optional(), imageBundlePage: z.int().positive().optional(),
  quote: z.string().min(1).max(6000),
  extraction: z.enum(["mail", "text", "structured", "ocr", "user-transcription"]),
  complete: z.boolean(),
});
export const ChronologySourceSchema = z.union([TextSourceSchema, CorrespondenceSourceSchema]);
export type ChronologySource = z.infer<typeof ChronologySourceSchema>;

export const ChronologyEventSchema = z.strictObject({
  id: digest,
  date: ChronologyDateSchema,
  event: text.min(1).max(6000),
  source: ChronologySourceSchema,
  decision: ChronologyDecisionSchema,
  note: text.max(4000),
  extractedAt: z.iso.datetime(),
  reviewedAt: z.iso.datetime().nullable(),
  generatedByAi: z.boolean(),
});
export type ChronologyEvent = z.infer<typeof ChronologyEventSchema>;

export function sortChronologyEvents(events: readonly ChronologyEvent[]): ChronologyEvent[] {
  return [...events].sort((a, b) => {
    const left = a.date.start === null ? "~" : partialDateOrder(a.date.start, false);
    const right = b.date.start === null ? "~" : partialDateOrder(b.date.start, false);
    return (left < right ? -1 : left > right ? 1 : 0) || a.source.path.localeCompare(b.source.path, "zh-CN")
      || (a.source.page ?? 0) - (b.source.page ?? 0)
      || ("kind" in a.source ? a.source.entryIndex ?? a.source.lineStart ?? 0 : a.source.section)
        - ("kind" in b.source ? b.source.entryIndex ?? b.source.lineStart ?? 0 : b.source.section)
      || ("kind" in a.source ? 0 : a.source.start) - ("kind" in b.source ? 0 : b.source.start) || a.id.localeCompare(b.id);
  });
}

export function chronologySourceLabel(source: ChronologySource): string {
  if ("kind" in source) {
    const lineKind = source.extraction === "ocr" || source.extraction === "user-transcription" ? "转录" : "原文";
    const place = [
      ...(source.page === null ? [] : [`原件第 ${source.page} 页`]),
      ...(source.entryIndex === undefined ? [] : [`原文件第 ${source.entryIndex + 1} 条`]),
      ...(source.lineStart === undefined ? [] : [`${lineKind}第 ${source.lineStart}${source.lineEnd && source.lineEnd !== source.lineStart ? "–" + source.lineEnd : ""} 行`]),
      ...(source.imageBundlePage === undefined ? [] : [`原图合订第 ${source.imageBundlePage} 页`]),
    ];
    const method = source.extraction === "ocr" ? "OCR 转录" : source.extraction === "user-transcription" ? "用户转写" : "通信记录";
    return `${source.path} · ${place.join("，") || "无固定页码"} · ${method}`;
  }
  const place = source.page === null
    ? `${source.sectionLabel ? source.sectionLabel + "，" : ""}文本段 ${source.paragraph}（无固定页码）`
    : `原件第 ${source.page} 页，文本段 ${source.paragraph}`;
  return `${source.path} · ${place}${source.extraction === "ocr" ? " · OCR" : ""}`;
}

export const ChronologyDocumentSchema = z.strictObject({
  path: file,
  sha256: digest.nullable(),
  extractedAt: z.iso.datetime(),
  status: z.enum(["complete", "partial", "unreadable"]),
  eventCount: z.int().nonnegative(),
  notes: z.array(text.min(1).max(4000)).max(20),
});
export type ChronologyDocument = z.infer<typeof ChronologyDocumentSchema>;

export const ChronologyRecordSchema = z.strictObject({
  version: z.literal(1),
  status: z.literal("draft"),
  revision,
  updatedAt: z.union([z.literal(""), z.iso.datetime()]),
  events: z.array(ChronologyEventSchema).max(2000),
  documents: z.array(ChronologyDocumentSchema).max(200),
}).superRefine((value, context) => {
  if (new Set(value.events.map(event => event.id)).size !== value.events.length) {
    context.addIssue({ code: "custom", path: ["events"], message: "大事记条目编号不能重复。" });
  }
  if (new Set(value.documents.map(document => document.path)).size !== value.documents.length) {
    context.addIssue({ code: "custom", path: ["documents"], message: "材料路径不能重复。" });
  }
});
export type ChronologyRecord = z.infer<typeof ChronologyRecordSchema>;

export const ChronologyExtractInputSchema = z.strictObject({
  revision,
  paths: z.array(file).min(1, "请先选择材料。").max(50).refine(paths => new Set(paths).size === paths.length, "材料路径不能重复。"),
});
export type ChronologyExtractInput = z.infer<typeof ChronologyExtractInputSchema>;

export const ChronologyReviewInputSchema = z.strictObject({
  revision,
  decision: ChronologyDecisionSchema,
  event: text.min(1).max(6000).optional(),
  note: text.max(4000).optional(),
  generatedByAi: z.boolean().optional(),
});
export type ChronologyReviewInput = z.infer<typeof ChronologyReviewInputSchema>;

export const ChronologyExportInputSchema = z.strictObject({
  revision,
  selection: z.enum(["included", "active"]).default("included"),
});
export type ChronologyExportInput = z.infer<typeof ChronologyExportInputSchema>;

export const ChronologyExportResultSchema = z.strictObject({
  relativePath: file,
  sha256: digest,
  revision,
  createdAt: z.iso.datetime(),
  eventCount: z.int().nonnegative(),
  selection: z.enum(["included", "active"]),
  labelStatus: z.enum(["written", "not-written", "not-applicable"]),
  contentId: z.string().nullable(),
  warnings: z.array(z.string()),
});
export type ChronologyExportResult = z.infer<typeof ChronologyExportResultSchema>;

export const ChronologyExportReceiptSchema = ChronologyExportResultSchema.extend({
  id: z.uuid(),
  eventIds: z.array(digest).max(2000),
  sources: z.array(z.strictObject({ path: file, sha256: digest })).max(2000),
});
export type ChronologyExportReceipt = z.infer<typeof ChronologyExportReceiptSchema>;
export const ChronologyExportHistorySchema = z.strictObject({ version: z.literal(1), exports: z.array(ChronologyExportReceiptSchema) });

export const ChronologyViewSchema = z.strictObject({
  record: ChronologyRecordSchema,
  sources: z.array(z.strictObject({
    path: file,
    currentSha256: digest.nullable(),
    message: z.string().optional(),
  })),
  exports: z.array(ChronologyExportReceiptSchema).default([]),
});
export type ChronologyView = z.infer<typeof ChronologyViewSchema>;

export const ChronologyToolInputSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("read") }),
  ChronologyExtractInputSchema.extend({ action: z.literal("extract") }),
  ChronologyReviewInputSchema.extend({ action: z.literal("review"), eventId: digest }),
  ChronologyExportInputSchema.extend({ action: z.literal("export") }),
]);
