import { extractCitations, type Citation } from "eyecite-ts"

export type ManuscriptFragment = { anchorId: string; page: number | null; text: string; locationLabel?: string; textStart?: number; textEnd?: number }
export type ManuscriptRange = ManuscriptFragment & { start: number; end: number }
export type ManuscriptAdvisory = {
  code: "overstatement-words" | "typeface-case-roman"
  ranges: ManuscriptRange[]
  fontEvidence?: { italicNames: number; romanNames: number; fontNames: string[] }
}
export type CaseNameCandidate = { citationId: string; ranges: ManuscriptRange[] }
type Kind = "case" | "statute" | "rule" | "record" | "short"
export type ManuscriptCitation = ManuscriptRange & {
  id: string
  displayText: string
  ranges: ManuscriptRange[]
  kind: Kind
  authorityKey: string | null
  authorityLabel: string | null
  pin: string | null
  context: { text: string; ranges: ManuscriptRange[] }
  quote: string | null
  advisories?: ManuscriptAdvisory[]
}
export type IndexDiagnostic = { code: string; page: number | null; detail: string }

type Piece = { fragment: ManuscriptFragment; offset: number; start: number; end: number }
type Passage = { text: string; pieces: Piece[]; resetHistory: boolean }
type Match = {
  start: number; end: number; kind: Kind; authorityKey: string | null; authorityLabel: string | null; pin: string | null
  reporter?: string; party?: string; shorthand?: "id" | "case" | "supra"; names?: string[]; unsupported?: boolean
  caseName?: { originalStart: number; originalEnd: number }
}

const readable = (text: string) => text.trim().replace(/\s+/gu, " ").replace(/\s+([,.;])/gu, "$1")
const key = (text: string) => readable(text).toLowerCase().replace(/[.\s]+/gu, "")
const bodyHeading = /^(?:jurisdictional statement|statement of (?:jurisdiction|the (?:issues|case|facts))|introduction|preliminary statement|summary of (?:the )?argument|standard of review|argument|opinion|background|discussion|conclusion)\s*$/iu
const tableHeading = /^table of (?:contents|authorities)\s*$/iu
const leader = /\.{3,}|(?:\.\s+){3}/u

// Preserve the original anchors and their string offsets. Only page-number lines and
// front-matter tables are removed from the working text passed to the citation parser.
function passages(fragments: readonly ManuscriptFragment[], diagnostics: IndexDiagnostic[]): Passage[] {
  const result: Passage[] = []
  const ordered = fragments.every(f => f.page !== null) ? [...fragments].sort((a, b) => a.page! - b.page!) : fragments
  const seen = new Set<string>()
  let previousPage: number | null = null
  let previousTextEnd: number | undefined
  let inTable = false
  let resetHistory = true
  let active: Passage | undefined
  for (const f of ordered) {
    if (!f.anchorId || (f.page !== null && (!Number.isSafeInteger(f.page) || f.page < 1)) || seen.has(f.anchorId)) {
      throw new Error("固定片段的页码或唯一标识无效。")
    }
    seen.add(f.anchorId)
    if (previousPage && f.page !== null && f.page > previousPage + 1) {
      diagnostics.push({ code: "page-gap", page: previousPage + 1, detail: "缺少连续可读页，已分开识别相邻引用。" })
      active = undefined
      resetHistory = true
    }
    if (f.textStart !== undefined && previousTextEnd !== undefined && f.textStart !== previousTextEnd) {
      diagnostics.push({ code: "text-gap", page: null, detail: "固定文本区间不连续，已分开识别相邻引用。" })
      active = undefined
      resetHistory = true
    }
    previousPage = f.page
    previousTextEnd = f.textEnd
    if (!f.text.trim()) {
      diagnostics.push({ code: "empty-fragment", page: f.page, detail: "该固定片段没有可识别文字。" })
      active = undefined
      resetHistory = true
      continue
    }
    const lines = [...f.text.matchAll(/[^\r\n]+/gu)].filter(line => line[0].trim())
    // A continuation TOA page may have no heading. A page headed by real prose
    // ends the table even in briefs without conventional section titles.
    if (inTable && lines.length && !lines.some(line => leader.test(line[0])) &&
        !lines.some(line => tableHeading.test(line[0].trim()))) inTable = false
    let first = -1
    let end = 0
    function flush() {
      if (first < 0) return
      if (!active) { active = { text: "", pieces: [], resetHistory }; result.push(active); resetHistory = false }
      const last = active.pieces.at(-1)
      const contiguous = last?.fragment.textStart !== undefined && f.textStart !== undefined &&
        last.fragment.textStart + last.end === f.textStart + first
      if (active.text && !contiguous) active.text += " "
      const offset = active.text.length
      active.text += f.text.slice(first, end).replace(/\s/gu, " ")
      active.pieces.push({ fragment: f, offset, start: first, end })
      first = -1
    }
    for (const [i, line] of lines.entries()) {
      const words = line[0].trim()
      if (f.page !== null && (i === 0 || i === lines.length - 1) && words === String(f.page)) {
        flush()
        continue
      }
      if (tableHeading.test(words)) {
        flush(); inTable = true; active = undefined; resetHistory = true
      } else if (bodyHeading.test(words)) {
        flush(); inTable = false; active = undefined
      } else if (!inTable && !leader.test(words)) {
        if (first < 0) first = line.index
        end = line.index + line[0].length
      } else flush()
    }
    flush()
  }
  return result
}

function originalRanges(passage: Passage, start: number, end: number): ManuscriptRange[] {
  const output: ManuscriptRange[] = []
  let lo = 0, hi = passage.pieces.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    const piece = passage.pieces[mid]
    if (piece.offset + piece.end - piece.start <= start) lo = mid + 1
    else hi = mid
  }
  for (let i = lo; i < passage.pieces.length; i++) {
    const { fragment, offset, start: first, end: last } = passage.pieces[i]
    if (offset >= end) break
    const a = Math.max(first, first + start - offset)
    const b = Math.min(last, first + end - offset)
    if (a < b) output.push({ anchorId: fragment.anchorId, page: fragment.page, locationLabel: fragment.locationLabel, start: a, end: b, text: fragment.text.slice(a, b) })
  }
  return output
}

// The reporter parser supplies case, law, rule and short-form spans. Pleading/docket
// references are local to this document rather than reporter or statute identities.
const paragraphPins = String.raw`\d+[a-z]?(?:\s*[-–—]\s*\d+[a-z]?)?(?:\s*,\s*\d+[a-z]?(?:\s*[-–—]\s*\d+[a-z]?)?)*`
const recordPattern = new RegExp(String.raw`\b((?:(?:First|Second|Third)\s+)?(?:Am\.\s+)?(?:Compl\.|Answer|Pet\.|Countercl\.|Aff\.|Decl\.))\s*(¶{1,2})\s*(${paragraphPins})`, "giu")
const docketPattern = /\b(ECF|Dkt\.)\s+(?:No\.\s*)?(\d+(?:-\d+)?)(?:\s+at\s+(\d+(?:[-–—]\d+)?))?/giu

function filingMatches(text: string): Match[] {
  const rows: Match[] = []
  for (const match of text.matchAll(recordPattern)) {
    const label = readable(match[1])
    rows.push({ start: match.index, end: match.index + match[0].length, kind: "record",
      authorityKey: "record:" + key(label), authorityLabel: label, pin: readable(match[2] + " " + match[3]) })
  }
  for (const match of text.matchAll(docketPattern)) {
    const label = readable(match[1] + " " + match[2])
    rows.push({ start: match.index, end: match.index + match[0].length, kind: "record",
      authorityKey: "docket:" + match[2], authorityLabel: label, pin: match[3] ?? null })
  }
  return rows
}

function libraryMatch(text: string, cite: Citation): Match | null {
  const span = ("fullSpan" in cite && cite.fullSpan) || cite.span
  const start = span.originalStart
  const end = span.originalEnd
  const label = readable(text.slice(start, end))
  const rawPin = "pinciteInfo" in cite ? cite.pinciteInfo?.raw : undefined
  const pinSpan = "spans" in cite && cite.spans && "pincite" in cite.spans ? cite.spans.pincite : null
  const pin = pinSpan ? readable(text.slice(pinSpan.originalStart, pinSpan.originalEnd)) :
    rawPin ?? ("pincite" in cite && cite.pincite != null ? String(cite.pincite) : null)
  const common = { start, end, pin }
  if (cite.type === "case") {
    const reporter = key(cite.volume + " " + cite.reporter)
    const year = cite.spans?.metadataParenthetical
    const authorityLabel = [cite.caseName ? cite.caseName + "," : null, cite.volume, cite.reporter, cite.page,
      year ? text.slice(year.originalStart, year.originalEnd) : null].filter(v => v != null).join(" ")
    return { ...common, kind: "case", reporter, authorityKey: "case:" + reporter + ":" + cite.page, caseName: cite.spans?.caseName,
      authorityLabel: readable(authorityLabel), names: [cite.plaintiff, cite.defendant].filter((s): s is string => Boolean(s)) }
  }
  if (cite.type === "statute" || cite.type === "federalRule") {
    const kind = cite.type === "statute" ? "statute" : "rule"
    return { ...common, kind, authorityKey: kind + ":" + key(label), authorityLabel: label }
  }
  if (cite.type === "shortFormCase" || cite.type === "supra") {
    const name = text.slice(Math.max(0, start - 100), start).match(/(\b\p{Lu}[\p{L}’'-]+)\s*,\s*$/u)
    const party = cite.partyName || name?.[1]
    const nameStart = name ? start - name[0].length : start
    const caseName = party && text.startsWith(party, nameStart)
      ? { originalStart: nameStart, originalEnd: nameStart + party.length } : undefined
    return { ...common, start: name ? start - name[0].length : start, kind: "short",
      shorthand: cite.type === "supra" ? "supra" : "case", authorityKey: null, authorityLabel: null,
      reporter: cite.type === "shortFormCase" ? key(cite.volume + " " + cite.reporter) : undefined,
      party, caseName }
  }
  if (cite.type === "id") return { ...common, kind: "short", shorthand: "id", authorityKey: null, authorityLabel: null }
  return null
}

function resolveForms(rows: Match[], cases: Map<string, Match>, previous: Match | undefined) {
  for (const row of rows) {
    if (row.unsupported) { previous = undefined; continue }
    if (row.shorthand) {
      let prior: Match | undefined
      if (row.shorthand === "id") prior = previous
      else {
        const possible = [...cases.values()].filter(c => (!row.reporter || c.reporter === row.reporter) &&
          (!row.party || c.names?.some(n => key(n) === key(row.party!) ||
            n.split(/\s+/u).some(word => key(word) === key(row.party!)))))
        if (possible.length === 1) prior = possible[0]
      }
      if (prior?.authorityKey) {
        row.authorityKey = prior.authorityKey; row.authorityLabel = prior.authorityLabel; row.kind = prior.kind
        if (row.shorthand === "id" && !row.pin) row.pin = prior.pin
      }
    } else if (row.kind === "case" && row.authorityKey) cases.set(row.authorityKey, row)
    previous = row
  }
  return previous
}

export function manuscriptMode(fragments: readonly ManuscriptFragment[]): "court" | "law-review" | "unknown" {
  // Use cover evidence. A court name quoted in the argument cannot establish genre.
  const cover = fragments.filter(f => f.page === null || f.page === 1).slice(0, 12).map(f => f.text).join("\n").slice(0, 5000)
  if (/^(?:[^\n]{0,70}\s)?(?:law review|law journal)\s*(?:\r?$|[|:–—-]\s*vol)/imu.test(cover)) return "law-review"
  const court = /\bin the\s+(?:(?:[\w.'’-]+)\s+){0,8}court\b/iu.test(cover)
  const title = /^\s*(?:(?:(?:appellant|appellee|respondent|petitioner|plaintiff|defendant)s?[’']?s?\s+)?(?:(?:opening|answering|reply|supplemental|amicus(?:\s+curiae)?)\s+)?brief(?:\s+(?:of|for|in|on)\b[^\r\n]{0,130})?|(?:petition|motion)\s+(?:for|to)\b[^\r\n]{1,130})[ \t]*$/imu.test(cover)
  return court && title ? "court" : "unknown"
}

const degreeWords = /\b(?:(?:long|consistently|repeatedly|uniformly|routinely|invariably|universally|unanimously|squarely|expressly|explicitly|unequivocally)\s+(?:been\s+)?(?:held|holds?|ruled|rejected|recogni[sz]ed|foreclosed|forecloses|decided|addressed)|long\s+(?:been\s+)?(?:established|settled)|well[-\s](?:settled|established)|firmly\s+established|black[-\s]letter\s+law|beyond\s+(?:dispute|question)|every\s+(?:court|circuit)|all\s+(?:courts|circuits)|no\s+court\s+has|a\s+unanimous\s+(?:court|panel))\b/giu
function degreeMatch(sentence: string) {
  const bare = sentence.replace(/“[^”]*(?:”|$)|"[^"]*(?:"|$)/gu, q => " ".repeat(q.length))
  for (const match of bare.matchAll(degreeWords)) {
    const before = bare.slice(Math.max(0, match.index - 40), match.index)
    if (/(?:\b(?:not(?!\s+(?:only|just|merely)\b)|no|none|neither|nor|never|yet to|cannot)|n[’']t)\s+(?:\S+\s+){0,2}$/iu.test(before)) continue
    if (/\b(?:held|holds?)$/iu.test(match[0]) && /^\s+(?:the|a|an|his|her|their|its|our|my|office|title|position|onto|on\s+to|up|back|over|out)\b/iu.test(bare.slice(match.index + match[0].length))) continue
    return match
  }
}

export function indexManuscriptCitations(fragments: readonly ManuscriptFragment[]): {
  citations: ManuscriptCitation[]; diagnostics: IndexDiagnostic[]; caseNames: CaseNameCandidate[]; mode: ReturnType<typeof manuscriptMode>
} {
  const citations: ManuscriptCitation[] = []
  const diagnostics: IndexDiagnostic[] = []
  const mode = manuscriptMode(fragments)
  const caseNames: CaseNameCandidate[] = []
  const segmenter = new Intl.Segmenter("en", { granularity: "sentence" })
  const cases = new Map<string, Match>()
  let previous: Match | undefined
  for (const passage of passages(fragments, diagnostics)) {
    if (passage.resetHistory) { cases.clear(); previous = undefined }
    const matches = filingMatches(passage.text)
    for (const citation of extractCitations(passage.text)) {
      const row = libraryMatch(passage.text, citation)
      if (row) matches.push(row)
      else {
        const [at] = originalRanges(passage, citation.span.originalStart, citation.span.originalEnd)
        diagnostics.push({ code: "unsupported-form", page: at?.page ?? null, detail: "尚未纳入此索引的引证类型：" + citation.type })
        matches.push({ start: citation.span.originalStart, end: citation.span.originalEnd, kind: "short",
          authorityKey: null, authorityLabel: null, pin: null, unsupported: true })
      }
    }
    matches.sort((a, b) => a.start - b.start || b.end - a.end)
    const rows: Match[] = []
    for (const row of matches) if (row.start >= (rows.at(-1)?.end ?? 0)) rows.push(row)
    previous = resolveForms(rows, cases, previous)

    // Mask citation punctuation without moving any offset. This lets sentence
    // segmentation distinguish the preceding prose from citation-only sentences.
    let masked = "", cursor = 0
    for (const row of rows) {
      const bareId = row.shorthand === "id" && /^\s*(?:id|ibid)\.\s*$/iu.test(passage.text.slice(row.start, row.end))
      masked += passage.text.slice(cursor, row.start) + "_".repeat(row.end - row.start - Number(bareId)) + (bareId ? "." : "")
      cursor = row.end
    }
    masked += passage.text.slice(cursor)
    masked = masked.replace(/\b(Mr|Mrs|Ms|Dr|Prof|Hon|St)\.(?=\s+\p{Lu})/gu, "$1_")
    const segments = [...segmenter.segment(masked)]
    const degreeExamined = new Set<number>()
    let sentence = 0
    for (const row of rows) {
      if (row.unsupported) continue
      const ranges = originalRanges(passage, row.start, row.end)
      if (!ranges.length) continue
      while (sentence + 1 < segments.length && segments[sentence + 1].index <= row.start) sentence++
      let contextIndex = sentence
      while (contextIndex > 0 && !/\p{L}{2}/u.test(segments[contextIndex].segment)) contextIndex--
      const s = segments[contextIndex]
      const a = s.index + (s.segment.length - s.segment.trimStart().length)
      const b = s.index + s.segment.trimEnd().length
      const hasProse = /\p{L}{2}/u.test(s.segment)
      const contextRanges = hasProse ? originalRanges(passage, a, b) : []
      const contextText = hasProse ? readable(passage.text.slice(a, b)) : ""
      const quotes = [...contextText.matchAll(/“([^”]+)”|"([^"]+)"/gu)]
      const [first] = ranges
      if (!row.authorityKey) diagnostics.push({ code: "unresolved-short-form", page: first.page,
        detail: "该短引尚不能唯一对应到前文法源：" + readable(passage.text.slice(row.start, row.end)) })
      const id = first.anchorId + ":" + first.start + "-" + first.end
      const advisories: ManuscriptAdvisory[] = []
      if (mode === "court" && hasProse && row.kind !== "record" && !(row.kind === "rule" && row.start >= a && row.end <= b) &&
          !(row.shorthand === "supra" && !row.party) && !degreeExamined.has(a)) {
        degreeExamined.add(a)
        const degree = degreeMatch(passage.text.slice(a, b))
        if (degree) advisories.push({ code: "overstatement-words", ranges: originalRanges(passage, a + degree.index, a + degree.index + degree[0].length) })
      }
      if (mode === "court" && row.kind === "case" && row.caseName) {
        caseNames.push({ citationId: id, ranges: originalRanges(passage, row.caseName.originalStart, row.caseName.originalEnd) })
      }
      citations.push({ ...first, ranges, id, ...(mode === "court" && { advisories }),
        displayText: readable(passage.text.slice(row.start, row.end)), kind: row.kind,
        authorityKey: row.authorityKey, authorityLabel: row.authorityLabel, pin: row.pin,
        context: { text: contextText, ranges: contextRanges }, quote: quotes.length === 1 ? (quotes[0][1] || quotes[0][2]) : null })
    }
  }
  return { citations, diagnostics, caseNames, mode }
}
