import { excerptText, type CiteEntry } from "./contracts.js";

// Gallery checkPin: a full case citation with a reporter start page omits “at”
// before a numeric pincite. The same word is correct in a short-form case.
export function fullCaseFormFindings(authorityKey: string, text: string) {
  if (!authorityKey.startsWith("case:") || /\b(?:WL|LEXIS)\b/iu.test(text) ||
      !/\b\d+\s+[A-Z][\p{L}\d.\s’'-]{0,42}?\s+\d+\s*,\s*at\s+\d+\b/u.test(text)) return [];
  return [{ code: "at-in-full-cite", label: "完整裁判引证的定位页码前应删除“at”。" }];
}

export function entryFormFindings(entry: CiteEntry | null) {
  const extracted = entry?.extraction;
  if (!extracted) return [];
  return extracted.formFindings ?? fullCaseFormFindings(extracted.authorityKey, excerptText(extracted.ranges));
}

type Origin = NonNullable<CiteEntry["extraction"]>;
const advisoryLabels = {
  "overstatement-words": "措辞强调了裁判结论，请核实法源是否支持这一表述。",
  "typeface-case-roman": "案名未见斜体。请查看原页；如有下划线，可忽略此提示。",
};

export function entryAdvisories(entry: CiteEntry | null, hasPropositionReading: boolean) {
  return (entry?.extraction?.advisories ?? []).filter(item => item.code !== "overstatement-words" || !hasPropositionReading)
    .map(item => ({ ...item, label: advisoryLabels[item.code] }));
}
export function ruleNeedsSource(origin: Pick<Origin, "ranges" | "contextRanges" | "authorityKey">, quote: string) {
  if (quote || !origin.authorityKey.startsWith("rule:")) return true;
  const words = excerptText(origin.ranges).replace(/\s+/gu, " ").trim();
  if (!/^(?:Fed\. R\. (?:(?:Civ|Crim|App|Bankr)\. P\.|Evid\.)|Sup\. Ct\. R\.) ?\d/u.test(words)) return true;
  const first = origin.ranges[0], last = origin.ranges.at(-1)!;
  const left = origin.contextRanges.findIndex(r => r.anchorId === first.anchorId && r.start <= first.start && r.end > first.start);
  const right = origin.contextRanges.findIndex(r => r.anchorId === last.anchorId && r.end >= last.end && r.start < last.end);
  if (left < 0 || right < left) return true; // a separate citation sentence or a reference with no grounded context
  const before = origin.contextRanges.slice(0, left).map(r => r.text).concat(origin.contextRanges[left].text.slice(0, first.start - origin.contextRanges[left].start)).join(" ").trim();
  const after = [origin.contextRanges[right].text.slice(last.end - origin.contextRanges[right].start), ...origin.contextRanges.slice(right + 1).map(r => r.text)].join(" ").trim();
  if (/[“”"]/u.test(excerptText(origin.contextRanges))) return true;
  // A procedural event naming the rule is different from a standalone cite or a statement of what the rule prescribes.
  if (/\b(?:may|might|must|can|could|shall|should|would|requires?|permits?|provides?|allows?|prohibits?)\b/iu.test(before)) return true;
  return !(/\b(?:motion|dismissed|moved|filed|denied|granted|sought|proceeded|appealed)\b/iu.test(before) &&
    /\b(?:under|pursuant to|in accordance with)\s*$/iu.test(before) && /^[.,;:!?\s]*$/u.test(after));
}

export function citationNeedsSource(entry: CiteEntry | null) {
  const origin = entry?.extraction;
  if (!entry || !origin || entry.quotedText || entry.claim.replace(/\s+/gu, " ").trim() !== excerptText(origin.contextRanges).replace(/\s+/gu, " ").trim()) return true;
  return origin.needsSource ?? ruleNeedsSource(origin, entry.quotedText);
}
