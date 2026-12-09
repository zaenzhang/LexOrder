import { excerptText, type CiteEntry } from "./contracts.js";

export interface CitationLocator {
  kind: "EXPLICIT" | "SECTION" | "INHERITED" | "RECORDED" | "NONE";
  written: string;
  section: string;
  inherited: string;
  recorded: string;
}

const sectionNumber = String.raw`\d+[a-zA-Z]*(?:[.\-]\d+[a-zA-Z]*)*(?:\s*\([a-zA-Z0-9]+\))*`;
const sectionRef = new RegExp(String.raw`(?:§{1,2}|\bsections?\b)\s*${sectionNumber}(?:(?:\s*[–—]\s*|\s*,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+)(?:${sectionNumber}|(?:\([a-zA-Z0-9]+\))+))*`, "iu");
const comparable = (s: string) => s.replace(/[–—]/gu, "-").replace(/\s+/gu, " ").trim();
export const isBareShortReference = (s: string) => /^(?:Id|Ibid)\.$/iu.test(s.trim());

/** Attribute locator values to the selected text. Existing entries and approval checks keep their original fields. */
export function citationLocator(entry: CiteEntry | null): CitationLocator {
  const result: CitationLocator = { kind: "NONE", written: "", section: "", inherited: "", recorded: "" };
  if (!entry) return result;
  const pin = entry.claimedPin.trim();
  const raw = entry.extraction && excerptText(entry.extraction.ranges).replace(/\s+/gu, " ").trim();
  if (raw && isBareShortReference(raw)) {
    const inherited = entry.extraction?.inheritedPin ?? pin;
    const recorded = pin !== inherited ? pin : "";
    return { ...result, kind: recorded ? "RECORDED" : inherited ? "INHERITED" : "NONE", inherited, recorded };
  }
  if (raw && entry.extraction?.authorityKey.startsWith("statute:")) {
    const section = raw.match(sectionRef)?.[0];
    if (section) return { ...result, kind: "SECTION", section, recorded: pin && comparable(pin) !== comparable(section) ? pin : "" };
  }
  if (!pin) return result;
  if (raw) {
    const p = comparable(pin), text = comparable(raw);
    // Some full citations also contain a reporter's first page and a year. Only a pinpoint introduced by punctuation,
    // "at", a paragraph sign, or another explicit location marker is attributable to the brief.
    const escaped = p.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    const marker = /^(?:[¶§]|p{1,2}\.\s|at\s)/iu.test(p);
    const prefix = marker ? "(?:^|[\\s,])" : "(?:,\\s*(?:at\\s+)?|\\bat\\s+)";
    if (new RegExp(prefix + escaped + "(?=$|[\\s,.;)])", "iu").test(text)) return { ...result, kind: "EXPLICIT", written: pin };
  }
  return { ...result, kind: "RECORDED", recorded: pin };
}
