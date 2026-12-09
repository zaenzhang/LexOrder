import type { Node } from "prosemirror-model";
import type { SourceLocator } from "@legalwork/types/file-source";
import { findTextInPmParagraph } from "@eigenpal/docx-editor-core/prosemirror/paraText";
import { wordWritingLocations } from "./docx-agent-locations";

/** Map the saved reader section to live Word positions, never treating UTF-16 as PM positions. */
export function locateWordSource(document: Node, locator: SourceLocator) {
  if (!locator.quote || locator.section && locator.section !== 1 || locator.part && !["document", "word/document.xml", "body"].includes(locator.part)) return null;
  const paragraphs = wordWritingLocations(document);
  let candidates = paragraphs.filter(paragraph => paragraph.text.includes(locator.quote ?? ""));
  if (locator.start !== undefined && locator.end !== undefined) {
    let offset = "[word/document.xml]\n".length;
    const exact = paragraphs.filter(paragraph => {
      const start = offset; offset += paragraph.text.length + 2;
      return locator.start !== undefined && locator.end !== undefined && locator.start >= start && locator.end <= start + paragraph.text.length
        && paragraph.text.slice(locator.start - start, locator.end - start) === locator.quote;
    });
    candidates = exact;
  } else if (locator.blockId && paragraphs.some(paragraph => paragraph.paraId === locator.blockId)) {
    candidates = candidates.filter(paragraph => paragraph.paraId === locator.blockId);
  } else if (candidates.length > 1 && locator.paragraph) {
    candidates = candidates.filter(paragraph => paragraph.index + 1 === locator.paragraph);
  }
  if (candidates.length !== 1) return null;
  const paragraph = candidates[0];
  return findTextInPmParagraph(document, paragraph.pos, paragraph.pos + paragraph.node.nodeSize, locator.quote);
}
