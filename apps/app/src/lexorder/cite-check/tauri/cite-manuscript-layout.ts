import type { TextContent, TextItem } from "pdfjs-dist/types/src/display/api"
import type { ManuscriptFragment } from "./cite-manuscript-index"

export type PdfReadingLine = {
  s: string; h: number; sup: [number, number][]; refs?: number
  ranges: { anchorId: string; start: number; end: number }[]
}
export type PdfReadingPage = { page: number; status: "read" | "unread"; lines: PdfReadingLine[] }
export type ReadingScope = {
  state: "READY" | "PARTIAL"; bodyParagraphs: number; footnotes: number; skippedBlocks: number
  byZone: Record<string, number>; unreadPages: number[]; unmappedLines: number
  unverifiedPages: number[]; uncertainNoteBands: number
}
export type ReadingUnit = { kind: "BODY" | "FOOTNOTE"; number: number; page: number | null }

type Item = { item: TextItem; artifact: boolean }
const sizeOf = (item: TextItem) => item.height || Math.abs(item.transform[3])
const level = (item: TextItem) => item.transform[0] > 0 && item.transform[1] === 0 && item.transform[3] > 0
const compact = (s: string) => s.replace(/\s/gu, "")
const pageNumbers = /^(?:\d{1,4}|passim)(?:\s*[,\-–]\s*\d{1,4})*,?$/iu

/** Match PDF text runs by baseline as well as hasEOL. Raised footnotes can share a body line. */
function lineGroups(items: TextContent["items"]) {
  const groups: Item[][] = []
  const stack: boolean[] = []
  let row: Item[] = [], prior: TextItem | undefined, right = -Infinity, ended = false
  for (const item of items) {
    if (!("str" in item)) {
      if (item.type === "endMarkedContent") stack.pop()
      else if (item.type.startsWith("beginMarkedContent")) stack.push(stack.at(-1) === true || ("tag" in item && item.tag === "Artifact"))
      continue
    }
    const ink = /\S/u.test(item.str)
    const nearby = prior && ink && level(prior) && level(item)
    const size = nearby ? Math.max(sizeOf(prior!), sizeOf(item)) : 0
    const dy = nearby ? Math.abs(item.transform[5] - prior!.transform[5]) : Infinity
    const dx = item.transform[4] - right
    const wrap = ended ? !(nearby && dy <= size * 0.5 && dx >= -size * 0.5 && dx <= size) : nearby && dy > size * 0.95
    if (row.length && wrap) { groups.push(row); row = []; right = -Infinity; prior = undefined }
    row.push({ item, artifact: stack.at(-1) === true })
    if (ink) {
      prior = item
      if (level(item)) right = Math.max(right, item.transform[4] + item.width)
    }
    ended = item.hasEOL
  }
  if (row.length) groups.push(row)
  return groups
}

function layoutLine(items: Item[]): PdfReadingLine {
  const weights = new Map<number, number>()
  for (const { item } of items) if (item.height > 0 && /\S/u.test(item.str)) {
    weights.set(item.height, (weights.get(item.height) ?? 0) + item.str.length)
  }
  let height = 0, weight = -1
  for (const [h, n] of weights) if (n > weight) { weight = n; height = h }
  const line: PdfReadingLine = { s: "", h: Math.round(height * 100) / 100, sup: [], ranges: [] }
  let last: TextItem | undefined, refStart: number | undefined
  for (const { item } of items) {
    const ink = /\S/u.test(item.str)
    if (ink) {
      refStart = undefined
      if (last && level(last) && level(item)) {
        const size = Math.max(sizeOf(last), sizeOf(item))
        const gap = (item.transform[4] - last.transform[4] - last.width) / size
        if (Math.abs(item.transform[5] - last.transform[5]) <= size * 0.15 && gap > 0.15 && !/\s$/u.test(line.s) && !/^\s/u.test(item.str)) line.s += " "
        if (gap >= 1.5 && pageNumbers.test(item.str.trim())) refStart = line.s.length
      }
      if (item.height > 0 && item.height < height * 0.85 && /^\s*\d{1,3}\s*$/u.test(item.str)) {
        const start = line.s.length + item.str.length - item.str.trimStart().length
        line.sup.push([start, start + item.str.trim().length])
      }
      last = item
    }
    line.s += item.str
  }
  if (refStart !== undefined) line.refs = refStart
  return line
}

export function readPdfPageLayout(page: number, items: TextContent["items"], fragments: readonly ManuscriptFragment[]): PdfReadingPage {
  let text = ""
  const pieces = fragments.map(fragment => {
    const start = text.length, offsets: number[] = []
    const value = compact(fragment.text)
    for (let i = 0; i < fragment.text.length; i++) if (!/\s/u.test(fragment.text[i])) offsets.push(i)
    text += value
    return { anchorId: fragment.anchorId, start, end: text.length, offsets }
  }).filter(piece => piece.start < piece.end)
  const lines: PdfReadingLine[] = []
  let cursor = 0, pieceAt = 0
  for (const group of lineGroups(items)) {
    const line = layoutLine(group)
    const value = compact(line.s)
    if (value) {
      let start = cursor
      if (!text.startsWith(value, cursor)) {
        start = text.indexOf(value, cursor)
        if (start >= 0 && text.indexOf(value, start + 1) >= 0) start = -1
      }
      if (start < 0) {
        // Download copies can carry two visibly stamped Artifact runs outside the original.
        // Keep real artifact-tagged page furniture when it matches the fixed source.
        if (group.every(({ item, artifact }) => !/\S/u.test(item.str) || artifact)) continue
      } else {
        const end = start + value.length
        while (pieceAt < pieces.length && pieces[pieceAt].end <= start) pieceAt++
        for (let i = pieceAt; i < pieces.length && pieces[i].start < end; i++) {
          const piece = pieces[i]
          line.ranges.push({ anchorId: piece.anchorId, start: piece.offsets[Math.max(start, piece.start) - piece.start],
            end: piece.offsets[Math.min(end, piece.end) - piece.start - 1] + 1 })
        }
        cursor = end
      }
    }
    lines.push(line)
  }
  return lines.some(line => line.s.trim())
    ? { page, status: "read", lines }
    : { page, status: "unread", lines: [] }
}
