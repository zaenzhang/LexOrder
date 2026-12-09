import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist"
import type { TextContent } from "pdfjs-dist/types/src/display/api"
import type { CaseNameCandidate, ManuscriptAdvisory, ManuscriptFragment, ManuscriptRange } from "./cite-manuscript-index"

const letters = (s: string) => s.replace(/[^\p{L}]/gu, "")
type Face = { name: string; italic: boolean }
type Glyphs = { text: string; faces: (Face | null)[] }

async function pageGlyphs(page: PDFPageProxy, items: TextContent["items"]): Promise<Glyphs> {
  // Resolving the page operators populates commonObjs with the embedded PDF fonts.
  await page.getOperatorList()
  const fonts = new Map<string, Face | null>()
  const glyphs: Glyphs = { text: "", faces: [] }
  for (const item of items) {
    if (!("str" in item)) continue
    const chars = letters(item.str)
    if (!chars) continue
    if (!fonts.has(item.fontName)) {
      const font = page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName) : null
      const name = typeof font?.name === "string" ? font.name.replace(/^[A-Z]{6}\+/u, "") : ""
      const italic = font?.italic === true || /italic|oblique|kursiv/iu.test(name) || /Ital(?![a-z])|[-,][A-Za-z]*It(?![a-z])|^(?:cmti|cmbxti|cmsl)\d/u.test(name)
      fonts.set(item.fontName, name && !font.isType3Font && !/GlyphLess/iu.test(name) ? { name, italic } : null)
    }
    const face = fonts.get(item.fontName) ?? null
    const t = item.transform
    const slant = t[1] === 0 && t[3] > 0 && t[2] / t[3] > 0.1 && t[2] / t[3] < 0.7
    const seen = face && slant ? { ...face, italic: true } : face
    glyphs.text += chars
    for (let i = 0; i < chars.length; i++) glyphs.faces.push(seen)
  }
  return glyphs
}

function readFaces(glyphs: Glyphs, source: ManuscriptFragment | undefined, range: ManuscriptRange): Face[] | null {
  if (!source || source.text.slice(range.start, range.end) !== range.text) return null
  const name = letters(range.text)
  if (!name) return null
  const before = letters(source.text.slice(Math.max(0, range.start - 100), range.start))
  const after = letters(source.text.slice(range.end, range.end + 100))
  for (const size of [20, 10, 0]) {
    const head = size ? before.slice(-size) : ""
    const sample = head + name + after.slice(0, size)
    const offset = glyphs.text.indexOf(sample)
    if (offset < 0 || glyphs.text.indexOf(sample, offset + 1) >= 0) continue
    const faces = glyphs.faces.slice(offset + head.length, offset + head.length + name.length)
    return faces.every((face): face is Face => face !== null) ? faces : null
  }
  return null
}

/** Read fonts only on pages with a named body citation. Ink and unknown fonts are never interpreted as roman. */
export async function inspectCaseNameFonts(pdf: PDFDocumentProxy, candidates: CaseNameCandidate[],
  fragments: readonly ManuscriptFragment[], signal: AbortSignal, onLayout?: (page: number, items: TextContent["items"]) => void) {
  const byAnchor = new Map(fragments.map(f => [f.anchorId, f]))
  const byPage = new Map<number, { candidate: CaseNameCandidate; range: ManuscriptRange }[]>()
  for (const candidate of candidates) for (const range of candidate.ranges) {
    if (range.page === null) continue
    const items = byPage.get(range.page) ?? []
    items.push({ candidate, range })
    byPage.set(range.page, items)
  }
  const evidence = new Map<string, { parts: number; faces: Set<string>; italic: boolean }>()
  const failedPages: number[] = []
  const pages = onLayout ? Array.from({ length: pdf.numPages }, (_, i) => i + 1) : byPage.keys()
  for (const number of pages) {
    signal.throwIfAborted()
    let page: PDFPageProxy | undefined
    try {
      page = await pdf.getPage(number)
      const content = await page.getTextContent({ includeMarkedContent: Boolean(onLayout) })
      onLayout?.(number, content.items)
      const targets = byPage.get(number)
      if (!targets) continue
      const glyphs = await pageGlyphs(page, content.items)
      for (const { candidate, range } of targets) {
        const read = readFaces(glyphs, byAnchor.get(range.anchorId), range)
        if (!read) continue
        const seen = evidence.get(candidate.citationId) ?? { parts: 0, faces: new Set<string>(), italic: false }
        seen.parts++
        for (const font of read) { seen.italic ||= font.italic; seen.faces.add(font.name) }
        evidence.set(candidate.citationId, seen)
      }
    } catch {
      signal.throwIfAborted()
      failedPages.push(number)
    } finally { page?.cleanup?.() }
  }
  const known = candidates.flatMap(candidate => {
    const seen = evidence.get(candidate.citationId)
    return seen && seen.parts === candidate.ranges.length ? [{ candidate, seen }] : []
  })
  const italicNames = known.filter(({ seen }) => seen.italic).length
  const romanNames = known.length - italicNames
  const advisories = new Map<string, ManuscriptAdvisory>()
  if (romanNames && italicNames >= 3 && italicNames >= romanNames * 3) {
    for (const { candidate, seen } of known) if (!seen.italic) advisories.set(candidate.citationId, {
      code: "typeface-case-roman", ranges: candidate.ranges,
      fontEvidence: { italicNames, romanNames, fontNames: [...seen.faces] },
    })
  }
  return { advisories, unreadNames: candidates.length - known.length, failedPages }
}
