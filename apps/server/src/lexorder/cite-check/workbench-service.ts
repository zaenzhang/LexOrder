import type { ServerConfig } from "../../types.js";
import { randomUUID } from "node:crypto";
import type { CiteCheckCitation, CiteCheckRow } from "@legalwork/types/lexorder-cite-check";
import { ApiError } from "../../errors.js";
import type { CiteCheckWorkspace } from "./input.js";
import { CITE_CHECK_XLSX_MIME } from "../schema.js";
import { exportCiteCheckWorkbook } from "./export.js";
import { readTauriExport, tauriCitationId } from "./tauri/service.js";
import { writeCiteReport } from "./tauri/export.js";
import { CiteCheckExtractError, extractCitations, type CitationGrammar } from "./extract.js";
import { withCiteCheckMarks, type CiteCheckMarksAccess } from "./marks.js";
import {
  extractMultiJurisdictionCitations, loadMatterCitationResources, verifyJurisdictionCitation,
  type CitationParagraph,
} from "./multi-jurisdiction.js";
import type { CiteCheckLibrary } from "./verify.js";
import { readCiteWorkbenchDocument, readCiteWorkbenchProjectFile } from "./workbench-document.js";
import { commitWorkbenchReport, readWorkbenchHead, readWorkbenchReport, saveWorkbenchArchive, workbenchHeadPath } from "./workbench-store.js";
import { readWorkbenchResearch, seedWorkbenchSources } from "./workbench-research.js";
import {
  CITE_WORKBENCH_DOCX_MIME, CiteCheckLawyerMarkInputSchema, CiteWorkbenchExportQuerySchema,
  CiteWorkbenchInputSchema, CiteWorkbenchResultSchema,
  type CiteCheckLawyerMarkInput, type CiteCheckLawyerMark, type CiteCheckMarkActor, type CiteCheckMarksSnapshot,
  type CiteWorkbenchExport, type CiteWorkbenchExportQuery, type CiteWorkbenchInput,
  type CiteWorkbenchResult, type CiteWorkbenchView,
  type CiteCheckActorIdentity,
} from "./workbench-schema.js";

const MAX_CITATIONS = 1500;
const chinaDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });

async function view(marks: CiteCheckMarksAccess, result: CiteWorkbenchResult | null): Promise<CiteWorkbenchView> {
  return { result, marks: result ? await marks.read(result.document.id, result.report.id) : null };
}

/** Reads the saved text snapshot and its marks, without rereading a changed source file. */
export async function readCiteWorkbench(workspace: CiteCheckWorkspace, sessionId: string, reportId?: string): Promise<CiteWorkbenchView> {
  const path = await workbenchHeadPath(workspace.path, sessionId);
  return withCiteCheckMarks(workspace.path, [path], async marks => view(marks, await readWorkbenchReport(workspace, sessionId, reportId)));
}

function locatedCitation(citation: CiteCheckCitation, paragraphs: readonly CitationParagraph[], pdf: boolean): CiteCheckCitation {
  const { location } = citation;
  const paragraph = paragraphs[location.paragraph - 1];
  if (!paragraph || paragraph.number !== location.paragraph || paragraph.part !== location.part
    || location.start < 0 || location.end > paragraph.text.length || location.end <= location.start
    || paragraph.text.slice(location.start, location.end) !== citation.raw
    || (location.page !== undefined && location.page !== paragraph.page)) {
    throw new ApiError(500, "lexorder_cite_workbench_location", "引用位置与文书文字不一致，请保留原稿并重新核对。");
  }
  // The legacy extractor only sets page when text contains a form feed. A one-page
  // PDF still has the physical page number supplied by the PDF reader.
  return pdf ? { ...citation, location: { ...location, page: paragraph.page } } : citation;
}

/** Read the selected version's entire article, even when no quotation was supplied. */
async function originalArticle(row: CiteCheckRow, library: CiteCheckLibrary, grammar: CitationGrammar): Promise<string | undefined> {
  const { citation, verification } = row;
  if (citation.kind !== "statute" || !citation.law || citation.article === undefined
    || verification.articleStatus !== "found" || !verification.version) return undefined;
  const selected = library.versionsFor(citation.law).filter(entry => entry.versionId === verification.version?.id
    && entry.title === verification.version.title);
  if (selected.length !== 1) throw new ApiError(500, "lexorder_cite_workbench_original", "库内原文的版本无法唯一确定，请检查随包法规库。");
  const version = await library.readVersion(selected[0]);
  const candidates = version.articles.filter(article => article.number === citation.article);
  // Reuse the citation grammar for Chinese/Arabic article suffixes; do not invent
  // another legal-number normalizer or borrow a different version's text.
  const matches = candidates.filter(article => extractCitations({ text: `《${version.title}》${article.label}` }, library.lawNames, grammar)
    .some(item => item.kind === "statute" && item.article === citation.article && item.articleSuffix === citation.articleSuffix));
  if (matches.length !== 1) throw new ApiError(500, "lexorder_cite_workbench_original", "库内条文与核对结果不一致，请检查随包法规库。");
  return matches[0].text;
}

/** TS results only. The optional result.source field is the future engine adapter boundary. */
export async function runCiteWorkbench(
  workspace: CiteCheckWorkspace, sessionId: string, value: CiteWorkbenchInput, signal?: AbortSignal, actor: CiteCheckMarkActor = "lawyer", actorIdentity?: CiteCheckActorIdentity, config?: ServerConfig,
): Promise<CiteWorkbenchView> {
  const input = CiteWorkbenchInputSchema.parse(value);
  const path = await workbenchHeadPath(workspace.path, sessionId);
  return withCiteCheckMarks(workspace.path, [path], async marks => {
    signal?.throwIfAborted();
    const previous = (await readWorkbenchHead(workspace, sessionId)).result;
    if ((previous?.report.id ?? null) !== input.expectedReportId) {
      throw new ApiError(409, "lexorder_cite_workbench_changed", "工作屏已有新的核对结果，请重新读取后再核对；输入内容仍可保留。");
    }
    const [{ library, grammar, context, profiles }, source] = await Promise.all([
      loadMatterCitationResources(workspace, config), input.kind === "project_file" ? readCiteWorkbenchProjectFile(workspace, input, signal) : readCiteWorkbenchDocument(input, signal),
    ]);
    let mainland: CiteCheckCitation[];
    try {
      mainland = grammar
        ? extractCitations(source.extractionInput, library.lawNames, grammar)
          .map(citation => locatedCitation(citation, source.paragraphs, source.document.kind === "pdf")) : [];
    } catch (error) {
      if (!(error instanceof CiteCheckExtractError)) throw error;
      throw new ApiError(400, "lexorder_cite_workbench_document", error.message);
    }
    const extraction = extractMultiJurisdictionCitations(source.paragraphs, context, mainland, profiles);
    if (extraction.citations.length > MAX_CITATIONS) {
      throw new ApiError(413, "lexorder_cite_check_count", "一次最多核对 1500 处引用，请分段核对。");
    }
    const now = new Date();
    const today = chinaDate.format(now);
    const asOf = input.asOf ?? context.asOf ?? today;
    const rows: CiteCheckRow[] = [];
    const originals: Record<string, string> = {};
    for (const extracted of extraction.citations) {
      signal?.throwIfAborted();
      const citation = locatedCitation(extracted.citation, source.paragraphs, source.document.kind === "pdf");
      const verification = await verifyJurisdictionCitation({ ...extracted, citation }, library, asOf, today);
      const row = { id: String(rows.length + 1), citation, verification, misidentified: false };
      const original = grammar ? await originalArticle(row, library, grammar) : undefined;
      if (original !== undefined) originals[row.id] = original;
      rows.push(row);
    }
    const reportId = randomUUID();
    const result = CiteWorkbenchResultSchema.parse({
      source: "ts", document: source.document, originals,
      inputArchive: { ...await saveWorkbenchArchive(workspace, sessionId, reportId, reportId, source), source: input.kind === "project_file" ? { kind: "project_file", path: input.path, expectedSha256: input.expectedSha256 } : undefined },
      report: { id: reportId, checkedAt: now.toISOString(), asOf,
        source: source.document.kind === "docx" ? "docx" : "text",
        status: rows.length ? "checked" : "no_references", rows, jurisdictionCoverage: extraction.coverage },
    });
    signal?.throwIfAborted();
    // Validate the case's mark store before replacing the visible report. A bad
    // mark file must not turn a failed request into an unseen report replacement.
    const nextView = await view(marks, result);
    signal?.throwIfAborted();
    await seedWorkbenchSources(workspace, sessionId, result, actor, signal, actorIdentity);
    signal?.throwIfAborted();
    await commitWorkbenchReport(workspace, sessionId, result);
    return nextView;
  });
}

function assertIdentity(result: CiteWorkbenchResult | null, input: { documentId: string; reportId: string }): asserts result is CiteWorkbenchResult {
  if (!result || result.document.id !== input.documentId || result.report.id !== input.reportId) {
    throw new ApiError(409, "lexorder_cite_workbench_changed", "工作屏核对结果已更新，请重新读取；旧结果的标记不会写入新结果。");
  }
}

/** Use the same canonical path order as project metadata sync; never nest mark locks. */
export async function markCiteWorkbenchRow(
  workspace: CiteCheckWorkspace, sessionId: string, rowId: string, value: CiteCheckLawyerMarkInput, actor: CiteCheckMarkActor,
  actorIdentity?: CiteCheckActorIdentity,
): Promise<CiteCheckMarksSnapshot> {
  const input = CiteCheckLawyerMarkInputSchema.parse(value);
  const path = await workbenchHeadPath(workspace.path, sessionId);
  return withCiteCheckMarks(workspace.path, [path], async marks => {
    const result = await readWorkbenchReport(workspace, sessionId, input.reportId);
    assertIdentity(result, input);
    return marks.save(result.document.id, result.report, rowId, input, actor, actorIdentity);
  });
}

export async function exportCiteWorkbench(
  workspace: CiteCheckWorkspace, sessionId: string, value: CiteWorkbenchExportQuery,
): Promise<CiteWorkbenchExport> {
  const input = CiteWorkbenchExportQuerySchema.parse(value);
  if (input.format === "docx") {
    const saved = await readTauriExport(workspace, sessionId, input.reportId);
    assertIdentity(saved.result, input);
    const bytes = await writeCiteReport(saved.snapshot, "docx", saved);
    const title = saved.result.document.title.replace(/\.[^.]+$/u, "").replace(/[\\/:*?"<>|\u0000-\u001f]/gu, "_").slice(0, 80).trim() || "文书";
    return { fileName: `${title}-核引清单-${saved.result.report.asOf}.docx`, mimeType: CITE_WORKBENCH_DOCX_MIME, base64: Buffer.from(bytes).toString("base64") };
  }
  const path = await workbenchHeadPath(workspace.path, sessionId);
  return withCiteCheckMarks(workspace.path, [path], async marks => {
    const result = await readWorkbenchReport(workspace, sessionId, input.reportId);
    assertIdentity(result, input);
    const snapshot = await marks.read(result.document.id, result.report.id);
    const research = await readWorkbenchResearch(workspace, sessionId, result);
    const projectedMarks: CiteCheckLawyerMark[] = [];
    for (const row of result.report.rows) {
      const current = snapshot.marks.find(mark => mark.rowId === row.id), entry = research.entries.filter(item => item.id === tauriCitationId(result.report.id, row.id)).at(-1);
      if (!entry || (current?.revision ?? 0) > entry.baseMarkRevision) { if (current) projectedMarks.push(current); continue; }
      projectedMarks.push({ rowId: row.id, status: entry.entry.decision.state === "KEEP" ? "confirmed" : entry.entry.decision.state === "CORRECT" ? "needs_change" : entry.entry.decision.state === "QUERY" ? "uncertain" : null,
        note: entry.entry.decision.note, revision: entry.revision, updatedAt: entry.at, actor: entry.actor, actorIdentity: entry.actorIdentity });
    }
    const options = { marks: projectedMarks, originals: result.originals, documentTitle: result.document.title,
      inputKind: result.document.kind, source: result.source, includeInputVersion: true,
      inputArchive: result.inputArchive, research, markRevisions: snapshot.revisions };
    const bytes = exportCiteCheckWorkbook(result.report, options);
    const title = result.document.title.replace(/\.[^.]+$/u, "").replace(/[\\/:*?"<>|\u0000-\u001f]/gu, "_").slice(0, 80).trim() || "文书";
    return { fileName: `${title}-核引清单-${result.report.asOf}.${input.format}`,
      mimeType: CITE_CHECK_XLSX_MIME,
      base64: Buffer.from(bytes).toString("base64") };
  });
}
