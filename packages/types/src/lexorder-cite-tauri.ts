// Directly ported from archive/codex/tauri-archive-20261126 src/server/cite-check/contracts.ts; host identifiers replace Prisma cuid identifiers.
import { z } from "zod";
const fragmentSelection = z.strictObject({ documentId: z.string().min(1).max(512), parseRunId: z.string().min(1).max(512), anchorId: z.string().min(1).max(512), start: z.int().nonnegative(), end: z.int().positive() }).refine(value => value.end > value.start);

const text = (max: number) => z.string().trim().max(max);
const pinState = z.enum(["UNCHECKED", "MATCH", "DIFFERENT"]);
const decision = z.enum(["PENDING", "QUERY", "CORRECT", "KEEP"]);
const support = z.enum(["UNREVIEWED", "SUPPORTED", "PARTIAL", "UNSUPPORTED", "INSUFFICIENT"]);
export const sourceIdentity = z.strictObject({
  kind: z.enum(["CASE", "STATUTE", "OTHER", "MATERIAL"]),
  publisher: text(300).min(1), jurisdiction: text(150).min(1),
  url: text(1500).refine(value => {
    if (!value) return true;
    const url = URL.parse(value);
    return url?.protocol === "https:" && !url.username && !url.password;
  }, "请填写公开 HTTPS 出处"),
  basis: text(1000).min(1),
});
const lookup = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("UNSEARCHED") }),
  z.strictObject({ state: z.enum(["NOT_FOUND", "UNAVAILABLE"]), notes: text(2000).min(1) }),
  z.strictObject({ state: z.literal("FIXED"), identity: sourceIdentity, range: fragmentSelection }),
]);
const occurrenceRange = z.object({
  anchorId: z.string().min(1).max(512), page: z.number().int().positive().nullable(),
  start: z.number().int().nonnegative(), end: z.number().int().positive(), text: z.string().min(1).max(6000), locationLabel: z.string().max(128).optional(),
  textOffset: z.number().int().nonnegative().optional(),
});
export const citeAdvisory = z.strictObject({
  code: z.enum(["overstatement-words", "typeface-case-roman"]),
  ranges: z.array(occurrenceRange).min(1).max(32),
  fontEvidence: z.strictObject({
    italicNames: z.number().int().min(3).max(100000),
    romanNames: z.number().int().positive().max(100000),
    fontNames: z.array(z.string().trim().min(1).max(180)).min(1).max(32),
  }).optional(),
});
export type CiteAdvisory = z.infer<typeof citeAdvisory>;
export function excerptText(ranges: z.infer<typeof occurrenceRange>[]) {
  return ranges.reduce((text, part, i) => {
    const prior = ranges[i - 1];
    const contiguous = prior?.textOffset !== undefined && part.textOffset === prior.textOffset + prior.text.length;
    return text + (i > 0 && !contiguous ? " " : "") + part.text;
  }, "");
}
const extraction = z.object({
  id: z.string().min(1).max(640), authorityKey: z.string().min(1).max(640), authorityLabel: text(300).min(1),
  ranges: z.array(occurrenceRange).min(1).max(32), contextRanges: z.array(occurrenceRange).max(32),
  formFindings: z.array(z.strictObject({ code: z.literal("at-in-full-cite"), label: text(160) })).optional(),
  advisories: z.array(citeAdvisory).max(2).optional(),
  needsSource: z.boolean().optional(),
  inheritedPin: text(160).optional(),
});
const assignedSource = z.strictObject({ documentId: z.string().min(1).max(512), parseRunId: z.string().min(1).max(512), identity: sourceIdentity });
export const incomingCitation = occurrenceRange.extend({
  advisories: extraction.shape.advisories,
  id: extraction.shape.id, authorityKey: extraction.shape.authorityKey.nullable(), authorityLabel: extraction.shape.authorityLabel.nullable(),
  pin: z.string().max(160).nullable(), ranges: extraction.shape.ranges.optional(),
  context: z.object({ text: z.string().max(6000), ranges: extraction.shape.contextRanges }).nullable().optional(),
  quote: z.string().max(3000).nullable().optional(),
});
export const registerCiteManuscript = z.strictObject({ documentId: z.string().min(1).max(512), parseRunId: z.string().min(1).max(512), citations: z.array(z.unknown()).min(1).max(64) });
export const revisionRef = z.strictObject({ id: z.uuid(), revision: z.number().int().positive() });
export const bindCiteSource = z.strictObject({ items: z.array(revisionRef).min(1).max(64), source: assignedSource.nullable() });
export const citeEntry = z.strictObject({
  manuscript: fragmentSelection,
  extraction: extraction.optional(), assignedSource: assignedSource.optional(),
  authority: text(300).min(1), claim: text(2000), quotedText: text(3000), claimedPin: text(160),
  lookup,
  pin: z.strictObject({ state: pinState, observed: text(160), note: text(1000) }),
  support: z.strictObject({ state: support, note: text(2000) }),
  decision: z.strictObject({ state: decision, note: text(2000) }),
}).superRefine((entry, ctx) => {
  function invalid(path: string, message: string) { ctx.addIssue({ path: [path], code: "custom", message }); }
  const fixed = entry.lookup.state === "FIXED";
  if (!entry.claim && (!entry.extraction || entry.support.state !== "UNREVIEWED" || entry.decision.state === "KEEP"))
    invalid("claim", "请先固定或填写待核文书主张");
  if (entry.lookup.state === "FIXED" && entry.lookup.range.documentId === entry.manuscript.documentId)
    invalid("lookup", "文书及所引原件须分别选定");
  if (entry.pin.state !== "UNCHECKED" && (!fixed || !entry.claimedPin || !entry.pin.observed || !entry.pin.note))
    invalid("pin", "核对定位须有固定法源、原定位、所见定位和理由");
  if (entry.support.state !== "UNREVIEWED" && (!entry.support.note || (!fixed && entry.support.state !== "INSUFFICIENT")))
    invalid("support", "判断主张须记录理由，缺原文时仅可记为材料不足");
  if (entry.decision.state !== "PENDING" && !entry.decision.note) invalid("decision", "请填写人工决定的理由");
});
export const saveCiteEntry = z.strictObject({
  id: z.uuid(), requestId: z.uuid(), expectedRevision: z.number().int().nonnegative(), entry: citeEntry,
});
export const citePinPreview = z.strictObject({
  manuscript: fragmentSelection, source: fragmentSelection, quotedText: text(3000).min(1), claimedPin: text(160).min(1),
});
export type CitePinPreviewInput = z.infer<typeof citePinPreview>;

export const citeFilter = z.strictObject({ manuscript: z.string().min(1).max(512).optional() });
export const citeId = z.uuid();
export const citeRevision = z.coerce.number().int().positive();
export const citeModelScope = z.strictObject({ id: citeId, revision: z.number().int().positive() });
export const startCiteModel = citeModelScope.extend({
  runId: z.uuid(), confirmed: z.literal(true), model: text(160).min(1), origin: z.url().max(400),
});
export const citeModelResult = z.strictObject({
  state: z.enum(["SUPPORTED", "PARTIAL", "UNSUPPORTED", "INSUFFICIENT"]),
  note: text(1500).min(1), quote: z.string().max(1500).nullable(),
});
export type CiteEntry = z.infer<typeof citeEntry>;
export type CiteInput = z.infer<typeof saveCiteEntry>;
