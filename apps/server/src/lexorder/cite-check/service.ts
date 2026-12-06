import {
  MultiJurisdictionCiteCheckReportSchema as CiteCheckReportSchema,
  type MultiJurisdictionCiteCheckReport as CiteCheckReport,
  caseJurisdictions,
} from "../multi-jurisdiction-schema.js";
import { readLegalContext } from "../legal-context-store.js";
import {
  extractMultiJurisdictionCitations, loadCitationProfiles, verifyJurisdictionCitation,
  type MultiJurisdictionExtraction,
} from "./multi-jurisdiction.js";
import { createHash, randomUUID } from "node:crypto";
import {
  CITE_CHECK_MAX_DOCX_BYTES,
  CITE_CHECK_XLSX_MIME,
  type CiteCheckExport,
  type CiteCheckInput,
  type CiteCheckMarkInput,
  type CiteCheckRow,
} from "../schema.js";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { exportCiteCheckWorkbook } from "./export.js";
import { CiteCheckExtractError, extractCitations, readCitationParagraphs } from "./extract.js";
import { loadCiteCheckLibrary } from "./verify.js";

const MAX_CITATIONS = 1500;
const chinaDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });

async function reportPath(root: string, sessionId: string): Promise<string> {
  const key = createHash("sha256").update(sessionId).digest("hex");
  return projectLexorderPath(root, "lexorder", "cite-check", key + ".json");
}

async function readReport(path: string): Promise<CiteCheckReport> {
  const saved = await readJson(path);
  return saved === undefined ? { status: "unchecked", rows: [] } : CiteCheckReportSchema.parse(saved);
}

export async function readCiteCheck(root: string, sessionId: string): Promise<CiteCheckReport> {
  return readReport(await reportPath(root, sessionId));
}

export async function runCiteCheck(
  root: string,
  sessionId: string,
  input: CiteCheckInput,
  signal?: AbortSignal,
): Promise<CiteCheckReport> {
  const source = input.kind === "text" ? { text: input.text } : { docx: Buffer.from(input.base64, "base64") };
  if ("docx" in source && source.docx && source.docx.byteLength > CITE_CHECK_MAX_DOCX_BYTES) {
    throw new ApiError(413, "lexorder_cite_check_docx_size", "Word 文件须在 8 MiB 以内。");
  }
  const path = await reportPath(root, sessionId);
  return withFileWriteLock(path, async () => {
    signal?.throwIfAborted();
    const [library, context, profiles] = await Promise.all([
      loadCiteCheckLibrary(), readLegalContext(root), loadCitationProfiles(),
    ]);
    let extraction: MultiJurisdictionExtraction;
    try {
      const paragraphs = readCitationParagraphs(source);
      const mainland = caseJurisdictions(context).includes("cn-mainland")
        ? extractCitations(source, library.lawNames, paragraphs) : [];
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
      checkedAt: now.toISOString(), source: input.kind,
      jurisdictionCoverage: extraction.coverage,
    };
    const rows: CiteCheckRow[] = [];
    for (const citation of extraction.citations) {
      signal?.throwIfAborted();
      const verification = await verifyJurisdictionCitation(citation, library, metadata.asOf, today);
      rows.push({ id: String(rows.length + 1), citation: citation.citation, verification, misidentified: false });
    }
    const report = CiteCheckReportSchema.parse(rows.length
      ? { ...metadata, status: "checked", rows }
      : { ...metadata, status: "no_references", rows: [] });
    signal?.throwIfAborted();
    await writeJson(path, report);
    return report;
  });
}

function assertReportId(report: CiteCheckReport, id: string | undefined) {
  if (id !== undefined && (report.status === "unchecked" || report.id !== id)) {
    throw new ApiError(409, "lexorder_cite_check_changed", "本对话的核对结果已更新，请打开最新结果后重试。");
  }
}

export async function markCiteCheckRow(
  root: string,
  sessionId: string,
  rowId: string,
  input: CiteCheckMarkInput,
): Promise<CiteCheckReport> {
  const path = await reportPath(root, sessionId);
  return withFileWriteLock(path, async () => {
    const report = await readReport(path);
    assertReportId(report, input.reportId);
    if (report.status !== "checked") {
      throw new ApiError(404, "lexorder_cite_check_row", "这行引用已不存在。");
    }
    const row = report.rows.find(item => item.id === rowId);
    if (!row) throw new ApiError(404, "lexorder_cite_check_row", "这行引用已不存在。");
    if (row.misidentified === input.misidentified) return report;
    row.misidentified = input.misidentified;
    await writeJson(path, report);
    return report;
  });
}

export async function exportCiteCheck(root: string, sessionId: string, reportId?: string): Promise<CiteCheckExport> {
  const report = await readCiteCheck(root, sessionId);
  assertReportId(report, reportId);
  if (report.status === "unchecked") {
    throw new ApiError(409, "lexorder_cite_check_unchecked", "请先核对，再导出 Excel。");
  }
  const workbook = exportCiteCheckWorkbook(report);
  return {
    fileName: `引文核对-${report.asOf}.xlsx`,
    mimeType: CITE_CHECK_XLSX_MIME,
    base64: Buffer.from(workbook).toString("base64"),
  };
}
