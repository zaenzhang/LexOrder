import type { EvidenceBundleEntry, EvidenceExportProgress, EvidenceListInput } from "@legalwork/types/lexorder-evidence";
import {
  PDFDocument, PDFHexString, PDFName, PageSizes, StandardFonts,
  concatTransformationMatrix, degrees, popGraphicsState, pushGraphicsState, rgb,
  type PDFFont, type PDFImage, type PDFPage,
} from "pdf-lib";
import { ApiError } from "../../errors.js";
import { assertEvidenceExportItems, assertEvidenceExportPages, assertEvidenceOutputBytes, assertEvidenceReferencedBytes } from "./export-budget.js";
import type { EvidenceSourceSnapshot } from "./sources.js";

const MAX_IMAGE_EDGE = 20_000;
const MAX_IMAGE_PIXELS = 40_000_000;
const MAX_TOTAL_IMAGE_PIXELS = 80_000_000;

function drawPageNumber(page: PDFPage, number: number, position: EvidenceListInput["pageNumberPosition"], font: PDFFont) {
  const crop = page.getCropBox();
  const angle = ((page.getRotation().angle % 360) + 360) % 360;
  const width = angle === 90 || angle === 270 ? crop.height : crop.width;
  const text = String(number), size = 10;
  const u = position === "center" ? (width - font.widthOfTextAtSize(text, size)) / 2 : width - 24 - font.widthOfTextAtSize(text, size);
  const v = 12;
  let x = u, y = v;
  if (angle === 90) { x = crop.width - v; y = u; }
  else if (angle === 180) { x = crop.width - u; y = crop.height - v; }
  else if (angle === 270) { x = v; y = crop.height - u; }
  page.drawText(text, { x: crop.x + x, y: crop.y + y, size, font, rotate: degrees(angle), color: rgb(0, 0, 0) });
}

/** JPEG EXIF orientation is applied without changing or re-encoding the source. */
function drawImagePage(document: PDFDocument, image: PDFImage, orientation: number) {
  const page = document.addPage(PageSizes.A4);
  const w = image.width, h = image.height;
  const swapped = orientation >= 5 && orientation <= 8;
  const width = swapped ? h : w, height = swapped ? w : h;
  const scale = Math.min((page.getWidth() - 48) / width, (page.getHeight() - 60) / height);
  const x = (page.getWidth() - width * scale) / 2, y = 36 + (page.getHeight() - 60 - height * scale) / 2;
  let a = 1, b = 0, c = 0, d = 1, e = 0, f = 0;
  if (orientation === 2) { a = -1; e = w; }
  else if (orientation === 3) { a = -1; d = -1; e = w; f = h; }
  else if (orientation === 4) { d = -1; f = h; }
  else if (orientation === 5) { a = 0; b = -1; c = -1; d = 0; e = h; f = w; }
  else if (orientation === 6) { a = 0; b = -1; c = 1; d = 0; f = w; }
  else if (orientation === 7) { a = 0; b = 1; c = 1; d = 0; }
  else if (orientation === 8) { a = 0; b = 1; c = -1; d = 0; e = h; }
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(a * scale, b * scale, c * scale, d * scale, x + e * scale, y + f * scale));
  page.drawImage(image, { x: 0, y: 0, width: w, height: h });
  page.pushOperators(popGraphicsState());
}

function addBookmarks(document: PDFDocument, entries: EvidenceBundleEntry[]) {
  const outline = document.context.obj({ Type: "Outlines", Count: entries.length });
  const parent = document.context.register(outline);
  const bookmarks = entries.map(entry => document.context.obj({
    Title: PDFHexString.fromText(entry.name), Parent: parent,
    Dest: [document.getPage(entry.startPage - 1).ref, PDFName.of("Fit")],
  }));
  const refs = bookmarks.map(bookmark => document.context.register(bookmark));
  bookmarks.forEach((bookmark, index) => {
    if (index > 0) bookmark.set(PDFName.of("Prev"), refs[index - 1]);
    if (index + 1 < refs.length) bookmark.set(PDFName.of("Next"), refs[index + 1]);
  });
  outline.set(PDFName.of("First"), refs[0]);
  outline.set(PDFName.of("Last"), refs[refs.length - 1]);
  document.catalog.set(PDFName.of("Outlines"), parent);
  document.catalog.set(PDFName.of("PageMode"), PDFName.of("UseOutlines"));
}

function addSeparator(document: PDFDocument, number: number, font: PDFFont) {
  const page = document.addPage(PageSizes.A4);
  const label = String(number).padStart(2, "0");
  const size = 64;
  const x = (page.getWidth() - font.widthOfTextAtSize(label, size)) / 2;
  const y = (page.getHeight() - size) / 2;
  page.drawText(label, { x, y, size, font, color: rgb(0, 0, 0) });
  const center = page.getWidth() / 2;
  page.drawLine({ start: { x: center - 60, y: y - 18 }, end: { x: center + 60, y: y - 18 }, thickness: 1 });
}

export async function buildEvidencePdf(
  sources: EvidenceSourceSnapshot[], position: EvidenceListInput["pageNumberPosition"], createdAt: string,
  { includeSeparators, progress }: {
    includeSeparators?: boolean;
    progress?: (progress: EvidenceExportProgress) => void;
  } = {},
) {
  assertEvidenceExportItems(sources.length);
  assertEvidenceReferencedBytes(sources.map(source => source.bytes.byteLength));
  const pdfs = new Map<Uint8Array, PDFDocument>();
  const plan: { source: EvidenceSourceSnapshot; pdf: PDFDocument | null }[] = [];
  let plannedPages = 0;
  progress?.({ stage: "checking", completed: 0, total: sources.length });
  // Validate the entire plan before allocating copied pages, page maps or images.
  for (const source of sources) {
    let pdf: PDFDocument | null = null;
    try {
      if (source.kind === "pdf") {
        pdf = pdfs.get(source.bytes) ?? await PDFDocument.load(source.bytes, { updateMetadata: false });
        pdfs.set(source.bytes, pdf);
        if (pdf.getPageCount() === 0) throw new Error("empty_pdf");
      }
    } catch {
      throw new ApiError(422, "lexorder_evidence_unreadable", `无法合订“${source.item.name}”。请确认它是可打开、未加密的 PDF，或有效的 JPG/PNG 图片。原材料没有改动。`);
    }
    plannedPages += (pdf ? pdf.getPageCount() : 1) + (includeSeparators ? 1 : 0);
    assertEvidenceExportPages(plannedPages);
    plan.push({ source, pdf });
    progress?.({ stage: "checking", completed: plan.length, total: sources.length });
  }
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const images = new Map<Uint8Array, PDFImage>();
  const entries: EvidenceBundleEntry[] = [];
  let totalImagePixels = 0;
  document.setTitle("证据合订本（草稿）");
  document.setAuthor("律迹");
  document.setSubject("草稿：证据目录与本合订本使用同一份材料版本和页码映射。");
  document.setCreationDate(new Date(createdAt));
  document.setModificationDate(new Date(createdAt));
  progress?.({ stage: "merging", completed: 0, total: plan.length });
  for (const { source, pdf } of plan) {
    let separatorPage: number | undefined;
    if (includeSeparators) {
      addSeparator(document, entries.length + 1, font);
      separatorPage = document.getPageCount();
    }
    const startPage = document.getPageCount() + 1;
    try {
      if (pdf) {
        for (const page of await document.copyPages(pdf, pdf.getPageIndices())) document.addPage(page);
      } else {
        const { imageSize } = await import("image-size");
        const info = imageSize(source.bytes);
        if (!Number.isSafeInteger(info.width) || !Number.isSafeInteger(info.height)
          || info.width <= 0 || info.height <= 0 || info.width > MAX_IMAGE_EDGE || info.height > MAX_IMAGE_EDGE) {
          throw new ApiError(413, "lexorder_evidence_image_limit", `“${source.item.name}”的图片边长超过处理范围，请另存为适当尺寸的副本。`);
        }
        const pixels = info.width * info.height;
        let image = images.get(source.bytes);
        if (!image) {
          if (pixels > MAX_IMAGE_PIXELS || pixels > MAX_TOTAL_IMAGE_PIXELS - totalImagePixels) {
            throw new ApiError(413, "lexorder_evidence_image_limit", "本次图片超出处理范围（单图 4000 万像素、合计 8000 万像素），请使用适当尺寸的副本。");
          }
          image = source.kind === "png" ? await document.embedPng(source.bytes) : await document.embedJpg(source.bytes);
          images.set(source.bytes, image);
          totalImagePixels += pixels;
        }
        drawImagePage(document, image, info.orientation ?? 1);
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(422, "lexorder_evidence_unreadable", `无法合订“${source.item.name}”。请确认它是可打开、未加密的 PDF，或有效的 JPG/PNG 图片。原材料没有改动。`);
    }
    const endPage = document.getPageCount(), pageCount = endPage - startPage + 1;
    entries.push({ ...source.item, sha256: source.sha256, byteLength: source.bytes.byteLength, pageCount, startPage, endPage,
      ...(separatorPage === undefined ? {} : { separatorPage }),
      pages: Array.from({ length: pageCount }, (_, index) => ({ sourcePage: index + 1, bundlePage: startPage + index })),
    });
    progress?.({ stage: "merging", completed: entries.length, total: plan.length });
  }
  progress?.({ stage: "numbering", completed: 0, total: plannedPages });
  document.getPages().forEach((page, index) => {
    const completed = index + 1;
    drawPageNumber(page, completed, position, font);
    if (completed % 20 === 0 || completed === plannedPages) {
      progress?.({ stage: "numbering", completed, total: plannedPages });
    }
  });
  addBookmarks(document, entries);
  progress?.({ stage: "writing", completed: 0, total: 1 });
  const bytes = await document.save();
  assertEvidenceOutputBytes(bytes.byteLength);
  return { bytes, entries, pageCount: document.getPageCount() };
}
