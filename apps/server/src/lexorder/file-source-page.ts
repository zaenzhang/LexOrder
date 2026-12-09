import type { SourcePagePreview } from "@legalwork/types/file-source";
import { openDocument } from "../document-preparation/render.js";
import { ApiError } from "../errors.js";

/** The existing native page renderer, without starting OCR or changing the source. */
export async function renderFileSourcePage(bytes: Uint8Array, page: number, quote: string | undefined, signal: AbortSignal, kind: "pdf" | "image" = "pdf"): Promise<SourcePagePreview> {
  const document = await openDocument(bytes, kind);
  try {
    if (!Number.isSafeInteger(page) || page < 1 || page > document.pageCount) throw new ApiError(422, "source_position", "The saved physical page is unavailable.");
    const rendered = await document.page(page, signal, quote);
    const regions = rendered.highlights ?? [];
    return { page, pageCount: document.pageCount, image: `data:${rendered.image.mimeType};base64,${Buffer.from(rendered.image.data).toString("base64")}`, regions,
      located: quote ? regions.length > 0 : true };
  } finally { await document.close(); }
}
