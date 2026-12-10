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

export function chronologyDateLabel(value: ChronologyDate, locale: "zh" | "en" | "de" = "zh"): string {
  // The source wording is shown beside this label; printing it here made "2026-08-81" read as a date.
  if (value.precision === "unknown") return locale === "zh" ? "日期待核" : locale === "de" ? "Datum ungeprüft" : "Date unverified";
  return value.precision === "range" ? `${value.start} ${locale === "zh" ? "至" : locale === "de" ? "bis" : "to"} ${value.end}` : value.start;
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

export const ChronologyNatureSchema = z.enum(["uncertain", "planned", "occurred", "statement"]);
export const ChronologyEventTypeSchema = z.enum(["unspecified", "communication", "meeting", "agreement", "payment", "performance", "notice", "decision", "filing", "other"]);
export const ChronologyDateBasisSchema = z.enum(["unknown", "stated", "relative", "inferred", "reviewer"]);
export const ChronologyConfidenceSchema = z.enum(["unknown", "low", "medium", "high"]);
export function chronologyTerms(locale: "zh" | "en" | "de" = "zh") {
  const nature: Record<z.infer<typeof ChronologyNatureSchema>, string> = locale === "zh" ? { uncertain: "性质待核", planned: "计划或约定", occurred: "已发生", statement: "陈述或发言" }
    : locale === "de" ? { uncertain: "Einordnung offen", planned: "Geplant / vereinbart", occurred: "Eingetreten", statement: "Aussage" }
      : { uncertain: "Nature unconfirmed", planned: "Planned / agreed", occurred: "Occurred", statement: "Statement" };
  const eventType: Record<z.infer<typeof ChronologyEventTypeSchema>, string> = locale === "zh" ? { unspecified: "类型未记录", communication: "通信", meeting: "会面", agreement: "协议", payment: "付款", performance: "交付或履行", notice: "通知", decision: "决定", filing: "程序事项", other: "其他" }
    : locale === "de" ? { unspecified: "Typ offen", communication: "Kommunikation", meeting: "Besprechung", agreement: "Vereinbarung", payment: "Zahlung", performance: "Lieferung / Leistung", notice: "Mitteilung", decision: "Entscheidung", filing: "Verfahrensschritt", other: "Sonstiges" }
      : { unspecified: "Type not recorded", communication: "Communication", meeting: "Meeting", agreement: "Agreement", payment: "Payment", performance: "Delivery / performance", notice: "Notice", decision: "Decision", filing: "Procedural step", other: "Other" };
  const decision: Record<ChronologyDecision, string> = locale === "zh" ? { pending: "待取舍", included: "已采用", excluded: "已排除" }
    : locale === "de" ? { pending: "Offen", included: "Übernommen", excluded: "Ausgeschlossen" } : { pending: "Needs review", included: "Included", excluded: "Excluded" };
  const basis: Record<z.infer<typeof ChronologyDateBasisSchema>, string> = locale === "zh" ? { unknown: "依据待核", stated: "原文载明", relative: "相对日期待核", inferred: "推断待核", reviewer: "人工核定" }
    : locale === "de" ? { unknown: "Grundlage offen", stated: "Im Original genannt", relative: "Relative Angabe prüfen", inferred: "Schlussfolgerung prüfen", reviewer: "Manuell bestimmt" }
      : { unknown: "Basis unconfirmed", stated: "Stated in source", relative: "Relative date to review", inferred: "Inference to review", reviewer: "Set by reviewer" };
  const confidence: Record<z.infer<typeof ChronologyConfidenceSchema>, string> = locale === "zh" ? { unknown: "未评估", low: "低", medium: "中", high: "高" }
    : locale === "de" ? { unknown: "Nicht bewertet", low: "Niedrig", medium: "Mittel", high: "Hoch" } : { unknown: "Not assessed", low: "Low", medium: "Medium", high: "High" };
  return { nature, eventType, decision, basis, confidence };
}
export const ChronologyRelationSchema = z.enum(["related", "same_fact", "contradicts"]);
export const ChronologyAssertionSchema = z.strictObject({
  id: digest, source: ChronologySourceSchema, date: ChronologyDateSchema,
  nature: ChronologyNatureSchema, basis: ChronologyDateBasisSchema, note: text.max(1000),
});
export type ChronologyAssertion = z.infer<typeof ChronologyAssertionSchema>;
export const ChronologyMetadataSchema = z.strictObject({
  nature: ChronologyNatureSchema, eventType: ChronologyEventTypeSchema,
  actors: z.array(text.min(1).max(200)).max(50), disputed: z.boolean(), key: z.boolean(), confidence: ChronologyConfidenceSchema,
  issues: z.array(text.min(1).max(1000)).max(20),
});
export const ChronologyDetailsSchema = z.strictObject({
  ...ChronologyMetadataSchema.shape, assertions: z.array(ChronologyAssertionSchema).min(1).max(100),
  relations: z.array(z.strictObject({ eventId: digest, kind: ChronologyRelationSchema, note: text.max(1000) })).max(100),
  originIds: z.array(digest).max(100), replacementIds: z.array(digest).max(20),
  creationHash: digest.optional(),
}).superRefine((value, ctx) => {
  if (new Set(value.assertions.map(item => item.id)).size !== value.assertions.length) ctx.addIssue({ code: "custom", path: ["assertions"], message: "来源编号不能重复。" });
});
export type ChronologyDetails = z.infer<typeof ChronologyDetailsSchema>;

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
  details: ChronologyDetailsSchema.optional(),
});
export type ChronologyEvent = z.infer<typeof ChronologyEventSchema>;

/** An older saved event has an unclassified nature. Its recorded date and source remain unchanged. */
export function chronologyDetails(event: ChronologyEvent): ChronologyDetails {
  if (event.details) return event.details;
  return { nature: "uncertain", eventType: "unspecified", actors: [], disputed: false, key: false, confidence: "unknown", issues: [],
    assertions: [{ id: event.id, source: event.source, date: event.date, nature: "uncertain", basis: "unknown", note: "" }],
    relations: [], originIds: [], replacementIds: [] };
}
export function chronologyDateBounds(value: ChronologyDate): { start: string; end: string } | null {
  if (value.start === null) return null;
  const first = (part: string) => part.length === 4 ? part + "-01-01" : part.length === 7 ? part + "-01" : part;
  const last = (part: string) => {
    if (part.length === 4) return part + "-12-31";
    if (part.length === 7) {
      const [year, month] = part.split("-").map(Number);
      const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
      const days = month === 2 ? leap ? 29 : 28 : [4, 6, 9, 11].includes(month) ? 30 : 31;
      return part + "-" + days;
    }
    return part;
  };
  return { start: first(value.start), end: last(value.end ?? value.start) };
}
export function chronologyDateConflict(event: ChronologyEvent): boolean {
  const ranges = chronologyDetails(event).assertions.map(item => chronologyDateBounds(item.date)).filter(value => value !== null);
  return ranges.some((a, index) => ranges.slice(index + 1).some(b => a.end < b.start || b.end < a.start));
}

/** Conservative: a full day, a complete non-OCR source, no open issue beyond the pending classification, no dispute, relation, date conflict or twin. */
export function isClearChronologyEvent(event: ChronologyEvent, all: readonly ChronologyEvent[]): boolean {
  const details = chronologyDetails(event);
  return event.decision === "pending" && event.date.precision === "day" && event.source.complete && event.source.extraction !== "ocr"
    && details.issues.every(issue => issue === "classification_pending") && !details.disputed && details.relations.length === 0
    && !chronologyDateConflict(event)
    && !all.some(other => other.id !== event.id && other.decision !== "excluded" && other.date.start === event.date.start && other.event === event.event);
}

export const ChronologyHistorySchema = z.strictObject({
  revision, at: z.iso.datetime(), action: z.enum(["extract", "create", "review", "merge", "split", "link"]), reason: text.max(2000),
  actor: z.strictObject({ kind: z.enum(["client", "agent"]), role: text.max(100), sessionId: z.string().nullable() }),
  before: z.array(ChronologyEventSchema).max(2000), after: z.array(ChronologyEventSchema).max(2000),
});
export type ChronologyHistory = z.infer<typeof ChronologyHistorySchema>;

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

export function chronologySourceLabel(source: ChronologySource, locale: "zh" | "en" | "de" = "zh"): string {
  if (locale !== "zh") {
    const page = source.page === null ? "" : `${locale === "de" ? "Original S." : "Original p."} ${source.page}`;
    if ("kind" in source) return [source.path, page,
      source.entryIndex === undefined ? "" : `${locale === "de" ? "Datensatz" : "Record"} ${source.entryIndex + 1}`,
      source.lineStart === undefined ? "" : `${locale === "de" ? "Zeilen" : "Lines"} ${source.lineStart}–${source.lineEnd ?? source.lineStart}`,
      source.imageBundlePage === undefined ? "" : `${locale === "de" ? "Bildband S." : "Image bundle p."} ${source.imageBundlePage}`,
      source.extraction === "ocr" ? "OCR" : source.extraction === "user-transcription" ? locale === "de" ? "Manuelle Transkription" : "User transcription" : locale === "de" ? "Kommunikationsdatensatz" : "Communication record"].filter(Boolean).join(" · ");
    return [source.path, page || `${locale === "de" ? "Abschnitt" : "Section"} ${source.section} · ${locale === "de" ? "Absatz" : "Paragraph"} ${source.paragraph}`, source.extraction === "ocr" ? "OCR" : ""].filter(Boolean).join(" · ");
  }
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
  history: z.array(ChronologyHistorySchema).max(10000).optional(),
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
  date: ChronologyDateSchema.optional(),
  metadata: ChronologyMetadataSchema.optional(),
  assertions: z.array(ChronologyAssertionSchema.pick({ id: true, date: true, nature: true, basis: true, note: true })).min(1).max(100).optional(),
});
export type ChronologyReviewInput = z.infer<typeof ChronologyReviewInputSchema>;

const eventText = text.min(1).max(6000);
const metadata = ChronologyMetadataSchema;
export const ChronologyCreateInputSchema = z.strictObject({
  revision, requestId: z.uuid(), event: eventText, date: ChronologyDateSchema, metadata,
  path: file, expectedSha256: digest, quote: z.string().min(1).max(6000), section: z.int().positive().optional(), start: z.int().nonnegative().optional(),
});
export type ChronologyCreateInput = z.infer<typeof ChronologyCreateInputSchema>;
export const ChronologyMaterialSchema = z.strictObject({ path: file, sha256: digest, complete: z.boolean(),
  sections: z.array(z.strictObject({ section: z.int().positive(), page: z.int().positive().nullable(), text: z.string().max(2_000_000), complete: z.boolean(), extraction: z.enum(["native", "ocr"]) })).max(5000),
}).refine(value => value.sections.reduce((sum, section) => sum + section.text.length, 0) <= 2_000_000, "材料文字超过单次读取范围。");
export type ChronologyMaterial = z.infer<typeof ChronologyMaterialSchema>;
export const ChronologyStructureInputSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("merge"), revision, requestId: z.uuid(), eventIds: z.array(digest).min(2).max(20), event: eventText, reason: text.min(1).max(2000) }),
  z.strictObject({ action: z.literal("split"), revision, requestId: z.uuid(), eventId: digest, reason: text.min(1).max(2000),
    parts: z.array(z.strictObject({ event: eventText, date: ChronologyDateSchema, nature: ChronologyNatureSchema, eventType: ChronologyEventTypeSchema,
      actors: z.array(text.min(1).max(200)).max(50), assertionIds: z.array(digest).min(1).max(100) })).min(2).max(10) }),
  z.strictObject({ action: z.literal("link"), revision, eventIds: z.tuple([digest, digest]), relation: ChronologyRelationSchema, reason: text.min(1).max(1000) }),
]);
export type ChronologyStructureInput = z.infer<typeof ChronologyStructureInputSchema>;

export const ChronologyExportInputSchema = z.strictObject({
  revision,
  viewId: z.uuid().optional(), managerRevision: revision.optional(), viewRevision: revision.optional(),
  selection: z.enum(["included", "active"]).default("included"),
  format: z.enum(["docx", "csv"]).optional(), includeOriginals: z.boolean().optional(), locale: z.enum(["zh", "en", "de"]).optional(),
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
  format: z.enum(["docx", "csv"]).optional(),
});
export type ChronologyExportResult = z.infer<typeof ChronologyExportResultSchema>;

export const ChronologyExportReceiptSchema = ChronologyExportResultSchema.extend({
  id: z.uuid(),
  topicScope: z.strictObject({ viewId: z.uuid(), name: z.string(), viewRevision: revision, managerRevision: revision }).optional(),
  eventIds: z.array(digest).max(2000),
  sources: z.array(z.strictObject({ path: file, sha256: digest })).max(2000),
});
export type ChronologyExportReceipt = z.infer<typeof ChronologyExportReceiptSchema>;
export const ChronologyExportHistorySchema = z.strictObject({ version: z.literal(1), exports: z.array(ChronologyExportReceiptSchema) });

/** Files read automatically when they entered the matter, and files left for a lawyer to extract. */
export const ChronologyAutomaticSchema = z.strictObject({
  extracted: z.array(z.strictObject({ path: file, eventCount: z.int().nonnegative(), at: z.iso.datetime() })).max(200),
  skipped: z.array(z.strictObject({ path: file, reason: z.enum(["needs_ocr", "excluded", "too_large", "cap", "unreadable", "busy"]), at: z.iso.datetime() })).max(200),
});
export type ChronologyAutomatic = z.infer<typeof ChronologyAutomaticSchema>;

export const ChronologyViewSchema = z.strictObject({
  record: ChronologyRecordSchema,
  automatic: ChronologyAutomaticSchema.optional(),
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
  z.strictObject({ action: z.literal("material"), path: file }),
  ChronologyExtractInputSchema.extend({ action: z.literal("extract") }),
  ChronologyCreateInputSchema.extend({ action: z.literal("create") }),
  ChronologyReviewInputSchema.extend({ action: z.literal("review"), eventId: digest }),
  // The domain action (merge/split/link) stays intact inside this envelope.
  z.strictObject({ action: z.literal("structure"), input: ChronologyStructureInputSchema }),
  ChronologyExportInputSchema.extend({ action: z.literal("export") }),
]);
