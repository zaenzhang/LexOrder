import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import type { PDFDocumentProxy, PDFPageProxy, TextContent, TextItem } from "pdfjs-dist/types/src/display/api.js";
import type { PageViewport } from "pdfjs-dist/types/src/display/page_viewport.js";
import type { RedactionBox, RedactionEdit, RedactionSegment } from "@legalwork/types/lexorder-redaction";
import { nativeCanvas, pdfAsset } from "../../document-preparation/lazy-assets.js";
import type { OcrService } from "../../ocr/service.js";
import type { OcrPage } from "../../ocr/types.js";

const MAX_SOURCE_BYTES = 64 * 1024 * 1024;
const MAX_OUTPUT_IMAGE_BYTES = 192 * 1024 * 1024;
const MAX_PIXELS = 16_000_000;
const MAX_PAGES = 300;
const MAX_TEXT = 2_000_000;
type Region = NonNullable<RedactionSegment["regions"]>[number];
export type RedactionPdfSnapshot = {
  documentId: string;
  sourceSha256: string;
  pageCount: number;
  pages: Array<{ page: number; width: number; height: number }>;
  segments: RedactionSegment[];
  warnings: string[];
};
export type RedactionPdfOptions = { ocr?: OcrService; ocrEngineId?: string; signal?: AbortSignal };

function canvasFactory(createCanvas: typeof import("@napi-rs/canvas").createCanvas) {
  return class CanvasFactory {
    create(width: number, height: number) { const canvas = createCanvas(width, height); return { canvas, context: canvas.getContext("2d") }; }
    reset(target: { canvas: ReturnType<typeof createCanvas> }, width: number, height: number) { target.canvas.width = width; target.canvas.height = height; }
    destroy(target: { canvas: ReturnType<typeof createCanvas> }) { target.canvas.width = 0; target.canvas.height = 0; }
  };
}
class BinaryDataFactory {
  async fetch({ kind, filename }: { kind: string; filename: string }) {
    const directories: Record<string, string> = { cMapUrl: "cmaps", standardFontDataUrl: "standard_fonts", wasmUrl: "wasm" };
    const directory = directories[kind];
    if (!directory) throw new Error("PDF 字体资源类型无效。");
    return pdfAsset(`${directory}/${filename}`);
  }
}
let renderer: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | undefined;
function loadRenderer() {
  renderer ??= (async () => {
    const { DOMMatrix, Path2D } = await nativeCanvas();
    if (!Reflect.has(globalThis, "DOMMatrix")) Reflect.set(globalThis, "DOMMatrix", DOMMatrix);
    if (!Reflect.has(globalThis, "Path2D")) Reflect.set(globalThis, "Path2D", Path2D);
    Reflect.set(globalThis, "pdfjsWorker", await import("pdfjs-dist/legacy/build/pdf.worker.mjs"));
    return import("pdfjs-dist/legacy/build/pdf.mjs");
  })();
  return renderer;
}
function hash(bytes: Uint8Array) { return createHash("sha256").update(bytes).digest("hex"); }
async function openPdf(bytes: Uint8Array, signal: AbortSignal) {
  if (!bytes.length || bytes.length > MAX_SOURCE_BYTES) throw new Error("PDF 须为非空文件且不超过 64 MiB。");
  signal.throwIfAborted();
  const module = await loadRenderer();
  const { createCanvas } = await nativeCanvas();
  const loading = module.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, verbosity: 0, stopAtErrors: true,
    useWorkerFetch: false, CanvasFactory: canvasFactory(createCanvas), BinaryDataFactory });
  const abort = () => { void loading.destroy().catch(() => undefined); };
  signal.addEventListener("abort", abort, { once: true });
  try {
    signal.throwIfAborted();
    const pdf = await loading.promise;
    if (!pdf.numPages || pdf.numPages > MAX_PAGES) throw new Error("单份 PDF 须为 1 至 300 页，请拆分较大的材料。");
    signal.throwIfAborted();
    return { pdf, module, async close() { signal.removeEventListener("abort", abort); await loading.destroy(); } };
  } catch (error) {
    signal.removeEventListener("abort", abort); await loading.destroy(); throw error;
  }
}
function viewportFor(page: PDFPageProxy) {
  const unit = page.getViewport({ scale: 1 });
  if (![unit.width, unit.height].every(value => Number.isFinite(value) && value > 0) || unit.width * unit.height > 100_000_000)
    throw new Error("PDF 页面尺寸无效或过大。");
  const scale = Math.min(2, Math.sqrt(MAX_PIXELS / (Math.ceil(unit.width) * Math.ceil(unit.height))));
  const viewport = page.getViewport({ scale });
  if (Math.ceil(viewport.width) > 20_000 || Math.ceil(viewport.height) > 20_000) throw new Error("PDF 页面边长过大，请先拆分或缩小页面。");
  return { unit, viewport };
}
async function renderPage(page: PDFPageProxy, viewport: PageViewport, annotationMode: number, signal: AbortSignal) {
  const { createCanvas } = await nativeCanvas();
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  // PDF.js deliberately types its Node canvas parameter as the browser canvas.
  const task = page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport, annotationMode, background: "rgb(255,255,255)" });
  const abort = () => task.cancel();
  signal.addEventListener("abort", abort, { once: true });
  try { if (signal.aborted) task.cancel(); await task.promise; signal.throwIfAborted(); return canvas; }
  catch (error) { canvas.width = 0; canvas.height = 0; throw error; }
  finally { signal.removeEventListener("abort", abort); }
}
function textBox(item: TextItem, content: TextContent, viewport: PageViewport): RedactionBox | undefined {
  const style = content.styles[item.fontName];
  if (!style || item.transform.length !== 6) return undefined;
  const [a, b, c, d, e, f] = viewport.transform, [i, j, k, l, m, n] = item.transform;
  const tx = [a * i + c * j, b * i + d * j, a * k + c * l, b * k + d * l, a * m + c * n + e, b * m + d * n + f];
  const angle = Math.atan2(tx[1], tx[0]) + (style.vertical ? Math.PI / 2 : 0);
  const height = Math.hypot(tx[2], tx[3]), width = Math.abs(style.vertical ? item.height : item.width) * viewport.scale;
  if (![height, width, ...tx].every(Number.isFinite) || !(height > 0 && width > 0)) return undefined;
  const ascentRatio = style.ascent ?? (style.descent ? 1 + style.descent : .8);
  const ascent = height * ascentRatio;
  const cos = Math.cos(angle), sin = Math.sin(angle), left = tx[4] + ascent * sin, top = tx[5] - ascent * cos;
  const advanceLength = Math.hypot(tx[0], tx[1]);
  const points = style.vertical || !advanceLength
    ? [[0, 0], [width, 0], [0, height], [width, height]]
      .map(([x, y]) => ({ x: left + x * cos - y * sin, y: top + x * sin + y * cos }))
    : [[0, ascentRatio], [width, ascentRatio], [0, style.descent ?? ascentRatio - 1], [width, style.descent ?? ascentRatio - 1]]
      .map(([x, y]) => ({ x: tx[4] + x * tx[0] / advanceLength + y * tx[2], y: tx[5] + x * tx[1] / advanceLength + y * tx[3] }));
  // Whole runs plus glyph overshoot are covered; sub-glyph width estimates can leak strokes.
  const padding = Math.max(2, height * (style.vertical ? 1 : .25)), canvasWidth = Math.ceil(viewport.width), canvasHeight = Math.ceil(viewport.height);
  const x = Math.max(0, Math.min(...points.map(point => point.x)) - padding);
  const y = Math.max(0, Math.min(...points.map(point => point.y)) - padding);
  const right = Math.min(canvasWidth, Math.max(...points.map(point => point.x)) + padding);
  const bottom = Math.min(canvasHeight, Math.max(...points.map(point => point.y)) + padding);
  if (!(right > x && bottom > y)) return undefined;
  return { x: x / canvasWidth, y: y / canvasHeight, width: (right - x) / canvasWidth, height: (bottom - y) / canvasHeight };
}
function nativeSegment(content: TextContent, viewport: PageViewport, documentId: string, page: number): RedactionSegment {
  let text = "", previous: TextItem | undefined; const regions: Region[] = [];
  for (const item of content.items) {
    if (!("str" in item)) continue;
    if (previous && !text.endsWith("\n") && !/\s$/u.test(text) && !/^\s/u.test(item.str)) {
      const fontSize = Math.max(Math.abs(previous.height), Math.abs(item.height), 1);
      const direction = Math.atan2(previous.transform[1], previous.transform[0]) + (content.styles[previous.fontName]?.vertical ? Math.PI / 2 : 0);
      const dx = item.transform[4] - previous.transform[4], dy = item.transform[5] - previous.transform[5];
      const lineGap = Math.abs(-Math.sin(direction) * dx + Math.cos(direction) * dy);
      const horizontalGap = Math.cos(direction) * dx + Math.sin(direction) * dy - previous.width;
      if (lineGap > fontSize * .7) text += "\n";
      else if (horizontalGap > fontSize * .2 && /[A-Za-z]$/.test(previous.str) && /^[A-Za-z]/.test(item.str)) text += " ";
    }
    const start = text.length; text += item.str;
    const box = textBox(item, content, viewport);
    if (item.str.length && box) regions.push({ start, end: text.length, box });
    if (item.hasEOL) text += "\n";
    previous = item;
  }
  return { id: `${documentId}:pdf:${page}:text`, documentId, text, label: `第 ${page} 页 · 文字层`, page, source: "pdf-text", regions };
}
function boundedText(snapshot: RedactionPdfSnapshot) {
  if (snapshot.segments.reduce((sum, segment) => sum + segment.text.length, 0) > MAX_TEXT)
    throw new Error("PDF 的文字量超过 200 万字，请拆分材料。");
}

/** Native runs and OCR of visual additions are both included. OCR never silently falls back remotely. */
export async function readRedactionPdf(bytes: Uint8Array, documentId: string, options: RedactionPdfOptions = {}): Promise<RedactionPdfSnapshot> {
  const signal = options.signal ?? new AbortController().signal;
  const opened = await openPdf(bytes, signal);
  const snapshot: RedactionPdfSnapshot = { documentId, sourceSha256: hash(bytes), pageCount: opened.pdf.numPages, pages: [], segments: [], warnings: [
    "PDF 副本将使用固化到图像像素中的黑块，不显示代称；原文字层、批注、表单、属性和附件均不复制。副本无法直接复制检索文字。",
    "PDF 为避免留下字形笔画，会遮盖命中内容所在的整个文字片段或 OCR 区域，可能连同相邻文字一并遮盖。",
  ] };
  try {
    for (let number = 1; number <= opened.pdf.numPages; number++) {
      signal.throwIfAborted();
      const page = await opened.pdf.getPage(number);
      try {
        const { unit, viewport } = viewportFor(page);
        snapshot.pages.push({ page: number, width: unit.width, height: unit.height });
        const content = await page.getTextContent(), native = nativeSegment(content, viewport, documentId, number);
        if (native.text.trim()) snapshot.segments.push(native);
        const operators = await page.getOperatorList({ annotationMode: opened.module.AnnotationMode.DISABLE });
        const visual = operators.fnArray.some(op => [opened.module.OPS.paintImageXObject, opened.module.OPS.paintInlineImageXObject,
          opened.module.OPS.paintImageMaskXObject, opened.module.OPS.constructPath, opened.module.OPS.shadingFill].includes(op));
        if (visual || (!native.text.trim() && operators.fnArray.length > 0)) {
          if (!options.ocr) throw new Error(`第 ${number} 页需要带坐标 OCR。请在设置中配置 OCR 后重新预览。`);
          const engineId = options.ocrEngineId ?? options.ocr.defaultEngineId;
          const engine = options.ocr.listEngines().find(item => item.id === engineId);
          if (!engine?.regions) throw new Error(`第 ${number} 页需要能返回文字坐标的 OCR 模型。`);
          const canvas = await renderPage(page, viewport, opened.module.AnnotationMode.DISABLE, signal);
          let image: OcrPage;
          try { image = { pageNumber: number, mimeType: "image/png", width: canvas.width, height: canvas.height, data: new Uint8Array(await canvas.encode("png")) }; }
          finally { canvas.width = 0; canvas.height = 0; }
          const result = await options.ocr.extract({ sourceId: `${snapshot.sourceSha256}:${number}`, pages: [image], languages: ["zh-Hans"], engineId, signal });
          const recognized = result.pages[0];
          if (!recognized || recognized.truncated || (recognized.text.trim() && !recognized.regions.length))
            throw new Error(`第 ${number} 页的 OCR 结果不完整或缺少坐标，未生成脱敏副本。`);
          if (!native.text.trim() && !recognized.regions.some(region => region.text.trim()))
            throw new Error(`第 ${number} 页未识别出可定位文字，请提高扫描清晰度后重试。`);
          let text = ""; const regions: Region[] = [];
          for (const region of recognized.regions) {
            if (text) text += "\n";
            const start = text.length; text += region.text;
            if (region.text.length) regions.push({ start, end: text.length, box: region.box });
          }
          const visibleCharacters = (value: string) => value.replace(/<[^>]*>/g, " ").normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");
          if (visibleCharacters(recognized.text) !== visibleCharacters(text))
            throw new Error(`第 ${number} 页的 OCR 全文与坐标文字不一致，请换用能返回完整行坐标的 OCR 模型后重试。`);
          if (text.trim()) snapshot.segments.push({ id: `${documentId}:pdf:${number}:ocr`, documentId, text,
            label: `第 ${number} 页 · OCR`, page: number, source: "ocr", regions });
          snapshot.warnings.push(`第 ${number} 页已用 ${engine.label} 识别图像内容；OCR 可能漏字、错字，导出后请逐页检查。`);
        }
        boundedText(snapshot);
      } finally { page.cleanup(); }
    }
    return snapshot;
  } finally { await opened.close(); }
}

function validBox(box: RedactionBox): boolean {
  return [box.x, box.y, box.width, box.height].every(Number.isFinite) && box.x >= 0 && box.y >= 0 && box.width > 0 && box.height > 0 &&
    box.x + box.width <= 1.000001 && box.y + box.height <= 1.000001;
}
function selectedBoxes(snapshot: RedactionPdfSnapshot, edits: readonly RedactionEdit[]): Map<number, RedactionBox[]> {
  const boxes = new Map<number, RedactionBox[]>(), segments = new Map(snapshot.segments.map(segment => [segment.id, segment]));
  for (const edit of edits) {
    const segment = segments.get(edit.segmentId);
    if (!segment || segment.documentId !== snapshot.documentId || !segment.page ||
      !Number.isInteger(edit.start) || !Number.isInteger(edit.end) || edit.start < 0 || edit.end <= edit.start ||
      edit.end > segment.text.length || segment.text.slice(edit.start, edit.end) !== edit.original)
      throw new Error("PDF 脱敏位置与预览不一致，请重新预览。");
    const regions = (segment.regions ?? []).filter(region => region.start < edit.end && region.end > edit.start)
      .sort((a, b) => a.start - b.start || a.end - b.end);
    let through = edit.start;
    for (const region of regions) {
      if (!Number.isInteger(region.start) || !Number.isInteger(region.end) || region.start < 0 || region.end > segment.text.length || region.end <= region.start || !validBox(region.box))
        throw new Error("PDF 预览坐标无效，请重新预览。");
      if (region.start > through && /\S/u.test(segment.text.slice(through, Math.min(region.start, edit.end))))
        throw new Error("选中的 PDF 文字缺少完整定位坐标，未生成脱敏副本。");
      through = Math.max(through, region.end);
      const pageBoxes = boxes.get(segment.page) ?? []; pageBoxes.push(region.box); boxes.set(segment.page, pageBoxes);
    }
    if (!regions.length || (through < edit.end && /\S/u.test(segment.text.slice(through, edit.end))))
      throw new Error("选中的 PDF 文字缺少完整定位坐标，未生成脱敏副本。");
  }
  return boxes;
}
function verifySnapshot(pdf: PDFDocumentProxy, snapshot: RedactionPdfSnapshot, bytes: Uint8Array) {
  if (snapshot.sourceSha256 !== hash(bytes) || snapshot.pageCount !== pdf.numPages || snapshot.pages.length !== pdf.numPages ||
    snapshot.pages.some((page, index) => page.page !== index + 1 || ![page.width, page.height].every(value => Number.isFinite(value) && value > 0)))
    throw new Error("原 PDF 已变化，请重新预览；原件没有改动。");
}

/** New image-only PDF: no covered text, incremental revisions, annotations or original image resources remain. */
export async function applyRedactionPdf(bytes: Uint8Array, snapshot: RedactionPdfSnapshot, edits: readonly RedactionEdit[], inputSignal?: AbortSignal): Promise<{ bytes: Uint8Array; warnings: string[] }> {
  const signal = inputSignal ?? new AbortController().signal;
  const opened = await openPdf(bytes, signal);
  try {
    const { createCanvas } = await nativeCanvas();
    verifySnapshot(opened.pdf, snapshot, bytes);
    const boxes = selectedBoxes(snapshot, edits), output = await PDFDocument.create();
    output.setTitle("脱敏副本"); output.setAuthor("律迹"); output.setCreator("律迹个人信息脱敏"); output.setProducer("律迹个人信息脱敏");
    output.setSubject("图像副本：文字层、批注、表单、文档属性与附件已清除。");
    let imageBytes = 0;
    for (let number = 1; number <= opened.pdf.numPages; number++) {
      signal.throwIfAborted();
      const page = await opened.pdf.getPage(number);
      try {
        const { unit, viewport } = viewportFor(page), previous = snapshot.pages[number - 1];
        if (Math.abs(previous.width - unit.width) > .001 || Math.abs(previous.height - unit.height) > .001)
          throw new Error("PDF 页尺寸与预览不一致，请重新预览。");
        const rendered = await renderPage(page, viewport, opened.module.AnnotationMode.DISABLE, signal);
        const canvas = createCanvas(rendered.width, rendered.height);
        // A new context cannot retain a clipping path, transform or alpha from the PDF renderer.
        try { canvas.getContext("2d").drawImage(rendered, 0, 0); }
        finally { rendered.width = 0; rendered.height = 0; }
        try {
          const context = canvas.getContext("2d"); context.fillStyle = "#000000";
          for (const box of boxes.get(number) ?? []) {
            // Padding and outward integer rounding cover OCR box and antialiasing edges.
            const x = Math.max(0, Math.floor(box.x * canvas.width) - 2), y = Math.max(0, Math.floor(box.y * canvas.height) - 2);
            const right = Math.min(canvas.width, Math.ceil((box.x + box.width) * canvas.width) + 2);
            const bottom = Math.min(canvas.height, Math.ceil((box.y + box.height) * canvas.height) + 2);
            context.fillRect(x, y, right - x, bottom - y);
          }
          const png = new Uint8Array(await canvas.encode("png")); imageBytes += png.length;
          if (imageBytes > MAX_OUTPUT_IMAGE_BYTES) throw new Error("PDF 脱敏副本超过 192 MiB 图像预算，请拆成较小批次。");
          const image = await output.embedPng(png), target = output.addPage([unit.width, unit.height]);
          target.drawImage(image, { x: 0, y: 0, width: unit.width, height: unit.height });
          await image.embed(); // Release the decoded RGB/alpha planes before processing the next page.
        } finally { canvas.width = 0; canvas.height = 0; }
      } finally { page.cleanup(); }
    }
    signal.throwIfAborted();
    return { bytes: await output.save({ useObjectStreams: true }), warnings: [...snapshot.warnings] };
  } finally { await opened.close(); }
}
