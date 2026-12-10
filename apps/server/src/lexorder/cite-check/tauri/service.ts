import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import { validateAdvisoryRanges } from "./manuscript.js";
import { ApiError } from "../../../errors.js";
import type { CiteCheckWorkspace } from "../input.js";
import type { CiteCheckMarksAccess } from "../marks.js";
import { listWorkbenchHistory, readWorkbenchArchiveFile, readWorkbenchReport } from "../workbench-store.js";
import { readWorkbenchSourceDocument, saveWorkbenchResearch, workbenchResearchTransaction, emptyCiteSourceReview } from "../workbench-research.js";
import { citeEntry, saveCiteEntry, citePinPreview, bindCiteSource, incomingCitation, registerCiteManuscript, excerptText, type CiteEntry } from "./contracts.js";
import { CiteWorkbenchReadingLayoutSchema, type CiteWorkbenchResult, type CiteWorkbenchResearch, type CiteWorkbenchReviewValue, type CiteWorkbenchDocument, type CiteWorkbenchSource, type CiteCheckMarkActor, type CiteCheckActorIdentity, type CiteCheckLawyerMark } from "../workbench-schema.js";
import { entryFormFindings, entryAdvisories, citationNeedsSource, fullCaseFormFindings, ruleNeedsSource } from "./form.js";
import { citationLocator, isBareShortReference } from "./locator.js";
import { singleWordSubstitution, uniqueQuoteWindow } from "./quote-difference.js";
import { reviewPrintedPin } from "./printed-pin.js";
import { exactTextRange } from "./fixed-text-range.js";
import { classifyLayout, readingUnitFor, saveReadingLayoutInput } from "./reading-layout.js";

/** Host adapter for the directly ported Tauri citation components and their entry contract. */
type SavedEntry = CiteWorkbenchResearch["entries"][number];
type MachineReading = { state: "SUPPORTED" | "PARTIAL" | "UNSUPPORTED" | "INSUFFICIENT"; note: string; quote: string | null; runId: string; sourceRevision: number; sessionId: string | null; model: string; provider: string | null; finishedAt: string | null };
function modelReading(): MachineReading | null { return null; }
const fixedRange = citeEntry.shape.manuscript;
const readingText = (text: string) => text.normalize("NFC").replace(/(\p{L})[-\u00ad][ \t]*\r?\n\s*(?=\p{L})/gu, "$1").replace(/[’‘]/gu, "'").replace(/[“”]/gu, '"').replace(/\s+/gu, " ").trim();
const markDecision = (mark?: CiteCheckLawyerMark): CiteEntry["decision"] => ({ state: mark?.status === "confirmed" ? "KEEP" : mark?.status === "needs_change" ? "CORRECT" : mark?.status === "uncertain" ? "QUERY" : "PENDING", note: mark?.note ?? "" });
const suffixNumerals = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
/** The resolved law and article of a statute citation, as the case library filters cited statutes. */
function relatedStatute(row: ReturnType<typeof rowFor>) {
  const title = row?.verification.version?.title;
  if (row?.citation.kind !== "statute" || !title || !row.citation.article) return {};
  const suffix = row.citation.articleSuffix;
  return { statuteLaw: title, statuteArticle: `第${row.citation.article}条` + (suffix ? `之${suffixNumerals[suffix] ?? suffix}` : "") };
}

export function tauriCitationId(reportId: string, rowId: string) {
  const hash = createHash("sha256").update(reportId + "\0" + rowId).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
function material(result: CiteWorkbenchResult, source?: CiteWorkbenchSource, version = 1) {
  return { id: source?.id ?? result.report.id, name: source?.title ?? result.document.title, version, isLatest: true,
    mimeType: (source?.archive.kind ?? result.document.kind) === "pdf" ? "application/pdf" : (source?.archive.kind ?? result.document.kind) === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain" };
}
const locationLabel = (block: CiteWorkbenchDocument["blocks"][number]) => block.page ? `第 ${block.page} 页` : `第 ${block.paragraph} 段`;
function rowFor(result: CiteWorkbenchResult, id: string) { return result.report.rows.find(row => tauriCitationId(result.report.id, row.id) === id); }
/** What the automatic check found for a citation, and the library text it compared against. */
function automatic(result: CiteWorkbenchResult, id: string) {
  const checked = rowFor(result, id);
  return checked ? { checked, original: result.originals[checked.id] ?? checked.verification.quote.expected } : {};
}
function sourceIdentity(source: CiteWorkbenchSource, kind: "CASE" | "STATUTE") {
  return { kind, publisher: source.publisher, jurisdiction: "", url: source.url ?? "", basis: "" };
}
function initialEntry(result: CiteWorkbenchResult, research: CiteWorkbenchResearch, id: string): CiteEntry | null {
  const row = rowFor(result, id);
  if (!row) return null;
  const loc = row.citation.location;
  const block = result.document.blocks.find(block => block.paragraph === loc.paragraph && block.part === loc.part && (loc.page === undefined || block.page === loc.page));
  if (!block) throw new ApiError(409, "lexorder_cite_mapping", "引注无法对应本报告固定原文。");
  const review = research.reviews.find(review => review.rowId === row.id)?.value;
  const reviewedSource = review?.sourceId ? research.sources.find(source => source.id === review.sourceId) : undefined;
  if (review?.sourceId && !reviewedSource) throw new ApiError(409, "lexorder_cite_source_scope", "调查依据的法源不属于本报告。");
  const pin = row.citation.kind === "statute" && row.citation.article ? String(row.citation.article) : "";
  return { authority: row.citation.raw, claim: review?.proposition ?? block.text.slice(0, 2000), quotedText: review?.manuscriptQuote ?? (row.citation.kind === "statute" ? row.citation.quote ?? "" : ""), claimedPin: review?.claimedPin ?? pin,
    manuscript: { documentId: result.report.id, parseRunId: result.document.id, anchorId: block.id, start: 0, end: block.text.length },
    extraction: { id: row.id, authorityKey: (row.citation.kind === "statute" ? "statute:" : "case:") + row.citation.raw, authorityLabel: row.citation.raw,
      ranges: [{ anchorId: block.id, page: block.page ?? null, start: loc.start, end: loc.end, text: row.citation.raw }], contextRanges: [{ anchorId: block.id, page: block.page ?? null, start: 0, end: block.text.length, text: block.text }] },
    lookup: review?.evidence && reviewedSource ? { state: "FIXED", identity: sourceIdentity(reviewedSource, row.citation.kind === "statute" ? "STATUTE" : "CASE"), range: { documentId: reviewedSource.id, parseRunId: review.evidence.sha256, anchorId: review.evidence.blockId, start: review.evidence.start, end: review.evidence.end } } : { state: "UNSEARCHED" },
    assignedSource: undefined,
    pin: { state: review?.pinpoint === "matches" ? "MATCH" : review?.pinpoint === "wrong_page" ? "DIFFERENT" : "UNCHECKED", observed: review?.observedPin ?? "", note: review?.reason ?? "" },
    support: { state: review?.support === "supports_directly" ? "SUPPORTED" : review?.support === "supports_partly" ? "PARTIAL" : review?.support === "does_not_support" || review?.support === "contradicts" ? "UNSUPPORTED" : review?.support === "cannot_verify" ? "INSUFFICIENT" : "UNREVIEWED", note: review?.reason ?? "" }, decision: { state: "PENDING", note: "" } };
}
type FixedDocuments = Map<string, Promise<{ document: CiteWorkbenchDocument; source?: CiteWorkbenchSource }>>;
async function fixed(workspace: CiteCheckWorkspace, sessionId: string, result: CiteWorkbenchResult, research: CiteWorkbenchResearch, value: z.infer<typeof fixedRange>, cache: FixedDocuments = new Map(), verifyArchive = true) {
  let reading = cache.get(value.documentId);
  if (!reading) {
    reading = (async () => {
      if (value.documentId === result.report.id) {
        if (verifyArchive && result.inputArchive) await readWorkbenchArchiveFile(workspace, sessionId, result.report.id, result.inputArchive);
        return { document: result.document };
      }
      const saved = await readWorkbenchSourceDocument(workspace, sessionId, research, value.documentId);
      if (verifyArchive) await readWorkbenchArchiveFile(workspace, sessionId, result.report.id, saved.source.archive);
      return saved;
    })();
    cache.set(value.documentId, reading);
  }
  const { document, source } = await reading;
  const block = document.blocks.find(block => block.id === value.anchorId);
  if (document.id !== value.parseRunId || !block) throw new ApiError(409, "lexorder_cite_fixed_version", "所选原件或提取版本不属于本报告，请重新读取。");
  return { document, source, block, text: exactTextRange(block.text, value.start, value.end), page: block.page ?? null, location: locationLabel(block) };
}
async function snapshot(result: CiteWorkbenchResult, research: CiteWorkbenchResearch, marks: CiteCheckMarksAccess, id: string) {
  const base = initialEntry(result, research, id);
  const saved = research.entries.filter(entry => entry.id === id).at(-1);
  if (!base && !saved) throw new ApiError(404, "lexorder_cite_entry", "本报告中找不到这条核引。");
  const row = rowFor(result, id);
  const markSnapshot = await marks.read(result.document.id, result.report.id);
  const storedMark = row ? markSnapshot.marks.find(mark => mark.rowId === row.id) : undefined;
  const review = research.reviews.find(review => review.rowId === (row?.id ?? id));
  const entry = saved ? structuredClone(saved.entry) : base;
  if (!entry) throw new ApiError(404, "lexorder_cite_entry", "找不到核引原记录。");
  if (!saved || (storedMark?.revision ?? 0) > saved.baseMarkRevision) entry.decision = markDecision(storedMark);
  if (saved && review && review.revision > saved.baseReviewRevision) {
    const projected = initialEntry(result, research, id);
    if (projected) {
      entry.claim = projected.claim; entry.quotedText = projected.quotedText; entry.claimedPin = projected.claimedPin;
      entry.pin = projected.pin; entry.support = projected.support;
      if (projected.lookup.state === "FIXED" && entry.lookup.state === "FIXED" && projected.lookup.range.documentId === entry.lookup.range.documentId) projected.lookup.identity = entry.lookup.identity;
      entry.lookup = projected.lookup; entry.decision = { state: "PENDING", note: "" };
    }
  }
  const revision = saved ? saved.revision + Math.max(0, (storedMark?.revision ?? 0) - saved.baseMarkRevision) + Math.max(0, (review?.revision ?? 0) - saved.baseReviewRevision) : 1 + (storedMark?.revision ?? 0) + (review?.revision ?? 0);
  return { entry, revision, saved, markRevision: storedMark?.revision ?? 0, reviewRevision: review?.revision ?? 0, rowId: row?.id ?? id,
    legacyMarkHistory: row ? markSnapshot.revisions.filter(item => item.rowId === row.id) : [] };
}
async function detail(workspace: CiteCheckWorkspace, sessionId: string, result: CiteWorkbenchResult, research: CiteWorkbenchResearch, marks: CiteCheckMarksAccess, id: string, revision?: number, cache: FixedDocuments = new Map(), verifyArchives = false) {
  const current = await snapshot(result, research, marks, id);
  const historical = revision !== undefined && revision !== current.revision ? research.entries.find(item => item.id === id && item.revision === revision) : undefined;
  if (revision !== undefined && revision !== current.revision && !historical) throw new ApiError(404, "lexorder_cite_entry_revision", "找不到这份历史修订。");
  const entry = historical?.entry ?? current.entry;
  const brief = await fixed(workspace, sessionId, result, research, entry.manuscript, cache, verifyArchives);
  const law = entry.lookup.state === "FIXED" ? await fixed(workspace, sessionId, result, research, entry.lookup.range, cache, verifyArchives) : undefined;
  const quote: "NOT_QUOTED" | "UNREAD" | "MATCH" | "DIFFERENT" = !entry.quotedText ? "NOT_QUOTED" : !law ? "UNREAD" : readingText(law.text).includes(readingText(entry.quotedText)) ? "MATCH" : "DIFFERENT";
  const saved = historical ?? current.saved;
  const extractedContext = excerptText(entry.extraction?.contextRanges ?? []) || brief.text;
    return { id, workbenchRowId: current.rowId, legacyMarkHistory: current.legacyMarkHistory, revision: historical?.revision ?? current.revision, current: !historical, needsRecheck: false, entry,
    history: [...new Set([current.revision, ...research.entries.filter(item => item.id === id).map(item => item.revision)])].sort((a, b) => b - a),
    author: saved?.actorIdentity?.clientId ?? saved?.actor ?? null, savedAt: saved?.at ?? result.report.checkedAt, quote, canWrite: !historical, canConfirm: !historical,
    quoteContext: law ? { brief: extractedContext, source: law.text } : null, quoteDifference: law ? singleWordSubstitution(entry.quotedText, extractedContext, law.text) : null,
    formFindings: entryFormFindings(entry), advisories: entryAdvisories(entry, entry.support.state !== "UNREVIEWED"), machineReading: modelReading(), needsSource: citationNeedsSource(entry), citationLocator: citationLocator(entry),
    readingUnit: readingUnitFor(research.readingLayout ?? null, entry.extraction?.ranges ?? [entry.manuscript]) ?? { kind: brief.block.part ? "FOOTNOTE" : "BODY", number: brief.block.paragraph, page: brief.page },
    manuscript: { document: material(result), text: brief.text, location: brief.location, page: brief.page },
    source: law?.source ? { document: material(result, law.source), text: law.text, location: law.location, page: law.page, researchId: result.report.id, sourceId: law.source.id } : null };
}
function ids(result: CiteWorkbenchResult, research: CiteWorkbenchResearch) { return [...new Set([...result.report.rows.map(row => tauriCitationId(result.report.id, row.id)), ...research.entries.map(entry => entry.id)])]; }
export async function readTauriCitation(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, query: { citation?: string; revision?: string; view?: string }) {
  return workbenchResearchTransaction(workspace, sessionId, { reportId }, async (result, research, marks) => {
    if (query.citation) {
      if (query.view === "runs") return { runs: [] };
      return detail(workspace, sessionId, result, research, marks, query.citation, query.revision ? Number(query.revision) : undefined);
    }
    if (query.view === "reading-scope") return { readingScope: research.readingLayout?.scope ?? null };
    const storedMarks = await marks.read(result.document.id, result.report.id);
    const cachedMarks: CiteCheckMarksAccess = { ...marks, read: async () => storedMarks };
    const cache: FixedDocuments = new Map();
    const rows = await Promise.all(ids(result, research).map(id => detail(workspace, sessionId, result, research, cachedMarks, id, undefined, cache)));
    if (query.view === "marks") return { items: rows.map(row => ({ id: row.id, revision: row.revision, authority: row.entry.authority, decision: row.entry.decision.state,
      page: row.manuscript.page, paragraph: row.readingUnit.number, text: row.entry.extraction?.ranges.map(range => range.text).join(" ") || row.manuscript.text, start: row.entry.manuscript.start,
      parts: row.entry.extraction?.ranges.map(range => ({ page: range.page, text: range.text, before: "", after: "" })) })), truncated: false };
    return { items: rows.map(row => ({ id: row.id, revision: row.revision, manuscript: row.manuscript.document, authority: row.entry.authority, needsRecheck: row.needsRecheck,
      lookup: row.entry.lookup.state, quote: row.quote, pin: row.entry.pin.state, support: row.entry.support.state, decision: row.entry.decision.state, source: row.source?.document ?? null,
      hasClaimedPin: Boolean(row.entry.claimedPin), sourceKind: row.entry.lookup.state === "FIXED" ? row.entry.lookup.identity.kind : row.entry.assignedSource?.identity.kind ?? null,
      statuteSourceKind: rowFor(result, row.id)?.verification.version?.sourceKind,
      statuteEffectiveFromBasis: rowFor(result, row.id)?.verification.version?.effectiveFromBasis,
      ...relatedStatute(rowFor(result, row.id)),
      ...automatic(result, row.id),
      sourceUrl: row.entry.lookup.state === "FIXED" ? row.entry.lookup.identity.url : row.entry.assignedSource?.identity.url ?? rowFor(result, row.id)?.verification.version?.sourceUrl ?? null,
      lookupNote: "notes" in row.entry.lookup ? row.entry.lookup.notes : null, extraction: row.entry.extraction ? { ...row.entry.extraction, parseRunId: result.document.id } : null,
      assignedSource: row.entry.assignedSource, formFindings: row.formFindings, advisories: row.advisories, machineReading: row.machineReading, needsSource: row.needsSource, citationLocator: row.citationLocator, readingUnit: row.readingUnit })), canWrite: true, canConfirm: true, truncated: false, readingScope: research.readingLayout?.scope ?? null };
  });
}
export async function readTauriHistory(workspace: CiteCheckWorkspace, sessionId: string) {
  const history = await listWorkbenchHistory(workspace, sessionId);
  const records = [];
  for (const [index, item] of history.items.entries()) {
    const read = await readTauriCitation(workspace, sessionId, item.reportId, {});
    if (!("items" in read) || !read.items) continue;
    const rows = read.items;
    records.push({ document: { id: item.reportId, name: item.title, version: history.items.length - index, isLatest: index === 0, mimeType: item.kind === "pdf" ? "application/pdf" : item.kind === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain" }, citations: rows.length,
      toReview: rows.filter(row => "decision" in row && row.decision === "PENDING").length, decided: rows.filter(row => "decision" in row && row.decision !== "PENDING").length,
      unchecked: rows.filter(row => "support" in row && row.support === "UNREVIEWED").length, updatedAt: item.checkedAt });
  }
  return { records, canWrite: true };
}
export async function readTauriMaterial(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, documentId: string) {
  return workbenchResearchTransaction(workspace, sessionId, { reportId }, async (result, research, marks) => {
    const source = documentId === reportId ? undefined : await readWorkbenchSourceDocument(workspace, sessionId, research, documentId);
    const doc = source?.document ?? result.document;
    return { document: doc, material: material(result, source?.source), archive: source?.source.archive ?? result.inputArchive,
      status: { state: doc.blocks.some(block => /\S/u.test(block.text)) ? "READY" : "UNSUPPORTED", label: "固定提取版本", detail: doc.notes.join("；"), generation: 1, inProgress: false, canRetry: false, canRepairOcr: false,
        coverage: { totalUnits: doc.pageCount ?? doc.blocks.length, ready: doc.pageCount ?? doc.blocks.length, pending: [], failed: [], unsupported: [], truncated: [] } }, nextOffset: null,
      items: doc.blocks.map(block => ({ documentId, documentName: doc.title, documentVersion: 1, documentSha256: doc.id, runId: doc.id, anchorId: block.id,
        location: block.page ? { kind: "PAGE", page: block.page } : { kind: "PARAGRAPH" }, locationLabel: locationLabel(block), excerpt: block.text })) };
  });
}
export async function saveTauriEntry(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, value: unknown, actor: CiteCheckMarkActor, actorIdentity?: CiteCheckActorIdentity, verifiedBinding = false) {
  const input = saveCiteEntry.parse(value);
  const requestDigest = createHash("sha256").update(JSON.stringify({ id: input.id, expectedRevision: input.expectedRevision, entry: input.entry })).digest("hex");
  return workbenchResearchTransaction(workspace, sessionId, { reportId }, async (result, research, marks) => {
    const receipt = research.entries.find(entry => entry.requestId === input.requestId);
    if (receipt) {
      if (receipt.id !== input.id || receipt.requestDigest !== requestDigest || receipt.actor !== actor || JSON.stringify(receipt.actorIdentity) !== JSON.stringify(actorIdentity)) throw new ApiError(409, "lexorder_cite_entry_request", "此保存请求已用于不同内容或调用者，请重新读取后保存。");
      return { id: receipt.id, revision: receipt.revision };
    }
    const exists = ids(result, research).includes(input.id);
    const previous = exists ? await snapshot(result, research, marks, input.id) : undefined;
    if ((previous?.revision ?? 0) !== input.expectedRevision) throw new ApiError(409, "lexorder_cite_entry_revision", "核引或律师标记已在另一处修改；本处编辑没有覆盖已有记录。");
    const entry = structuredClone(input.entry);
    // Same preservation rule as the original Tauri service: only verified intake
    // and binding create extraction/source metadata; ordinary edits retain it.
    if (!verifiedBinding) { delete entry.extraction; delete entry.assignedSource; }
    const priorEntry = previous?.entry;
    if (!verifiedBinding && priorEntry && JSON.stringify(priorEntry.manuscript) === JSON.stringify(entry.manuscript)) {
      entry.extraction = priorEntry.extraction;
      if (entry.extraction && entry.claimedPin !== priorEntry.claimedPin && entry.extraction.inheritedPin === undefined && isBareShortReference(excerptText(entry.extraction.ranges))) entry.extraction = { ...entry.extraction, inheritedPin: priorEntry.claimedPin };
    }
    if (!verifiedBinding && priorEntry?.assignedSource && (entry.lookup.state === "FIXED" ? entry.lookup.range.documentId === priorEntry.assignedSource.documentId : priorEntry.lookup.state !== "FIXED")) entry.assignedSource = priorEntry.assignedSource;
    const brief = await fixed(workspace, sessionId, result, research, entry.manuscript);
    if (entry.manuscript.documentId !== result.report.id) throw new ApiError(400, "lexorder_cite_entry_manuscript", "文书选区须属于本报告留存原件。");
    if (entry.quotedText && !readingText(brief.text).includes(readingText(entry.quotedText)) && !readingText(excerptText(entry.extraction?.contextRanges ?? [])).includes(readingText(entry.quotedText))) throw new ApiError(400, "lexorder_cite_entry_quote", "文稿引文没有出现在固定的文书选区。");
    const law = entry.lookup.state === "FIXED" ? await fixed(workspace, sessionId, result, research, entry.lookup.range) : undefined;
    if (law && (!law.source || law.text.length > 800)) throw new ApiError(400, "lexorder_cite_entry_source", "请选择本报告留存法源中最多 800 字符的准确依据。");
    const quoteMatches = !entry.quotedText || Boolean(law && readingText(law.text).includes(readingText(entry.quotedText)));
    if (entry.decision.state === "KEEP" && (!law || !quoteMatches || entry.support.state !== "SUPPORTED" || Boolean(entry.claimedPin && entry.pin.state !== "MATCH"))) throw new ApiError(400, "lexorder_cite_entry_keep", "保留须核对固定法源、引文、主张支持和定位。");
    if (entry.extraction) for (const range of [...entry.extraction.ranges, ...entry.extraction.contextRanges]) {
      const block = result.document.blocks.find(block => block.id === range.anchorId);
      if (!block || (block.page ?? null) !== range.page || exactTextRange(block.text, range.start, range.end) !== range.text) throw new ApiError(409, "lexorder_cite_entry_mapping", "提取映射与本报告固定文书不符。");
    }
    const rowId = previous?.rowId ?? input.id;
    const before = research.reviews.find(review => review.rowId === rowId);
    const basis = entry.lookup.state === "FIXED" ? entry.lookup.identity.basis : "notes" in entry.lookup ? entry.lookup.notes : "";
    const reviewValue: CiteWorkbenchReviewValue = { ...emptyCiteSourceReview(), sourceId: law?.source?.id ?? null, proposition: entry.claim, manuscriptQuote: entry.quotedText, claimedPin: entry.claimedPin, observedPin: entry.pin.observed,
      authenticity: entry.lookup.state === "FIXED" ? "verified" : entry.lookup.state === "NOT_FOUND" ? "not_found" : entry.lookup.state === "UNAVAILABLE" ? "unavailable" : "unreviewed",
      quotation: !entry.quotedText ? "not_quoted" : !law ? "unavailable" : quoteMatches ? "matches" : "differs", pinpoint: entry.pin.state === "MATCH" ? "matches" : entry.pin.state === "DIFFERENT" ? "wrong_page" : "unreviewed",
      support: entry.support.state === "SUPPORTED" ? "supports_directly" : entry.support.state === "PARTIAL" ? "supports_partly" : entry.support.state === "UNSUPPORTED" ? "does_not_support" : entry.support.state === "INSUFFICIENT" ? "cannot_verify" : "unreviewed",
      evidence: law?.source && entry.lookup.state === "FIXED" ? { sourceId: law.source.id, sha256: law.source.archive.sha256, blockId: law.block.id, page: law.page, paragraph: law.block.paragraph, section: law.block.section, part: law.block.part,
        start: entry.lookup.range.start, end: entry.lookup.range.end, quote: law.text } : null,
      reason: entry.support.note || entry.pin.note || basis };
    const at = new Date().toISOString();
    const review = { rowId, revision: (before?.revision ?? 0) + 1, at, actor, ...(actorIdentity ? { actorIdentity } : {}), value: reviewValue };
    const saved: SavedEntry = { id: input.id, revision: (previous?.revision ?? 0) + 1, baseMarkRevision: previous?.markRevision ?? 0, baseReviewRevision: review.revision, entry, requestId: input.requestId, requestDigest,
      at, actor, ...(actorIdentity ? { actorIdentity } : {}) };
    const baseline: SavedEntry[] = previous && !research.entries.some(item => item.id === input.id) ? [{ id: input.id, revision: previous.revision, baseMarkRevision: previous.markRevision, baseReviewRevision: previous.reviewRevision,
      at: result.report.checkedAt, actor, ...(actorIdentity ? { actorIdentity } : {}), entry: previous.entry, importedResult: true }] : [];
    const next = { ...research, entries: [...research.entries, ...baseline, saved], reviews: [...research.reviews.filter(item => item.rowId !== rowId), review], revisions: [...research.revisions, { ...review, id: randomUUID(), before: before?.value ?? emptyCiteSourceReview() }] };
    await saveWorkbenchResearch(workspace, sessionId, next);
    return { id: input.id, revision: saved.revision };
  });
}
export async function previewTauriPin(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, value: unknown) {
  const input = citePinPreview.parse(value);
  return workbenchResearchTransaction(workspace, sessionId, { reportId }, async (result, research) => {
    const brief = await fixed(workspace, sessionId, result, research, input.manuscript), law = await fixed(workspace, sessionId, result, research, input.source);
    if (!readingText(brief.text).includes(readingText(input.quotedText))) throw new ApiError(400, "lexorder_cite_pin_quote", "引文未在所选文书原文中出现。");
    const pages = law.document.blocks.flatMap(block => block.page ? [{ anchorId: block.id, text: block.text, page: block.page }] : []);
    const checked = reviewPrintedPin(pages, input.quotedText, input.claimedPin);
    if (checked.state === "UNCHECKED") return checked;
    return { ...checked, hit: undefined, source: { page: checked.hit.anchor.page, location: `第 ${checked.hit.anchor.page} 页`, text: checked.hit.anchor.text.slice(checked.hit.start, checked.hit.end), range: { ...input.source, anchorId: checked.hit.anchor.anchorId, start: checked.hit.start, end: checked.hit.end } } };
  });
}
export async function registerTauriCitations(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, value: unknown, actor: CiteCheckMarkActor, actorIdentity?: CiteCheckActorIdentity) {
  const input = registerCiteManuscript.parse(value);
  return workbenchResearchTransaction(workspace, sessionId, { reportId }, async (result, research, marks) => {
    if (input.documentId !== reportId || input.parseRunId !== result.document.id) throw new ApiError(409, "lexorder_cite_registration_version", "提取索引不属于本报告固定原件。");
    if (result.inputArchive) await readWorkbenchArchiveFile(workspace, sessionId, reportId, result.inputArchive);
    const items: { index: number; id: string; revision: number }[] = [], failed: { index: number; message: string }[] = [];
    let created = 0, existing = 0, annotated = 0;
    const entries = [...research.entries];
    for (const [index, raw] of input.citations.entries()) {
      try {
        const citation = incomingCitation.parse(raw);
        const ranges = citation.ranges ?? [{ anchorId: citation.anchorId, start: citation.start, end: citation.end, page: citation.page, text: citation.text }], context = citation.context?.ranges ?? [];
        const firstRange = ranges[0];
        if (firstRange.anchorId !== citation.anchorId || firstRange.start !== citation.start || firstRange.end !== citation.end || firstRange.text !== citation.text) throw new ApiError(400, "lexorder_cite_registration_mapping", "首个来源位置和引文不一致");
        for (const range of [...ranges, ...context]) {
          const block = result.document.blocks.find(block => block.id === range.anchorId);
          if (!block || (block.page ?? null) !== range.page || exactTextRange(block.text, range.start, range.end) !== range.text) throw new ApiError(409, "lexorder_cite_registration_mapping", "索引选区与固定原文不符。");
          range.locationLabel = locationLabel(block);
          // Corpus blocks have fragment-relative positions, not global text offsets.
          delete range.textOffset;
        }
        for (const parts of [ranges, context]) for (let i = 1; i < parts.length; i++) {
          const before = parts[i - 1], after = parts[i];
          const distance = result.document.blocks.findIndex(block => block.id === after.anchorId) - result.document.blocks.findIndex(block => block.id === before.anchorId);
          if (distance < 0 || distance > 1 || (distance === 0 && after.start < before.end)) throw new ApiError(400, "lexorder_cite_registration_mapping", "跨片段原文须按相邻材料顺序登记");
        }
        const claim = excerptText(context).replace(/\s+/gu, " ").trim(), quotedText = citation.quote ?? "";
        if (claim.length > 2000) throw new ApiError(400, "lexorder_cite_registration_context", "上下文超过核引的 2000 字符上限");
        if (quotedText && !claim.includes(quotedText.replace(/\s+/gu, " ").trim())) throw new ApiError(400, "lexorder_cite_registration_context", "直接引文未出现在所报上下文");
        const authorityLabel = citation.authorityLabel ?? excerptText(ranges).replace(/\s+/gu, " ").trim(), authorityKey = citation.authorityKey ?? "unresolved-" + citation.id;
        const origin = { authorityKey, ranges, contextRanges: context };
        const advisories = citation.advisories;
        const mimeType = material(result).mimeType;
        if (advisories) validateAdvisoryRanges(advisories, origin, mimeType);
        const native = result.report.rows.find(row => ranges.some(range => range.start <= row.citation.location.start && range.end >= row.citation.location.end && range.text.slice(row.citation.location.start - range.start, row.citation.location.end - range.start) === row.citation.raw && range.anchorId === result.document.blocks.find(block => block.paragraph === row.citation.location.paragraph && block.part === row.citation.location.part)?.id));
        const id = native ? tauriCitationId(reportId, native.id) : tauriCitationId(reportId, citation.id);
        const saved = entries.filter(entry => entry.id === id).at(-1);
        if (saved) {
          const current = await snapshot(result, { ...research, entries }, marks, id);
          let revision = current.revision;
          if (advisories && current.entry.extraction) {
            validateAdvisoryRanges(advisories, current.entry.extraction, mimeType);
            const byCode = new Map((advisories.length ? current.entry.extraction.advisories ?? [] : []).map(item => [item.code, item]));
            for (const item of advisories) byCode.set(item.code, item);
            const next = [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
            if (!isDeepStrictEqual(current.entry.extraction.advisories ?? [], next)) {
              revision++;
              entries.push({ id, revision, baseMarkRevision: current.markRevision, baseReviewRevision: current.reviewRevision, at: new Date().toISOString(), actor, ...(actorIdentity ? { actorIdentity } : {}), entry: { ...current.entry, extraction: { ...current.entry.extraction, advisories: next } } });
              annotated++;
            }
          }
          items.push({ index, id, revision }); existing++; continue;
        }
        const first = firstRange;
        const prior = native ? await snapshot(result, research, marks, id) : undefined;
        const entry = citeEntry.parse({ ...(prior?.entry ?? {}), manuscript: prior?.entry.manuscript ?? { documentId: reportId, parseRunId: result.document.id, anchorId: first.anchorId, start: first.start, end: first.end },
          authority: authorityLabel, claim, quotedText, claimedPin: citation.pin ?? "",
          extraction: { id: citation.id, ...origin, authorityLabel, advisories, formFindings: fullCaseFormFindings(authorityKey, excerptText(ranges)), needsSource: ruleNeedsSource(origin, quotedText), ...(isBareShortReference(excerptText(ranges)) && { inheritedPin: citation.pin || "" }) },
          lookup: prior?.entry.lookup ?? { state: "UNSEARCHED" }, pin: prior?.entry.pin ?? { state: "UNCHECKED", observed: "", note: "" }, support: prior?.entry.support ?? { state: "UNREVIEWED", note: "" }, decision: prior?.entry.decision ?? { state: "PENDING", note: "" } });
        const revision = prior?.revision ?? 1;
        entries.push({ id, revision, baseMarkRevision: prior?.markRevision ?? 0, baseReviewRevision: prior?.reviewRevision ?? 0, at: new Date().toISOString(), actor, ...(actorIdentity ? { actorIdentity } : {}), entry, importedResult: Boolean(prior) });
        items.push({ index, id, revision }); created++;
      } catch (error) { failed.push({ index, message: error instanceof Error ? error.message : "未能登记此索引。" }); }
    }
    if (created || annotated) await saveWorkbenchResearch(workspace, sessionId, { ...research, entries });
    return { items, failed, created, existing, annotated };
  });
}
export async function bindTauriSource(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, value: unknown, actor: CiteCheckMarkActor, actorIdentity?: CiteCheckActorIdentity) {
  const input = bindCiteSource.parse(value);
  const items: { index: number; id: string; revision: number }[] = [], failed: { index: number; message: string }[] = [];
  for (const [index, target] of input.items.entries()) {
    try {
      const current = await workbenchResearchTransaction(workspace, sessionId, { reportId }, async (result, research, marks) => {
        const before = await snapshot(result, research, marks, target.id);
        if (before.revision !== target.revision) throw new ApiError(409, "lexorder_cite_entry_revision", "核引已修改，请重读后绑定。");
        const entry = structuredClone(before.entry);
        entry.pin = { state: "UNCHECKED", observed: "", note: "" }; entry.support = { state: "UNREVIEWED", note: "" }; entry.decision = { state: "PENDING", note: "" };
        if (!input.source) { entry.lookup = { state: "UNSEARCHED" }; delete entry.assignedSource; }
        else {
          const source = await readWorkbenchSourceDocument(workspace, sessionId, research, input.source.documentId);
          await readWorkbenchArchiveFile(workspace, sessionId, reportId, source.source.archive);
          if (source.document.id !== input.source.parseRunId) throw new ApiError(409, "lexorder_cite_source_version", "绑定法源的固定版本不一致。");
          const anchors = source.document.blocks.map(block => ({ ...block, anchorId: block.id }));
          const hit = entry.quotedText ? uniqueQuoteWindow(entry.quotedText, anchors) : undefined;
          const ownArticle = !entry.quotedText && source.source.origin === "library" && source.source.rowIds.includes(before.rowId) && anchors.length === 1 ? anchors[0] : undefined;
          const range = hit ? { anchorId: hit.anchor.anchorId, start: hit.start, end: hit.end } : ownArticle ? { anchorId: ownArticle.id, start: 0, end: ownArticle.text.length } : undefined;
          entry.assignedSource = input.source;
          entry.lookup = range && range.end - range.start <= 800 ? { state: "FIXED", identity: input.source.identity, range: { documentId: source.source.id, parseRunId: source.document.id, ...range } }
            : { state: "UNAVAILABLE", notes: "文件版本已固定，但未能唯一确定对应片段；请编辑核引并人工选定法源原文。" };
        }
        return { before, entry };
      });
      const saved = await saveTauriEntry(workspace, sessionId, reportId, { id: target.id, requestId: randomUUID(), expectedRevision: current.before.revision, entry: current.entry }, actor, actorIdentity, true);
      items.push({ index, ...saved });
    } catch (error) { failed.push({ index, message: error instanceof Error ? error.message : "绑定未完成。" }); }
  }
  return { items, failed };
}
export async function saveTauriReadingLayout(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, value: unknown) {
  const input = saveReadingLayoutInput.parse(value);
  return workbenchResearchTransaction(workspace, sessionId, { reportId }, async (result, research) => {
    if (input.documentId !== reportId || input.parseRunId !== result.document.id || result.document.kind !== "pdf" || !result.document.pageCount) throw new ApiError(409, "lexorder_cite_layout_version", "PDF 版面与本报告固定原件不符。");
    if (!result.inputArchive) throw new ApiError(409, "lexorder_cite_layout_original", "此旧报告没有留存原件，不能补称已核对原件版面。");
    await readWorkbenchArchiveFile(workspace, sessionId, reportId, result.inputArchive);
    const anchors: Parameters<typeof classifyLayout>[1] = result.document.blocks.map(block => ({ anchorId: block.id, text: block.text, location: block.page ? { kind: "PAGE", page: block.page } : { kind: "PARAGRAPH" } }));
    const readingLayout = CiteWorkbenchReadingLayoutSchema.parse(classifyLayout(input.pages, anchors, result.document.pageCount));
    if (research.readingLayout?.scope.state === "READY" && readingLayout.scope.state === "PARTIAL") return { readingScope: research.readingLayout.scope };
    await saveWorkbenchResearch(workspace, sessionId, { ...research, readingLayout });
    return { readingScope: readingLayout.scope };
  });
}
export async function readTauriExport(workspace: CiteCheckWorkspace, sessionId: string, reportId: string) {
  return workbenchResearchTransaction(workspace, sessionId, { reportId }, async (result, research, marks) => {
    const storedMarks = await marks.read(result.document.id, reportId), cachedMarks = { ...marks, read: async () => storedMarks };
    const cache: FixedDocuments = new Map();
    const snapshot = await Promise.all(ids(result, research).map(async id => {
      const row = await detail(workspace, sessionId, result, research, cachedMarks, id, undefined, cache, true);
      return { ...row, savedAt: new Date(row.savedAt), readingScope: research.readingLayout?.scope ?? null };
    }));
    return { result, research, snapshot, marks: storedMarks, markRevisions: storedMarks.revisions };
  });
}
export async function citationExportSnapshot(workspace: CiteCheckWorkspace, sessionId: string, reportId: string) { return (await readTauriExport(workspace, sessionId, reportId)).snapshot; }
