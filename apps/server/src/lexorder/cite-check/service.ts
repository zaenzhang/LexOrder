import {
  MultiJurisdictionCiteCheckReportSchema as CiteCheckReportSchema,
  type MultiJurisdictionCiteCheckReport as CiteCheckReport,
} from "../multi-jurisdiction-schema.js";
import {
  extractMultiJurisdictionCitations, loadMatterCitationResources, verifyJurisdictionCitation,
  type MultiJurisdictionExtraction,
} from "./multi-jurisdiction.js";
import type { ServerConfig } from "../../types.js";
import { randomUUID } from "node:crypto";
import {
  CITE_CHECK_XLSX_MIME,
  type CiteCheckExport,
  type CiteCheckInput,
  type CiteCheckMarkInput,
  type CiteCheckRow,
  type CiteCheckReportSummary,
} from "../schema.js";
import { ApiError } from "../../errors.js";
import { prepareCiteCheckInput, type CiteCheckWorkspace } from "./input.js";
import { archiveCiteCheckReport, listCiteCheckSessionReports, readStoredCiteCheck, saveStoredCiteCheck, saveCiteCheckRowReport, withCiteCheckSession } from "./store.js";
import { exportCiteCheckWorkbook } from "./export.js";
import { CiteCheckExtractError, extractCitations, readCitationParagraphs } from "./extract.js";
import { archiveCiteCheckInput } from "./input-archive.js";

const MAX_CITATIONS = 1500;
const chinaDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });

export { listCiteCheckReports, listCiteCheckSessionReports } from "./store.js";
export { readStoredCiteCheck as readCiteCheck } from "./store.js";

export async function listCiteCheckHistory(workspace: CiteCheckWorkspace, sessionId: string): Promise<CiteCheckReportSummary[]> {
  return (await listCiteCheckSessionReports(workspace, sessionId)).flatMap(report => report.status === "unchecked" ? [] : [{
    id: report.id, status: report.status, checkedAt: report.checkedAt, asOf: report.asOf,
    source: report.source, inputSnapshot: report.inputSnapshot, rowCount: report.rows.length,
  }]);
}

export async function runCiteCheck(
  workspace: CiteCheckWorkspace,
  sessionId: string,
  input: CiteCheckInput,
  signal?: AbortSignal,
  config?: ServerConfig,
): Promise<CiteCheckReport> {
  const prepared = await prepareCiteCheckInput(workspace, sessionId, input, signal);
  const source = prepared.extraction;
  return withCiteCheckSession(workspace, sessionId, async () => {
    signal?.throwIfAborted();
    const { library, grammar, context, profiles } = await loadMatterCitationResources(workspace, config);
    let extraction: MultiJurisdictionExtraction;
    try {
      const paragraphs = readCitationParagraphs(source);
      const mainland = grammar ? extractCitations(source, library.lawNames, grammar, paragraphs) : [];
      extraction = extractMultiJurisdictionCitations(paragraphs, context, mainland, profiles);
    } catch (error) {
      if (!(error instanceof CiteCheckExtractError)) throw error;
      throw new ApiError(400, "lexorder_cite_check_docx", error.message);
    }
    if (extraction.citations.length > MAX_CITATIONS) {
      throw new ApiError(413, "lexorder_cite_check_count", "一次最多核对 1500 处引用，请分段核对。");
    }
    const now = new Date();
    const today = chinaDate.format(now);
    const metadata = {
      id: randomUUID(), asOf: input.asOf ?? context.asOf ?? today,
      checkedAt: now.toISOString(), source: prepared.kind, inputSnapshot: prepared.snapshot,
      jurisdictionCoverage: extraction.coverage,
    };
    const rows: CiteCheckRow[] = [];
    for (const citation of extraction.citations) {
      signal?.throwIfAborted();
      const verification = await verifyJurisdictionCitation(citation, library, metadata.asOf, today);
      rows.push({ id: String(rows.length + 1), citation: citation.citation, verification, misidentified: false });
    }
    signal?.throwIfAborted();
    metadata.inputSnapshot.archivePath = await archiveCiteCheckInput(workspace, sessionId, metadata.id, prepared);
    const report = CiteCheckReportSchema.parse(rows.length
      ? { ...metadata, status: "checked", rows }
      : { ...metadata, status: "no_references", rows: [] });
    signal?.throwIfAborted();
    const previous = await readStoredCiteCheck(workspace, sessionId);
    await archiveCiteCheckReport(workspace, sessionId, previous);
    await saveStoredCiteCheck(workspace, sessionId, report);
    return report;
  });
}

export async function markCiteCheckRow(
  workspace: CiteCheckWorkspace,
  sessionId: string,
  rowId: string,
  input: CiteCheckMarkInput,
): Promise<CiteCheckReport> {
  return withCiteCheckSession(workspace, sessionId, async () => {
    const report = await readStoredCiteCheck(workspace, sessionId, input.reportId);
    if (report.status !== "checked") {
      throw new ApiError(404, "lexorder_cite_check_row", "这行引用已不存在。");
    }
    const row = report.rows.find(item => item.id === rowId);
    if (!row) throw new ApiError(404, "lexorder_cite_check_row", "这行引用已不存在。");
    if (row.misidentified === input.misidentified) return report;
    row.misidentified = input.misidentified;
    await saveCiteCheckRowReport(workspace, sessionId, report);
    return report;
  });
}

export async function exportCiteCheck(workspace: CiteCheckWorkspace, sessionId: string, reportId?: string): Promise<CiteCheckExport> {
  const report = await readStoredCiteCheck(workspace, sessionId, reportId);
  if (report.status === "unchecked") {
    throw new ApiError(409, "lexorder_cite_check_unchecked", "请先核对，再导出 Excel。");
  }
  const workbook = exportCiteCheckWorkbook(report, { includeInputVersion: true });
  return {
    fileName: `引文核对-${report.asOf}-${report.id.slice(0, 8)}.xlsx`,
    mimeType: CITE_CHECK_XLSX_MIME,
    base64: Buffer.from(workbook).toString("base64"),
  };
}
