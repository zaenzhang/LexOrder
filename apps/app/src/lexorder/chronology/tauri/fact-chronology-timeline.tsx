// Ported from archive/codex/tauri-archive-20261126, desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/demo/fact-chronology-timeline.tsx. Host imports, live data and locales adapted.
import {
  UnderstudyCard as Card,
} from "@/lexorder/tauri-workbench/understudy"
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react"
import { MinusIcon, PlusIcon } from "lucide-react"
import { useWorkbenchLanguage, type WorkbenchTranslate } from "@/lexorder/tauri-workbench/workbench-language"

import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { TimelineMarkTooltip, TimelineTooltipTrigger, timelineHoverRange } from "./timeline-tooltip"

import {
  eventTypes,
  eventOrder,
  eventTypeName,
  type FactEvent,
} from "./fact-chronology-data"
import {
  centered,
  clampWindow,
  datePosition,
  dateTicks,
  day,
  densityBars,
  displayDay,
  gapLabel,
  hasDate,
  padded,
  rangeKind,
  timeExtent,
  timelineGaps,
  type DatedFact,
  type TimeWindow,
} from "./fact-chronology-scale"

const laneOptions = {
  type: ["By event type", "按事件类型", "Nach Ereignistyp"],
  doc: ["By document", "按材料", "Nach Dokument"],
  actor: ["By actor", "按当事人", "Nach Beteiligten"],
  one: ["Single lane", "单轨", "Eine Spur"],
} as const
type LaneMode = keyof typeof laneOptions

const laneModes: LaneMode[] = ["type", "doc", "actor", "one"]

function buildLanes(events: FactEvent[], mode: LaneMode, documentLabel: (id: string) => string | undefined, t: WorkbenchTranslate) {
  const lanes = new Map<string, FactEvent[]>()
  const add = (lane: string, event: FactEvent) => {
    const members = lanes.get(lane)
    if (members) members.push(event)
    else lanes.set(lane, [event])
  }
  if (mode === "type") {
    const configured = new Set<string>(eventTypes.map(({ id }) => id))
    for (const { id } of eventTypes) {
      for (const event of events) if (event.type === id) add(eventTypeName(id), event)
    }
    for (const event of events)
      if (!configured.has(event.type)) add(eventTypeName(event.type), event)
    return lanes
  }
  if (mode === "one") {
    if (events.length) lanes.set(t("All events", "全部事件", "Alle Ereignisse"), events)
    return lanes
  }

  const keys = (event: FactEvent) => [
    ...new Set(
      mode === "doc"
        ? event.sources
            .map(({ docId }) => documentLabel(docId))
            .filter((label): label is string => Boolean(label))
        : event.actors.filter(Boolean)
    ),
  ]
  const counts = new Map<string, number>()
  for (const event of events)
    for (const key of keys(event)) counts.set(key, (counts.get(key) ?? 0) + 1)
  const top = [...counts]
    .sort((left, right) => right[1] - left[1])
    .slice(0, mode === "doc" ? 12 : 10)
    .map(([key]) => key)
  for (const lane of top)
    for (const event of events) if (keys(event).includes(lane)) add(lane, event)
  for (const event of events)
    if (!keys(event).some((key) => top.includes(key)))
      add(mode === "doc" ? t("Other or no document", "其他或无材料", "Andere / ohne Dokument") : t("Other or no actor", "其他或无当事人", "Andere / ohne Beteiligte"), event)
  return lanes
}

const confidence = { high: 0, medium: 1, low: 2 }

function prioritize(event: FactEvent) {
  const tier = event.review.key
    ? 0
    : event.review.status === "disputed" ||
        hasConflict(event)
      ? 1
      : event.review.status === "confirmed"
        ? 2
        : 3
  const confidenceOrder = event.confidence ? confidence[event.confidence] : 3
  return tier * 100 + confidenceOrder
}

const laneGrid =
  "grid grid-cols-[minmax(0,1fr)] sm:grid-cols-[10.5rem_minmax(0,1fr)]"
const stripe =
  "bg-[repeating-linear-gradient(135deg,transparent_0_5px,var(--border)_5px_6px)]"
const percent = (value: number) => 100 * value + "%"
const hasConflict = (event: FactEvent) =>
  event.dateConflict === true && !event.dateChosen

type Mark = {
  events: DatedFact[]
  x: number
  row: number
  end?: number
  title?: string
}

function layoutLane(members: FactEvent[], view: TimeWindow, width: number) {
  const groups: { events: DatedFact[]; start: number; end: number }[] = []
  const ranges: Mark[] = []
  const points: { event: DatedFact; x: number }[] = []
  for (const event of members.filter(hasDate)) {
    const [start, end] = event.date.range
    if (end <= view[0] || start >= view[1]) continue
    const x = datePosition(start, view) * width
    const to = datePosition(end, view) * width
    if (rangeKind(event) !== "point" && to - x >= 12) {
      ranges.push({
        events: [event],
        x: Math.max(0, x),
        end: Math.min(width, to),
        row: 0,
      })
    } else {
      points.push({ event, x: Math.max(0, Math.min(width, (x + to) / 2)) })
    }
  }
  for (const { event, x } of points.sort((a, b) => a.x - b.x)) {
    const previous = groups.at(-1)
    if (previous && x - previous.end < 16) {
      previous.end = x
      previous.events.push(event)
    } else groups.push({ events: [event], start: x, end: x })
  }
  const center = ({ start, end }: (typeof groups)[number]) => (start + end) / 2
  const radius = (count: number) => Math.max(12, (String(count).length * 8 + 12) / 2)
  const packed: typeof groups = []
  for (const group of groups) {
    let current = group
    let previous = packed.at(-1)
    while (previous && center(current) - center(previous) < radius(current.events.length) + radius(previous.events.length) + 2) {
      packed.pop()
      previous.end = current.end
      previous.events.push(...current.events)
      current = previous
      previous = packed.at(-1)
    }
    packed.push(current)
  }
  const marks: Mark[] = packed.map(({ events, start, end }) => ({
    events,
    x: (start + end) / 2,
    row: 0,
  }))
  const occupied = marks.map(({ x, events }) => [
    x - radius(events.length),
    x + radius(events.length),
  ])
  const labeled = marks
    .filter(({ events }) => events.length === 1)
    .sort(
      (a, b) =>
        Number(b.events[0].review.key) - Number(a.events[0].review.key) ||
        a.x - b.x
    )
  for (const mark of labeled) {
    const title = mark.events[0].title
    const left = mark.x + 15
    const right = left + Math.min(30, title.length) * 6.4 + 10
    if (
      right >= width - 4 ||
      occupied.some(([a, b]) => a < right && b > left)
    )
      continue
    mark.title = title.length > 30 ? title.slice(0, 29).trimEnd() + "…" : title
    occupied.push([left, right])
  }
  const rowEnds: number[] = []
  for (const mark of ranges.sort((a, b) => a.x - b.x)) {
    let row = rowEnds.findIndex((end) => end + 4 <= mark.x)
    if (row < 0)
      row =
        rowEnds.length < 6
          ? rowEnds.length
          : rowEnds.indexOf(Math.min(...rowEnds))
    rowEnds[row] = mark.end!
    mark.row = row + Number(marks.length > 0)
  }
  const rows = Math.max(1, Number(marks.length > 0) + rowEnds.length)
  return { marks: [...marks, ...ranges], rows }
}

const statusKey = [
  {
    label: "待复核",
    english: "Needs review",
    german: "Offen",
    shape: "rounded-full border-2 border-current bg-current/15",
  },
  { label: "已采用", english: "Included", german: "Übernommen", shape: "rounded-full bg-current" },
  { label: "有争议", english: "Disputed", german: "Umstritten", shape: "rounded-full border-2 border-current " + stripe },
  {
    label: "近似日期",
    english: "Approximate",
    german: "Ungefähr",
    shape: "rotate-45 rounded-xs border-2 border-current bg-current/25",
  },
  {
    label: "月、季度或年",
    english: "Month, quarter or year",
    german: "Monat, Quartal oder Jahr",
    shape: "w-6 rounded-full border border-current bg-current/20",
  },
  { label: "起止日期", english: "Start to end", german: "Zeitraum", shape: "h-1.5! w-6 rounded-full bg-current" },
  { label: "日期冲突", english: "Date conflict", german: "Datumswiderspruch", shape: "size-2! rounded-full bg-warning" },
  {
    label: "关键事实",
    english: "Key event",
    german: "Schlüsselereignis",
    shape: "size-4! rounded-full border-2 border-current bg-current/25",
  },
]

type Drag = { id: number; startX: number; view: TimeWindow }

export function ChronologyTimeline({
  events,
  typeCounts,
  selected,
  onSelect,
  onHighlight,
  onCluster,
  selectedTypes,
  onType,
  documentLabel,
}: {
  events: FactEvent[]
  typeCounts: ReadonlyMap<string, number>
  selected: string | undefined
  onSelect: (event: FactEvent, trigger?: HTMLElement) => void
  onHighlight: (id: string) => boolean | Promise<boolean>
  onCluster: (events: FactEvent[], trigger: HTMLElement) => void
  selectedTypes: string[]
  onType: (type: string) => void
  documentLabel: (id: string) => string | undefined
}) {
  const { locale, t } = useWorkbenchLanguage()
  const language = locale === "zh" ? "zh-CN" : locale
  const [mode, setMode] = useState<LaneMode>("type")
  const [showAll, setShowAll] = useState(false)
  const [width, setWidth] = useState(720)
  const [positioned, setPositioned] = useState<{
    key: string
    view: TimeWindow
  }>()
  const [dragging, setDragging] = useState(false)
  const [focusRequest, setFocusRequest] = useState<{ id: string }>()
  const overview = useRef<HTMLDivElement>(null)
  const plot = useRef<HTMLDivElement>(null)
  const focusedMark = useRef<HTMLButtonElement | null>(null)
  const overviewDrag = useRef<number | null>(null)
  const plotDrag = useRef<Drag | null>(null)
  const motion = useRef(0)
  const [plotInset, setPlotInset] = useState(0)
  const dated = events.filter(hasDate)
  const undated = events.filter((event) => !hasDate(event))
  const hasDates = dated.length > 0
  const extent = hasDates ? timeExtent(dated) : undefined
  const key = extent?.join("/")
  const fit = extent && padded(extent, 0.06)
  const view = positioned && positioned.key === key ? positioned.view : fit
  const mini = extent && padded(extent, 0.02)
  const ordered = [...dated].sort(eventOrder)
  const gaps = extent ? timelineGaps(ordered, extent) : []
  const density = mini ? densityBars(dated, mini, width) : []
  const summary = [...dated]
    .sort((a, b) => prioritize(a) - prioritize(b) || eventOrder(a, b))
    .slice(0, 20)
  const chosen = dated.find((event) => event.id === selected)
  const pinned = !showAll && chosen && !summary.includes(chosen)
  const plotted = showAll
    ? ordered
    : [...summary, ...(pinned ? [chosen] : [])].sort(eventOrder)
  const lanes = [...buildLanes(plotted, mode, documentLabel, t)]
  const laneLayouts = view ? lanes.map(([name, members]) => ({ name, members, ...layoutLane(members, view, width) })) : []
  const visibleMarks = laneLayouts.flatMap(lane => lane.marks)
  const tabStop = visibleMarks.find(mark => mark.events.some(event => event.id === selected)) ?? visibleMarks[0]
  const ticks = view ? dateTicks(view, width, language) : { major: [], minor: [] }
  const span = view ? view[1] - view[0] : 0
  const windowLeft = mini && view ? Math.max(0, datePosition(view[0], mini)) : 0
  const windowRight =
    mini && view ? Math.min(1, datePosition(view[1], mini)) : 0
  const windowWidth = Math.min(1, Math.max(6 / width, windowRight - windowLeft))
  const visibleLeft = Math.min(1 - windowWidth, windowLeft)

  useEffect(() => {
    const node = overview.current
    const chart = plot.current
    if (!node || !chart) return
    const measure = () => {
      setWidth(Math.max(1, node.clientWidth))
      setPlotInset(chart.offsetWidth - chart.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    observer.observe(chart)
    return () => observer.disconnect()
  }, [hasDates])

  useEffect(() => () => cancelAnimationFrame(motion.current), [key])

  const revealChosen = useEffectEvent(() => {
    if (chosen) revealDate(chosen)
  })
  useEffect(() => { revealChosen() }, [chosen?.id])

  useLayoutEffect(() => {
    const previous = focusedMark.current
    if (!previous || previous.isConnected || document.activeElement !== document.body) return
    const ids = previous.dataset.factMark?.split(" ") ?? []
    const id = selected && ids.includes(selected) ? selected : ids[0]
    const marks = plot.current
      ? [...plot.current.querySelectorAll<HTMLButtonElement>("[data-fact-mark]")]
      : []
    const replacement = (id
      ? marks.find(mark => mark.dataset.factMark?.split(" ").includes(id))
      : undefined) ?? marks.find(mark => mark.tabIndex === 0)
    focusedMark.current = replacement ?? null
    replacement?.focus({ preventScroll: true })
  })

  useEffect(() => {
    if (!focusRequest || !plot.current) return
    const frame = requestAnimationFrame(() => {
      const scroller = plot.current
      const mark = scroller && [...scroller.querySelectorAll<HTMLButtonElement>("[data-fact-mark]")]
        .find(node => node.dataset.factMark?.split(" ").includes(focusRequest.id))
      if (!scroller || !mark) return
      const viewport = scroller.getBoundingClientRect()
      const rect = mark.getBoundingClientRect()
      if (rect.top < viewport.top) scroller.scrollTop += rect.top - viewport.top - 8
      else if (rect.bottom > viewport.bottom) scroller.scrollTop += rect.bottom - viewport.bottom + 8
      mark.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [focusRequest])

  function moveTo(next: TimeWindow, animate = false) {
    if (!extent || key === undefined || !view) return
    const to = clampWindow(next, extent)
    cancelAnimationFrame(motion.current)
    if (
      !animate ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setPositioned({ key, view: to })
      return
    }
    const from = view
    const extentKey = key
    let start: number | undefined
    function step(now: number) {
      start ??= now
      const elapsed = Math.min(1, (now - start) / 260)
      const progress = 1 - (1 - elapsed) ** 3
      setPositioned({
        key: extentKey,
        view: [
          from[0] + (to[0] - from[0]) * progress,
          from[1] + (to[1] - from[1]) * progress,
        ],
      })
      if (elapsed < 1) motion.current = requestAnimationFrame(step)
    }
    motion.current = requestAnimationFrame(step)
  }

  function zoom(factor: number, anchor = 0.5, animate = true) {
    if (!view) return
    const time = view[0] + span * anchor
    const nextSpan = span * factor
    moveTo([time - nextSpan * anchor, time + nextSpan * (1 - anchor)], animate)
  }

  function revealDate(event: DatedFact) {
    if (!view) return
    const [start, end] = event.date.range
    if (start < view[0] + span * 0.04 || start > view[1] - span * 0.04) {
      moveTo(centered((start + Math.min(end, start + span / 2)) / 2, span))
    }
  }

  async function highlightNeighbor(direction: -1 | 1) {
    if (!view || !plotted.length) return
    const at = plotted.findIndex(event => event.id === selected)
    const index = at < 0 ? (direction === 1 ? 0 : plotted.length - 1)
      : Math.max(0, Math.min(plotted.length - 1, at + direction))
    const target = plotted[index]
    if (!await onHighlight(target.id)) return
    revealDate(target)
    setFocusRequest({ id: target.id })
  }

  function moveOverview(event: PointerEvent<HTMLDivElement>) {
    if (!mini) return
    const box = event.currentTarget.getBoundingClientRect()
    const portion = Math.max(
      0,
      Math.min(1, (event.clientX - box.left) / box.width)
    )
    moveTo(centered(mini[0] + portion * (mini[1] - mini[0]), span))
  }

  function finishOverview(event: PointerEvent<HTMLDivElement>) {
    if (overviewDrag.current === event.pointerId) overviewDrag.current = null
  }

  function finishPlot(event: PointerEvent<HTMLDivElement>) {
    if (plotDrag.current?.id !== event.pointerId) return
    plotDrag.current = null
    setDragging(false)
  }

  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (!view) return
    const track = plot.current?.querySelector("[data-fact-lane-track]")
    if (!track) return
    const box = track.getBoundingClientRect()
    if (event.clientX < box.left || event.clientX > box.right) return
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault()
      const anchor = Math.max(
        0,
        Math.min(1, (event.clientX - box.left) / box.width)
      )
      zoom(Math.exp(event.deltaY * 0.0022), anchor, false)
    } else if (
      event.shiftKey ||
      Math.abs(event.deltaX) > Math.abs(event.deltaY)
    ) {
      event.preventDefault()
      const delta =
        (((Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY) *
          (event.deltaMode === 1 ? 16 : 1)) /
          box.width) *
        span
      moveTo([view[0] + delta, view[1] + delta])
    }
  })
  useEffect(() => {
    const node = plot.current
    if (!node) return
    const listener = (event: WheelEvent) => onWheel(event)
    node.addEventListener("wheel", listener, { passive: false })
    return () => node.removeEventListener("wheel", listener)
  }, [hasDates])

  function openMark(mark: Mark, trigger: HTMLElement) {
    if (mark.events.length === 1) {
      onSelect(mark.events[0], trigger)
      return
    }
    const group = timeExtent(mark.events)
    const distance = group[1] - group[0]
    const target = Math.max(
      2 * day,
      Math.min(span / 2.5, distance + 2 * Math.max(day, 0.6 * distance))
    )
    if ((distance > 1.5 * day || span > 6 * day) && target < span * 0.98) {
      moveTo(centered((group[0] + group[1]) / 2, target), true)
    } else onCluster([...mark.events].sort(eventOrder), trigger)
  }

  return (
    <Card className="min-w-0 overflow-hidden py-4">
      <CardContent className="grid gap-3 px-3 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
            <h2 className="font-semibold">{t("Timeline", "事实时间轴", "Zeitachse")}</h2>
            {hasDates && (
              <span
                aria-live="polite"
                className="text-xs text-muted-foreground"
              >
                {showAll || dated.length <= 20
                  ? t(`${dated.length} dated ${dated.length === 1 ? "event" : "events"}`, `${dated.length} 条带日期事件`, `${dated.length} datierte Ereignisse`)
                  : t(`The ${summary.length} most important of ${dated.length} dated events`, `重点 ${summary.length} / ${dated.length} 条带日期事件`, `${summary.length} wichtige von ${dated.length} datierten Ereignissen`)}
                {pinned ? t(" · includes selected event", " · 含选中项", " · einschließlich Auswahl") : ""}
              </span>
            )}
            {dated.length > 20 && (
              <Button
                variant="link"
                size="xs"
                className="h-auto p-0 underline underline-offset-3"
                aria-pressed={showAll}
                onClick={() => setShowAll(!showAll)}
              >
                {showAll ? t("Show key events only", "仅显示重点事件", "Nur wichtige Ereignisse") : t(`Show all ${dated.length}`, "显示全部带日期事件", `Alle ${dated.length} anzeigen`)}
              </Button>
            )}
          </div>
          {view && fit && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground">{t("Lanes", "分轨", "Spuren")}</span>
              <select
                aria-label={t("Timeline lanes", "时间轴分组", "Zeitachsenspuren")}
                className="h-8 max-w-full rounded-md border bg-background px-2 text-xs"
                value={mode}
                onChange={(event) => { const value = event.target.value; if (value === "type" || value === "doc" || value === "actor" || value === "one") setMode(value); }}
              >
                {laneModes.map((id) => (
                  <option key={id} value={id}>
                    {t(laneOptions[id][0], laneOptions[id][1], laneOptions[id][2])}
                  </option>
                ))}
              </select>
              <Button
                size="icon-sm"
                variant="outline"
                aria-label={t("Zoom out", "缩小时间轴", "Verkleinern")}
                onClick={() => zoom(2)}
              >
                <MinusIcon />
              </Button>
              <Button
                size="icon-sm"
                variant="outline"
                aria-label={t("Zoom in", "放大时间轴", "Vergrößern")}
                onClick={() => zoom(0.5)}
              >
                <PlusIcon />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => moveTo(fit, true)}
              >
                {t("Fit", "全览", "Einpassen")}
              </Button>
            </div>
          )}
        </div>
        {extent && mini && view && fit ? (
          <div className="grid min-w-0 gap-y-1">
            <div className={laneGrid} style={{ paddingRight: plotInset }}>
              <div className="hidden sm:block" />
              <div
                ref={overview}
                data-slot="fact-timeline-overview"
                role="slider"
                aria-label={t("Timeline overview", "定位时间轴视窗", "Zeitachsenübersicht")}
                tabIndex={0}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.max(
                  0,
                  Math.min(
                    100,
                    Math.round(
                      datePosition((view[0] + view[1]) / 2, mini) * 100
                    )
                  )
                )}
                aria-valuetext={
                  displayDay(view[0], language) + t(" to ", "至", " bis ") + displayDay(view[1] - 1, language)
                }
                className="relative h-11 touch-none overflow-hidden rounded-md border bg-muted/45 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring"
                onPointerDown={(event) => {
                  if (!event.isPrimary || event.button !== 0) return
                  overviewDrag.current = event.pointerId
                  event.currentTarget.setPointerCapture(event.pointerId)
                  moveOverview(event)
                }}
                onPointerMove={(event) => {
                  if (overviewDrag.current === event.pointerId)
                    moveOverview(event)
                }}
                onPointerUp={finishOverview}
                onPointerCancel={finishOverview}
                onLostPointerCapture={finishOverview}
                onKeyDown={(event) => {
                  const center = (view[0] + view[1]) / 2
                  if (event.key === "Home") moveTo(centered(mini[0], span))
                  else if (event.key === "End") moveTo(centered(mini[1], span))
                  else if (
                    event.key === "ArrowLeft" ||
                    event.key === "ArrowRight"
                  )
                    moveTo(
                      centered(
                        center +
                          span * (event.key === "ArrowRight" ? 0.1 : -0.1),
                        span
                      )
                    )
                  else return
                  event.preventDefault()
                }}
              >
                <div
                  aria-hidden
                  className="absolute inset-x-0 top-0 bottom-3.5 cursor-ew-resize"
                >
                  {gaps.map((gap) => (
                    <span
                      key={gap[0]}
                      data-slot="fact-overview-gap"
                      title={gapLabel(gap, language)}
                      className={cn("absolute inset-y-0", stripe)}
                      style={{
                        left: percent(datePosition(gap[0], mini)),
                        width: percent((gap[1] - gap[0]) / (mini[1] - mini[0])),
                      }}
                    />
                  ))}
                  {density.map((bar) => (
                    <i
                      key={bar.index}
                      data-slot="fact-density-bar"
                      className="absolute bottom-0 rounded-t-[1px] bg-muted-foreground/50"
                      style={{
                        left: "calc(" + percent(bar.left) + " + 1px)",
                        width: bar.width,
                        height: bar.height,
                      }}
                    />
                  ))}
                  <span
                    data-slot="fact-viewport-window"
                    className="pointer-events-none absolute inset-y-0 rounded-sm border-2 border-ring bg-ring/10"
                    style={{
                      left: percent(visibleLeft),
                      width: percent(windowWidth),
                    }}
                  />
                </div>
                <div
                  aria-hidden
                  data-slot="fact-overview-dates"
                  className="absolute inset-x-0 bottom-0 flex h-3.5 items-center justify-between border-t px-1 text-[10px] tabular-nums text-muted-foreground"
                >
                  <span>{displayDay(extent[0], language)}</span>
                  <span>{displayDay(extent[1] - 1, language)}</span>
                </div>
              </div>
            </div>
            <div className={laneGrid} style={{ paddingRight: plotInset }}>
              <div className="hidden sm:block" />
              <div
                data-slot="fact-timeline-axis"
                aria-hidden
                className="relative h-10 overflow-hidden tabular-nums"
              >
                {ticks.major.map(({ value, label }) => (
                  <span
                    key={value}
                    className="absolute top-0 text-xs font-semibold whitespace-nowrap"
                    style={{ left: percent(datePosition(value, view)) }}
                  >
                    {label}
                  </span>
                ))}
                {ticks.minor
                  .filter(
                    ({ value }) =>
                      datePosition(value, view) * width <= width - 24
                  )
                  .map(({ value, label }) => (
                    <span
                      key={value}
                      data-slot="fact-axis-tick"
                      className="absolute bottom-1 ps-0.5 text-[11px] whitespace-nowrap text-muted-foreground"
                      style={{ left: percent(datePosition(value, view)) }}
                    >
                      {label}
                    </span>
                  ))}
              </div>
            </div>
            <div
              ref={plot}
              data-slot="fact-timeline-plot"
              tabIndex={tabStop ? -1 : 0}
              aria-label={t("Timeline chart", "事实时间轴绘图区", "Zeitachsengrafik")}
              onFocusCapture={event => {
                focusedMark.current = event.target.closest<HTMLButtonElement>("[data-fact-mark]")
              }}
              onBlurCapture={event => {
                if (event.target.isConnected) focusedMark.current = null
              }}
              className={cn(
                "max-h-[min(26rem,54dvh)] touch-pan-y overflow-x-hidden overflow-y-auto border-y outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                dragging ? "cursor-grabbing select-none" : "cursor-grab"
              )}
              onPointerDown={(event) => {
                const target = event.target
                if (
                  !event.isPrimary ||
                  event.button !== 0 ||
                  !(target instanceof Element) ||
                  target.closest("button") ||
                  !target.closest(
                    "[data-fact-lane-track]"
                  )
                )
                  return
                plotDrag.current = {
                  id: event.pointerId,
                  startX: event.clientX,
                  view,
                }
                event.currentTarget.setPointerCapture(event.pointerId)
                setDragging(true)
              }}
              onPointerMove={(event) => {
                const drag = plotDrag.current
                if (drag?.id !== event.pointerId) return
                const delta =
                  ((event.clientX - drag.startX) / width) *
                  (drag.view[1] - drag.view[0])
                moveTo([drag.view[0] - delta, drag.view[1] - delta])
              }}
              onPointerUp={finishPlot}
              onPointerCancel={finishPlot}
              onLostPointerCapture={finishPlot}
              onKeyDown={(event) => {
                if (event.key === "+" || event.key === "=") zoom(0.5)
                else if (event.key === "-") zoom(2)
                else if (event.key === "Home") moveTo(fit, true)
                else if (
                  event.key === "ArrowLeft" ||
                  event.key === "ArrowRight"
                ) {
                  void highlightNeighbor(event.key === "ArrowRight" ? 1 : -1)
                } else return
                event.preventDefault()
              }}
            >
              {laneLayouts.map(({ name: lane, members, marks, rows }, index) => {
                const type = mode === "type" ? members[0]?.type : undefined
                return (
                  <div
                    key={lane}
                    data-slot="fact-track-row"
                    className={cn(laneGrid, "border-b last:border-b-0")}
                  >
                    <div className="flex min-w-0 items-center gap-2 px-1 py-1 text-xs font-semibold sm:border-e sm:pe-3">
                      {type && (
                        <i
                          data-fact-type={type}
                          aria-hidden
                          className="size-2 shrink-0 rounded-full bg-current text-muted-foreground"
                        />
                      )}
                      <span className="truncate" title={lane}>
                        {lane}
                      </span>
                    </div>
                    <div
                      data-fact-lane-track
                      className="relative min-w-0 overflow-hidden"
                      style={{ height: rows * 29 + 16 }}
                    >
                      {ticks.minor.map(({ value }) => (
                        <i
                          key={value}
                          aria-hidden
                          data-slot="fact-track-tick"
                          className="pointer-events-none absolute inset-y-0 border-s border-border/70"
                          style={{ left: percent(datePosition(value, view)) }}
                        />
                      ))}
                      {gaps.map((gap) => {
                        const left = Math.max(0, datePosition(gap[0], view))
                        const right = Math.min(1, datePosition(gap[1], view))
                        if (right <= left) return null
                        const clear = marks.every(
                          (mark) =>
                            mark.x / width < left ||
                            mark.x / width > left + 110 / width
                        )
                        return (
                          <div
                            key={gap[0]}
                            aria-hidden
                            data-slot="fact-plot-gap"
                            className={cn(
                              "pointer-events-none absolute inset-y-0",
                              stripe
                            )}
                            style={{
                              left: percent(left),
                              width: percent(right - left),
                            }}
                          >
                            {index === 0 &&
                              (right - left) * width > 96 &&
                              clear && (
                                <span className="absolute top-1 left-1 rounded-md border bg-card/95 px-1.5 text-[10px] whitespace-nowrap text-muted-foreground">
                                  {gapLabel(gap, language)}
                                </span>
                              )}
                          </div>
                        )
                      })}
                      {marks.map((mark) => {
                        const event = mark.events[0]
                        const cluster = mark.events.length > 1
                        const range = mark.end !== undefined
                        const active = mark.events.some(
                          ({ id }) => id === selected
                        )
                        const conflictCount = mark.events.filter(hasConflict).length
                        const conflict = conflictCount > 0
                        const commonType = mark.events.every(item => item.type === event.type) ? event.type : undefined
                        const title = cluster
                          ? t(`${mark.events.length} nearby events`, `${mark.events.length} 条相近事件`, `${mark.events.length} nahe Ereignisse`)
                          : event.title
                        const label = title + " · " + timelineHoverRange(mark.events, t(" to ", " 至 ", " bis "))
                          + (conflict ? t(` · ${conflictCount} date conflicts`, ` · ${conflictCount} 条日期冲突`, ` · ${conflictCount} Datumskonflikte`) : "")
                          + (cluster ? t(". Activate to zoom in or choose an event.", "。点击可放大或选择事件。", ". Zum Vergrößern oder Auswählen aktivieren.") : "")
                        return (
                          <TimelineMarkTooltip key={event.id} events={mark.events} onSelect={onSelect}>
                            {trigger => <>
                            <TimelineTooltipTrigger
                              id={trigger.id}
                              openOnHover
                              delay={0}
                              render={
                                <button
                                  ref={trigger.ref}
                                  onFocus={trigger.onFocus}
                                  type="button"
                                  aria-label={label}
                                  tabIndex={tabStop === mark ? 0 : -1}
                                  data-fact-navigation
                                  data-fact-mark={mark.events.map(event => event.id).join(" ")}
                                  data-fact-mark-kind={range ? "bar" : cluster ? "cluster" : "point"}
                                  data-fact-type={commonType}
                                  aria-pressed={active}
                                  onClick={(click) =>
                                    openMark(mark, click.currentTarget)
                                  }
                                  className={cn(
                                    "absolute z-10 grid min-h-6 place-items-center rounded-lg text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                    range
                                      ? "min-w-3"
                                      : "min-w-6 -translate-x-1/2"
                                  )}
                                  style={{
                                    left: percent(mark.x / width),
                                    top: 8 + mark.row * 29,
                                    width: range
                                      ? percent((mark.end! - mark.x) / width)
                                      : undefined,
                                  }}
                                />
                              }
                            >
                              {range ? (
                                <span
                                  data-slot="fact-mark-symbol"
                                  className={cn(
                                    "h-3 w-full truncate rounded-full bg-current/25 px-1 text-[9px] leading-3",
                                    active
                                      ? "ring-2 ring-ring"
                                      : "ring-1 ring-current"
                                  )}
                                >
                                  {mark.end! - mark.x > 70 && event.title}
                                </span>
                              ) : cluster ? (
                                <span
                                  data-slot="fact-mark-symbol"
                                  className={cn(
                                    "grid min-h-6 min-w-6 place-items-center rounded-full border-2 border-current bg-card px-1 text-xs font-semibold",
                                    active && "ring-2 ring-ring"
                                  )}
                                >
                                  {mark.events.length}
                                </span>
                              ) : (
                                <span
                                  data-slot="fact-mark-symbol"
                                  aria-hidden
                                  className={cn(
                                    "rounded-full border-2 border-current",
                                    event.review.key
                                      ? "size-[18px]"
                                      : event.confidence === "high"
                                        ? "size-3.5"
                                        : event.confidence === "low"
                                          ? "size-2.5"
                                          : "size-3",
                                    event.review.status === "confirmed"
                                      ? "bg-current"
                                      : event.review.status === "disputed"
                                        ? stripe
                                        : "bg-current/25",
                                    event.date.precision === "approximate" &&
                                      "rotate-45 rounded-xs",
                                    active &&
                                      "ring-2 ring-ring ring-offset-2 ring-offset-card"
                                  )}
                                />
                              )}
                              {conflict && (
                                <i
                                  aria-hidden
                                  className="absolute top-0 -right-0.5 size-2 rounded-full bg-warning ring-1 ring-card"
                                />
                              )}
                            </TimelineTooltipTrigger>
                            {mark.title && (
                              <span
                                aria-hidden
                                data-fact-mark-label
                                className={cn(
                                  "pointer-events-none absolute max-w-[11rem] truncate text-[11px]",
                                  event.review.key
                                    ? "font-semibold"
                                    : "text-muted-foreground"
                                )}
                                style={{
                                  left:
                                    "calc(" +
                                    percent(mark.x / width) +
                                    " + 15px)",
                                  top: 12 + mark.row * 29,
                                }}
                              >
                                {mark.title}
                              </span>
                            )}
                            </>}
                          </TimelineMarkTooltip>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            {t("No dated events match the current filters.", "当前筛选中没有可绘制日期的事件。", "Keine datierten Ereignisse für diese Filter.")}
          </p>
        )}
        {events.length > 0 && (
          <div className={cn(laneGrid, "gap-y-2")} aria-label={t("Timeline legend", "事实时间轴图例", "Zeitachsenlegende")}>
            <span className="text-xs font-semibold">{t("Key", "图例", "Legende")}</span>
            <div className="flex flex-wrap gap-x-2 gap-y-1.5 text-xs text-muted-foreground">
              <span className="self-center">{t("Types", "类型", "Typen")}</span>
              {eventTypes.map(({ id }) => {
                const count = typeCounts.get(id) ?? 0
                return (
                  count > 0 && (
                    <Button
                      key={id}
                      size="xs"
                      variant="outline"
                      className="rounded-full"
                      aria-pressed={selectedTypes.includes(id)}
                      onClick={() => onType(id)}
                    >
                      <i
                        data-fact-type={id}
                        aria-hidden
                        className="size-2 rounded-full bg-current text-muted-foreground"
                      />
                      {eventTypeName(id)}{" "}
                      <span className="tabular-nums text-muted-foreground">
                        {count}
                      </span>
                    </Button>
                  )
                )
              })}
              {view && <span aria-hidden className="mx-1 my-1 w-px bg-border" />}
              {view &&
                statusKey.map(({ label, english, german, shape }) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5"
                  >
                    <i
                      aria-hidden
                      className={cn("inline-block size-3 shrink-0", shape)}
                    />
                    {t(english, label, german)}
                  </span>
                ))}
              {view && events.some(event => event.confidence !== null) && (
                <span className="inline-flex items-center">
                  {t("Smaller marks mean lower confidence", "标记越小，置信度越低", "Kleinere Zeichen bedeuten geringere Sicherheit")}
                </span>
              )}
            </div>
          </div>
        )}
        {undated.length > 0 && (
          <section
            className={cn(laneGrid, "gap-y-2 border-t border-dashed pt-2")}
            aria-label={t("Undated events", "未定日期事件", "Undatierte Ereignisse")}
          >
            <h3 className="py-1 text-xs font-semibold">
              {t(`Undated (${undated.length})`, `日期未定（${undated.length}）`, `Undatiert (${undated.length})`)}
            </h3>
            <ul className="flex max-h-16 flex-wrap content-start gap-1.5 overflow-y-auto">
              {undated.map((event) => (
                <li key={event.id} className="min-w-0 max-w-full">
                  <Button
                    size="xs"
                    variant="outline"
                    title={event.title}
                    data-fact-navigation
                    className="max-w-full rounded-full border-dashed"
                    aria-pressed={selected === event.id}
                    onClick={(click) => onSelect(event, click.currentTarget)}
                  >
                    <i
                      data-fact-type={event.type}
                      aria-hidden
                      className="size-2 shrink-0 rounded-full bg-current text-muted-foreground"
                    />
                    <span className="max-w-[15rem] truncate">
                      {event.title}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </CardContent>
    </Card>
  )
}
