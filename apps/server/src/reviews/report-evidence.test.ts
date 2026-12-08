import { expect, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { SavedReviewSchema } from "./schema.js";
import { savedReportEvidence } from "./report-evidence.js";
import { ReviewStore, ReviewDefaults } from "./storage.js";
import { ReviewService } from "./service.js";
import { DocumentPreparation } from "../document-preparation/service.js";
import { OcrManager } from "../ocr/manager.js";
import type { WorkspaceInfo } from "../types.js";

async function fixture() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "review-report-evidence-")));
  const workspace: WorkspaceInfo = { id: "small-gpt-matter", name: "Synthetic", preset: "starter", workspaceType: "local",
    path: join(root, "engine"), contentPath: join(root, "documents") };
  await Promise.all([mkdir(workspace.path), mkdir(workspace.contentPath!)]);
  const paths = ["room/contract.pdf", ".legalwork/tasks/task/attachments/run/delivery.pdf"];
  const documents = [];
  for (const [index, path] of paths.entries()) {
    const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica);
    for (let page = 1; page <= 2; page++) pdf.addPage([400, 400]).drawText(`Synthetic ${index} page ${page}: delivery confirmed.`, { x: 20, y: 350, size: 12, font });
    const bytes = await pdf.save(), absolute = join(index ? workspace.path : workspace.contentPath!, path);
    await mkdir(dirname(absolute), { recursive: true }); await writeFile(absolute, bytes);
    documents.push({ id: String(index), path, name: `Synthetic ${index}.pdf`, sourceHash: createHash("sha256").update(bytes).digest("hex"), status: "ready" });
  }
  const columns = ["one", "two"].map(key => ({ key, label: key, kind: "text", question: `Extract ${key}.` }));
  const review = SavedReviewSchema.parse({ id: randomUUID(), revision: 7, name: "Two PDFs, GPT only", createdAt: 1, updatedAt: 1,
    settings: { mode: "llm", jev: null, llm: { providerId: "openai", model: "gpt-fixture" } }, columns, documents,
    cells: documents.flatMap((document, index) => columns.map((column, c) => ({ documentId: document.id, columnKey: column.key, status: "complete",
      result: { value: "Confirmed", reason: "", citations: [{ page: c + 1, source: "native", quote: `Synthetic ${index} page ${c + 1}: delivery confirmed.` }],
        confidence: "high", evidence: "cited", backend: "llm", providerId: "openai", model: "gpt-fixture", requestedModel: "gpt-fixture",
        sourceHash: document.sourceHash, prompt: column, completedAt: 100 + c } }))), status: "complete", runId: null });
  return { root, workspace, review, signal: new AbortController().signal };
}

test("saved GPT-only two-PDF evidence verifies every page and uses frozen originals in the support root", async () => {
  const f = await fixture();
  try {
    const output = await savedReportEvidence(f.workspace, [f.review], f.signal);
    expect(output.documents).toHaveLength(2);
    for (const document of output.documents) {
      expect(document.passages.map(p => p.page)).toEqual([1, 2]);
      expect(document.verifiedCitations.map(c => [c.revision, c.columnKey, c.completedAt])).toEqual([[7, "one", 100], [7, "two", 101]]);
    }
    const second = { ...structuredClone(f.review), id: randomUUID(), revision: 8 };
    const combined = await savedReportEvidence(f.workspace, [f.review, second], f.signal);
    expect(combined.documents).toHaveLength(2);
    expect(combined.documents[0].passages).toHaveLength(2);
    expect(combined.documents[0].verifiedCitations).toHaveLength(4);
    const partial = structuredClone(f.review);
    partial.cells[1].status = "pending"; partial.cells[1].result = null; partial.status = "needs_review";
    expect((await savedReportEvidence(f.workspace, [partial], f.signal)).documents[0].verifiedCitations).toHaveLength(1);
    expect(partial.cells[1].result).toBeNull();
    await writeFile(join(f.workspace.path, f.review.documents[1].path), "changed frozen original");
    await expect(savedReportEvidence(f.workspace, [f.review], f.signal)).rejects.toThrow("changed");
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test("native OCR report evidence reuses the saved regions without recognizing the document again", async () => {
  const f = await fixture();
  try {
    const result = f.review.cells[0].result!, document = f.review.documents[0], quote = result.citations[0].quote;
    result.preparationPath = ".opencode/prepared.json";
    result.citations[0].source = "ocr"; result.citations[0].regionIds = [0];
    const path = join(f.workspace.path, result.preparationPath);
    await mkdir(dirname(path), { recursive: true });
    const prepared = { version: "review-preparation-1", key: "fixture", file: document.path,
      fileAbs: join(f.workspace.contentPath!, document.path), sourceSha256: document.sourceHash,
      engine: { id: "fixture", label: "Fixture", model: "fixture", execution: "local" }, pageCount: 2, status: "complete",
      pages: [{ page: 1, nativeText: "", status: "complete", width: 400, height: 400,
        ocr: { text: quote, regions: [{ text: quote, box: { x: .1, y: .1, width: .5, height: .1 } }] } }] };
    await writeFile(path, JSON.stringify(prepared));
    expect((await savedReportEvidence(f.workspace, [f.review], f.signal)).documents[0].passages[0].text).toBe(quote);
    prepared.pages[0].ocr.regions[0].text = "Different OCR text";
    await writeFile(path, JSON.stringify(prepared));
    await expect(savedReportEvidence(f.workspace, [f.review], f.signal)).rejects.toThrow("source page");
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test("native evidence rejects an invented quote, wrong page, stale result hash and unprocessed scope", async () => {
  const f = await fixture();
  try {
    for (const change of ["quote", "page", "hash", "draft"]) {
      const review = structuredClone(f.review), result = review.cells[0].result!;
      if (change === "quote") result.citations[0].quote = "Invented delivery evidence.";
      if (change === "page") result.citations[0].page = 2;
      if (change === "hash") result.sourceHash = "old-version";
      if (change === "draft") review.status = "draft";
      await expect(savedReportEvidence(f.workspace, [review], f.signal)).rejects.toThrow();
    }
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test("report evidence resolves reviews inside one matter and rejects a changed revision", async () => {
  const f = await fixture();
  const service = new ReviewService({ models: async () => { throw new Error("No model discovery needed"); }, execute: async () => { throw new Error("No inference allowed"); } },
    new DocumentPreparation(new OcrManager(join(f.root, "ocr"))), new ReviewDefaults(join(f.root, "defaults")));
  try {
    await new ReviewStore(f.workspace.path).create(f.review);
    const input = { reviews: [{ id: f.review.id, revision: 7 }] };
    expect((await service.reportEvidence(f.workspace, input, f.signal)).documents).toHaveLength(2);
    await expect(service.reportEvidence(f.workspace, { reviews: [{ id: f.review.id, revision: 6 }] }, f.signal)).rejects.toThrow("changed");
    const other = { ...f.workspace, path: join(f.root, "other-engine") };
    await mkdir(other.path);
    await expect(service.reportEvidence(other, input, f.signal)).rejects.toThrow("not found in this project");
  } finally { await service.stop(); await rm(f.root, { recursive: true, force: true }); }
});
