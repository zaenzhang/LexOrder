import { ct } from "./copy";
// Directly ported from archive/codex/tauri-archive-20261126 desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/casework/cite-check-comparison.tsx; host imports adapted.
import { useCaseRequests } from "./case-scope"
import { lazy, Suspense, useEffect, useMemo, useState } from "react"
import { CopyIcon } from "lucide-react"
import { GalleryButton } from "@/lexorder/tauri-workbench/gallery-button"
import { CiteExternalLink } from "./cite-check-sources"
import { citationFixText, isCasePage, locatorField, readingLocation, type CitationDetail } from "./cite-check-types"
import { errorMessage } from "./personal"

const ComparisonPdf = lazy(() => import("./comparison-pdf"))
const quoteRuleGuides = [
  ["Temple Law Review", "https://www.templelawreview.org/tlr-red-rules/d-3-uses-of-ellipses/"],
  ["Yale Law Journal", "https://yalelawjournal.org/files/Volume133StyleGuiderevisedApril5_oujah635.pdf"],
  ["Georgetown Law Library", "https://guides.ll.georgetown.edu/c.php?g=1154940&p=8429423"],
  ["Stanford Law Library", "https://guides.law.stanford.edu/sourcepulling/citechecking"],
]

type Difference = { start: number; end: number }

function MarkedPassage({ text, difference, kind }: { text: string; difference?: Difference; kind: "brief" | "source" }) {
  if (!difference) return text
  return <>{text.slice(0, difference.start)}<mark data-cite-difference={kind}>
    {text.slice(difference.start, difference.end)}</mark>{text.slice(difference.end)}</>
}

function InlineSourcePdf({ id, name, page, text, difference }: {
  id: string; name: string; page: number; text: string; difference?: Difference
}) {
  const { personal } = useCaseRequests()
  const [bytes, setBytes] = useState<ArrayBuffer>()
  const [error, setError] = useState("")
  const excerpt = useMemo(() => ({ page, quote: text, difference }), [page, text, difference?.start, difference?.end])
  useEffect(() => {
    let current = true
    void personal.original(id).then(file => { if (current) setBytes(file) },
      reason => { if (current) setError(errorMessage(reason)) })
    return () => { current = false }
  }, [id])
  const fixed = <blockquote className="pdf-citation-text" aria-label={ct("法源固定原文")}>
    <MarkedPassage kind="source" text={text} difference={difference} />
  </blockquote>
  if (error) return <><p className="px-3 pt-2 text-sm text-destructive" role="alert">{error}</p>{fixed}</>
  if (!bytes) return <><p className="px-3 pt-2 text-sm" role="status">{ct("正在读取法源原件…")}</p>{fixed}</>
  return <Suspense fallback={fixed}><ComparisonPdf id={id} bytes={bytes} label={name} excerpt={excerpt} /></Suspense>
}

export function CiteComparison({ detail }: { detail: CitationDetail }) {
  const { entry, manuscript, source, quoteDifference, quoteContext } = detail
  const [copyStatus, setCopyStatus] = useState("")
  if (!source) return null
  const changed = detail.quote === "DIFFERENT"
  const briefText = quoteContext?.brief ?? manuscript.text
  const sourceText = quoteContext?.source ?? source.text
  const locator = locatorField(detail.citationLocator)
  const printed = entry.lookup.state === "FIXED" && isCasePage(detail.citationLocator, entry.lookup.identity.kind) && /^[1-9]\d{0,5}$/u.test(entry.pin.observed)
  const sourcePage = entry.pin.observed ? (printed ? ct("印刷页 ") : ct("法源所见定位 ")) + entry.pin.observed : source.location
  const publicUrl = entry.lookup.state === "FIXED" ? entry.lookup.identity.url : ""
  const fix = quoteDifference ? "法源原文：“" + citationFixText(sourceText, briefText, source.document.mimeType === "application/pdf") + "”（" + sourcePage + "）" : ""
  async function copyFix() {
    try { await navigator.clipboard.writeText(fix); setCopyStatus(ct("已复制")) }
    catch { setCopyStatus(ct("未能复制，可选中文本手动复制。")) }
  }

  return <>
    <section className="cite-proof" aria-label={ct("文书与法源原文对照")}>
      <div className="cite-proof-brief" aria-label={ct("文书出处")}>
        <h3>{ct("文书引文")}</h3>
        <blockquote aria-label={ct("文书固定原文")}>
          <MarkedPassage kind="brief" text={briefText} difference={quoteDifference?.brief} />
        </blockquote>
        <p className="cite-proof-location">{readingLocation(manuscript.location, detail.readingUnit)}{locator.value && " · " + ct(locator.label) + " " + locator.value}</p>
      </div>
      <div aria-label={ct("法源出处")} className="cite-proof-source">
        <header><h3>{ct("法源原文")}</h3><span>{sourcePage}</span><span>{source.document.name}</span></header>
        {source.page && source.document.mimeType === "application/pdf"
          ? <InlineSourcePdf id={source.document.id} name={source.document.name} page={source.page}
            text={sourceText} difference={quoteDifference?.source} />
          : <blockquote className="pdf-citation-text" aria-label={ct("法源固定原文")}>
            <MarkedPassage kind="source" text={sourceText} difference={quoteDifference?.source} />
          </blockquote>}
      </div>
    </section>
    {changed && <details className="cite-quote-rule">
      <summary>{ct("引文规则 5.2、5.3")}</summary>
      <div>
        <p>{ct("逐字比对引文与法源。调整用方括号说明，删节保留省略标记。")}</p>
        <ul>
          <li>{ct("Gallery 标注的版本为《Bluebook》第 22 版（2025 年）。")}</li>
          <li>{ct("规则说明取自公开指南的摘要。")}</li>
          <li>{ct("参考指南：")}{quoteRuleGuides.map(([label, href], index) =>
            <span key={href}>{index > 0 && "、"}<CiteExternalLink href={href}>{label}</CiteExternalLink></span>)}</li>
        </ul>
      </div>
    </details>}
    {fix && <section className="cite-suggested-fix" aria-label={ct("修正建议")}>
      <h3>{ct("修正建议")}</h3>
      <div className="cite-suggested-fix-content"><p>{fix}</p>
        <GalleryButton type="button" onClick={() => void copyFix()}><CopyIcon />{ct("复制")}</GalleryButton>
      </div>
      <span role="status">{copyStatus}</span>
    </section>}
    {publicUrl && <div className="cite-source-lookup"><CiteExternalLink href={publicUrl}>{ct("打开公开法源")}</CiteExternalLink>
      <span>{entry.lookup.state === "FIXED" && entry.lookup.identity.publisher}</span></div>}
  </>
}
