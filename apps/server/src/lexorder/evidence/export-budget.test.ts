import { expect, spyOn, test } from "bun:test";
import { EvidenceBundleMapSchema, type EvidenceBundleMap } from "@legalwork/types/lexorder-evidence";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, PageSizes, decodePDFRawStream } from "pdf-lib";
import { readAigcLabel } from "../aigc-label/readback.js";
import { buildEvidencePdf } from "./bundle.js";
import { readEvidenceBundleMap } from "./bundle-map.js";
import { renderEvidenceCatalog } from "./catalog-export.js";
import { renderEvidenceCatalogXlsx } from "./catalog-xlsx.js";
import {
  MAX_EVIDENCE_EXPORT_BYTES, MAX_EVIDENCE_EXPORT_ITEMS, MAX_EVIDENCE_EXPORT_PAGES,
  assertEvidenceExportItems, assertEvidenceOutputBytes, assertEvidenceReferencedBytes,
} from "./export-budget.js";
import type { EvidenceSourceSnapshot } from "./sources.js";
import { readEvidenceExport, readLatestEvidenceExport, startEvidenceExport } from "./export-jobs.js";
import { writeEvidenceList } from "./store.js";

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

test("separator numbering, bookmarks and both catalogs agree on three source ranges", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=", "base64");
  const sources = [
    source(await blankPdf(2), "one"),
    source(png, "two", "png"),
    source(await blankPdf(1), "three"),
  ];
  sources[2].item.path = "另一份合成材料.pdf";
  const bundle = await buildEvidencePdf(sources, "right", createdAt, { includeSeparators: true });
  const map = EvidenceBundleMapSchema.parse({ ...catalogMap(7), entries: bundle.entries });
  expect(map.entries.map(entry => [entry.separatorPage, entry.startPage, entry.endPage, entry.pageCount])).toEqual([
    [1, 2, 3, 2], [4, 5, 5, 1], [6, 7, 7, 1],
  ]);
  expect(map.entries.map(entry => entry.pages)).toEqual([
    [{ sourcePage: 1, bundlePage: 2 }, { sourcePage: 2, bundlePage: 3 }],
    [{ sourcePage: 1, bundlePage: 5 }],
    [{ sourcePage: 1, bundlePage: 7 }],
  ]);
  expect(EvidenceBundleMapSchema.safeParse({
    ...map, entries: [map.entries[0], { ...map.entries[1], separatorPage: 3 }, map.entries[2]],
  }).success).toBe(false);

  const pdf = await PDFDocument.load(bundle.bytes);
  const pages = pdf.getPages();
  expect(pages).toHaveLength(7);
  for (const [index, page] of pages.entries()) {
    const contents = page.node.lookup(PDFName.of("Contents"), PDFArray);
    const operations = strFromU8(decodePDFRawStream(contents.lookup(contents.size() - 1, PDFRawStream)).decode());
    const number = Buffer.from(String(index + 1)).toString("hex");
    expect(operations).toContain(`<${number}> Tj`);
  }
  for (const page of [pages[0], pages[3], pages[4], pages[5]]) {
    expect([page.getWidth(), page.getHeight()]).toEqual(PageSizes.A4);
  }
  const outlines = pdf.catalog.lookup(PDFName.of("Outlines"), PDFDict);
  let bookmark = outlines.lookup(PDFName.of("First"), PDFDict);
  for (const [index, entry] of map.entries.entries()) {
    expect(bookmark.lookup(PDFName.of("Title"), PDFHexString).decodeText()).toBe(entry.name);
    expect(bookmark.lookup(PDFName.of("Dest"), PDFArray).get(0)).toEqual(pages[entry.startPage - 1].ref);
    if (index + 1 < map.entries.length) bookmark = bookmark.lookup(PDFName.of("Next"), PDFDict);
  }

  const word = strFromU8(unzipSync(renderEvidenceCatalog(map).bytes)["word/document.xml"]);
  const excel = unzipSync(renderEvidenceCatalogXlsx(map));
  const summary = strFromU8(excel["xl/worksheets/sheet1.xml"]);
  const pagesSheet = strFromU8(excel["xl/worksheets/sheet2.xml"]);
  for (const catalog of [word, summary]) {
    expect(catalog).toContain("合订本共 7 页。合订本总页数含隔页，目录仅列证据正文页。");
    for (const range of ["2—3", "5", "7"]) expect(catalog).toContain(`>${range}<`);
  }
  for (const [index, page] of [2, 3, 5, 7].entries()) {
    expect(pagesSheet).toContain(`r="F${index + 2}" t="inlineStr" s="0"><is><t xml:space="preserve">${page}</t>`);
  }
});

test("Word evidence catalogs only mark AI-written entries, and keep the readable file if marking fails", () => {
  const mechanical = catalogMap(1);
  const input = { ...mechanical, entries: [{ ...mechanical.entries[0], generatedByAi: true }] };
  expect(readAigcLabel(renderEvidenceCatalog(mechanical).bytes)).toBeNull();
  const labeled = renderEvidenceCatalog(input);
  expect(labeled.warnings).toEqual([]);
  expect(readAigcLabel(labeled.bytes)?.ProduceID).toBe(input.exportId);
  const failed = renderEvidenceCatalog({ ...input, exportId: "" });
  expect(failed.warnings).toEqual(["标识未写入"]);
  expect(unzipSync(failed.bytes)["word/document.xml"]).toBeDefined();
  expect(readAigcLabel(failed.bytes)).toBeNull();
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

async function awaitExport(workspace: { path: string }, id: string) {
  const deadline = Date.now() + 4000;
  for (;;) {
    const job = await readEvidenceExport(workspace, id);
    if (job.status === "complete" || job.status === "failed") return job;
    if (Date.now() >= deadline) throw new Error("Synthetic export did not finish in time");
    await Bun.sleep(20);
  }
}

test("a worker export can be polled and separator budget failure preserves previous outputs", async () => {
  const root = await mkdtemp(join(tmpdir(), "lexorder-fixsec01-"));
  const workspace = { path: root };
  try {
    await writeFile(join(root, "合成材料.pdf"), await blankPdf(1));
    const first = await writeEvidenceList(workspace, {
      revision: 0, pageNumberPosition: "center", items: [{ ...source(new Uint8Array(), "one").item, generatedByAi: true }],
    });
    const [submitted, sameRevision] = await Promise.all([
      startEvidenceExport(workspace, first.revision),
      startEvidenceExport(workspace, first.revision),
    ]);
    expect(submitted.status).toBe("queued");
    expect(sameRevision.id).toBe(submitted.id);
    expect((await readLatestEvidenceExport(workspace))?.id).toBe(submitted.id);
    await expect(readEvidenceExport({ path: join(root, "另一案件") }, submitted.id)).rejects.toMatchObject({ status: 404 });
    const complete = await awaitExport(workspace, submitted.id);
    expect(complete.status).toBe("complete");
    if (complete.status !== "complete") throw new Error(JSON.stringify(complete.error));
    const previous = complete.bundle;
    const previousPdf = await readFile(join(root, previous.pdfPath));
    const previousCatalog = await readFile(join(root, previous.catalogPath));
    const previousMap = await readFile(join(root, previous.mapPath));
    expect(previous.entries[0].generatedByAi).toBe(true);
    expect(readAigcLabel(previousCatalog)?.ProduceID).toBe(previous.exportId);
    await writeFile(join(root, "合成材料.pdf"), await blankPdf(MAX_EVIDENCE_EXPORT_PAGES / 2));
    const next = await writeEvidenceList(workspace, {
      revision: first.revision, pageNumberPosition: "center", includeSeparators: true,
      items: [source(new Uint8Array(), "one").item, source(new Uint8Array(), "two").item],
    });
    expect(next.items[0].generatedByAi).toBe(true);
    const overflow = await startEvidenceExport(workspace, next.revision);
    expect(await awaitExport(workspace, overflow.id)).toMatchObject({
      status: "failed", error: { code: "lexorder_evidence_page_limit" },
    });
    expect(await readEvidenceBundleMap(workspace)).toEqual(previous);
    expect(previous.mapPath).toMatch(/^证据导出\/\d{8}-第1次\/\.页码映射\.json$/u);
    expect(await readdir(join(root, "证据导出"))).toEqual([previous.mapPath.split("/")[1]]);
    expect(await readFile(join(root, previous.pdfPath))).toEqual(previousPdf);
    expect(await readFile(join(root, previous.catalogPath))).toEqual(previousCatalog);
    expect(await readFile(join(root, previous.mapPath))).toEqual(previousMap);
  } finally { await rm(root, { recursive: true, force: true }); }
});
