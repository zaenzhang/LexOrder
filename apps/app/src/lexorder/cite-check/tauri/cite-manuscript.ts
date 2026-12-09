import { ct } from "./copy";
import type { indexManuscriptCitations, ManuscriptFragment } from "./cite-manuscript-index"
import { readPdfPageLayout, type PdfReadingPage, type ReadingScope } from "./cite-manuscript-layout"
import { errorMessage, type CaseRequests, type Anchor, type Material } from "./personal"

type Index = ReturnType<typeof indexManuscriptCitations>
type Registration = { items: { index: number; id: string; revision: number }[]; created: number; existing: number; failed: { index: number; message: string }[] }
export type ManuscriptResult = {
  document: Material; runId?: string; index: Index; registered: Map<number, string>
  pagesRead: number; pagesTotal: number | null; unitLabel: "页" | "个片段"; problems: string[]
  readingScope: ReadingScope | null
}

async function inspectPdfEvidence(api: CaseRequests, matterId: string, document: Material, runId: string, canWrite: boolean,
  index: Index, fragments: ManuscriptFragment[], completeText: boolean, problems: string[],
  signal: AbortSignal, progress: (message: string) => void) {
  const { readCase, writeCase, personal } = api
  let scope: ReadingScope | null = null
  let scanLayout = canWrite, fontComplete = false
  try {
    const saved = await readCase<{ readingScope: ReadingScope | null }>(matterId, "cite-check", {
      view: "reading-scope", manuscript: document.id, parseRunId: runId,
    })
    scope = saved.readingScope
    scanLayout &&= scope?.state !== "READY"
  } catch (reason) {
    signal.throwIfAborted()
    problems.push("既有文书版面未能读取 · " + errorMessage(reason))
    scanLayout = false
  }
  const names = completeText ? index.caseNames : []
  if (!names.length && !scanLayout) return { scope, fontComplete }
  if (fragments.reduce((n, f) => n + f.text.length, 0) > 2_000_000) {
    problems.push(ct("固定原文超过 200 万字符，整份版面及案名字体未核。"))
    return { scope, fontComplete }
  }
  progress(scanLayout ? ct("正在核对 PDF 原件版面…") : ct("正在核对 PDF 原件中的案名字体…"))
  const [{ inspectCaseNameFonts }, { openMaterialPdf }, bytes] = await Promise.all([
    import("./cite-manuscript-fonts"), import("./open-material-pdf"), personal.original(document.id),
  ])
  signal.throwIfAborted()
  const task = openMaterialPdf(bytes, !!names.length)
  try {
    const pdf = await task.promise
    if (pdf.numPages > 1500) {
      problems.push(ct("PDF 超过 1500 页，整份版面及案名字体未核。"))
      return { scope, fontComplete }
    }
    const pages: PdfReadingPage[] = scanLayout ? Array.from({ length: pdf.numPages }, (_, i) => ({page: i + 1, status: "unread", lines: []})) : []
    const byPage = new Map<number, ManuscriptFragment[]>()
    if (scanLayout) for (const f of fragments) if (f.page !== null) {
      const anchors = byPage.get(f.page) ?? []
      anchors.push(f)
      byPage.set(f.page, anchors)
    }
    let characters = 0
    const fonts = await inspectCaseNameFonts(pdf, names, fragments, signal, scanLayout ? (number, items) => {
      if (characters > 2_000_000) return
      const page = readPdfPageLayout(number, items, byPage.get(number) ?? [])
      characters += page.lines.reduce((n, line) => n + line.s.length, 0)
      if (characters <= 2_000_000) pages[number - 1] = page
      if (number % 10 === 0) progress("正在核对 PDF 原件版面 · " + number + " / " + pdf.numPages + " 页")
    } : undefined)
    signal.throwIfAborted()
    for (const citation of index.citations) {
      const hint = fonts.advisories.get(citation.id)
      if (hint) (citation.advisories ??= []).push(hint)
    }
    fontComplete = completeText && !fonts.unreadNames
    if (fonts.unreadNames) problems.push(fonts.unreadNames + " 处案名的字型或文字位置无法核实。")
    if (scanLayout) {
      if (characters > 2_000_000) problems.push(ct("PDF 版面文字超过 200 万字符，本次未登记版面范围。"))
      else {
        const receipt = await writeCase<{ readingScope: ReadingScope }>(matterId, "save-cite-reading-layout", {
          documentId: document.id, parseRunId: runId, pages,
        })
        scope = receipt.readingScope
      }
    }
    return { scope, fontComplete }
  } finally { await task.destroy() }
}

export async function inspectCiteManuscript(api: CaseRequests, matterId: string, document: Material, canWrite: boolean,
  signal: AbortSignal, progress: (message: string) => void): Promise<ManuscriptResult> {
  const { inspectMaterial, readAnchor, writeCase } = api
  let page = await inspectMaterial(matterId, document.id)
  signal.throwIfAborted()
  const coverage = page.status.coverage
  const problems: string[] = []
  const fragments: ManuscriptFragment[] = []
  const generation = page.status.generation
  let runId: string | undefined
  const unitLabel = document.mimeType === "application/pdf" ? "页" : "个片段"
  const readUnits = new Set<string | number>()
  if (coverage) {
    for (const [label, rows] of [[ct("待读"), coverage.pending], [ct("解析失败"), coverage.failed], [ct("不支持"), coverage.unsupported], [ct("内容截断"), coverage.truncated]] as const) {
      if (rows.length) problems.push(label + " · " + rows.join("、"))
    }
  }
  for (;;) {
    const work: { anchor: Anchor; number: number | null }[] = []
    for (const anchor of page.items) {
      if (runId && runId !== anchor.runId) throw Error(ct("解析版本已变化，请重新提取该文书。"))
      runId = anchor.runId
      if (anchor.location.kind === "PAGE" && "page" in anchor.location) work.push({ anchor, number: anchor.location.page })
      else if (anchor.location.kind === "TEXT" || anchor.location.kind === "PARAGRAPH") work.push({ anchor, number: null })
      else problems.push(anchor.locationLabel + " · 此片段尚无可用于核引的文字位置。")
    }
    for (let offset = 0; offset < work.length; offset += 4) {
      signal.throwIfAborted()
      const batch = work.slice(offset, offset + 4)
      const texts = await Promise.allSettled(batch.map(({ anchor }) => readAnchor(matterId, anchor)))
      signal.throwIfAborted()
      texts.forEach((result, index) => {
        const { anchor, number } = batch[index]
        if (result.status === "rejected") problems.push(anchor.locationLabel + " · " + errorMessage(result.reason))
        else if (result.value.text.trim()) readUnits.add(number ?? anchor.anchorId)
        const loc = anchor.location
        const textOffsets = loc.kind === "TEXT" && "start" in loc && typeof loc.start === "number" && "end" in loc && typeof loc.end === "number"
          ? { textStart: loc.start, textEnd: loc.end } : {}
        fragments.push({ anchorId: anchor.anchorId, page: number, locationLabel: anchor.locationLabel,
          text: result.status === "fulfilled" ? result.value.text : "", ...textOffsets })
      })
      progress("正在读取固定文书原文 · " + readUnits.size + " " + ct(unitLabel))
    }
    if (page.nextOffset === null) break
    signal.throwIfAborted()
    page = await inspectMaterial(matterId, document.id, page.nextOffset)
    signal.throwIfAborted()
    if (page.status.generation !== generation) throw Error(ct("解析版本已变化，请重新提取该文书。"))
  }
  if (!readUnits.size) problems.push("尚无可读取的固定原文。" + page.status.label + "。" + page.status.detail)
  const { indexManuscriptCitations } = await import("./cite-manuscript-index")
  signal.throwIfAborted()
  const index = indexManuscriptCitations(fragments)
  // Preserve the original index. The host also supplies its already-extracted
  // jurisdiction profiles, including mainland citations absent from eyecite.
  const hostCitations = await api.hostCitations(document.id)
  for (const citation of hostCitations) if (!index.citations.some(existing => existing.ranges.some(left => citation.ranges.some(right => left.anchorId === right.anchorId && left.start <= right.start && left.end >= right.end)))) index.citations.push(citation)
  const completeText = !problems.length && !index.diagnostics.some(item => item.code === "page-gap" || item.code === "empty-fragment")
  if (index.mode === "unknown" && index.citations.length) {
    problems.push(ct("文书首页未能确认法院文书类型，程度措辞和法院文书案名字体未核。"))
  }
  let readingScope: ReadingScope | null = null, fontCoverageComplete = false
  if (document.mimeType === "application/pdf" && runId) {
    try {
      const evidence = await inspectPdfEvidence(api, matterId, document, runId, canWrite, index, fragments, completeText, problems, signal, progress)
      readingScope = evidence.scope
      fontCoverageComplete = evidence.fontComplete
    } catch (reason) {
      signal.throwIfAborted()
      problems.push("PDF 版面或字型核查未完成 · " + errorMessage(reason))
    }
  }
  if (index.caseNames.length && !fontCoverageComplete) {
    if (document.mimeType !== "application/pdf") problems.push(ct("固定文字未提供可复核的字型，案名字体未核。"))
    else if (!completeText) problems.push(ct("文书文字覆盖不完整，未作全文案名字体一致性判断。"))
    for (const citation of index.citations) {
      if (!citation.advisories?.length) delete citation.advisories
    }
  }
  const registered = new Map<number, string>()
  if (canWrite && runId) {
    for (let offset = 0; offset < index.citations.length; offset += 64) {
      signal.throwIfAborted()
      const batch = index.citations.slice(offset, offset + 64)
      progress("正在登记引用 · " + (offset + 1) + "–" + (offset + batch.length) + " / " + index.citations.length)
      try {
        const receipt = await writeCase<Registration>(matterId, "register-cite-manuscript", {
          documentId: document.id, parseRunId: runId, citations: batch,
        })
        for (const item of receipt.items) registered.set(offset + item.index, item.id)
        for (const failure of receipt.failed) problems.push("引用 " + (offset + failure.index + 1) + " · " + failure.message)
        if (receipt.items.length + receipt.failed.length !== batch.length) problems.push(ct("登记回执未覆盖本批全部引用，请重读。"))
      } catch (reason) {
        problems.push("引用 " + (offset + 1) + "–" + (offset + batch.length) + " 登记失败 · " + errorMessage(reason))
        if (offset + batch.length < index.citations.length) problems.push(ct("后续引用尚未登记，重新提取可继续。"))
        break
      }
    }
  }
  return { document, runId, index, registered, pagesRead: readUnits.size, pagesTotal: coverage?.totalUnits ?? null, unitLabel, problems, readingScope }
}
