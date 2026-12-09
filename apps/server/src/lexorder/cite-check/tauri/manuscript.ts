// Directly ported from archive/codex/tauri-archive-20261126 src/server/cite-check/manuscript.ts; only the host error type is adapted.
import { ApiError } from "../../../errors.js";
import type { CiteAdvisory, CiteEntry } from "./contracts.js";
type Extraction = NonNullable<CiteEntry["extraction"]>;
export function validateAdvisoryRanges(advisories: CiteAdvisory[], origin: Pick<Extraction, "ranges" | "contextRanges" | "authorityKey">, mimeType: string | null) {
  const codes = new Set<string>();
  for (const item of advisories) {
    if (codes.has(item.code)) throw new ApiError(400, "lexorder_cite_registration_advisory", "同一引用的同类提示不能重复");
    codes.add(item.code);
    const typeface = item.code === "typeface-case-roman";
    const scope = typeface ? origin.ranges : origin.contextRanges;
    let previousPart = -1, previousEnd = -1;
    for (const part of item.ranges) {
      const index = scope.findIndex(r => r.anchorId === part.anchorId && r.page === part.page &&
        r.start <= part.start && r.end >= part.end && part.end > part.start &&
        r.text.slice(part.start - r.start, part.end - r.start) === part.text);
      if (index < 0 || index < previousPart || (index === previousPart && part.start < previousEnd))
        throw new ApiError(400, "lexorder_cite_registration_advisory", "提示标注须按原文顺序落在本条引证或所核语句的固定选区内");
      const fixed = scope[index];
      if (fixed.locationLabel === undefined) delete part.locationLabel;
      else part.locationLabel = fixed.locationLabel;
      if (fixed.textOffset === undefined) delete part.textOffset;
      else part.textOffset = fixed.textOffset + part.start - fixed.start;
      previousPart = index;
      previousEnd = part.end;
    }
    const fonts = item.fontEvidence;
    if (typeface && (mimeType !== "application/pdf" || !origin.authorityKey.startsWith("case:") ||
        !fonts || fonts.italicNames < 3 || fonts.italicNames < 3 * fonts.romanNames || fonts.romanNames < 1 ||
        fonts.fontNames.some(name => /italic|oblique/iu.test(name)))) throw new ApiError(400, "lexorder_cite_registration_advisory", "字体提示缺少可核查的 PDF 字型依据");
    if (!typeface && fonts) throw new ApiError(400, "lexorder_cite_registration_advisory", "文字提示包含无关的字体依据");
  }
}
