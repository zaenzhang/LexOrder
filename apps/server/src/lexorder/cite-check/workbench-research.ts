import { randomUUID } from "node:crypto";
import { ApiError } from "../../errors.js";
import { readJson, writeJson } from "../json-store.js";
import { jurisdictionProvider } from "../jurisdiction-provider.js";
import { readLexorderResearchSources } from "../research-sources.js";
import type { CiteCheckWorkspace } from "./input.js";
import { withCiteCheckMarks } from "./marks.js";
import { compareCiteSourceQuote } from "./verify.js";
import { readCiteWorkbenchDocument, readCiteWorkbenchProjectFile } from "./workbench-document.js";
import { readWorkbenchArchiveFile, readWorkbenchReport, saveWorkbenchArchive, workbenchHeadPath, workbenchResearchPath, workbenchSourcePath } from "./workbench-store.js";
import {
  CiteWorkbenchResearchSchema, CiteWorkbenchSourceDocumentSchema,
  CiteWorkbenchSourceInputSchema, CiteWorkbenchReviewInputSchema, CiteWorkbenchLookupInputSchema,
  type CiteWorkbenchResult, type CiteWorkbenchResearch, type CiteWorkbenchSource, type CiteWorkbenchSourceDocument,
  type CiteWorkbenchSourceInput, type CiteWorkbenchReviewValue, type CiteWorkbenchReviewInput, type CiteCheckMarkActor,
  type CiteWorkbenchLookupInput, type CiteWorkbenchFindSources, type CiteCheckActorIdentity,
} from "./workbench-schema.js";

export function emptyCiteSourceReview(): CiteWorkbenchReviewValue {
  return { sourceId: null, proposition: "", manuscriptQuote: "", claimedPin: "", observedPin: "", authenticity: "unreviewed",
    quotation: "unreviewed", pinpoint: "unreviewed", support: "unreviewed", evidence: null, issues: [], reason: "" };
}
const emptyResearch = (result: CiteWorkbenchResult): CiteWorkbenchResearch => ({ documentId: result.document.id, reportId: result.report.id,
  sources: [], reviews: [], revisions: [], lookups: [], entries: [] });
export async function readWorkbenchResearch(workspace: CiteCheckWorkspace, sessionId: string, result: CiteWorkbenchResult): Promise<CiteWorkbenchResearch> {
  const saved = await readJson(await workbenchResearchPath(workspace.path, sessionId, result.report.id));
  if (saved === undefined) return emptyResearch(result);
  const parsed = CiteWorkbenchResearchSchema.safeParse(saved);
  if (!parsed.success || parsed.data.documentId !== result.document.id || parsed.data.reportId !== result.report.id) {
    throw new ApiError(503, "lexorder_cite_research_record", "来源调查记录无法读取，请保留案件记录后重试。");
  }
  const research = parsed.data;
  const rows = new Set([...result.report.rows.map(row => row.id), ...research.entries.map(entry => entry.id)]);
  if (new Set(research.sources.map(source => source.id)).size !== research.sources.length || new Set(research.reviews.map(review => review.rowId)).size !== research.reviews.length
    || research.sources.some(source => source.archive.workspaceId !== workspace.id || source.archive.sessionId !== sessionId || source.archive.reportId !== result.report.id || source.rowIds.some(id => !rows.has(id)))
    || research.reviews.some(review => !rows.has(review.rowId))) throw new ApiError(409, "lexorder_cite_research_scope", "来源调查的案件、会话或条目归属不一致。");
  return research;
}
function requireRow(result: CiteWorkbenchResult, rowId: string) {
  const row = result.report.rows.find(item => item.id === rowId);
  if (!row) throw new ApiError(404, "lexorder_cite_research_row", "找不到本报告的这条引注。");
  return row;
}
export async function workbenchResearchTransaction<T>(workspace: CiteCheckWorkspace, sessionId: string, identity: { documentId?: string; reportId: string }, action: (result: CiteWorkbenchResult, research: CiteWorkbenchResearch, marks: import("./marks.js").CiteCheckMarksAccess) => Promise<T>) {
  const paths = await Promise.all([workbenchHeadPath(workspace.path, sessionId), workbenchResearchPath(workspace.path, sessionId, identity.reportId)]);
  return withCiteCheckMarks(workspace.path, paths, async marks => {
    const result = await readWorkbenchReport(workspace, sessionId, identity.reportId);
    if (!result || identity.documentId && result.document.id !== identity.documentId) throw new ApiError(409, "lexorder_cite_research_identity", "文书与核引报告不一致，请重新读取。");
    return action(result, await readWorkbenchResearch(workspace, sessionId, result), marks);
  });
}
export function getWorkbenchResearch(workspace: CiteCheckWorkspace, sessionId: string, reportId: string) {
  return workbenchResearchTransaction(workspace, sessionId, { reportId }, async (_result, research) => research);
}
export async function saveWorkbenchResearch(workspace: CiteCheckWorkspace, sessionId: string, research: CiteWorkbenchResearch) {
  await writeJson(await workbenchResearchPath(workspace.path, sessionId, research.reportId), CiteWorkbenchResearchSchema.parse(research));
}
export async function readWorkbenchSourceDocument(workspace: CiteCheckWorkspace, sessionId: string, research: CiteWorkbenchResearch, sourceId: string): Promise<CiteWorkbenchSourceDocument> {
  const source = research.sources.find(item => item.id === sourceId);
  if (!source) throw new ApiError(404, "lexorder_cite_source", "这份法源不属于本报告。");
  const saved = CiteWorkbenchSourceDocumentSchema.safeParse(await readJson(await workbenchSourcePath(workspace.path, sessionId, research.reportId, sourceId)));
  if (!saved.success || JSON.stringify(saved.data.source) !== JSON.stringify(source) || saved.data.document.id !== source.archive.sha256) {
    throw new ApiError(409, "lexorder_cite_source_version", "法源的固定版本或提取映射无法核实，请保留原记录。");
  }
  return saved.data;
}
export function getWorkbenchSource(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, sourceId: string) {
  return workbenchResearchTransaction(workspace, sessionId, { reportId }, async (_result, research) => {
    const document = await readWorkbenchSourceDocument(workspace, sessionId, research, sourceId);
    await readWorkbenchArchiveFile(workspace, sessionId, reportId, document.source.archive);
    return document;
  });
}
/** Called inside the new report transaction, before that report becomes visible. */
export async function seedWorkbenchSources(workspace: CiteCheckWorkspace, sessionId: string, result: CiteWorkbenchResult, actor: CiteCheckMarkActor, signal?: AbortSignal, actorIdentity?: CiteCheckActorIdentity) {
  const research = emptyResearch(result);
  const groups = new Map<string, { source: CiteWorkbenchSource; document: CiteWorkbenchSourceDocument["document"] }>();
  for (const row of result.report.rows) {
    signal?.throwIfAborted();
    const body = result.originals[row.id], version = row.verification.version;
    if (!body || !version) continue;
    const key = JSON.stringify([version.id, version.title, body]);
    const found = groups.get(key);
    if (found) { found.source.rowIds.push(row.id); continue; }
    const id = randomUUID();
    const read = await readCiteWorkbenchDocument({ kind: "text", title: `${version.title} · ${row.citation.raw}`.slice(0, 200), text: body, expectedReportId: null }, signal);
    const archive = await saveWorkbenchArchive(workspace, sessionId, result.report.id, id, read);
    const source: CiteWorkbenchSource = { id, rowIds: [row.id], title: read.document.title, origin: "library",
      url: /^https?:\/\//u.test(version.sourceUrl) ? version.sourceUrl : undefined, publisher: version.publisher ?? "", version: version.id,
      versionDate: version.effectiveFrom, partial: true, readable: true, archive, createdAt: archive.createdAt, actor, ...(actorIdentity ? { actorIdentity } : {}) };
    groups.set(key, { source, document: read.document });
  }
  for (const item of groups.values()) {
    await writeJson(await workbenchSourcePath(workspace.path, sessionId, result.report.id, item.source.id), item);
    research.sources.push(item.source);
    for (const rowId of item.source.rowIds) research.lookups.push({ id: randomUUID(), rowId, query: requireRow(result, rowId).citation.raw,
      provider: "bundled-statute-library", url: item.source.url, outcome: "found", note: "核对时已读取并固定此法规版本的条文；仅为部分法源原文，不代表论点支持结论。",
      at: item.source.createdAt, actor, method: "library", ...(actorIdentity ? { actorIdentity } : {}) });
  }
  await saveWorkbenchResearch(workspace, sessionId, research);
}
export async function attachWorkbenchSource(workspace: CiteCheckWorkspace, sessionId: string, value: CiteWorkbenchSourceInput, actor: CiteCheckMarkActor, signal?: AbortSignal, actorIdentity?: CiteCheckActorIdentity) {
  const input = CiteWorkbenchSourceInputSchema.parse(value);
  return workbenchResearchTransaction(workspace, sessionId, input, async (result, research) => {
    if (!result.report.rows.some(row => row.id === input.rowId) && !research.entries.some(entry => entry.id === input.rowId)) throw new ApiError(404, "lexorder_cite_research_row", "找不到本报告的这条引注。");
    if (research.sources.some(source => source.id === input.sourceId)) throw new ApiError(409, "lexorder_cite_source_exists", "此法源版本已保存，请读取原记录；不能覆盖原件。");
    if (research.sources.length >= 1500) throw new ApiError(413, "lexorder_cite_sources_limit", "本报告的来源版本已达到 1500 份，请另建核引报告。");
    signal?.throwIfAborted();
    const read = input.kind === "project_file" ? await readCiteWorkbenchProjectFile(workspace, input, signal) : await readCiteWorkbenchDocument({ ...input, expectedReportId: null }, signal);
    signal?.throwIfAborted();
    const archive = await saveWorkbenchArchive(workspace, sessionId, result.report.id, input.sourceId, read);
    const source: CiteWorkbenchSource = { id: input.sourceId, rowIds: [input.rowId], title: input.title,
      origin: input.kind === "project_file" ? "project_file" : input.kind === "text" ? "submitted_text" : "upload",
      url: input.url, publisher: input.publisher, version: input.version, versionDate: input.versionDate,
      partial: input.partial, readable: read.document.blocks.some(block => /\S/u.test(block.text)), archive, createdAt: archive.createdAt, actor, ...(actorIdentity ? { actorIdentity } : {}) };
    await writeJson(await workbenchSourcePath(workspace.path, sessionId, result.report.id, source.id), { source, document: read.document });
    signal?.throwIfAborted();
    const next = { ...research, sources: [...research.sources, source] };
    await saveWorkbenchResearch(workspace, sessionId, next);
    return next;
  });
}
export function recordWorkbenchLookup(workspace: CiteCheckWorkspace, sessionId: string, value: CiteWorkbenchLookupInput, actor: CiteCheckMarkActor, actorIdentity?: CiteCheckActorIdentity) {
  const input = CiteWorkbenchLookupInputSchema.parse(value);
  return workbenchResearchTransaction(workspace, sessionId, input, async (result, research) => {
    requireRow(result, input.rowId);
    if (!input.note.trim()) throw new ApiError(400, "lexorder_cite_lookup_basis", "请记录实际查找经过或无法获取原文的原因。");
    const { documentId: _documentId, reportId: _reportId, ...observation } = input;
    const next: CiteWorkbenchResearch = { ...research, lookups: [...research.lookups, { ...observation, id: randomUUID(), at: new Date().toISOString(), actor, method: "manual", ...(actorIdentity ? { actorIdentity } : {}) }] };
    await saveWorkbenchResearch(workspace, sessionId, next);
    return next;
  });
}
export async function findWorkbenchSources(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, rowId: string): Promise<CiteWorkbenchFindSources> {
  const research = await workbenchResearchTransaction(workspace, sessionId, { reportId }, async (result, saved) => { requireRow(result, rowId); return saved; });
  const scope = await jurisdictionProvider.forWorkspace(workspace, "citation");
  const registries = await Promise.all(jurisdictionProvider.resources(scope, "researchSources").map(resource => readLexorderResearchSources({}, resource.path)));
  return { research, providers: registries.flatMap(registry => registry.sources), notes: [
    "法规库中实际读取的原文已固定为来源版本。外部来源登记表只是可打开的查找入口，不代表已联网检索或核实内容。",
    "本流程未调用语言模型；请打开来源、保留实际原文，并记录人工核验依据。缺少原文时保留无法核验，不推定支持。",
  ] };
}
export function saveWorkbenchReview(workspace: CiteCheckWorkspace, sessionId: string, rowId: string, value: CiteWorkbenchReviewInput, actor: CiteCheckMarkActor, actorIdentity?: CiteCheckActorIdentity) {
  const input = CiteWorkbenchReviewInputSchema.parse(value);
  return workbenchResearchTransaction(workspace, sessionId, input, async (result, research) => {
    const row = requireRow(result, rowId);
    const previous = research.reviews.find(review => review.rowId === rowId);
    if ((previous?.revision ?? 0) !== input.expectedRevision) throw new ApiError(409, "lexorder_cite_review_revision", "这条引注的调查结论已在另一处修改；本处编辑没有覆盖原记录。");
    const nextValue = input.value;
    const source = nextValue.sourceId ? await readWorkbenchSourceDocument(workspace, sessionId, research, nextValue.sourceId) : null;
    if (source) await readWorkbenchArchiveFile(workspace, sessionId, result.report.id, source.source.archive);
    const evidence = nextValue.evidence;
    if (evidence) {
      const block = source?.document.blocks.find(item => item.id === evidence.blockId);
      if (!source || evidence.sourceId !== source.source.id || evidence.sha256 !== source.source.archive.sha256 || !block
        || block.text.slice(evidence.start, evidence.end) !== evidence.quote || (block.page ?? null) !== evidence.page
        || block.paragraph !== evidence.paragraph || block.section !== evidence.section || block.part !== evidence.part) {
        throw new ApiError(409, "lexorder_cite_review_evidence", "依据必须逐字对应本报告固定法源的实际页段和版本。");
      }
    }
    if (nextValue.manuscriptQuote && !result.document.blocks.some(block => block.text.includes(nextValue.manuscriptQuote)) && !(row.citation.kind === "statute" && row.citation.quote === nextValue.manuscriptQuote)) {
      throw new ApiError(400, "lexorder_cite_review_quotation", "文稿引文必须来自本次核对留存的文书文字。");
    }
    const hasConclusion = nextValue.authenticity !== "unreviewed" || nextValue.quotation !== "unreviewed" || nextValue.pinpoint !== "unreviewed" || nextValue.support !== "unreviewed";
    if (hasConclusion && !nextValue.reason.trim()) throw new ApiError(400, "lexorder_cite_review_reason", "请记录核验依据和人工结论的理由。");
    if (nextValue.authenticity === "verified" && !source) throw new ApiError(400, "lexorder_cite_review_source", "确认真实性前，请先固定对应法源及版本。");
    if (!["unreviewed", "cannot_verify", "does_not_support"].includes(nextValue.support) && !evidence) throw new ApiError(400, "lexorder_cite_review_support", "实质支持结论需要可定位的真实法源片段。");
    if (nextValue.support === "does_not_support" && !source?.source.readable) throw new ApiError(400, "lexorder_cite_review_support", "没有可读法源时只能保留尚未判断或无法核验。");
    if (nextValue.quotation === "matches" || nextValue.quotation === "differs") {
      if (!nextValue.manuscriptQuote || !evidence || compareCiteSourceQuote(nextValue.manuscriptQuote, evidence.quote).status !== nextValue.quotation) {
        throw new ApiError(400, "lexorder_cite_review_quote_basis", "引文结论须与固定文稿引文和法源片段的逐字核对一致。");
      }
    }
    if (["matches", "wrong_page"].includes(nextValue.pinpoint) && (!evidence || !nextValue.claimedPin.trim() || !nextValue.observedPin.trim())) throw new ApiError(400, "lexorder_cite_review_pin", "页码结论须记录文稿标注、实际页码和定位依据。");
    const before = previous?.value ?? emptyCiteSourceReview();
    if (JSON.stringify(before) === JSON.stringify(nextValue)) return research;
    const review = { rowId, revision: (previous?.revision ?? 0) + 1, at: new Date().toISOString(), actor, ...(actorIdentity ? { actorIdentity } : {}), value: nextValue };
    const next: CiteWorkbenchResearch = { ...research, reviews: [...research.reviews.filter(item => item.rowId !== rowId), review],
      revisions: [...research.revisions, { ...review, id: randomUUID(), before }] };
    await saveWorkbenchResearch(workspace, sessionId, next);
    return next;
  });
}
