import type { ReviewResult, SavedReview } from "@legalwork/types/reviews";
import { z } from "zod";
import { extname } from "node:path";
import { ApiError } from "../errors.js";
import { extractPdfText } from "../document-preparation/render.js";
import { workspaceFileRoot, type WorkspaceRoots } from "../project-storage-paths.js";
import { sourceHash } from "./evidence.js";
import { sourceQuote } from "./citations.js";
import { preparedEvidence } from "./source-page.js";
import { SavedReportEvidenceSchema } from "./report-data.js";
import { usableAnswer } from "./result-query.js";

/** A small saved review needs no corpus job. Recheck only its cited pages, with
 * one source read/hash per document and no image rendering, OCR or inference. */
export async function savedReportEvidence(workspace: WorkspaceRoots, reviews: SavedReview[], signal: AbortSignal) {
  type Cell = { reviewId: string; revision: number; documentId: string; columnKey: string; result: ReviewResult };
  type Source = { title: string; hashes: Set<string>; cells: Cell[] };
  const sources = new Map<string, Source>();
  for (const review of reviews) {
    if (review.status === "running" || review.status === "draft" || !review.documents.length)
      throw new ApiError(409, "review_not_settled", `Wait for a nonempty processed review before preparing its report: ${review.name}`);
    const documents = new Map<string, { hash: string | null; source: Source }>();
    const columns = new Set(review.columns.map(column => column.key)), cells = new Set<string>();
    for (const document of review.documents) {
      if (documents.has(document.id)) throw new ApiError(409, "review_snapshot", "Duplicate document in the saved review.");
      const source = sources.get(document.path) ?? { title: document.name, hashes: new Set<string>(), cells: [] };
      sources.set(document.path, source);
      if (document.sourceHash) source.hashes.add(document.sourceHash);
      documents.set(document.id, { hash: document.sourceHash, source });
    }
    for (const cell of review.cells) {
      const document = documents.get(cell.documentId), key = `${cell.documentId}\0${cell.columnKey}`;
      if (!document || !columns.has(cell.columnKey) || cells.has(key))
        throw new ApiError(409, "review_snapshot", "Review cells do not match their source/column snapshot.");
      cells.add(key);
      if (document.hash && usableAnswer(cell) && cell.result) document.source.cells.push({ reviewId: review.id,
        revision: review.revision, documentId: cell.documentId, columnKey: cell.columnKey, result: cell.result });
    }
  }
  const documents: z.infer<typeof SavedReportEvidenceSchema>["documents"] = [];
  for (const [path, saved] of sources) {
    signal.throwIfAborted();
    if (!saved.hashes.size) continue; // Unexecuted sources remain open in the native packet.
    const { source, bytes, hash } = await sourceHash(workspaceFileRoot(workspace, path), path);
    if (saved.hashes.size !== 1 || !saved.hashes.has(hash))
      throw new ApiError(409, "review_source_changed", "A report source has changed since its saved review. Rerun the affected document.");
    if (saved.cells.some(({ result }) => result.sourceHash !== hash))
      throw new ApiError(409, "review_source_changed", "A saved answer does not match the reviewed source version.");
    const citations = saved.cells.flatMap(item => item.result.citations.map((citation, citationIndex) => ({ ...item, citation, citationIndex })));
    if (citations.some(({ citation }) => !citation.page || !citation.quote.trim()))
      throw new ApiError(409, "review_citation", "Use saved page-labelled quotations for native report evidence; keep unsupported findings open.");
    const pages = [...new Set(citations.flatMap(({ citation }) => citation.page ? [citation.page] : []))];
    const pdf = extname(path).toLowerCase() === ".pdf";
    if (citations.length && !pdf && (!/\.(png|jpe?g|webp)$/i.test(path) || citations.some(({ citation }) => citation.source !== "ocr" || citation.page !== 1)))
      throw new ApiError(400, "review_citation", "Native report evidence requires PDF pages or saved OCR citations. Use an existing corpus evidence index for other sources.");
    const native = pages.length && pdf ? await extractPdfText(bytes, signal, pages) : undefined;
    const nativeText = new Map(native?.pages.map(page => [page.page, page.text]));
    type PreparedPage = Awaited<ReturnType<typeof preparedEvidence>>["pages"][number];
    const prepared = new Map<string, Map<number, PreparedPage>>();
    const record: z.infer<typeof SavedReportEvidenceSchema>["documents"][number] = {
      document: path, title: saved.title, sourceHash: hash, passages: [], verifiedCitations: [],
    };
    const passages = new Set<string>();
    for (const { reviewId, revision, documentId, columnKey, result, citation, citationIndex } of citations) {
      const page = citation.page!;
      let text: string | undefined;
      if (citation.source === "ocr") {
        if (!result.preparationPath) throw new ApiError(409, "review_citation", "This OCR citation has no saved preparation evidence.");
        let evidence = prepared.get(result.preparationPath);
        if (!evidence) {
          const saved = await preparedEvidence(workspace.path, result.preparationPath, hash, source.absolute);
          evidence = new Map(saved.pages.map(page => [page.page, page]));
          prepared.set(result.preparationPath, evidence);
        }
        const ocr = evidence.get(page)?.ocr;
        const regions = citation.regionIds?.map(id => ocr?.regions[id]);
        if (regions?.some(region => !region)) throw new ApiError(409, "review_citation", "The saved OCR citation has invalid regions.");
        text = regions?.length ? regions.map(region => region?.text).join(" ") : ocr?.text;
      } else text = nativeText.get(page);
      const quote = text === undefined ? null : sourceQuote(text, citation.quote);
      if (!quote) throw new ApiError(409, "review_citation", "A saved report quotation does not occur on its source page.");
      const identity = JSON.stringify([page, quote]);
      if (!passages.has(identity)) { record.passages.push({ page, text: quote }); passages.add(identity); }
      record.verifiedCitations.push({ reviewId, revision, documentId, columnKey, completedAt: result.completedAt, citationIndex, page, quote });
    }
    if (record.passages.length) documents.push(record);
  }
  return { documents };
}
