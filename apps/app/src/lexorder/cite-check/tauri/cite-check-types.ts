import { currentLocale } from "@/i18n";
import type { FixedRange, Material } from "./personal"
import type { ManuscriptAdvisory } from "./cite-manuscript-index"
import type { ReadingUnit } from "./cite-manuscript-layout"
import type { CiteCheckMarkRevision } from "@legalwork/types/lexorder-cite-workbench"
import type { CiteCheckRow } from "@legalwork/types/lexorder-cite-check"

export const citeLookup = { UNSEARCHED: "尚未查找", NOT_FOUND: "所查范围内未找到", UNAVAILABLE: "尚缺可读原文", FIXED: "来源已固定" } as const
export const citeQuote = { NOT_QUOTED: "未作直接引述", UNREAD: "缺原文", MATCH: "吻合", DIFFERENT: "所读原文有差异" } as const
export const citePin = { UNCHECKED: "未核对", MATCH: "吻合", DIFFERENT: "有差异" } as const
export const citeSupport = { UNREVIEWED: "未判断", SUPPORTED: "支持", PARTIAL: "部分支持", UNSUPPORTED: "不支持", INSUFFICIENT: "材料不足" } as const
export const citeDecision = { PENDING: "待处理", QUERY: "向作者核实", CORRECT: "要求修正", KEEP: "保留" } as const
export const citeKind = { CASE: "裁判", STATUTE: "法规", OTHER: "其他法源", MATERIAL: "案卷记录" } as const

export type CiteIdentity = { kind: keyof typeof citeKind; publisher: string; jurisdiction: string; url: string; basis: string }
export type CitationLocator = { kind: "EXPLICIT" | "SECTION" | "INHERITED" | "RECORDED" | "NONE"; written: string; section: string; inherited: string; recorded: string }

export function locatorField(locator: CitationLocator) {
  switch (locator.kind) {
    case "EXPLICIT": return { label: "文书标注定位", value: locator.written }
    case "SECTION": return { label: "法条条号", value: locator.section }
    case "INHERITED": return { label: "承前定位", value: locator.inherited }
    case "RECORDED": return { label: "记录定位", value: locator.recorded }
    case "NONE": return { label: "文书标注定位", value: "" }
  }
}

export function isCasePage(locator: CitationLocator, sourceKind: CiteIdentity["kind"] | null) {
  if (sourceKind !== "CASE" || locator.inherited || (locator.kind !== "EXPLICIT" && locator.kind !== "RECORDED")) return false
  return /^(?:at\s+)?[1-9]\d{0,5}(?:\s*[-–—]\s*\d{1,6})?$/iu.test(locatorField(locator).value.trim())
}
type MachineReading = { state: Exclude<keyof typeof citeSupport, "UNREVIEWED">; note: string; quote: string | null;
  runId: string; sourceRevision: number; sessionId: string | null; model: string; provider: string | null; finishedAt: string | null; sourceRange: FixedRange }
type CheckStatus<T> = { state: T; note: string }
export type CiteFields = {
  authority: string; claim: string; quotedText: string; claimedPin: string;
  pin: CheckStatus<keyof typeof citePin> & { observed: string };
  support: CheckStatus<keyof typeof citeSupport>;
  decision: CheckStatus<keyof typeof citeDecision>;
}
export const emptyCiteFields: CiteFields = {
  authority: "", claim: "", quotedText: "", claimedPin: "",
  pin: { state: "UNCHECKED", observed: "", note: "" },
  support: { state: "UNREVIEWED", note: "" },
  decision: { state: "PENDING", note: "" },
}

export function resetCiteReading(fields: CiteFields): CiteFields {
  return { ...fields, pin: emptyCiteFields.pin, support: emptyCiteFields.support, decision: emptyCiteFields.decision }
}

export function editCiteField<K extends keyof CiteFields>(fields: CiteFields, key: K, value: CiteFields[K]): CiteFields {
  const next = { ...fields, [key]: value }
  if (key === "quotedText" || key === "authority") return resetCiteReading(next)
  if (key === "decision") return next
  if (key === "claim") next.support = emptyCiteFields.support
  if (key === "claimedPin") next.pin = emptyCiteFields.pin
  next.decision = emptyCiteFields.decision
  return next
}

export type CiteEntry = CiteFields & {
  manuscript: FixedRange;
  assignedSource?: { documentId: string; parseRunId: string; identity: CiteIdentity } | null;
  extraction?: { id: string; parseRunId: string; authorityKey: string | null; authorityLabel: string | null;
    ranges?: { anchorId: string; page: number | null; start: number; end: number; text: string; locationLabel?: string }[] } | null;
  lookup: { state: "UNSEARCHED" } | { state: "NOT_FOUND" | "UNAVAILABLE"; notes: string } |
    { state: "FIXED"; range: FixedRange; identity: CiteIdentity };
}
export type CitationSummary = {
  id: string; revision: number; manuscript: Material; authority: string | null; needsRecheck: boolean;
  lookup: keyof typeof citeLookup | null; quote: keyof typeof citeQuote | null; pin: keyof typeof citePin | null; support: keyof typeof citeSupport | null;
  decision: keyof typeof citeDecision | null; source: Material | null; hasClaimedPin: boolean;
  statuteSourceKind?: "bundled" | "community" | "verified";
  statuteEffectiveFromBasis?: "stated" | "publication";
  /** Resolved law title and article label, for the case library's cited-statute filter. */
  statuteLaw?: string; statuteArticle?: string;
  /** The automatic check of this citation, and the library text it compared against. */
  checked?: CiteCheckRow; original?: string;
  sourceKind: CiteIdentity["kind"] | null; sourceUrl: string | null; lookupNote: string | null;
  extraction?: CiteEntry["extraction"]; assignedSource?: CiteEntry["assignedSource"];
  formFindings?: { code: string; label: string }[];
  advisories?: (ManuscriptAdvisory & { label: string })[];
  machineReading?: MachineReading | null;
  needsSource?: boolean;
  citationLocator: CitationLocator;
  readingUnit?: ReadingUnit | null;
}
function currentSupport(row: Pick<CitationSummary, "support" | "machineReading">) {
  return row.support === "UNREVIEWED" && row.machineReading ? row.machineReading.state : row.support
}
export function lacksSupportReading(row: Pick<CitationSummary, "needsSource" | "needsRecheck" | "support" | "machineReading">) {
  return row.needsSource !== false && (row.needsRecheck || currentSupport(row) === "UNREVIEWED")
}
export function needsCiteCheck(row: Pick<CitationSummary, "authority" | "needsRecheck" | "lookup" | "quote" | "hasClaimedPin" | "pin" | "support" | "machineReading" | "needsSource">) {
  if (row.needsSource === false) return false
  const support = currentSupport(row)
  return !row.authority || row.needsRecheck || (row.lookup === "FIXED" && row.quote === "UNREAD") ||
    row.lookup === "UNAVAILABLE" || row.lookup === "UNSEARCHED" || (row.hasClaimedPin && row.pin === "UNCHECKED") ||
    support === "INSUFFICIENT" || support === "UNREVIEWED"
}
export type CitationDetail = {
  legacyMarkHistory?: CiteCheckMarkRevision[];
  id: string; revision: number; current: boolean; needsRecheck: boolean; entry: CiteEntry; history: number[];
  author: string | null; savedAt: string; quote: keyof typeof citeQuote; canWrite: boolean; canConfirm: boolean;
  quoteContext: { brief: string; source: string } | null;
  quoteDifference: { brief: { start: number; end: number }; source: { start: number; end: number } } | null;
  formFindings?: CitationSummary["formFindings"];
  advisories?: CitationSummary["advisories"];
  machineReading?: MachineReading | null;
  needsSource?: boolean;
  citationLocator: CitationLocator;
  readingUnit?: ReadingUnit | null;
  manuscript: { document: Material; text: string; location: string; page: number | null };
  source: { document: Material; text: string; location: string; page: number | null; researchId: string; sourceId: string } | null;
}

export const citeIssues = {
  missing: { kind: "missing", rank: 0, label: "所查范围内未找到法源" },
  unsupported: { kind: "substance", rank: 1, label: "法源不支持文书主张" },
  misquote: { kind: "substance", rank: 2, label: "引文与法源有差异" },
  partial: { kind: "substance", rank: 3, label: "法源仅支持部分主张" },
  pin: { kind: "substance", rank: 4, label: "所见定位与文书标注有差异" },
} as const

export function primaryFinding(row: Pick<CitationSummary, "lookup" | "quote" | "pin" | "support" | "formFindings" | "machineReading">) {
  const support = currentSupport(row)
  if (row.lookup === "NOT_FOUND") return citeIssues.missing
  if (support === "UNSUPPORTED") return citeIssues.unsupported
  if (row.quote === "DIFFERENT") return citeIssues.misquote
  if (support === "PARTIAL") return citeIssues.partial
  if (row.pin === "DIFFERENT") return citeIssues.pin
  if (row.formFindings?.length) return { kind: "form" as const, rank: 5, label: row.formFindings[0].label }
}

export function readingLocation(fixed: string, unit?: ReadingUnit | null, language: string = currentLocale()) {
  const german = currentLocale() === "de", english = !german && language === "en"
  const label = german ? fixed.replace(/^第\s*(\d+)\s*页$/u, "S. $1").replace(/^第\s*(\d+)\s*段$/u, "Absatz $1").replace(/^字符\s*/u, "Zeichen ")
    : english ? fixed.replace(/^第\s*(\d+)\s*页$/u, "p. $1").replace(/^第\s*(\d+)\s*段$/u, "passage $1")
      .replace(/^抽取文本第\s*(\d+)\s*[—–-]\s*(\d+)\s*字符$/u, "characters $1–$2").replace(/^字符\s*/u, "Characters ") : fixed
  if (!unit) return label
  const page = unit.page ? (german ? "S. " : english ? "p. " : "第 ") + unit.page + (german || english ? "" : " 页") : label
  return [page, (unit.kind === "BODY" ? "¶ " : german ? "Fn. " : english ? "n. " : "脚注 ") + unit.number].filter(Boolean).join(german || english ? ", " : "，")
}

export function citeLocation(range: { page: number | null; locationLabel?: string; start: number; end: number }, unit?: ReadingUnit | null, language: string = currentLocale()) {
  const fixed = range.locationLabel || (range.page ? "第 " + range.page + " 页" : "第 " + (range.start + 1) + "–" + range.end + " 字")
  return readingLocation(fixed, unit, language)
}

/** Preserve the locally cited short form and pinpoint, including a reporter continued on the next page. */
export function citationAsWritten(row: Pick<CitationSummary, "extraction" | "authority">, marked?: string) {
  const ranges = row.extraction?.ranges ?? []
  return (ranges.map(range => range.text).join(" ") || marked || row.authority || "").replace(/\s+/gu, " ").replace(/\s+([,.);])/gu, "$1").trim()
}

export function findingAuthority(row: Pick<CitationSummary, "extraction" | "authority" | "sourceKind" | "lookup">, asWritten: string) {
  if (row.lookup === "NOT_FOUND") return asWritten
  const label = row.extraction?.authorityLabel || row.authority || ""
  return row.sourceKind === "CASE" || row.extraction?.authorityKey?.startsWith("case:") ? label.split(",")[0] : label
}

/** Unwrap a PDF quotation for copying. Review highlights continue to use the untouched text and its offsets. */
export function citationFixText(source: string, manuscript: string, pdf: boolean) {
  if (pdf) {
    const compoundWords = new Set((manuscript + "\n" + source).toLowerCase().match(/[\p{L}]+(?:-[\p{L}]+)+/gu) ?? [])
    source = source.replace(/([\p{L}]+)([-\u00ad])[ \t]*\r?\n[ \t]*([\p{Ll}]+)/gu, (_, left: string, hyphen: string, right: string) => {
      const compound = left + "-" + right
      return hyphen === "-" && compoundWords.has(compound.toLowerCase()) ? compound : left + right
    })
  }
  return source.replace(/\s+/gu, " ").trim()
}
