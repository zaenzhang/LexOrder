// Ported from archive/codex/tauri-archive-20261126, desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/demo/fact-chronology-scale.ts. Host imports, live data and locales adapted.
import type { FactEvent } from "./fact-chronology-data"

export type TimeWindow = [number, number]
export type DatedFact = FactEvent & { date: { range: TimeWindow } }
export const day = 86_400_000
export const minSpan = 2 * day
export const maxSpan = 400 * 365.25 * day
// Unlike Date.UTC, this preserves source years 0001–0099 instead of adding 1900.
function calendarUtc(year: number, month: number, date: number) {
  const value = new Date(0)
  value.setUTCFullYear(year, month, date)
  return value.getTime()
}

export function hasDate(event: FactEvent): event is DatedFact {
  return event.date.range !== null
}

export function rangeKind(event: DatedFact) {
  if (event.date.end && event.date.end !== event.date.start) return "range"
  return event.date.range[1] - event.date.range[0] === day ? "point" : "span"
}

export function padded([start, end]: TimeWindow, share: number): TimeWindow {
  const pad = Math.max(end - start, 14 * day) * share
  return [start - pad, end + pad]
}

export function centered(time: number, span: number): TimeWindow {
  return [time - span / 2, time + span / 2]
}

export function datePosition(time: number, [start, end]: TimeWindow) {
  return (time - start) / (end - start)
}

export function clampWindow(
  [start, end]: TimeWindow,
  extent: TimeWindow
): TimeWindow {
  const span = Math.min(maxSpan, Math.max(minSpan, end - start))
  const slack = span * 0.9
  const left = Math.max(
    extent[0] - slack,
    Math.min((start + end - span) / 2, extent[1] + slack - span)
  )
  return [left, left + span]
}

export function timeExtent(events: DatedFact[]): TimeWindow {
  return [
    Math.min(...events.map(({ date }) => date.range[0])),
    Math.max(...events.map(({ date }) => date.range[1])),
  ]
}

export function timelineGaps(sorted: DatedFact[], extent: TimeWindow) {
  if (sorted.length < 2) return []
  const threshold = Math.max(2 * day, (extent[1] - extent[0]) * 0.06)
  const gaps: TimeWindow[] = []
  let end = sorted[0].date.range[1]
  for (const { date } of sorted.slice(1)) {
    const [start, through] = date.range
    if (start - end >= threshold) gaps.push([end, start])
    end = Math.max(end, through)
  }
  return gaps.sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, 3)
}

export function densityBars(
  events: DatedFact[],
  extent: TimeWindow,
  width: number
) {
  const count = Math.max(10, Math.floor(width / 6))
  const bins = Array.from({ length: count }, () => 0)
  const indexOf = (date: number) =>
    Math.max(
      0,
      Math.min(count - 1, Math.floor(datePosition(date, extent) * count))
    )

  for (const event of events) {
    if (rangeKind(event) === "point") {
      bins[indexOf((event.date.range[0] + event.date.range[1]) / 2)] += 1
      continue
    }
    const first = indexOf(event.date.range[0])
    const last = indexOf(event.date.range[1] - 1)
    const weight = Math.max(0.15, 1 / (last - first + 1))
    for (let index = first; index <= last; index++) bins[index] += weight
  }
  const peak = Math.max(1, ...bins)
  return bins.flatMap((total, index) =>
    total
      ? [
          {
            index,
            left: index / count,
            width: Math.max(2, width / count - 2),
            height: Math.max(3, Math.round(26 * Math.sqrt(total / peak))),
          },
        ]
      : []
  )
}

const dateOptions = {
  timeZone: "UTC",
  year: "numeric",
  month: "short",
  day: "numeric",
} as const
const chineseDates = new Intl.DateTimeFormat("zh-CN", dateOptions)
const englishDates = new Intl.DateTimeFormat("en-GB", dateOptions)
const germanDates = new Intl.DateTimeFormat("de-DE", dateOptions)
const englishMonth = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" })
const germanMonth = new Intl.DateTimeFormat("de-DE", { month: "short", timeZone: "UTC" })
export const displayDay = (value: number, language = "zh-CN") => (language === "de" ? germanDates : language === "en" ? englishDates : chineseDates).format(value)

export function gapLabel([start, end]: TimeWindow, language = "zh-CN") {
  const days = Math.round((end - start) / day)
  if (language === "de") {
    const duration = days < 14 ? `${days} Tage` : days < 70 ? `${Math.round(days / 7)} Wochen`
      : days < 730 ? `${Math.round(days / 30.44)} Monate` : `${Math.round((days / 365.25) * 10) / 10} Jahre`
    return `Keine Ereignisse seit ${duration}`
  }
  if (language === "en") {
    const [value, unit] = days < 14 ? [days, "day"] : days < 70 ? [Math.round(days / 7), "week"]
      : days < 730 ? [Math.round(days / 30.44), "month"] : [Math.round((days / 365.25) * 10) / 10, "year"]
    return `No events for ${value} ${unit}${value === 1 ? "" : "s"}`
  }
  const duration =
    days < 14
      ? days + " 天"
      : days < 70
        ? Math.round(days / 7) + " 周"
        : days < 730
          ? Math.round(days / 30.44) + " 个月"
          : Math.round((days / 365.25) * 10) / 10 + " 年"
  return duration + "无事件"
}

export function dateTicks(view: TimeWindow, width: number, language = "zh-CN") {
  const [start, end] = view
  const first = new Date(start)
  const year = first.getUTCFullYear()
  const month = first.getUTCMonth()
  const monthYear = (date: Date) => language === "de" ? `${germanMonth.format(date)} ${date.getUTCFullYear()}` : language === "en" ? `${englishMonth.format(date)} ${date.getUTCFullYear()}`
    : `${date.getUTCFullYear()}年 ${date.getUTCMonth() + 1}月`
  const perDay = (width * day) / (end - start)
  const major: { value: number; label: string }[] = []
  const minor: { value: number; label: string }[] = []
  if (perDay >= 5) {
    const step = perDay >= 34 ? 1 : perDay >= 16 ? 2 : 7
    for (let time = calendarUtc(year, month, 1); time <= end; time += day) {
      const date = new Date(time)
      const d = date.getUTCDate()
      if (d === 1)
        major.push({
          value: time,
          label: monthYear(date),
        })
      if (d === 1 || (d - 1) % step === 0)
        minor.push({ value: time, label: String(d) })
    }
  } else {
    const step =
      perDay * 30.4 >= 24
        ? 1
        : perDay * 91 >= 24
          ? 3
          : perDay * 365 >= 26
            ? 12
            : perDay * 365 * 5 >= 32
              ? 60
              : perDay * 3650 >= 32
                ? 120
                : 600
    const majorYears = step < 12 ? 1 : step < 120 ? 10 : 100
    for (
      let y = Math.ceil(year / majorYears) * majorYears;
      calendarUtc(y, 0, 1) <= end;
      y += majorYears
    )
      major.push({ value: calendarUtc(y, 0, 1), label: String(y) })
    for (let m = Math.floor((year * 12 + month) / step) * step; ; m += step) {
      const y = Math.floor(m / 12)
      const monthIndex = m - y * 12
      const value = calendarUtc(y, monthIndex, 1)
      if (value > end) break
      const label =
        step === 1
          ? language === "de" ? germanMonth.format(value) : language === "en" ? englishMonth.format(value) : monthIndex + 1 + "月"
          : step === 3
            ? "Q" + (monthIndex / 3 + 1)
            : String(y)
      minor.push({ value, label })
    }
  }
  const visible = major.filter(({ value }) => value >= start)
  if (!visible.some(({ value }) => datePosition(value, view) * width < 70)) {
    visible.unshift({
      value: start,
      label: perDay >= 5 ? monthYear(first) : String(year),
    })
  }
  return { major: visible, minor: minor.filter(({ value }) => value >= start) }
}
