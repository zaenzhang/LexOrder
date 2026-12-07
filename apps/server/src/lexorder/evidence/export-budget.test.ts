import { expect, spyOn, test } from "bun:test";
import type { EvidenceBundleMap } from "@legalwork/types/lexorder-evidence";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import { buildEvidencePdf } from "./bundle.js";
import { readEvidenceBundleMap } from "./bundle-map.js";
import { renderEvidenceCatalog } from "./catalog-export.js";
import { renderEvidenceCatalogXlsx } from "./catalog-xlsx.js";
import {
  MAX_EVIDENCE_EXPORT_BYTES, MAX_EVIDENCE_EXPORT_ITEMS, MAX_EVIDENCE_EXPORT_PAGES,
  assertEvidenceExportItems, assertEvidenceOutputBytes, assertEvidenceReferencedBytes,
} from "./export-budget.js";
import type { EvidenceSourceSnapshot } from "./sources.js";
import { exportEvidence, writeEvidenceList } from "./store.js";

const createdAt = "2026-12-07T00:00:00.000Z";

function source(bytes: Uint8Array, id: string, kind: EvidenceSourceSnapshot["kind"] = "pdf"): EvidenceSourceSnapshot {
  return {
    item: { id, path: kind === "pdf" ? "合成材料.pdf" : "合成图片.png", name: `合成证据${id}`,
      source: "合成数据", purpose: "预算回归", isOriginal: false, group: "" },
    kind, bytes, sha256: "0".repeat(64),
  };
}

async function blankPdf(pages: number): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  for (let index = 0; index < pages; index++) document.addPage([72, 72]);
  return document.save();
}

function catalogMap(pageCount: number, mappingPages = pageCount): EvidenceBundleMap {
  return {
    version: 1, exportId: "synthetic-budget", createdAt, listRevision: 1, pageCount,
    pageNumberPosition: "center", pdfPath: "合成.pdf", catalogPath: "合成.docx", mapPath: "合成.json",
    matter: { version: 1, caseNumber: "", court: "", cause: "", instance: "", judge: "", lawyer: "", parties: [] },
    entries: [{ ...source(new Uint8Array(), "one").item, sha256: "0".repeat(64), byteLength: 0,
      pageCount, startPage: 1, endPage: pageCount,
      pages: Array.from({ length: mappingPages }, (_, index) => ({ sourcePage: index + 1, bundlePage: index + 1 })),
    }],
  };
}

test("ordinary repeated references retain their own contiguous pages and evidence IDs", async () => {
  const bytes = await blankPdf(2);
  const bundle = await buildEvidencePdf([source(bytes, "one"), source(bytes, "two")], "center", createdAt);
  expect(bundle.pageCount).toBe(4);
  expect(bundle.entries.map(entry => [entry.id, entry.startPage, entry.endPage])).toEqual([
    ["one", 1, 2], ["two", 3, 4],
  ]);
  expect(bundle.entries[1].pages).toEqual([{ sourcePage: 1, bundlePage: 3 }, { sourcePage: 2, bundlePage: 4 }]);
});

test("repeated cached PDF references may exactly fill the page budget", async () => {
  const bytes = await blankPdf(MAX_EVIDENCE_EXPORT_PAGES / 2);
  const bundle = await buildEvidencePdf([source(bytes, "one"), source(bytes, "two")], "right", createdAt);
  expect(bundle.pageCount).toBe(MAX_EVIDENCE_EXPORT_PAGES);
  expect(bundle.entries[1].endPage).toBe(MAX_EVIDENCE_EXPORT_PAGES);
  expect(bundle.entries.reduce((count, entry) => count + entry.pages.length, 0)).toBe(MAX_EVIDENCE_EXPORT_PAGES);
});

test("one extra repeated PDF page fails before copying any output page", async () => {
  const large = await blankPdf(MAX_EVIDENCE_EXPORT_PAGES / 2);
  const single = await blankPdf(1);
  const copy = spyOn(PDFDocument.prototype, "copyPages");
  try {
    await expect(buildEvidencePdf([source(large, "one"), source(large, "two"), source(single, "three")], "center", createdAt))
      .rejects.toMatchObject({ status: 413, code: "lexorder_evidence_page_limit" });
    expect(copy).not.toHaveBeenCalled();
  } finally { copy.mockRestore(); }
});

test("an image reference consumes a page before image decoding or embedding", async () => {
  const bytes = await blankPdf(MAX_EVIDENCE_EXPORT_PAGES);
  const copy = spyOn(PDFDocument.prototype, "copyPages");
  const embed = spyOn(PDFDocument.prototype, "embedPng");
  try {
    await expect(buildEvidencePdf([source(bytes, "pdf"), source(new Uint8Array(), "image", "png")], "center", createdAt))
      .rejects.toMatchObject({ status: 413, code: "lexorder_evidence_page_limit" });
    expect(copy).not.toHaveBeenCalled();
    expect(embed).not.toHaveBeenCalled();
  } finally { copy.mockRestore(); embed.mockRestore(); }
});

test("referenced bytes count duplicate buffers before PDF parsing", async () => {
  const bytes = new Uint8Array(Math.floor(MAX_EVIDENCE_EXPORT_BYTES / MAX_EVIDENCE_EXPORT_ITEMS) + 1);
  const sources = Array.from({ length: MAX_EVIDENCE_EXPORT_ITEMS }, (_, index) => source(bytes, String(index)));
  const load = spyOn(PDFDocument, "load");
  try {
    await expect(buildEvidencePdf(sources, "center", createdAt))
      .rejects.toMatchObject({ status: 413, code: "lexorder_evidence_reference_limit" });
    expect(load).not.toHaveBeenCalled();
  } finally { load.mockRestore(); }
});

test("item and byte budgets allow the boundary and reject one beyond it", () => {
  expect(() => assertEvidenceExportItems(MAX_EVIDENCE_EXPORT_ITEMS)).not.toThrow();
  expect(() => assertEvidenceExportItems(MAX_EVIDENCE_EXPORT_ITEMS + 1)).toThrow("1000");
  expect(() => assertEvidenceReferencedBytes([MAX_EVIDENCE_EXPORT_BYTES / 2, MAX_EVIDENCE_EXPORT_BYTES / 2])).not.toThrow();
  expect(() => assertEvidenceReferencedBytes([MAX_EVIDENCE_EXPORT_BYTES, 1])).toThrow("256 MiB");
  expect(() => assertEvidenceOutputBytes(MAX_EVIDENCE_EXPORT_BYTES - 3, 1, 1, 1)).not.toThrow();
  expect(() => assertEvidenceOutputBytes(MAX_EVIDENCE_EXPORT_BYTES - 3, 1, 1, 2)).toThrow("总大小");
});

test("an oversized item list fails before parsing its sources", async () => {
  const sources = Array.from({ length: MAX_EVIDENCE_EXPORT_ITEMS + 1 }, (_, index) => source(new Uint8Array(), String(index)));
  const load = spyOn(PDFDocument, "load");
  try {
    await expect(buildEvidencePdf(sources, "center", createdAt))
      .rejects.toMatchObject({ status: 413, code: "lexorder_evidence_item_limit" });
    expect(load).not.toHaveBeenCalled();
  } finally { load.mockRestore(); }
});

test("both saved-map catalog renderers reject excessive pages before expanding rows", () => {
  const excessive = catalogMap(MAX_EVIDENCE_EXPORT_PAGES + 1);
  for (const render of [renderEvidenceCatalog, renderEvidenceCatalogXlsx]) {
    expect(() => render(excessive)).toThrow("2000");
  }
});

test("actual mapping row counts cannot bypass the saved-map page budget", () => {
  const inconsistent = catalogMap(1, MAX_EVIDENCE_EXPORT_PAGES + 1);
  for (const render of [renderEvidenceCatalog, renderEvidenceCatalogXlsx]) {
    expect(() => render(inconsistent)).toThrow("2000");
  }
});

test("a rejected repeat export preserves the previously published files and latest map", async () => {
  const root = await mkdtemp(join(tmpdir(), "lexorder-fixsec01-"));
  const workspace = { path: root };
  try {
    await writeFile(join(root, "合成材料.pdf"), await blankPdf(1));
    const first = await writeEvidenceList(workspace, {
      revision: 0, pageNumberPosition: "center", items: [source(new Uint8Array(), "one").item],
    });
    const previous = await exportEvidence(workspace, first.revision);
    const previousPdf = await readFile(join(root, previous.pdfPath));
    const previousCatalog = await readFile(join(root, previous.catalogPath));
    const previousMap = await readFile(join(root, previous.mapPath));
    await writeFile(join(root, "合成材料.pdf"), await blankPdf(MAX_EVIDENCE_EXPORT_PAGES / 2 + 1));
    const next = await writeEvidenceList(workspace, {
      revision: first.revision, pageNumberPosition: "center",
      items: [source(new Uint8Array(), "one").item, source(new Uint8Array(), "two").item],
    });
    await expect(exportEvidence(workspace, next.revision))
      .rejects.toMatchObject({ status: 413, code: "lexorder_evidence_page_limit" });
    expect(await readEvidenceBundleMap(workspace)).toEqual(previous);
    expect(await readdir(join(root, "证据导出"))).toEqual([previous.exportId]);
    expect(await readFile(join(root, previous.pdfPath))).toEqual(previousPdf);
    expect(await readFile(join(root, previous.catalogPath))).toEqual(previousCatalog);
    expect(await readFile(join(root, previous.mapPath))).toEqual(previousMap);
  } finally { await rm(root, { recursive: true, force: true }); }
});
