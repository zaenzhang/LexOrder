// Direct port from later Goose 70bc32b2; only host imports adapted.
import { Section, surface } from "./section"
import type { CardSpread } from "./data"
import { useMemo, useRef, useState, type ReactNode } from "react"
import { FileTextIcon, ListPlusIcon, PlusIcon, ScanTextIcon, SearchIcon } from "lucide-react"
import { useWorkbenchLanguage } from "./language"
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { UnderstudyStatus } from "@/lexorder/tauri-workbench/understudy"
import { WorkbenchPage } from "./workbench-page"
import { EmptyState } from "./empty-state"
import { engineMessageText, toMessageLocale } from "./message-copy"
import type {
  ChronologyFixedMaterial, ChronologyMaterialStatusRow, ChronologyPrimaryAction, ChronologyPrimaryResponse, ChronologySummary,
  ChronologyViewListItem, ChronologyViewListResponse,
  ChronologyManagerMaterial,
} from "./contracts"
import type { ChronologyLanding } from "./contracts"
import { InfoTip } from "./section"
import { UsageRestricted } from "./usage-restricted"
import { conflictBasisText } from "./conflict-basis"
import { NotEnabled, ReasonDialog, type ReasonRequest } from "./dialogs"
import { materialKey, modeNames, scopeText } from "./rules"
import { factCountText, materialCountText, materialPhase, rowSkipped, type MaterialPhase } from "./material-tally"
import type { Attention, ReviewFlag } from "./data"

export type ChronologyTarget = { chronologyId: string; viewId?: string; show?: ChronologyLanding; eventId?: string }
export type ManagerMaterial = ChronologyManagerMaterial & {
  /** Known to hold no readable text (from a read or a stopped extraction); the engine's read state alone does not say so. */
  noText?: boolean
  /** The engine's use notice for a material marked as disclosed or confidential. */
  usageNotice?: string }
export type ReviewItem = Attention & { title: string; date: string; materialName: string; related: { eventId: string; title: string; date: string }[]
  /** Where each side of a comparison is recorded, as the engine names it. */
  sources?: readonly ReviewSource[] }
export type ReviewSource = { name: string; page?: number; paragraph?: number }
export type ManagerActions = {
  open(target: ChronologyTarget): void
  newTopic?(): void
  editTopic?(view: ChronologyViewListItem): void
  setPrimary?(chronologyId: string, action: ChronologyPrimaryAction, reason: string): Promise<boolean>
  read?(rows: readonly ManagerMaterial[]): void
  scope?(row: ManagerMaterial, included: boolean, reason: string): Promise<boolean>
  ocr?(row: ManagerMaterial): void
  openMaterial?(row: ManagerMaterial): void
  ack?(item: ReviewItem, reason: string): Promise<boolean>
}

type MaterialGroup = "todo" | "read" | "skipped" | "off" | "all"
type Sort = "recent" | "review"

const groupOf = (phase: MaterialPhase): Exclude<MaterialGroup, "all"> | null =>
  phase === "extracted" ? "read" : phase === "superseded" ? null : phase
export const liveCount = (summary: ChronologySummary) => summary.allCounts.total - summary.allCounts.rejected

function progress(row: ChronologyMaterialStatusRow) {
  const done = row.coverage.reduce((sum, item) => sum + item.completedItems, 0), total = row.coverage.reduce((sum, item) => sum + item.totalItems, 0)
  return total ? { done, total } : null
}

function Count({ value, label, onClick, testId }: { value: number; label: string; onClick?(): void; testId?: string }) {
  const body = <><b className="font-semibold tabular-nums text-foreground">{value}</b> {label}</>
  return onClick ? <button type="button" data-testid={testId} onClick={onClick}
    className="!min-h-0 rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring">{body}</button>
    : <span data-testid={testId} className="text-sm text-muted-foreground">{body}</span>
}

function Chip({ value, label, tone, onClick, testId }: { value: number; label: string; tone: string; onClick(): void; testId: string }) {
  return <button type="button" data-testid={testId} onClick={onClick}
    className="inline-flex min-h-8 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
    <span className="size-2 rounded-full" style={{ background: tone }} aria-hidden /><b className="tabular-nums">{value}</b>{label}</button>
}


function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange(value: T): void; options: readonly (readonly [T, string])[]; label: string }) {
  return <div role="group" aria-label={label} className="inline-flex overflow-hidden rounded-md border border-border">
    {options.map(([id, text]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
      className="!min-h-7 px-2.5 text-xs hover:bg-muted aria-pressed:bg-accent aria-pressed:font-semibold">{text}</button>)}
  </div>
}

/** The fact-chronology manager: what needs doing, the case chronology and its topics, older chronologies, material inclusion and re-check items. */
export type ChronologyManagerPageProps = {
  active?: boolean
  caseTitle: string
  primary: ChronologyPrimaryResponse
  /** `null`: topics are not enabled on this engine. */
  views: ChronologyViewListResponse | null
  /** `null`: material inclusion is not enabled on this engine. */
  materials: readonly ManagerMaterial[] | null
  /** Why reading or listing materials is off: setup still missing (e.g. a model), the check is running, or the installed tool predates R20. */
  materialsOff?: "setup" | "checking" | "version"
  /** The latest extraction that finished: materials it read count as read even while their drafts wait for review. */
  latestRunId?: string | null
  /** Drafts of the case fact base still waiting for review. */
  drafts?: number
  /** Dated positions per card id (chronology or view), for the card histograms; absent while loading. */
  spreads?: Readonly<Record<string, CardSpread>>
  /** `null` while the cross-check list is still being read. */
  reviews: readonly ReviewItem[] | null
  /** A failed cross-check read, with its retry. */
  reviewsStatus?: ReactNode
  reviewsRefreshing?: boolean
  canAck: boolean
  /** Locally remembered “last opened” times, keyed by chronology or view id. */
  opened: Readonly<Record<string, number>>
  readStatus?: ReactNode; notice?: ReactNode; busy?: boolean
  on: ManagerActions
}

export function ChronologyManagerPage({ active = true, caseTitle, primary, views, materials, materialsOff = "version", latestRunId, drafts = 0, spreads, reviews, reviewsStatus, reviewsRefreshing = false, canAck, opened, readStatus, notice, busy = false, on }: ChronologyManagerPageProps) {
  const { t, language, locale } = useWorkbenchLanguage()
  const [sort, setSort] = useState<Sort>("recent")
  const [group, setGroup] = useState<MaterialGroup>("todo")
  const [query, setQuery] = useState("")
  const [dialog, setDialog] = useState<ReasonRequest | null>(null)
  const materialsRef = useRef<HTMLElement>(null), reviewsRef = useRef<HTMLElement>(null)
  const key = (labelKey: string, en: string, zh: string) => engineMessageText(labelKey, toMessageLocale(language)) ?? t(en, zh)

  const main = primary.timelines.find(item => item.chronologyId === primary.primaryChronologyId)
  const older = primary.timelines.filter(item => item.chronologyId !== primary.primaryChronologyId)
  const topics = (views?.views ?? []).filter(view => !view.deleted)
  const names = useMemo(() => new Map((materials ?? []).map(row => [materialKey(row.material), row.name])), [materials])
  const materialName = (material: ChronologyFixedMaterial) => names.get(materialKey(material)) ?? material.materialId
  const phases = useMemo(() => new Map((materials ?? []).map(row => [row, materialPhase(row, latestRunId)])), [materials, latestRunId])
  const phaseOf = (row: ManagerMaterial) => phases.get(row) ?? materialPhase(row, latestRunId)
  const todo = (materials ?? []).filter(row => phaseOf(row) === "todo")
  const ocrCount = todo.filter(row => row.readState === "needs_ocr").length
  // One count everywhere: the included materials, with those extraction skips (no readable text) said apart.
  const includedRows = (materials ?? []).filter(row => row.inclusion === "included")
  const includedText = materialCountText(includedRows.length, includedRows.filter(rowSkipped).length, t)
  const counts = { todo: 0, read: 0, skipped: 0, off: 0, all: materials?.length ?? 0 }
  for (const row of materials ?? []) { const g = groupOf(phaseOf(row)); if (g) counts[g]++ }
  const shownGroup: MaterialGroup = group !== "all" && counts[group] === 0 ? "all" : group
  const needle = query.trim().toLowerCase()
  const rows = (materials ?? []).filter(row => needle ? row.name.toLowerCase().includes(needle) : shownGroup === "all" || groupOf(phaseOf(row)) === shownGroup)
  const jump = (ref: React.RefObject<HTMLElement | null>) => {
    const target = ref.current
    if (!target) return
    target.scrollIntoView({ block: "start", behavior: "smooth" }); target.focus({ preventScroll: true })
    target.classList.remove("workbench-arrived"); void target.offsetWidth; target.classList.add("workbench-arrived")
    target.addEventListener("animationend", () => target.classList.remove("workbench-arrived"), { once: true })
  }

  const primaryCard = main && { id: main.chronologyId, name: main.title, total: liveCount(main), needsReview: main.allCounts.needsReview, key: main.allCounts.key, undated: main.allCounts.undated }
  const cards = [
    ...(primaryCard ? [{ ...primaryCard, view: undefined as ChronologyViewListItem | undefined }] : []),
    ...(main ? topics.map(view => ({ id: view.viewId, name: view.name, total: view.counts.total, needsReview: view.counts.needsReview, key: view.counts.key, undated: undefined as number | undefined, view })) : []),
  ].sort((a, b) => sort === "review" ? b.needsReview - a.needsReview : (opened[b.id] ?? 0) - (opened[a.id] ?? 0))
  const target = (card: typeof cards[number], show?: ChronologyLanding): ChronologyTarget => ({ chronologyId: main!.chronologyId, viewId: card.view?.viewId, show })

  const ask = (request: ReasonRequest) => setDialog(request)
  const setPrimary = (item: ChronologySummary, action: ChronologyPrimaryAction) => on.setPrimary && ask({
    title: action === "set" ? key("chronology.setPrimary", "Set as primary case chronology", "设为全案事实库") : action === "archive" ? t("Archive this chronology", "归档这条时间线") : t("Restore from archive", "撤销归档"),
    detail: <><span data-original>{item.title}</span>{action === "set" && <span>{t("New work goes into this chronology. Other chronologies keep their links and open items.", "新工作默认进这条时间线。其他时间线保留原链接和未结事项。")}</span>}</>,
    confirm: action === "set" ? t("Set", "设为全案事实库") : action === "archive" ? t("Archive", "归档") : t("Restore", "撤销归档"),
    defaultReason: action === "set" ? t("Use this chronology as the case fact base", "以这条时间线作为全案事实库")
      : action === "archive" ? t("Open items handled; archive it", "未结事项已处理，归档") : t("Use this chronology again", "重新使用这条时间线"),
    run: reason => on.setPrimary!(item.chronologyId, action, reason),
  })
  const scope = (row: ManagerMaterial, included: boolean) => on.scope && ask({
    title: included ? t("Include this material again", "改回参与") : t("Leave this material out", "设为不参与"),
    detail: <><span data-original>{row.name}</span><span>{included ? t("It joins the reading scope again.", "它重新进入读入范围。")
      : t("Its events stay; events that come only from it get a “source excluded” mark.", "已有事件保留；只来自它的事件会标上“材料已不参与”。")}</span></>,
    confirm: included ? t("Include", "改回参与") : t("Leave out", "设为不参与"), destructive: !included,
    defaultReason: included ? t("Read this material again", "重新纳入这份材料") : t("Not needed for the chronology", "时间线不需要这份材料"),
    run: reason => on.scope!(row, included, reason),
  })
  const flagLabel = (flag: ReviewFlag) => flag === "possible_conflict" ? t("Possible conflict", "可能冲突")
    : flag === "possible_duplicate" ? t("Possible duplicate", "可能重复") : t("New version", "新版本")
  const ackLabel = (flag: ReviewFlag) => flag === "source_superseded" ? key("chronology.flag.ack", "Reviewed again", "已复看") : t("Checked", "已核对")
  const ack = (item: ReviewItem) => on.ack && ask({
    title: ackLabel(item.flag),
    detail: <><span>{item.title}</span><span>{item.flag === "source_superseded"
      ? t("Only this event and this new version are marked; a later version asks again.", "只对这件事和这个新版本记为已复看；再出新版本会重新提示。")
      : t("Only this pair as it reads now is marked; if either event changes, it is asked again.", "只对这两件事的当前内容记为已核对；任一方再变化会重新提示。")}</span></>,
    confirm: ackLabel(item.flag),
    defaultReason: item.flag === "source_superseded" ? t("Checked against the new version", "已对照新版本复看") : t("Checked; both events stay as they are", "已核对，两件事保持不变"),
    run: reason => on.ack!(item, reason),
  })

  // The engine lists one item per pair, so a busy event can appear dozens of times; the lawyer counts events.
  const recheck = reviews ?? []
  const recheckEvents = new Set(recheck.map(item => item.eventId)).size
  const readableRows = todo.filter(row => row.readState !== "needs_ocr")
  const onlyNew = readableRows.every(row => row.inclusion === "not_yet")
  // Chronologies exist but none is the case fact base: the lawyer picks one before anything else is shown as case-wide.
  const choosing = !main && primary.timelines.length > 0
  const choices = [...primary.timelines].sort((a, b) => Date.parse(b.updatedAt || "") - Date.parse(a.updatedAt || "") || 0)

  return <WorkbenchPage header={<header className="flex flex-wrap items-start justify-between gap-4 px-8 pt-6">
    <div className="min-w-0">
      {caseTitle && <p data-original className="truncate text-meta text-muted-foreground">{caseTitle}</p>}
      <h1 className="flex items-center gap-1.5 font-heading text-2xl font-normal tracking-tight">{t("Fact chronology", "事实时间线")}
        <InfoTip text={t("One fact base per case. Topics are saved views of it: confirming, editing or rejecting in any of them updates all.", "每个案件一个事实库。专题是它的视图：在任何一条里确认、修改或驳回，其他时间线同步。")} /></h1>
      {main && <p className="mt-1 flex gap-3 text-sm text-muted-foreground"><span>{t("Facts ", "事实 ")}<b className="tabular-nums text-foreground">{liveCount(main)}</b>{t("", " 件")}</span>
        {drafts > 0 && <span data-testid="primary-drafts">{t(`${drafts} ${drafts === 1 ? "draft" : "drafts"} to review`, `${drafts} 件草稿待审`)}</span>}
        {materials && <span data-testid="included-materials">{includedText}</span>}</p>}
    </div>
    {main && <div className="flex flex-wrap items-center gap-2">{views ? <Button onClick={on.newTopic} disabled={busy || !on.newTopic}><ListPlusIcon />{t("New topic", "新建专题")}</Button>
      : <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">{t("Topics", "专题")}<NotEnabled /></span>}</div>}
  </header>}
    workspaceClassName="grid content-start gap-6 px-8 pb-10" data-page-view="chronology-manager">
    {readStatus}
    {notice}
    {choosing && <section aria-labelledby="chronology-choose-title" data-testid="chronology-choose-primary"
      className={surface("md", "mx-auto grid w-full max-w-2xl gap-3")}>
      <p id="chronology-choose-title" className="text-center text-base font-medium">
        {t("This case has no case fact base yet. Choose a chronology to be the case’s fact base.", "本案还没有全案事实库，选一条时间线作为全案事实库")}</p>
      <p className="text-center text-sm text-muted-foreground">{t("Open one to look at its events first. The others are kept with their links and open items.", "可以先打开看看里面的事件。其他时间线保留原链接和未结事项。")}</p>
      <ul className="divide-y divide-border rounded-md border border-border">
        {choices.map((item, index) => <li key={item.chronologyId} className="flex flex-wrap items-center gap-3 px-4 py-2.5" data-choice={item.chronologyId}>
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className="flex min-w-0 items-center gap-2"><span data-original className="truncate text-sm font-medium" title={item.title}>{item.title}</span>
              {index === 0 && choices.length > 1 && <UnderstudyStatus tone="info">{t("Recommended", "推荐")}</UnderstudyStatus>}</span>
            <span className="text-meta text-muted-foreground">{t(`${liveCount(item)} events`, `事实 ${liveCount(item)} 件`)}
              {(primary.unresolvedCounts[item.chronologyId] ?? 0) > 0 && <> · {t(`${primary.unresolvedCounts[item.chronologyId]} open`, `待处理 ${primary.unresolvedCounts[item.chronologyId]} 件`)}</>}
              {item.updatedAt && !Number.isNaN(Date.parse(item.updatedAt)) && <> · {t("updated ", "更新于 ")}{new Date(item.updatedAt).toLocaleDateString(locale)}</>}</span>
          </span>
          <Button size="sm" variant="ghost" onClick={() => on.open({ chronologyId: item.chronologyId })}>{t("Open", "打开")}</Button>
          {on.setPrimary && <Button size="sm" variant={index === 0 ? "default" : "outline"} disabled={busy} onClick={() => setPrimary(item, "set")}>
            {key("chronology.setPrimary", "Set as case fact base", "设为全案事实库")}</Button>}
        </li>)}
      </ul>
    </section>}

    {main && <div className="flex flex-wrap gap-2" role="group" aria-label={t("Needs attention", "要处理的事")} data-testid="chronology-attention">
      {readableRows.length > 0 && <Chip testId="attention-materials" value={readableRows.length} label={onlyNew ? t(" new materials to read", "份新材料待读入") : t(" materials to read", "份材料待读入")} tone="var(--info)" onClick={() => { setGroup("todo"); setQuery(""); jump(materialsRef) }} />}
      {ocrCount > 0 && <Chip testId="attention-ocr" value={ocrCount} label={t(" need text recognition", "份需识别文字")} tone="var(--warning)" onClick={() => { setGroup("todo"); setQuery(""); jump(materialsRef) }} />}
      {main.allCounts.needsReview + drafts > 0 && <Chip testId="attention-review" value={main.allCounts.needsReview + drafts} label={t(" to review", "件待审")} tone="var(--warning)" onClick={() => on.open({ chronologyId: main.chronologyId, show: "review" })} />}
      {views && topics.length > 0 && views.outsideCount > 0 && <Chip testId="attention-outside" value={views.outsideCount} label={key("chronology.outside", " outside every topic", "件当前不在任何专题")}
        tone="var(--muted-foreground)" onClick={() => on.open({ chronologyId: main.chronologyId, show: "outside" })} />}
      {main.allCounts.undated > 0 && <Chip testId="attention-undated" value={main.allCounts.undated} label={t(" without a date", "件无日期")} tone="var(--muted-foreground)" onClick={() => on.open({ chronologyId: main.chronologyId, show: "undated" })} />}
      {reviews === null && !reviewsStatus && <span role="status" className="workbench-shimmer inline-flex items-center text-meta text-muted-foreground" data-testid="attention-recheck-loading">{t("Checking items to cross-check…", "正在读取待核对项…")}</span>}
      {recheck.length > 0 && <Chip testId="attention-recheck" value={recheckEvents} label={t(" to cross-check", "件待核对")} tone="var(--chart-3)" onClick={() => jump(reviewsRef)} />}
      {(main.allCounts.needsReview + drafts > 0 || recheck.length > 0) && <span className="inline-flex items-center"><InfoTip text={t(
        "To review: events and drafts still waiting for your decision (confirm, edit, dispute or reject); the same count as on the whole-case card. To cross-check: possible conflicts, possible duplicates and events whose material has a new version; each is checked on its own and may also be among those to review.",
        "待审：还等你作决定（确认、修改、标争议或驳回）的事件和草稿，与下方全案卡片上的待审同一口径。待核对：可能冲突、可能重复、材料出了新版本的事件，逐项核对；其中有的也在待审里。")} /></span>}
    </div>}

    {!main && !primary.timelines.length && <div className={surface("none")}><EmptyState icon={ListPlusIcon} title={t("No fact chronology for this case yet", "本案还没有事实时间线")}
      detail={t("Read the case materials below; events wait for your review.", "读入下方的案件材料，事件出来后等你复核。")}
      action={on.read && readableRows.length ? { label: t(`Read ${readableRows.length} materials`, `读入 ${readableRows.length} 份材料`), onClick: () => on.read!(readableRows) } : undefined} /></div>}

    {main && <Section id="chronology-timelines" title={t("Timelines", "时间线")}
      tip={t("Counts on each card use the same basis as the list it opens: rejected events are left out.", "卡片上的件数与点进去的列表同口径：不含已驳回的事件。")} actions={<Segmented<Sort> label={t("Sort", "排序")} value={sort} onChange={setSort}
      options={[["recent", t("Recently opened", "最近打开")], ["review", t("Most to review", "待审多的")]]} />}>
      <div {...surfaceMotionGroup} className="workbench-rise grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-3" data-testid="chronology-cards">
        {cards.map((card, index) => <article key={card.id} {...surfaceMotionItem(index)} data-card={card.view ? "topic" : "primary"} className={surface("md", "workbench-lift grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-1.5 hover:border-(--border-strong)")}>
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1"><button type="button" onClick={() => on.open(target(card))} title={card.name} className="!min-h-0 block max-w-full truncate text-left text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
              <span data-original>{card.name}</span></button></div>
            <UnderstudyStatus className="shrink-0" tone={card.view ? "info" : "neutral"}>{card.view ? t(`Topic · ${modeNames[card.view.mode][0]}`, `专题 · ${modeNames[card.view.mode][1]}`) : t("Whole case", "全案")}</UnderstudyStatus>
          </div>
          <p className="line-clamp-2 text-meta text-muted-foreground">{card.view ? scopeText(card.view, t, materialName) : t("Every included material of the case", "本案全部参与材料")}</p>
          {card.view?.focus && <p className="line-clamp-1 text-meta text-muted-foreground">{t("Focus: ", "重点：")}{card.view.focus}</p>}
          {spreads?.[card.id] && main && <CardSpark spread={spreads[card.id]} domain={spreadDomain(spreads[main.chronologyId] ?? spreads[card.id])} drafts={card.view ? 0 : drafts} />}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            {!card.view && drafts > 0
              ? <button type="button" data-testid="card-total" onClick={() => on.open(target(card))}
                className="!min-h-0 rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring">{factCountText(card.total, drafts, t)}</button>
              : <Count testId="card-total" value={card.total} label={t("events", "件")} onClick={() => on.open(target(card))} />}
            <Count testId="card-review" value={card.needsReview + (card.view ? 0 : drafts)} label={t("to review", "待审")} onClick={card.needsReview + (card.view ? 0 : drafts) ? () => on.open(target(card, "review")) : undefined} />
            {!(card.total === 0 && !card.view && drafts > 0) && <>
            <Count testId="card-key" value={card.key} label={t("key", "关键")} onClick={card.key ? () => on.open(target(card, "key")) : undefined} />
            {card.undated !== undefined && <Count testId="card-undated" value={card.undated} label={t("undated", "无日期")} onClick={card.undated ? () => on.open(target(card, "undated")) : undefined} />}</>}
            <span className="flex-1" />
            {card.view && on.editTopic && <Button size="xs" variant="ghost" onClick={() => on.editTopic!(card.view!)}>{t("Edit", "配置")}</Button>}
          </div>
        </article>)}
        {views && on.newTopic && <button type="button" {...surfaceMotionItem(cards.length)} onClick={on.newTopic} disabled={busy}
          className="grid min-h-24 place-items-center rounded-(--radius-lg) border border-dashed border-border text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
          <span className="inline-flex items-center gap-1.5"><PlusIcon className="size-4" aria-hidden />{t("New topic", "新建专题")}</span></button>}
      </div>
    </Section>}

    {main && older.length > 0 && <Section id="chronology-older" title={t("Earlier chronologies", "以前建的时间线")}
      tip={t("Kept with their links and open items. Archive one once its open items are handled; archiving can be undone.", "保留原链接和未结事项。处理完可以归档，归档可以撤销。")}>
      <ul {...surfaceMotionGroup} className={surface("none", "divide-y divide-border overflow-hidden")}>
        {older.map((item, index) => {
          const archived = primary.archivedChronologyIds.includes(item.chronologyId)
          const open = primary.unresolvedCounts[item.chronologyId] ?? 0
          return <li key={item.chronologyId} {...surfaceMotionItem(index)} className="flex flex-wrap items-center gap-3 px-4 py-2.5" data-older={item.chronologyId}>
            <button type="button" onClick={() => on.open({ chronologyId: item.chronologyId })} className="!min-h-0 min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline">
              <span data-original>{item.title}</span></button>
            {archived && <UnderstudyStatus>{key("chronology.archived", "Archived", "已归档")}</UnderstudyStatus>}
            <span className="text-sm text-muted-foreground">{open ? t(`${open} open`, `未结 ${open}`) : t("No open items", "无未结事项")}</span>
            {on.setPrimary && (archived ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPrimary(item, "unarchive")}>{t("Restore", "撤销归档")}</Button>
              : <Button size="sm" variant="ghost" disabled={busy || open > 0} title={open > 0 ? key("chronology.primary.unfinished_items", "Resolve open items first", "这条时间线仍有未结事项，请先处理") : undefined}
                onClick={() => setPrimary(item, "archive")}>{t("Archive", "归档")}</Button>)}
          </li>
        })}
      </ul>
    </Section>}

    {!choosing && <Section id="chronology-materials" sectionRef={materialsRef} title={t("Material inclusion", "材料纳入")}
      tip={t("Materials come from the case. Reading only touches new materials or new versions; existing events and decisions stay. Left-out materials are not read.", "材料来自案件。读入只读新材料或新版本，已有事件和决定不动。“不参与”的材料不读入。")}
      actions={materials && <>
        {readableRows.length > 1 && on.read && main && <Button size="sm" disabled={busy} onClick={() => on.read!(readableRows)}>{t(`Read all ${readableRows.length}`, `读入全部 ${readableRows.length} 份`)}</Button>}
        <span className="relative"><SearchIcon className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label={t("Search materials", "搜索材料")} placeholder={t("Search materials", "搜索材料")} className="h-7 w-44 rounded-md! pl-7 text-sm" value={query} onChange={event => setQuery(event.target.value)} /></span>
        <Segmented<MaterialGroup> label={t("Material groups", "材料分组")} value={shownGroup} onChange={value => { setGroup(value); setQuery("") }}
          options={([["todo", t("To handle", "需处理")], ["read", t("Read", "已读入")], ["skipped", t("Skipped", "已跳过")], ["off", t("Left out", "不参与")], ["all", t("All", "全部")]] as const)
            .filter(([id]) => id === "all" || counts[id] > 0).map(([id, label]) => [id, `${label} ${counts[id]}`] as const)} />
      </>}>
      {materials && !on.read && materialsOff === "setup" && <p className="mb-2 text-sm text-muted-foreground">{t("Reading new material needs a model. Set one up in Settings.", "读入新材料需要先在“设置”里配置模型。")}</p>}
      {!materials ? <p className="flex items-center gap-2 text-sm text-muted-foreground">{materialsOff === "checking" ? t("Checking…", "正在检查…")
        : <><NotEnabled />{t("The installed chronology tool is older; material inclusion needs version 0.2.", "本机的事实时间线工具版本较旧，材料纳入需要 0.2 版。")}</>}</p>
        : <div className={surface("none", "overflow-hidden")}>
          <table className="w-full text-sm" data-testid="chronology-material-table">
            <thead className="border-b border-border text-meta text-muted-foreground"><tr>
              <th className="px-4 py-2 text-left font-normal">{t("Material", "材料")}</th>
              <th className="whitespace-nowrap px-3 py-2 text-left font-normal">{t("Reading", "读入情况")}</th>
              <th className="whitespace-nowrap px-3 py-2 text-right font-normal">{t("Events", "事件")}</th>
              <th className="px-4 py-2" />
            </tr></thead>
            <tbody {...surfaceMotionGroup} className="divide-y divide-border">
              {rows.map((row, index) => <MaterialRow key={materialKey(row.material)} order={index} row={row} busy={busy} canRead
                phase={phaseOf(row)} on={{ ...on, scope: on.scope && ((item, included) => { scope(item, included); return Promise.resolve(true) }) }} />)}
              {!rows.length && <tr><td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">{needle ? t("No material matches", "没有符合的材料") : t("No materials in this group", "这一组没有材料")}</td></tr>}
            </tbody>
          </table>
        </div>}
    </Section>}

    {(recheck.length > 0 || !!reviewsStatus) && <Section id="chronology-recheck" sectionRef={reviewsRef} title={recheckEvents === recheck.length ? t("To cross-check", "待核对") : t(`To cross-check · ${recheckEvents} events, ${recheck.length} pairs`, `待核对 · ${recheckEvents} 件，${recheck.length} 处`)}
      tip={t("New material versions, possible duplicates and possible conflicts. Each is checked on its own; nothing is merged or changed automatically.",
        "材料出了新版本、可能重复、可能冲突的事件。逐项核对，不会自动合并或改动。")}
      actions={!canAck && <NotEnabled />}>
      <span hidden data-refreshing={reviewsRefreshing || undefined} />
      {reviewsStatus}
      {recheck.length > 0 && <ul {...surfaceMotionGroup} className={surface("none", "workbench-rise divide-y divide-border overflow-hidden")} data-testid="chronology-recheck-list">
        {recheck.map((item, index) => <li key={item.flag + item.eventId + item.materialVersionId + (item.comparisonDigest ?? "")} {...surfaceMotionItem(index)} data-flag={item.flag} className="grid grid-cols-[5rem_7rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5">
          <div className="contents">
            <span><UnderstudyStatus tone={item.flag === "possible_conflict" ? "danger" : item.flag === "possible_duplicate" ? "warning" : "info"}>{flagLabel(item.flag)}</UnderstudyStatus></span>
            <span className="tabular-nums text-sm text-muted-foreground">{item.date || t("No date", "无日期")}</span>
            <span className="flex min-w-0 items-center gap-3"><button type="button" className="!min-h-0 min-w-0 flex-1 truncate text-left text-sm hover:underline" onClick={() => main && on.open({ chronologyId: main.chronologyId, eventId: item.eventId })}>{item.title}</button>
            {item.flag === "source_superseded" && <span className="text-meta text-muted-foreground"><span data-original>{item.materialName}</span>{t(" has a new version", " 有新版本")}</span>}</span>
            <span className="flex justify-end">            {canAck && on.ack && <Button size="sm" variant="outline" disabled={busy} onClick={() => ack(item)}>{ackLabel(item.flag)}</Button>}</span>
          </div>
          {item.related.length > 0 && <p className="col-start-3 col-span-2 flex flex-wrap items-center gap-x-2 text-meta text-muted-foreground">
            {item.flag === "possible_conflict" ? t("Conflicts with", "与之冲突：") : t("Same as", "可能同一件：")}
            {item.related.map(other => <button key={other.eventId} type="button" className="!min-h-0 max-w-full truncate text-left text-foreground hover:underline"
              onClick={() => main && on.open({ chronologyId: main.chronologyId, eventId: other.eventId })}>{other.date ? other.date + " · " : ""}{other.title}</button>)}
          </p>}
          {item.flag !== "source_superseded" && !!item.sources?.length && <p className="col-start-3 col-span-2 text-meta text-muted-foreground" data-testid="recheck-sources">
            {t("Sources: ", "出处：")}{item.sources.map((source, index) => <span key={index}>{index ? t("; ", "；") : ""}{t("“", "《")}<span data-original>{source.name}</span>{t("”", "》")}{sourcePlace(source, t)}</span>)}</p>}
          {(() => { const basis = conflictBasisText(item.basis); return basis.zh && <p className="col-start-3 col-span-2 text-meta text-muted-foreground" data-testid="recheck-basis">{t(basis.en, basis.zh, basis.de)}</p> })()}
        </li>)}
      </ul>}
    </Section>}
    <ReasonDialog active={active} request={dialog} onClose={() => setDialog(null)} />
  </WorkbenchPage>
}

function sourcePlace(source: ReviewSource, t: (en: string, zh: string) => string) {
  const parts = [source.page ? t(` page ${source.page}`, `第 ${source.page} 页`) : "", source.paragraph ? t(` paragraph ${source.paragraph}`, `第 ${source.paragraph} 段`) : ""]
  return parts.filter(Boolean).join(t(",", ""))
}

function MaterialRow({ row, phase, busy, canRead, on, order }: { row: ManagerMaterial; phase: MaterialPhase; busy: boolean; canRead: boolean; on: ManagerActions; order: number }) {
  const { t, language } = useWorkbenchLanguage()
  const label = (state: string, en: string, zh: string) => engineMessageText(state, toMessageLocale(language)) ?? t(en, zh)
  const done = progress(row)
  let status: { text: string; tone: "neutral" | "info" | "success" | "warning" }
  if (row.inclusion === "excluded") status = { text: label("chronology.inclusion.excluded", "Left out", "不参与"), tone: "neutral" }
  else if (row.currentSha256 === null) status = { text: t("Could not be read", "读取失败"), tone: "warning" }
  else if (row.inclusion === "superseded") status = { text: label("chronology.inclusion.superseded", "Superseded", "已有新版本"), tone: "neutral" }
  else if (row.readState === "skipped_notice") status = { text: label("chronology.readState.skipped_notice", "Standard notice, skipped", "格式告知书，已跳过"), tone: "neutral" }
  else if (row.noText || phase === "skipped") status = { text: t("No readable text · skipped", "无可读文字，已跳过"), tone: "warning" }
  else if (row.readState === "needs_ocr") status = { text: label("chronology.readState.needs_ocr", "OCR required", "需识别文字"), tone: "warning" }
  else if (row.inclusion === "not_yet") status = { text: t("New, not read", "新加入，未读入"), tone: "info" }
  else if (phase === "extracted") status = { text: t("Extracted; drafts to review", "已提取，草稿待复核"), tone: "info" }
  else status = { text: label("chronology.readState." + row.readState, row.readState, row.readState),
    tone: row.readState === "read" ? "success" : row.readState === "unread" ? "info" : "warning" }
  const read = canRead && on.read && (phase === "todo" && row.readState !== "needs_ocr" || row.inclusion === "included" && row.readState === "skipped_notice")
  return <tr {...surfaceMotionItem(order)} className={row.inclusion === "excluded" || row.inclusion === "superseded" ? "text-muted-foreground" : undefined} data-material={row.material.materialId}>
    <td className="w-3/5 max-w-0 px-4 py-2"><span className="flex min-w-0 items-center gap-2"><span data-original className="min-w-0 truncate" title={row.name}>{row.name}</span>
      {row.usageNotice && <UsageRestricted notice={row.usageNotice} />}</span>
      {row.reason && row.inclusion === "excluded" && <span className="block truncate text-meta text-muted-foreground">{row.reason}</span>}</td>
    <td className="whitespace-nowrap px-3 py-2"><UnderstudyStatus tone={status.tone}>{status.text}</UnderstudyStatus>
      {done && row.readState === "partial" && <span className="ml-2 text-meta tabular-nums text-muted-foreground">{done.done}/{done.total}</span>}</td>
    <td className="px-3 py-2 text-right tabular-nums">{row.inclusion === "included" || row.inclusion === "excluded" ? row.eventCount : "—"}</td>
    <td className="whitespace-nowrap px-4 py-2 text-right"><span className="inline-flex gap-1">
      {read && <Button size="xs" disabled={busy} onClick={() => on.read!([row])}>{row.readState === "skipped_notice" ? t("Extract anyway", "仍然提取") : row.readState === "partial" ? t("Continue", "续读") : t("Read", "读入")}</Button>}
      {row.readState === "needs_ocr" && !on.ocr && <span className="text-meta text-muted-foreground">{t("Text recognition is not connected on this computer", "本机未接通文字识别")}</span>}
      {row.readState === "needs_ocr" && on.ocr && <Button size="xs" variant="outline" disabled={busy} onClick={() => on.ocr!(row)}><ScanTextIcon />{t("Recognise text", "识别文字")}</Button>}
      {(phase === "read" || phase === "extracted") && on.openMaterial && <Button size="xs" variant="ghost" onClick={() => on.openMaterial!(row)}><FileTextIcon />{t("Open", "打开")}</Button>}
      {row.inclusion === "included" && on.scope && <Button size="xs" variant="ghost" disabled={busy} onClick={() => { void on.scope!(row, false, "") }}>{t("Leave out", "不参与")}</Button>}
      {row.inclusion === "excluded" && on.scope && <Button size="xs" variant="ghost" disabled={busy} onClick={() => { void on.scope!(row, true, "") }}>{t("Include again", "改回参与")}</Button>}
    </span></td>
  </tr>
}

const spreadDomain = (spread: CardSpread): [number, number] | null => spread.times.length
  ? [Math.min(...spread.times), Math.max(...spread.times)] : null
const monthDay = (time: number) => new Date(time).toISOString().slice(0, 7)

/** A small event-density histogram on each card, on the whole case’s date range so topics compare at a glance. */
function CardSpark({ spread, domain, drafts }: { spread: CardSpread; domain: [number, number] | null; drafts: number }) {
  const { t } = useWorkbenchLanguage()
  const bins = 32
  const counts = new Array<number>(bins).fill(0)
  if (domain) for (const time of spread.times) {
    const span = domain[1] - domain[0]
    counts[span > 0 ? Math.min(bins - 1, Math.max(0, Math.floor((time - domain[0]) / span * bins))) : Math.floor(bins / 2)]++
  }
  const peak = Math.max(1, ...counts)
  return <div className="mt-1 grid gap-0.5" data-testid="card-spark">
    <div aria-hidden className="flex h-6 items-end gap-px border-b border-border">
      {counts.map((value, index) => <span key={index} className="flex-1 rounded-t-[1px] bg-[color:var(--info)]"
        style={{ height: value ? 3 + value / peak * 21 : 0, opacity: value ? 0.7 : 0 }} />)}
    </div>
    <div className="flex justify-between text-meta tabular-nums text-muted-foreground">
      <span>{domain ? monthDay(domain[0]) : drafts > 0 ? t("Facts appear once drafts are reviewed", "草稿复核后才有事实") : t("No dated events", "没有带日期的事件")}</span>
      {spread.undated > 0 && <span>{t(`${spread.undated} undated`, `无日期 ${spread.undated}`)}</span>}
      <span>{domain ? monthDay(domain[1]) : ""}</span>
    </div>
  </div>
}
