import { ct } from "./copy";
// Directly ported from archive/codex/tauri-archive-20261126 desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/casework/cite-check.tsx; host imports adapted.
import { useLeaveGuard } from "./workbench-leave"
import { CiteWorkspaceActiveContext, useCaseRequests, useCiteWorkspaceActive } from "./case-scope"
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { ChevronLeftIcon, ChevronRightIcon, InfoIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, PlusIcon, SearchIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { GalleryButton, GallerySegments } from "@/lexorder/tauri-workbench/gallery-button"
import { Input } from "@/components/ui/input"
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Sheet, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { UnderstudySheetContent, UnderstudyStatus, UnderstudySurface } from "@/lexorder/tauri-workbench/understudy"
import { CaseMaterialReader, OriginalFile } from "./materials"
import { CiteComparison } from "./cite-check-comparison"
import { CitationSummary as AutomaticSummary } from "../workbench-citation"
import { GallerySelect } from "@/lexorder/tauri-workbench/gallery-select"
import { CiteSources } from "./cite-check-sources"
import { CiteCheckEditor } from "./cite-check-editor"
import { CiteModel } from "./cite-check-model"
import { inspectCiteManuscript, type ManuscriptResult } from "./cite-manuscript"
import { CiteSourceBinding, type SourceBinding } from "./cite-source-binding"
import { CiteGooseBatch } from "./cite-goose-batch"
import { CiteManuscriptIntake } from "./cite-manuscript-intake"
import { CaseExportReports } from "./case-export-reports"
import { CaseHistoryEmpty, CaseHistoryRow } from "./case-history-row"
import { useWorkbenchLanguage } from "./language"
import type { PdfMarkPart } from "./comparison-pdf"
import { citeIssues, citeLocation, citationAsWritten, findingAuthority, primaryFinding, lacksSupportReading, needsCiteCheck, citeDecision, citeLookup, locatorField, readingLocation, citePin, citeQuote, citeSupport, type CitationDetail, type CitationSummary, type CiteEntry } from "./cite-check-types"
import type { ReadingScope } from "./cite-manuscript-layout"
import { errorMessage, type Material, type Matter, type WorkspaceScope } from "./personal"

type CitationList = { items: CitationSummary[]; canWrite: boolean; canConfirm: boolean; truncated: boolean; readingScope?: ReadingScope | null }
type CitationHistory = { records: { document: Material; citations: number; toReview: number; decided: number; unchecked: number; updatedAt: string | null }[]; canWrite: boolean }
const preventSplitNumber = (label: string) => label.replace(/(¶|脚注) (?=\d)/gu, "$1\u00a0")
type Decision = CiteEntry["decision"]
type CitationMark = { id: string; revision: number; authority: string; decision: Decision["state"]; page: number | null; paragraph?: number; text: string; start: number; parts?: PdfMarkPart[] }
type CitationReviewMark = Pick<CitationMark, "id" | "page" | "paragraph" | "text" | "parts"> & { label: string; decided: boolean; priority: number }
type CitationMarks = { items: CitationMark[]; truncated: boolean }
type LocatedCitation = CitationMark & { documentId: string }
const decisionOrder = ["CORRECT", "KEEP", "QUERY"] as const
const findingFilters = [
  { value: "all", label: "全部", english: "All" },
  { value: "missing", label: "未找到来源", english: "Can't be found" },
  { value: "substance", label: "实质问题", english: "Substance" },
  { value: "form", label: "形式", english: "Form" },
] as const
const englishDecision = { PENDING: "Pending", QUERY: "Ask the author", CORRECT: "Request a correction", KEEP: "Keep" }
const englishSupport = { UNREVIEWED: "Not checked", SUPPORTED: "Supported", PARTIAL: "Partly supported", UNSUPPORTED: "Unsupported", INSUFFICIENT: "Insufficient material" }
const englishFinding = ["Source could not be found", "Source does not support the claim", "Quotation differs from the source",
  "Source only partly supports the claim", "Pinpoint differs from the source", "Remove ‘at’ before the pinpoint in the full case citation."]
type FindingFilter = typeof findingFilters[number]["value"] | "look"
type Advisory = NonNullable<CitationSummary["advisories"]>[number]
const findingPriority = { missing: 0, substance: 1, form: 2 } as const
const manuscriptTypes = new Set(["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"])

function CiteDetail({ matterId, detail, activeHint, position, count, busy, error, draft, onChange, onSave, onDiscard, onPrevious, onNext, onShowManuscript,
  onClose, onEdit, onRevision, onShowSource, finalFocus, documentEdge, also, onOpenRelated, automatic }: {
  matterId: string; detail: CitationDetail; activeHint?: Advisory["code"]; position: number; count: number; busy: boolean; error: string; draft?: Decision;
  onChange(decision: Decision): void; onSave(): void; onDiscard(): void; onPrevious?(): void; onNext?(): void;
  onShowManuscript?(): void; onShowSource?(): void;
  onClose(): void; onEdit(): void; onRevision(revision: number): void; finalFocus(): HTMLElement | false;
  documentEdge?: number
  also: CitationSummary[]; onOpenRelated(id: string): void; automatic?: CitationSummary
}) {
  const active = useCiteWorkspaceActive()
  const { entry } = detail
  const locator = locatorField(detail.citationLocator)
  const body = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const itemId = detail.id
  useLayoutEffect(() => { if (body.current) body.current.scrollTop = 0 }, [itemId])
  const decision = draft ?? entry.decision
  const canDecide = detail.current && detail.canWrite && detail.canConfirm
  const reviewStatus = !detail.current ? ct(`历史修订 V${detail.revision}，只读`) : !detail.canWrite ? ct("当前记录只读") :
    !detail.canConfirm ? ct("当前角色没有人工复核权限") : ct("已保存")
  const canKeep = !detail.needsRecheck && entry.lookup.state === "FIXED" && entry.support.state === "SUPPORTED" &&
    (!entry.claimedPin || entry.pin.state === "MATCH") && (detail.quote === "MATCH" || detail.quote === "NOT_QUOTED")
  const issue = primaryFinding({ quote: detail.quote, pin: entry.pin.state, support: entry.support.state, lookup: entry.lookup.state,
    formFindings: detail.formFindings, machineReading: detail.machineReading })
  const difference = detail.quoteDifference
  return <Sheet open={active} modal={false} disablePointerDismissal onOpenChange={open => { if (active && !open) onClose() }}>
    <UnderstudySheetContent keepMounted showCloseButton={false} showOverlay={false} className="cite-review-drawer"
      style={documentEdge === undefined ? undefined : { "--cite-document-edge": `${documentEdge}px` } as CSSProperties}
      data-document={documentEdge !== undefined || undefined}
      data-comparison={detail.source ? "true" : undefined} initialFocus={active ? close : false} finalFocus={active ? finalFocus : false}>
      <div className="cite-review-heading">
        <div className="min-w-0 space-y-1">
          <SheetTitle className="cite-drawer-title">{activeHint === "overstatement-words" ? ct("请核对文书的程度措辞") :
            activeHint === "typeface-case-roman" ? ct("案名未见斜体") : issue ? ct(issue.label) : entry.authority}</SheetTitle>
          <SheetDescription className="sr-only">{entry.authority}{" " + ct("· 核引 V")}{detail.revision} · {readingLocation(detail.manuscript.location, detail.readingUnit)}</SheetDescription>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span aria-label={ct("复核进度")} className="text-xs tabular-nums text-muted-foreground">{position >= 0 ? `${position + 1} / ${count}` : ct("不在筛选中")}</span>
          <GalleryButton variant="icon" className="cite-drawer-previous" aria-label={ct("上一条核引")} disabled={busy || !onPrevious} onClick={onPrevious}><ChevronLeftIcon /></GalleryButton>
          <GalleryButton variant="icon" aria-label={ct("下一条核引")} disabled={busy || !onNext} onClick={onNext}><ChevronRightIcon /></GalleryButton>
          <GalleryButton ref={close} variant="icon" aria-label={ct("关闭核引详情")} disabled={busy} onClick={onClose}><XIcon /></GalleryButton>
        </div>
      </div>
      <div ref={body} tabIndex={0} className="cite-review-body" aria-busy={busy}>
      {detail.needsRecheck && <p role="status">{ct("文书或法源已有新版本，当前为历史固定出处，待重新核对。")}</p>}
      {automatic?.checked && <div className="space-y-1">
        <AutomaticSummary row={automatic.checked} />
        {automatic.checked.verification.notes.map(note => <p key={note} className="text-xs text-muted-foreground">{note}</p>)}
        {automatic.original && <p className="whitespace-pre-wrap text-sm leading-relaxed">{automatic.original}</p>}
      </div>}
      {!!also.length && <div className="flex flex-wrap items-center gap-2" aria-label={ct("同处其他核引")}>
        <span>{ct("同处其他核引")}</span>
        {also.map(row => <Button key={row.id} size="sm" variant="outline" disabled={busy}
          onClick={() => onOpenRelated(row.id)}>{row.authority}</Button>)}
      </div>}
      {issue && <p className="cite-issue-lead">{issue === citeIssues.misquote && difference ? ct("引文与法源有一处用词差异。") : ct(issue.label)}</p>}
      {detail.formFindings?.some(item => item.label !== issue?.label) && <ul className="list-disc ps-5" aria-label={ct("引注形式问题")}>
        {detail.formFindings.filter(item => item.label !== issue?.label).map(item => <li key={item.code}>{ct(item.label)}</li>)}</ul>}
      {detail.advisories?.map(hint => <section key={hint.code} className="cite-proof" aria-label={ct("值得留意")}>
        <div className="cite-proof-brief"><h3>{ct("值得留意 ·") + " "}{hint.label}</h3>
          {hint.ranges.map(range => <div key={range.anchorId + ":" + range.start}>
            <blockquote>{range.text}</blockquote><p className="cite-proof-location">{citeLocation(range, detail.readingUnit)}{" " + ct("· 字符 [")}{range.start}, {range.end})</p>
          </div>)}
          {hint.fontEvidence ? <p>{ct("本处字体") + " "}{hint.fontEvidence.fontNames.join("、")}{ct("。全文可核实的案名中，")}{hint.fontEvidence.italicNames}{" " + ct("处含斜体，")}{hint.fontEvidence.romanNames}{" " + ct("处为正体。请查看原件是否有下划线。")}</p>
            : <p>{ct("请核对所引法源是否支持这句话表达的程度。")}</p>}
        </div></section>)}
      {detail.source ? <CiteComparison key={detail.id + ":" + detail.revision} detail={detail} /> :
        <section className="cite-proof" aria-label={ct("文书出处")}>
          <div className="cite-proof-brief"><h3>{ct("文书引文")}</h3>
            <blockquote aria-label={ct("文书固定原文")}>{detail.manuscript.text}</blockquote>
            <p className="cite-proof-location">{readingLocation(detail.manuscript.location, detail.readingUnit)}{locator.value && " · " + ct(locator.label) + " " + locator.value}</p>
          </div>
          <p className="cite-proof-location px-4 py-2">{detail.needsSource === false ? ct("本处仅提及程序规则，无实质主张需与法源比对。") : ct("此修订未固定法源原文。")}</p>
        </section>}
      {onShowSource && <GalleryButton type="button" disabled={busy} onClick={onShowSource}>{ct("在法源中查看")}</GalleryButton>}
      {detail.machineReading && <section className="cite-proof" aria-label={ct("助手核查结果")}>
        <div className="cite-proof-brief"><h3>{ct("助手核查 ·") + " "}{ct(citeSupport[detail.machineReading.state])}</h3>
          <p>{detail.machineReading.note}</p>
          {detail.machineReading.quote && <blockquote>{detail.machineReading.quote}</blockquote>}
          <p className="cite-proof-location">{detail.machineReading.model}{" " + ct("· 核引 V")}{detail.machineReading.sourceRevision}{" " + ct("· 人工处理：")}{ct(citeDecision[entry.decision.state])}</p>
        </div></section>}
      <details className="cite-record-disclosure">
        <summary>{ct("核查记录与修订")}</summary>
      {detail.legacyMarkHistory?.length ? <details className="space-y-2"><summary>{ct("原律师标记与备注")}</summary>{detail.legacyMarkHistory.map(mark => <div key={mark.id} className="space-y-1 text-xs"><p>{mark.at} · {mark.actorIdentity?.clientId ?? mark.actor} · V{mark.revision}</p><p className="whitespace-pre-wrap">{mark.before.status ?? "未标记"} · {mark.before.note}</p><p className="whitespace-pre-wrap">{mark.after.status ?? "未标记"} · {mark.after.note}</p></div>)}</details> : null}
      <div className="flex flex-wrap items-center gap-2">
        {onShowManuscript && <GalleryButton onClick={onShowManuscript}>{ct("在文书中定位")}</GalleryButton>}
        {detail.canWrite && <GalleryButton disabled={busy} onClick={onEdit}>{ct("编辑核引")}</GalleryButton>}
        <GallerySelect label={ct("修订历史")} value={String(detail.revision)} disabled={busy}
          choices={detail.history.map(value => ({ value: String(value), label: "V" + value }))}
          onChange={value => onRevision(Number(value))} />
      </div>
      <dl className="cite-review-checks">
        <div><dt>{ct("法源查找")}</dt><dd><UnderstudyStatus>{ct(citeLookup[entry.lookup.state])}</UnderstudyStatus></dd></div>
        <div><dt>{ct("直接引文")}</dt><dd><UnderstudyStatus>{ct(citeQuote[detail.quote])}</UnderstudyStatus></dd></div>
        <div><dt>{ct("定位核对")}</dt><dd><UnderstudyStatus>{locator.value ? ct(citePin[entry.pin.state]) : ct("未标注定位")}</UnderstudyStatus></dd></div>
        <div><dt>{ct("人工核对主张支持")}</dt><dd><UnderstudyStatus>{ct(citeSupport[entry.support.state])}</UnderstudyStatus></dd></div>
        <div><dt>{ct("人工处理")}</dt><dd><UnderstudyStatus>{ct(citeDecision[entry.decision.state])}</UnderstudyStatus></dd></div>
      </dl>
      <dl className="grid gap-2 break-words text-sm">
        <div><dt className="font-medium">{ct("文书主张")}</dt><dd>{entry.claim}</dd></div>
        {entry.quotedText && <div><dt className="font-medium">{ct("文书直接引文")}</dt><dd>{entry.quotedText}</dd></div>}
        {locator.value && <div><dt className="font-medium">{ct(locator.label)}</dt><dd>{locator.value}</dd></div>}
        {detail.citationLocator.kind === "SECTION" && detail.citationLocator.recorded && <div><dt className="font-medium">{ct("记录定位")}</dt><dd>{detail.citationLocator.recorded}</dd></div>}
        {detail.citationLocator.kind === "RECORDED" && detail.citationLocator.inherited && <div><dt className="font-medium">{ct("承前定位")}</dt><dd>{detail.citationLocator.inherited}</dd></div>}
        {entry.pin.observed && <div><dt className="font-medium">{ct("法源所见定位")}</dt><dd>{entry.pin.observed} {entry.pin.note}</dd></div>}
        {entry.lookup.state === "FIXED" && <div><dt className="font-medium">{ct("法源身份依据")}</dt>
          <dd>{entry.lookup.identity.basis}</dd><dd className="select-text break-all">{entry.lookup.identity.url}</dd></div>}
        {"notes" in entry.lookup && <div><dt className="font-medium">{ct("查询范围和结果")}</dt><dd>{entry.lookup.notes}</dd></div>}
        {entry.support.note && <div><dt className="font-medium">{ct("支持判断依据")}</dt><dd>{entry.support.note}</dd></div>}
      </dl>
      {detail.source && <>
        <OriginalFile key={detail.source.document.id + ":" + detail.revision} id={detail.source.document.id}
          name={detail.source.document.name} pdf={detail.source.document.mimeType === "application/pdf"}
          focus={detail.source.page ? { page: detail.source.page, text: detail.source.text } : undefined} />
        <CiteModel key={detail.id + ":" + detail.revision} matterId={matterId} detail={detail} />
      </>}
      </details>
      </div>
      <div className="cite-review-footer" aria-label={ct("人工处理区")}>
          <div role="group" aria-label={ct("处理决定")} className="flex flex-wrap gap-2">
            {decisionOrder.map(state => <GalleryButton key={state} variant="decision"
              aria-pressed={decision.state === state} disabled={!canDecide || busy || (state === "KEEP" && !canKeep)}
              title={state === "KEEP" && !canKeep ? ct("保留须核对固定法源、引文、主张支持和定位") : undefined}
              onClick={() => onChange({ ...decision, state: decision.state === state ? "PENDING" : state })}>{ct(citeDecision[state])}</GalleryButton>)}
          </div>
          <Textarea aria-label={ct("处理理由")} className="cite-review-note" placeholder={ct("记录人工处理的理由")} maxLength={2000} value={decision.note}
            readOnly={!canDecide || busy} onChange={event => onChange({ ...decision, note: event.target.value })} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground" role="status">{draft ? ct("待保存") : reviewStatus + " · " + ct(citeDecision[entry.decision.state])}</span>
            {draft && <div className="flex gap-2">
              <GalleryButton disabled={busy} onClick={onDiscard}>{ct("放弃修改")}</GalleryButton>
              <GalleryButton variant="primary" disabled={busy} onClick={onSave}>{ct("保存处理")}</GalleryButton>
            </div>}
          </div>
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </div>
    </UnderstudySheetContent>
  </Sheet>
}

export function CaseCiteCheck({ matter, workspace, manuscriptWorkflow = false, initialReportId, active = true }: {
  matter: Matter; workspace?: WorkspaceScope; manuscriptWorkflow?: boolean; initialReportId?: string; active?: boolean
}) {
  const caseRequests = useCaseRequests()
  const { readCase, writeCase, prepareReport, inspectMaterial, personal } = caseRequests
  const { t, language } = useWorkbenchLanguage()
  const [intakeOpen, setIntakeOpen] = useState(false)
  const [history, setHistory] = useState<CitationHistory>()
  const [intakeError, setIntakeError] = useState("")
  const [intakeBusy, setIntakeBusy] = useState(false)
  const intake = useRef<AbortController | null>(null)
  const [{ tab, targetCitationId }, setPane] = useState<{ tab: string; targetCitationId?: string }>({ tab: "citations" })
  function setTab(tab: string, targetCitationId?: string) { setPane({ tab, targetCitationId }) }
  const [showIndex, setShowIndex] = useState(manuscriptWorkflow && !initialReportId)
  const [indexMode, setIndexMode] = useState(false)
  const [manuscriptResult, setManuscriptResult] = useState<ManuscriptResult>()
  const [registeredRun, setRegisteredRun] = useState<string>()
  const [binding, setBinding] = useState<SourceBinding>()
  const [goose, setGoose] = useState(false)
  const [scanStatus, setScanStatus] = useState("")
  const scan = useRef<AbortController | null>(null)
  const reloadGeneration = useRef(0)
  const [showRegistered, setShowRegistered] = useState(true)
  const [activeHint, setActiveHint] = useState<Advisory["code"]>()
  const [lookOpen, setLookOpen] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  useEffect(() => { if (!active) setSummaryOpen(false) }, [active])
  const [showFilters, setShowFilters] = useState(false)
  const [data, setData] = useState<CitationList>()
  const [materials, setMaterials] = useState<Material[]>([])
  const [canUpload, setCanUpload] = useState(false)
  const [uploadStatus, setUploadStatus] = useState("")
  const uploadKey = useRef<{file: File; key: string} | null>(null)
  const manuscriptFile = useRef<HTMLInputElement>(null)
  const [openMaterial, setOpenMaterial] = useState<{ material: Material; focusTargetId: string }>()
  const [detail, setDetail] = useState<CitationDetail>()
  const [editor, setEditor] = useState<"new" | "edit" | { bindingDocumentId: string | null }>()
  const [manuscript, setManuscript] = useState(initialReportId ?? "")
  const [dockHidden, setDockHidden] = useState(false)
  const [documentEdge, setDocumentEdge] = useState<number>()
  const [lastLocated, setLastLocated] = useState<LocatedCitation>()
  const [marks, setMarks] = useState<{ documentId: string; result?: CitationMarks; error?: string }>()
  const [markRetry, setMarkRetry] = useState(0)
  const [related, setRelated] = useState<string[]>([])
  const [revealInPdf, setRevealInPdf] = useState(1)
  const [decision, setDecision] = useState("")
  const [finding, setFinding] = useState<FindingFilter>("all")
  const [order, setOrder] = useState<"priority" | "document" | "undecided">("priority")
  const [search, setSearch] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [detailError, setDetailError] = useState("")
  const [exportedFile, setExportedFile] = useState("")
  const [draft, setDraft] = useState<Decision>()
  const searchInput = useRef<HTMLInputElement>(null)
  const filterButton = useRef<HTMLButtonElement>(null)
  const summaryInfo = useRef<HTMLButtonElement>(null)
  const restoreDocument = useRef<HTMLButtonElement>(null)
  const documentDock = useRef<HTMLElement>(null)
  const split = useRef<HTMLDivElement>(null)
  const saveRequest = useRef<{ revision: number; id: string; data: string; requestId: string }>(null)
  const currentActive = useRef(active)
  currentActive.current = active

  useLeaveGuard(() => ({ dirty: Boolean(draft), busy: busy || intakeBusy || Boolean(scan.current),
    retryRead: savedDecision.current ? readSavedDecision : savedImport.current ? readImportedDocument : undefined, discard: () => setDraft(undefined) }))
  const savedDecision = useRef<{ id: string } | null>(null)
  const savedImport = useRef<{ id?: string; name: string } | null>(null)
  const readingImport = useRef<Promise<void> | null>(null)

  function readImportedDocument(): Promise<void> {
    if (readingImport.current) return readingImport.current
    setIntakeBusy(true)
    readingImport.current = (async () => {
      try {
        await reload()
        savedImport.current = null
        uploadKey.current = null
        setIntakeError("")
      } finally { readingImport.current = null; setIntakeBusy(Boolean(intake.current)) }
    })()
    return readingImport.current
  }

  async function readSavedDecision() {
    const saved = savedDecision.current
    if (!saved) return
    await reload()
    await readDetail(saved.id)
    savedDecision.current = null
    saveRequest.current = null
    setDetailError("")
  }

  async function reload(selected = manuscript) {
    const generation = ++reloadGeneration.current
    const listing = manuscriptWorkflow && !selected
    const [records, items, fileList] = await Promise.all([
      listing ? readCase<CitationHistory>(matter.id, "cite-check", { view: "history" }) : undefined,
      listing ? undefined : readCase<CitationList>(matter.id, "cite-check", selected ? { manuscript: selected } : {}),
      readCase<{ documents: Material[]; nextCursor: string | null; canOrganizeMaterials: boolean }>(matter.id, "materials", { limit: "100" }),
    ])
    if (generation !== reloadGeneration.current) return
    const docs = [...fileList.documents]
    let cursor = fileList.nextCursor
    while (cursor) {
      const page = await readCase<typeof fileList>(matter.id, "materials", { limit: "100", cursor })
      if (generation !== reloadGeneration.current) return
      docs.push(...page.documents)
      cursor = page.nextCursor
    }
    if (records) setHistory(records)
    if (items) setData(items)
    setMaterials(docs)
    setCanUpload(fileList.canOrganizeMaterials)
  }

  useEffect(() => {
    let current = true
    if (!active) return
    void reload().catch(reason => { if (current) setError(errorMessage(reason)) })
    return () => { current = false; reloadGeneration.current++ }
  }, [matter.id, manuscript, active])
  useEffect(() => () => { scan.current?.abort(); intake.current?.abort() }, [])

  async function readDetail(id: string, revision?: number) {
    const value = await readCase<CitationDetail>(matter.id, "cite-check", { citation: id, ...(revision && { revision: String(revision) }) })
    setDetail(value)
    if (value.manuscript.page) setLastLocated({
      documentId: value.manuscript.document.id, page: value.manuscript.page, id: value.id,
      revision: value.revision, authority: value.entry.authority, text: value.manuscript.text, decision: value.entry.decision.state, start: value.entry.manuscript.start,
    })
    setDraft(undefined)
    return value
  }

  async function flushDecision() {
    if (savedDecision.current) return readSavedDecision()
    if (!detail || !draft) return
    const decision = { ...draft, note: draft.note.trim() }
    if (decision.state !== "PENDING" && !decision.note) throw new Error(ct("请填写人工决定的理由。"))
    const data = JSON.stringify(decision)
    const previous = saveRequest.current
    const current = previous?.revision === detail.revision && previous.id === detail.id && previous.data === data
      ? previous : { id: detail.id, revision: detail.revision, data, requestId: crypto.randomUUID() }
    saveRequest.current = current
    await writeCase(matter.id, "save-cite-entry", { id: detail.id, expectedRevision: detail.revision,
      requestId: current.requestId, entry: { ...detail.entry, decision } })
    savedDecision.current = { id: detail.id }
    await readSavedDecision()
  }

  async function operate(action?: () => void | Promise<void>) {
    if (busy) return
    setBusy(true)
    setDetailError("")
    try {
      await flushDecision()
      await action?.()
    } catch (reason) {
      (detail ? setDetailError : setError)(errorMessage(reason))
    }
    finally { setBusy(false) }
  }

  function open(id: string, revision?: number, overlaps: string[] = [], reveal = true, hint?: Advisory["code"]) {
    return operate(async () => {
      await readDetail(id, revision)
      setActiveHint(hint)
      setRelated(overlaps)
      setRevealInPdf(value => reveal ? value + 1 : 0)
    })
  }

  const selectedId = detail?.id
  useLayoutEffect(() => {
    if (active && selectedId) document.getElementById(activeHint ? "cite-hint-" + selectedId + activeHint : "cite-row-" + selectedId)?.scrollIntoView({ block: "nearest" })
  }, [active, selectedId, activeHint])

  function exportFile(manuscriptId: string, format: "csv" | "docx" | "xlsx") {
    setError("")
    return operate(async () => {
      const save = await prepareReport("cite")
      const { base64 } = await writeCase<{ base64: string }>(matter.id, "export-cite-check", { manuscriptId, format })
      const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
      const path = await save("文书核引." + format, new Blob([bytes], { type: format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : format === "csv" ? "text/csv;charset=utf-8"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }))
      setExportedFile(path)
    })
  }

  const query = search.trim().toLowerCase()
  const docRows = data?.items.filter(row => !manuscript || row.manuscript.id === manuscript) ?? []
  const readingScope = manuscript ? data?.readingScope ?? manuscriptResult?.readingScope : null
  const occurrenceIds = useMemo(() => new Set(manuscriptResult?.index.citations.map(row => row.id)), [manuscriptResult])
  const activeRun = manuscriptResult?.runId ?? registeredRun
  const scopedRows = indexMode ? docRows.filter(row => row.extraction && activeRun === row.extraction.parseRunId && (!manuscriptResult || occurrenceIds.has(row.extraction.id))) : docRows
  const savedByOccurrence = new Map(scopedRows.flatMap(row => row.extraction ? [[row.extraction.id, row] as const] : []))
  const manuscripts = materials.filter(document => document.mimeType && manuscriptTypes.has(document.mimeType))
  const findings = scopedRows.filter(row => primaryFinding(row))
  const unread = scopedRows.filter(lacksSupportReading).length
  const decided = findings.filter(row => row.decision && row.decision !== "PENDING").length
  const indexedDocuments = new Map([...(history?.records.map(({ document }) => [document.id, document] as const) ?? []),
    ...(data?.items.map(row => [row.manuscript.id, row.manuscript] as const) ?? [])])
  const writable = manuscriptWorkflow && showIndex ? history?.canWrite : data?.canWrite
  const dockDocument = detail?.manuscript.document ?? (manuscript
    ? indexedDocuments.get(manuscript) ?? materials.find(item => item.id === manuscript)
    : !data?.truncated && indexedDocuments.size === 1 ? indexedDocuments.values().next().value : undefined)
  const dockPdf = dockDocument
  const dockId = dockPdf?.id
  const dockFocus = detail?.manuscript.document.id === dockPdf?.id ? detail?.manuscript : undefined
  const dockMark = lastLocated?.documentId === dockId ? lastLocated : undefined
  const dockOpen = Boolean(!showIndex && dockPdf && !dockHidden)
  const markState = marks?.documentId === dockId ? marks : undefined
  const historyMark = detail && !detail.current && detail.id === dockMark?.id ? dockMark : undefined
  const markById = new Map(markState?.result?.items.map(row => [row.id, row]))
  const filtered = scopedRows.filter(row => (!decision || row.decision === decision) &&
    (!query || (row.authority ?? "").toLowerCase().includes(query)) &&
    (order !== "undecided" || row.decision === "PENDING"))
  function comparePlace(a: CitationSummary, b: CitationSummary) {
    const left = a.extraction?.ranges?.[0] ?? markById.get(a.id)
    const right = b.extraction?.ranges?.[0] ?? markById.get(b.id)
    return (left?.page ?? Infinity) - (right?.page ?? Infinity) || (left?.start ?? Infinity) - (right?.start ?? Infinity)
  }
  type ResultRow = { row: CitationSummary; kind?: NonNullable<ReturnType<typeof primaryFinding>>["kind"]; issue?: ReturnType<typeof primaryFinding>; hint?: Advisory }
  const items: ResultRow[] = filtered.flatMap(row => {
    const issue = primaryFinding(row)
    const kind = issue?.kind
    return (showRegistered ? finding === "all" || kind === finding : kind && (finding === "all" || kind === finding))
      ? [{ row, kind, issue }] : []
  })
  const totalHints = scopedRows.reduce((count, row) => count + (row.advisories?.length ?? 0), 0)
  const hints = finding === "all" || finding === "look" ? filtered.flatMap(row => (row.advisories ?? []).map(hint => ({ row, hint })))
    .sort((a, b) => comparePlace(a.row, b.row)) : []
  items.sort((a, b) => {
    const severity = order === "document" ? 0 : (a.issue?.rank ?? Infinity) - (b.issue?.rank ?? Infinity)
    return severity || comparePlace(a.row, b.row)
  })
  // Gallery's document order interleaves advisories with findings at their occurrence.
  const groups = order === "document" ? [{ rows: [...items.filter(item => item.issue || !item.row.advisories?.length), ...hints]
    .sort((a, b) => comparePlace(a.row, b.row)) as ResultRow[] }] : [
    ...findingFilters.slice(1).map(({ value, label }) => ({ label, kind: value, rows: items.filter(item => item.kind === value) })),
    { label: "其他已登记引用", rows: items.filter(item => !item.kind) },
  ]
  const visible = groups.flatMap(group => group.rows)
  if (lookOpen && order !== "document") visible.push(...hints)
  const steps: ResultRow[] = (selectedId && !visible.some(item => item.row.id === selectedId)
    ? scopedRows.map(row => ({ row })) : visible).filter(item => item.row.authority)
  const walk = [...new Map(steps.map(item => [item.row.id, item.row])).values()]
  const exactStep = steps.findIndex(item => item.row.id === selectedId && item.hint?.code === activeHint)
  const position = exactStep < 0 ? steps.findIndex(item => item.row.id === selectedId) : exactStep
  const previous = position > 0 ? steps[position - 1] : undefined
  const next = position >= 0 ? steps[position + 1] : undefined
  const reviewMarks = useMemo(() => {
    const byId = new Map(markState?.result?.items.map(row => [row.id, row]))
    if (historyMark) byId.set(historyMark.id, historyMark)
    return walk.flatMap<CitationReviewMark>(row => {
      const mark = byId.get(row.id)
      const kind = primaryFinding(row)?.kind
      const selectedHint = row.id === selectedId && detail?.current && activeHint && detail.advisories?.find(hint => hint.code === activeHint)
      if (mark && selectedHint && selectedHint.ranges.length) {
        const first = selectedHint.ranges[0]
        return [{ id: mark.id, page: first.page, text: first.text, label: selectedHint.label, decided: false, priority: 3,
          parts: selectedHint.ranges.map(({ page, text }) => ({ page, text, before: "", after: "" })) }]
      }
      return mark ? [{ id: mark.id, page: mark.page, paragraph: mark.paragraph, text: mark.text, parts: mark.parts, label: ct("打开核引") + " " + mark.authority,
        decided: mark.decision !== "PENDING", priority: kind ? findingPriority[kind] : 3 }] : []
    })
  }, [historyMark, markState, walk, selectedId, detail, activeHint])
  const target = dockMark?.page ?? reviewMarks.find(mark => mark.page)?.page

  useEffect(() => {
    if (!dockId || tab !== "citations") return
    let current = true
    void readCase<CitationMarks>(matter.id, "cite-check", { view: "marks", manuscript: dockId }).then(
      result => { if (current) setMarks({ documentId: dockId, result }) },
      reason => { if (current) setMarks({ documentId: dockId, error: errorMessage(reason) }) },
    )
    return () => { current = false }
  }, [data, dockId, markRetry, matter.id, tab])

  useLayoutEffect(() => {
    const node = documentDock.current
    if (!node || !dockOpen) return
    const measure = () => {
      const bounds = node.getBoundingClientRect()
      if (bounds.width) setDocumentEdge(bounds.right)
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(node)
    return () => resize.disconnect()
  }, [dockOpen, dockPdf?.id, tab])
  useLayoutEffect(() => {
    const node = split.current
    if (!node) return
    const measure = () => node.style.setProperty("--cite-workspace-height", `${Math.max(320, window.innerHeight - node.getBoundingClientRect().top - 16)}px`)
    measure()
    const resize = new ResizeObserver(measure); resize.observe(node)
    window.addEventListener("resize", measure)
    return () => { resize.disconnect(); window.removeEventListener("resize", measure) }
  }, [showIndex, dockOpen, detail?.id, tab, exportedFile])

  function selectManuscript(selected: string) {
    scan.current?.abort()
    scan.current = null
    setScanStatus("")
    setIndexMode(false)
    setManuscriptResult(undefined)
    setRegisteredRun(undefined)
    setBinding(undefined)
    setGoose(false)
    setError("")
    setShowIndex(false)
    setShowRegistered(true)
    setLookOpen(false)
    setDetail(undefined)
    setTab("citations")
    setManuscript(selected)
    setFinding("all")
    setOrder("priority")
    setDockHidden(false)
  }

  async function extractManuscript(document: Material) {
    try { document = await caseRequests.prepareManuscript(document) }
    catch (reason) { setIntakeError(errorMessage(reason)); setError(errorMessage(reason)); return }
    setIntakeOpen(false)
    selectManuscript(document.id)
    setIndexMode(true)
    setScanStatus(t("Reading the document version…", "正在读取文书解析版本…"))
    const request = new AbortController()
    scan.current = request
    try {
      const result = await inspectCiteManuscript(caseRequests, matter.id, document, Boolean(writable), request.signal, setScanStatus)
      if (request.signal.aborted) return
      setManuscriptResult(result)
      await reload(document.id)
    } catch (reason) { if (!request.signal.aborted) setError(errorMessage(reason)) }
    finally {
      if (scan.current === request) scan.current = null
      if (!request.signal.aborted) setScanStatus("")
    }
  }
  async function openRegisteredDocument(document: Material) {
    selectManuscript(document.id)
    if (!manuscriptWorkflow) return
    const request = new AbortController()
    scan.current = request
    try {
    const [inspection, saved] = await Promise.all([
      inspectMaterial(matter.id, document.id),
      readCase<CitationList>(matter.id, "cite-check", { manuscript: document.id }),
    ])
    if (request.signal.aborted) return
    const run = inspection.items[0]?.runId
    if (run && saved.items.some(row => row.extraction?.parseRunId === run)) {
      setRegisteredRun(run)
      setIndexMode(true)
    }
    } finally { if (scan.current === request) scan.current = null }
  }
  function returnToIndex() {
    selectManuscript("")
    setShowIndex(true)
  }

  async function startImportedDocument(result: { id?: string; name: string }, signal: AbortSignal) {
    setUploadStatus(t("Preparing " + result.name + "…", "正在准备 " + result.name + "…"))
    await readImportedDocument()
    if (!result.id) throw Error(t("The original was imported. Select it under case documents.", "原件已导入，请在已入卷文书中选择。"))
    for (let attempt = 0; attempt < 40; attempt++) {
      signal.throwIfAborted()
      const parsed = await inspectMaterial(matter.id, result.id)
      signal.throwIfAborted()
      if (parsed.status.state === "FAILED" || parsed.status.state === "UNSUPPORTED") {
        throw Error(t("Could not read the document. Check its processing status in Case materials.", "无法读取文书。请在案卷材料中检查处理状态。"))
      }
      if (parsed.items.length && !parsed.status.inProgress) {
        const { documentName: name, documentVersion: version } = parsed.items[0]
        const type = result.name.split(".").at(-1)?.toLowerCase()
        const mimeType = type === "pdf" ? "application/pdf" : type === "docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain"
        await extractManuscript({ id: result.id, name, version, isLatest: true, mimeType })
        return
      }
      await new Promise(resolve => setTimeout(resolve, 750))
    }
    throw Error(t("The original is saved and still processing. Open it from Case materials when ready.", "原件已保存，仍在处理。处理完成后可从案卷材料打开。"))
  }

  async function importForCiteCheck(action: () => Promise<{ id?: string; name: string } | null>) {
    if (intake.current || savedImport.current) return
    const request = new AbortController()
    intake.current = request
    setIntakeBusy(true)
    setIntakeError("")
    setUploadStatus("")
    try {
      const result = await action()
      if (result && !request.signal.aborted) {
        savedImport.current = result
        await startImportedDocument(result, request.signal)
      }
    } catch (reason) {
      if (!request.signal.aborted) setIntakeError(errorMessage(reason))
    } finally {
      if (intake.current === request) intake.current = null
      if (!request.signal.aborted) { setIntakeBusy(false); setUploadStatus("") }
    }
  }

  async function uploadManuscript(file: File) {
    if (!file.size || file.size > 8 * 1024 * 1024 || !/\.(?:pdf|docx|txt)$/iu.test(file.name)) {
      uploadKey.current = null
      setUploadStatus("")
      setIntakeError(t("Choose a nonempty PDF, DOCX, or TXT file up to 8 MiB.", "请选择 8 MiB 以内的非空 PDF、DOCX 或 TXT 文书。", "Eine nicht leere PDF-, DOCX- oder TXT-Datei bis 8 MiB auswählen."))
      return
    }
    const pending = uploadKey.current?.file === file ? uploadKey.current : { file, key: crypto.randomUUID() }
    uploadKey.current = pending
    await importForCiteCheck(async () => {
      const result = await personal.upload({ matterId: matter.id, name: file.name, bytes: await file.arrayBuffer(), requestKey: pending.key }, workspace)
      return { ...result, name: file.name }
    })
  }

  function openIntake() {
    setIntakeError("")
    setIntakeOpen(true)
  }

  function hideDocument() {
    setDockHidden(true)
    requestAnimationFrame(() => { if (currentActive.current) restoreDocument.current?.focus() })
  }

  return <CiteWorkspaceActiveContext.Provider value={active}><UnderstudySurface className="cite-entry-workspace gallery-palette min-w-0" data-tool-history={showIndex || undefined}>
    <input ref={manuscriptFile} type="file" hidden accept=".pdf,.docx,.txt" onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void uploadManuscript(file) }} />
    <h1 className="sr-only">{t("Cite check", "文书核引")}</h1>
    {!showIndex && <div className="cite-host-toolbar">
      {!showIndex && dockPdf && <Button ref={restoreDocument} size="sm" variant={dockOpen ? "secondary" : "outline"}
        aria-controls="cite-document-dock" aria-expanded={dockOpen}
        onClick={() => setDockHidden(value => !value)}>
        {dockOpen ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}{dockOpen ? t("Hide document", "隐藏文书") : t("Show document", "显示文书")}
      </Button>}
      {!showIndex && dockDocument && data?.canWrite && data.items.some(row => row.manuscript.id === dockDocument.id) && <>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void exportFile(dockDocument.id, "csv")}>{t("Export CSV", "导出核引 CSV")}</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void exportFile(dockDocument.id, "docx")}>{t("Export Word", "导出核引 Word")}</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void exportFile(dockDocument.id, "xlsx")}>{t("Export Excel", "导出核引 Excel", "Excel exportieren")}</Button>
      </>}
      {data?.canWrite && (!manuscriptWorkflow || !showIndex) && <Button size="sm" disabled={!materials.length || busy}
        onClick={() => void operate(() => setEditor("new"))}>{t("Add a citation", "新增核引")}</Button>}
    </div>}
    {exportedFile && <p role="status" className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{t("Export saved in this matter. The original file can be reopened from Exported reports.", "导出已保存到本案，可从「已导出的报告」重开同一原文件。", "Export in dieser Akte gespeichert. Die ursprüngliche Datei lässt sich unter „Exportierte Berichte“ erneut öffnen.")}</span><Button id="cite-latest-export" size="xs" variant="outline" onClick={() => void personal.openReport("cite", exportedFile, "cite-latest-export").catch(reason => setError(errorMessage(reason)))}>{t("Open this export", "打开本次导出", "Diesen Export öffnen")}</Button></p>}
    <div ref={split} className="cite-check-split" data-document={dockOpen || undefined}
      data-detail={detail && !editor ? (detail.source ? "comparison" : "basic") : undefined}>
      {dockPdf && <section ref={documentDock} key={dockPdf.id} id="cite-document-dock" aria-label={ct("核引文书")}
        hidden={!dockOpen} className="cite-document-dock">
        {markState?.error && <div className="flex items-center gap-2 border-b p-2 text-xs text-destructive" role="alert">
          {markState.error}<Button size="sm" variant="outline" onClick={() => setMarkRetry(value => value + 1)}>{ct("重读引文标记")}</Button>
        </div>}
        {markState?.result?.truncated &&
          <p className="border-b p-2 text-xs text-muted-foreground" role="status">{ct("部分条目无法在此 PDF 标记，请从核引列表核对。")}</p>}
        <OriginalFile id={dockPdf.id} name={dockPdf.name} pdf={dockPdf.mimeType === "application/pdf"} fill previewRequest={1} onHide={hideDocument}
          focus={target ? { page: target, text: dockMark?.text ?? null } : undefined}
          review={{ marks: reviewMarks, activeId: editor ? undefined : selectedId, reveal: revealInPdf, onOpen: (ids, from) => {
            const id = ids[0]
            if (id && (id !== selectedId || ids.length > 1 || from === "ruler")) void open(id, undefined, ids, from !== "words")
          } }} />
      </section>}
      <Tabs className="cite-check-list" value={tab} onValueChange={value => { void operate(() => { setDetail(undefined); setTab(value) }) }}>
        {error && <div role="alert" className="flex items-start gap-2 text-destructive">
          {error}<Button size="sm" variant="outline" onClick={() => { setError(""); void reload().catch(reason => setError(errorMessage(reason))) }}>{ct("重新读取")}</Button>
        </div>}
        {showIndex ? <section className="cite-project-head">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>{t("Cite checks", "文书核引")}</h2>
            {manuscriptWorkflow && writable && <GalleryButton variant="primary" disabled={busy} onClick={openIntake}>
              <PlusIcon />{t("New cite check", "新建文书核引")}
            </GalleryButton>}
          </div>
          {workspace && <div className="mt-2"><CaseExportReports view="cite" scope={workspace} /></div>}
          {manuscriptWorkflow && writable && <CiteManuscriptIntake open={intakeOpen && !manuscript} busy={intakeBusy} readback={Boolean(savedImport.current)}
            canImport={canUpload} canChooseFile={canUpload}
            documents={manuscripts.filter(document => !indexedDocuments.has(document.id))} status={uploadStatus} error={intakeError}
            onOpenChange={value => value ? openIntake() : setIntakeOpen(false)}
            onChoose={() => {
              manuscriptFile.current?.click()
            }}
            onDrop={files => {
              if (files.length === 1) void uploadManuscript(files[0])
              else setIntakeError(t("Drop one document at a time.", "请一次只拖入一份文书。"))
            }} onMaterial={document => void extractManuscript(document)}
            onRetry={savedImport.current ? () => void readImportedDocument().catch(reason => setIntakeError(errorMessage(reason)))
              : uploadKey.current ? () => void uploadManuscript(uploadKey.current!.file) : undefined} />}
          {history?.records.length ? <ul {...surfaceMotionGroup} aria-label={t("Cite check history", "核引历史")} className="gallery-history-list mt-4 grid gap-2">
            {history.records.map(({ document, citations, toReview, decided, unchecked, updatedAt }, index) => <li key={document.id} {...surfaceMotionItem(index)}>
              <CaseHistoryRow title={document.name} disabled={busy} onOpen={() => void operate(() => openRegisteredDocument(document))}
                subtitle={t(`Version ${document.version} · ${citations} ${citations === 1 ? "citation" : "citations"}`, `版本 ${document.version} · ${citations} 处引用`)}
                progress={{ done: decided, total: toReview + decided }} updatedAt={updatedAt}
                summary={toReview + decided > 0 ? t(`${toReview} to review · ${decided} decided`, `${toReview} 项待复核 · ${decided} 项已决定`) : t("No findings to review", "暂无待复核项")}
                detail={unchecked > 0 ? t(`${unchecked} ${unchecked === 1 ? "citation" : "citations"} not yet checked`, `${unchecked} 处引用尚待核查`) : undefined} />
            </li>)}
          </ul> : history ? <div className="mt-4"><CaseHistoryEmpty
            title={t("No cite checks in this case yet.", "本案暂无已登记核引。")}
            description={writable ? t("Start a cite check to extract and review citations from a case document.", "新建核引后，即可从案卷文书中提取并逐条核查引证。") : undefined} /></div>
            : !error && <p role="status" className="mt-3 text-muted-foreground">{t("Reading the case…", "正在读取案件…")}</p>}
        </section> : <>
          <header className="cite-project-head">
            <GalleryButton type="button" variant="back" disabled={busy}
              onClick={() => void operate(returnToIndex)}>
              <ChevronLeftIcon />{t("All cite checks", "全部核引")}
            </GalleryButton>
            <h2>{dockDocument ? dockDocument.name + " · V" + dockDocument.version : matter.title}</h2>
            {indexMode && scanStatus && <p role="status">{scanStatus}</p>}
            {registeredRun && !manuscriptResult && <p className="text-sm text-muted-foreground">{t(`${scopedRows.length} citations in this version.`, `已读回本解析版本的 ${scopedRows.length} 处引用。`)}</p>}
            {indexMode && manuscriptResult && <details className="cite-record-disclosure">
              <summary>{t(`Document index · ${manuscriptResult.index.citations.length} citations · Read`, `全文索引 ${manuscriptResult.index.citations.length} 处 · 已读`)} {manuscriptResult.pagesRead}{manuscriptResult.pagesTotal !== null && " / " + manuscriptResult.pagesTotal} {t(manuscriptResult.unitLabel === "页" ? "pages" : "passages", manuscriptResult.unitLabel)}
                {manuscriptResult.problems.length + manuscriptResult.index.diagnostics.length > 0 && t(" · Needs follow-up", " · 有项目待补查")}</summary>
              {[...manuscriptResult.problems, ...manuscriptResult.index.diagnostics.map(item => (item.page ? "第 " + item.page + " 页 · " : "") + item.detail)]
                .map((line, i) => <p key={i}>{line}</p>)}
              <ol {...surfaceMotionGroup} aria-label={ct("文书识别出的引用")} className="grid max-h-72 gap-1 overflow-auto">{manuscriptResult.index.citations.map((cite, i) => {
                const saved = savedByOccurrence.get(cite.id)
                const locator = saved?.citationLocator && locatorField(saved.citationLocator)
                return <li key={cite.id} {...surfaceMotionItem(i)}>{i + 1}. {cite.displayText} · {citeLocation(cite, saved?.readingUnit)}{locator && (saved?.citationLocator.kind === "SECTION" || saved?.citationLocator.kind === "INHERITED") && " · " + ct(locator.label) + " " + locator.value} {saved
                  ? <button type="button" className="cite-external-link" onClick={() => void open(saved.id)}>{ct("查看核引")}</button>
                  : ct(" · 未登记")}</li>
              })}</ol>
              {docRows.some(row => !row.extraction || !occurrenceIds.has(row.extraction.id)) && <GalleryButton disabled={busy} onClick={() => void operate(() => selectManuscript(manuscript))}>{ct("查看此文书的全部历史登记")}</GalleryButton>}
            </details>}
            {indexMode && !scanStatus && dockDocument && <GalleryButton variant="back" className="justify-self-start" disabled={busy}
              onClick={() => void operate(() => extractManuscript(dockDocument))}>{t("Re-index the document", "重新提取全文引用")}</GalleryButton>}
            {data && <div className="cite-project-summary">
              <p aria-live="polite">
                {t(`${scopedRows.length} ${scopedRows.length === 1 ? "citation" : "citations"}. ${findings.length} ${findings.length === 1 ? "needs" : "need"} a reviewer. `, `已登记 ${scopedRows.length} 条引用。${findings.length} 项待审阅。`)}{unread > 0 && t(`${unread} not yet checked. `, `${unread} 条尚待核对。`)}
                <span className="cite-summary-tail">
                {findings.length > 0 && t(`${decided} of ${findings.length} decided. `, `已处理 ${decided}／${findings.length} 项。`)}
                <Popover open={active && summaryOpen} onOpenChange={open => { if (active) setSummaryOpen(open) }}>
                <PopoverTrigger ref={summaryInfo} aria-label={ct("核引范围说明")} className="cite-info-trigger"><InfoIcon size={15} /></PopoverTrigger>
                <PopoverContent align="end" finalFocus={active ? summaryInfo : false} aria-label={ct("核引范围说明")} className="cite-info-popover">
                  <p>{t("This host combines deterministic citation extraction and manual source investigation. No compatible model research tool is connected here; opening a source link is not a completed search or support finding.", "本工作台结合确定性引注提取与人工法源调查；目前未接通兼容的模型研究工具。打开查证入口不等于已检索或已确认支持。", "Dieser Prüfplatz verbindet deterministische Zitaterfassung mit manueller Quellenrecherche. Ein kompatibles Modellwerkzeug ist hier nicht angebunden. Ein geöffneter Quellenlink ist weder eine abgeschlossene Suche noch eine festgestellte Stützung.")}</p>
                  <p>{unread > 0 ? unread + " 条引用尚无当前版本的法源支持性判断。" : ct("当前需查源的引用均已有支持性判断。")}</p>
                  <p>{ct("计数来自当前案卷已登记的引用。")}{data.truncated && "当前最多显示 250 条，可按文书查看。"}</p>
                  {readingScope && <p>{ct("已识别正文") + " "}{readingScope.bodyParagraphs}{" " + ct("段、脚注") + " "}{readingScope.footnotes}{" " + ct("项。已略过案头、目录、法源表、签名和证明共") + " "}{readingScope.skippedBlocks}{" " + ct("个区块。")}</p>}
                  {readingScope?.state === "PARTIAL" && <p>{ct("版面范围为部分结果。未读页") + " "}{readingScope.unreadPages.join("、") || "无"}{ct("，未对齐页") + " "}{readingScope.unverifiedPages.join("、") || "无"}{ct("，待确认脚注区") + " "}{readingScope.uncertainNoteBands}{" " + ct("个。")}</p>}
                  <p>{ct("形式项目前核对完整判例引注中多余的「at」。其他引注格式仍需人工检查。")}</p>
                  <GalleryButton type="button"
                    onClick={() => { setShowRegistered(value => !value); setFinding("all"); setTab("citations") }}>
                    {showRegistered ? t("Show findings only", "仅显示核引问题") : t("View all registered citations", "查看全部已登记引用")}
                  </GalleryButton>
                </PopoverContent>
                </Popover></span>
              </p>
            </div>}
          </header>
          <div className="cite-project-tabs">
            <TabsList variant="line" aria-label={t("Cite check workspace", "核引工作区")}>
              <TabsTrigger value="citations" disabled={busy}>{t("Findings", "核引发现")}</TabsTrigger>
              <TabsTrigger value="materials" disabled={busy}>{t("Sources", "法源")}</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="materials" className="pt-1">
            <CiteSources rows={scopedRows} marks={markById} materials={materials} canEdit={Boolean(data?.canWrite) && !busy} targetCitationId={targetCitationId}
              onRead={(material, focusTargetId) => setOpenMaterial({ material, focusTargetId })} onOpen={id => { setTab("citations"); void open(id) }}
              onBind={indexMode ? (rows, source, label) => setBinding({ rows, source, label }) : undefined}
              onEdit={(id, bindingDocumentId) => void operate(async () => {
                const current = await readDetail(id)
                if (current.canWrite && current.current) setEditor({ bindingDocumentId })
              })} />
          </TabsContent>
          <TabsContent value="citations" className="grid gap-3 pt-1">
            <div className="cite-project-toolbar">
              <GallerySegments aria-label={t("Finding categories", "问题类别")}>
                {[...findingFilters, ...(order === "document" ? [{ value: "look" as const, label: "值得留意", english: "Worth a look" }] : [])].map(({ value, label, english }) => {
                  const count = value === "all" ? (showRegistered ? scopedRows.length : findings.length + (order === "document" ? totalHints : 0))
                    : value === "look" ? totalHints : findings.filter(row => primaryFinding(row)?.kind === value).length
                  if (value !== "all" && !count) return null
                  return <GalleryButton key={value} variant="segment" data-finding={value}
                    aria-pressed={finding === value} onClick={() => setFinding(value)}>{t(english, label)} {count}</GalleryButton>
                })}
              </GallerySegments>
              <GallerySelect label={t("Sort findings", "核引排序")} value={order} variant="sort"
                choices={[{ value: "priority", label: t("Worst first", "问题优先") },
                  { value: "document", label: t("Document order", "文书顺序"), disabled: !dockId || !markState?.result },
                  { value: "undecided", label: t("Undecided only", "仅未决定") }]}
                onChange={value => { if (value !== "document" && finding === "look") setFinding("all"); setOrder(value as typeof order) }} />
              <GalleryButton ref={filterButton} type="button" variant="icon" title={t("Search and filter", "检索与筛选")} aria-label={t("Search and filter", "检索与筛选")}
                aria-expanded={showFilters} aria-controls="cite-advanced-filters" onClick={() => setShowFilters(value => !value)}><SearchIcon /></GalleryButton>
            </div>
            {showFilters && <div id="cite-advanced-filters" className="flex flex-wrap items-center gap-2">
              <Input ref={searchInput} type="search" aria-label={ct("查找法源条目")} placeholder={ct("搜索法源条目")} value={search}
                onChange={event => setSearch(event.target.value)} className="w-full" />
              <GallerySelect label={ct("文书筛选")} value={manuscript || "all"} className="max-w-full"
                choices={[{ value: "all", label: ct("全部文书") }, ...materials.map(item => ({ value: item.id, label: item.name + " · V" + item.version }))]}
                onChange={selected => void operate(() => selectManuscript(selected === "all" ? "" : selected))} />
              <GallerySelect label={ct("处理筛选")} value={decision || "all"}
                choices={[{ value: "all", label: ct("全部处理状态") }, ...Object.entries(citeDecision).map(([value, label]) => ({ value, label: ct(label) }))]}
                onChange={value => setDecision(value === "all" ? "" : value)} />
            </div>}
            {(finding !== "all" || order === "undecided" || query || decision) && <p className="text-xs text-muted-foreground" role="status">{ct("显示") + " "}{groups.reduce((sum, group) => sum + group.rows.length, 0)}／{showRegistered ? scopedRows.length : findings.length + (order === "document" ? totalHints : 0)}{" " + ct("项")}</p>}
            {data?.truncated && <p role="status">{ct("当前列表仅显示前 250 条。请按文书查阅。")}</p>}
            {!data && !error && <p role="status">{ct("正在读取核引…")}</p>}
            {data && !items.length && !hints.length && <p className="text-muted-foreground">{finding === "form"
              ? ct("当前范围没有已记录的引注形式问题。") : data.items.length ? ct("没有符合条件的核引。") : ct("本案暂无核引。请先导入文书和可查法源。")}</p>}
            <div aria-label={t("Citations", "引用条目")} className="cite-result-groups">
              {groups.map((group, index) => group.rows.length > 0 && <section key={index} className="cite-result-group">
                {"label" in group && <h3 data-finding={"kind" in group ? group.kind : undefined}>{t(findingFilters.find(item => item.label === group.label)?.english ?? "Other registered citations", group.label)} <span>{group.rows.length}</span></h3>}
                <ul {...surfaceMotionGroup}>{group.rows.map(({ row, issue, hint }, rowIndex) => {
                  const asWritten = citationAsWritten(row, markById.get(row.id)?.text)
                  return <li key={row.id + (hint?.code ?? "")} {...surfaceMotionItem(rowIndex)}>
                  <button type="button" id={hint ? "cite-hint-" + row.id + hint.code : "cite-row-" + row.id}
                    disabled={busy || !row.authority} className="cite-result-row" title={asWritten}
                    aria-label={asWritten || ct("固定法源已撤回或无权读取")} aria-pressed={row.id === selectedId && (!hint || activeHint === hint.code)}
                    onClick={() => void open(row.id, undefined, [], true, hint?.code)}>
                    <span className="cite-result-page">{preventSplitNumber(row.extraction?.ranges?.[0] ? citeLocation(row.extraction.ranges[0], row.readingUnit, language)
                      : readingLocation(markById.get(row.id)?.page ? "第 " + markById.get(row.id)?.page + " 页" : "—", row.readingUnit, language))}</span>
                    <span className="cite-result-name">
                      <span>{hint ? t(hint.code === "typeface-case-roman" ? "Case name appears in roman type" : "Review the strength of this wording", hint.label)
                        : issue ? t(englishFinding[issue.rank], issue.label) : row.needsSource === false ? t("Procedural mention only", "仅作程序性提及")
                          : row.lookup === "FIXED" && row.quote === "UNREAD" ? t("Source excerpt needs rechecking", "固定引文待重读")
                            : needsCiteCheck(row) ? t("Not yet checked", "待核对") : t("Check recorded", "已记录核对结果")}</span>
                      <span className="cite-result-citation">{(issue || hint ? findingAuthority(row, asWritten) : asWritten) || ct("固定法源已撤回或无权读取")}</span>
                      {row.checked && <AutomaticSummary row={row.checked} />}
                      {row.machineReading && <span>Goose · {t(englishSupport[row.machineReading.state], citeSupport[row.machineReading.state])} · {t("Human review", "人工")} {t(englishDecision[row.decision ?? "PENDING"], citeDecision[row.decision ?? "PENDING"])}</span>}
                    </span>
                    {row.decision && row.decision !== "PENDING" && <UnderstudyStatus>{t(englishDecision[row.decision], citeDecision[row.decision])}</UnderstudyStatus>}
                  </button>
                </li>})}</ul>
              </section>)}
              {order !== "document" && hints.length > 0 && <details className="cite-result-group cite-record-disclosure" open={lookOpen} onToggle={event => setLookOpen(event.currentTarget.open)}>
                <summary>{ct("值得留意") + " "}<span>{hints.length}</span></summary>
                <ul {...surfaceMotionGroup}>{hints.map(({ row, hint }, index) => <li key={row.id + hint.code} {...surfaceMotionItem(index)}>
                  <button type="button" id={"cite-hint-" + row.id + hint.code} className="cite-result-row" disabled={busy || !row.authority}
                    title={citationAsWritten(row, markById.get(row.id)?.text)}
                    aria-pressed={row.id === selectedId && activeHint === hint.code} onClick={() => void open(row.id, undefined, [], true, hint.code)}>
                    <span className="cite-result-page">{hint.ranges[0] && preventSplitNumber(citeLocation(hint.ranges[0], row.readingUnit))}</span>
                    <span className="cite-result-name"><span>{hint.label}</span><span className="cite-result-citation">{findingAuthority(row, citationAsWritten(row, markById.get(row.id)?.text))}</span></span>
                  </button></li>)}</ul></details>}
            </div>
          </TabsContent>
        </>}
      </Tabs>
    </div>
    {openMaterial && <CaseMaterialReader matterId={matter.id} material={openMaterial.material} returnFocusTargetId={openMaterial.focusTargetId} onClose={() => setOpenMaterial(undefined)} />}
    {binding && <CiteSourceBinding matterId={matter.id} binding={binding} rows={scopedRows} onClose={() => setBinding(undefined)} onSaved={() => reload()} />}
    {goose && dockDocument && <CiteGooseBatch matterId={matter.id} manuscript={dockDocument} rows={scopedRows} onClose={() => setGoose(false)}
      onOpen={id => { setTab("citations"); void open(id) }} onUpdated={() => reload()} />}
    {detail && !editor && <CiteDetail matterId={matter.id} detail={detail} activeHint={activeHint} position={position} count={steps.length} busy={busy}
      draft={draft} error={detailError} documentEdge={dockOpen ? documentEdge : undefined}
      also={walk.filter(row => row.id !== selectedId && related.includes(row.id))} automatic={walk.find(row => row.id === selectedId)}
      onOpenRelated={id => void open(id, undefined, related, false)} onChange={value => {
        setDetailError("")
        setDraft(value.state === detail.entry.decision.state && value.note === detail.entry.decision.note ? undefined : value)
      }} onDiscard={() => { setDraft(undefined); setDetailError("") }} onSave={() => void operate()}
      onPrevious={previous && (() => void open(previous.row.id, undefined, [], true, previous.hint?.code))}
      onNext={next && (() => void open(next.row.id, undefined, [], true, next.hint?.code))}
      onShowManuscript={dockPdf && dockFocus?.page && dockHidden ? () => { setRevealInPdf(value => value + 1); setDockHidden(false) } : undefined}
      onShowSource={detail.current && detail.entry.lookup.state === "NOT_FOUND" && scopedRows.some(row => row.authority && row.id === detail.id)
        ? () => void operate(() => { setDetail(undefined); setTab("materials", detail.id) }) : undefined}
      onClose={() => void operate(() => setDetail(undefined))} onEdit={() => void operate(() => setEditor("edit"))}
      finalFocus={() => document.querySelector<HTMLElement>("[data-cite-source-target]") ?? (activeHint ? document.getElementById("cite-hint-" + detail.id + activeHint) : null) ?? document.getElementById("cite-row-" + detail.id) ?? document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ?? searchInput.current ?? filterButton.current ?? false}
      onRevision={revision => void open(detail.id, revision)} />}
    {editor && <CiteCheckEditor matterId={matter.id} materials={materials} detail={editor === "new" ? undefined : detail}
      bindingDocumentId={typeof editor === "object" ? editor.bindingDocumentId : undefined}
      canConfirm={data?.canConfirm ?? false} onClose={() => {
        if (typeof editor === "object") setDetail(undefined)
        setEditor(undefined)
      }} onSaved={async id => {
        await Promise.all([readDetail(id), reload()])
        if (typeof editor === "object") setDetail(undefined)
        setRevealInPdf(value => value + 1)
        setShowIndex(false)
        setEditor(undefined)
      }} />}
  </UnderstudySurface></CiteWorkspaceActiveContext.Provider>
}
