import type { AigcLabel } from "./contract.js";
import { readAigcLabelFromDocx } from "./docx.js";
import { readAigcLabelFromMarkdown } from "./markdown.js";

/** Input is DOCX bytes (including Buffer) or decoded Markdown text. */
export function readAigcLabel(input: Uint8Array | string): AigcLabel | null {
  try {
    return typeof input === "string" ? readAigcLabelFromMarkdown(input) : readAigcLabelFromDocx(input);
  } catch {
    return null;
  }
}
