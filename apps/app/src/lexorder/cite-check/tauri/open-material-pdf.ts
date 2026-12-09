// Tauri open-material-pdf.ts: only bundled resource resolution is adapted.
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
GlobalWorkerOptions.workerSrc = workerUrl;
const resources = {
  cMapUrl: import.meta.glob<string>("../../../../node_modules/pdfjs-dist/cmaps/*", { query: "?url", import: "default", eager: true }),
  standardFontDataUrl: import.meta.glob<string>("../../../../node_modules/pdfjs-dist/standard_fonts/*", { query: "?url", import: "default", eager: true }),
  wasmUrl: import.meta.glob<string>("../../../../node_modules/pdfjs-dist/wasm/*", { query: "?url", import: "default", eager: true }),
};
class PdfBinaryData {
  async fetch({ kind, filename }: { kind: keyof typeof resources; filename: string }) {
    const url = Object.entries(resources[kind]).find(([path]) => path.endsWith("/" + filename))?.[1];
    if (!url) throw new Error("Bundled PDF resource is unavailable");
    const response = await fetch(url); if (!response.ok) throw new Error("Bundled PDF resource could not be read");
    return new Uint8Array(await response.arrayBuffer());
  }
}
export function openMaterialPdf(bytes: ArrayBuffer, fontExtraProperties = false) {
  return getDocument({ data: new Uint8Array(bytes), BinaryDataFactory: PdfBinaryData, useWorkerFetch: false, cMapUrl: "cmaps/", standardFontDataUrl: "standard_fonts/", wasmUrl: "wasm/", fontExtraProperties });
}
