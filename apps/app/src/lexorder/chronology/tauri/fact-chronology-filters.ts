// Ported from archive/codex/tauri-archive-20261126, desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/demo/fact-chronology-filters.ts. Host imports, live data and locales adapted.
import { compareFacts, type FactEvent, type FactReview, type FactSort } from "./fact-chronology-data"
import { day } from "./fact-chronology-scale"

export type FactFilters = {
  query: string
  whole: boolean
  doc: string
  actor: string
  confidence: string
  quote: string
  weight: string
  from: string
  to: string
  statuses: FactReview["status"][]
  types: string[]
  key: boolean
  conflict: boolean
  undated: boolean
}

export const emptyFactFilters: FactFilters = {
  query: "", whole: false, doc: "", actor: "", confidence: "", quote: "", weight: "",
  from: "", to: "", statuses: [], types: [], key: false, conflict: false, undated: false,
}

export function toggleFactFilter<T>(items: T[], item: T) {
  return items.includes(item) ? items.filter(value => value !== item) : [...items, item]
}

export function factFilterCount(filters: FactFilters) {
  return filters.statuses.length + filters.types.length +
    [filters.doc, filters.actor, filters.confidence, filters.quote, filters.weight,
      filters.from || filters.to, filters.key, filters.conflict, filters.undated].filter(Boolean).length
}

export function hasFactFilters(filters: FactFilters) {
  return Boolean(factFilterCount(filters) || filters.query || filters.whole)
}

export function countFactTypes(events: FactEvent[], statuses: FactFilters["statuses"]) {
  const counts = new Map<string, number>()
  const showExcluded = statuses.includes("excluded")
  for (const event of events) {
    if (showExcluded || event.review.status !== "excluded") {
      counts.set(event.type, (counts.get(event.type) ?? 0) + 1)
    }
  }
  return counts
}

function matchesFactStatus(event: FactEvent, statuses: FactFilters["statuses"]) {
  return statuses.length ? statuses.includes(event.review.status) : event.review.status !== "excluded"
}

export function invalidFactDates(filters: FactFilters) {
  return Boolean(filters.from && filters.to && filters.from > filters.to)
}

function factMatcher(query: string, whole: boolean) {
  const terms = query.split(/\s+/)
  if (!whole) {
    const keywords = terms.map(term => term.toLowerCase())
    return (text: string) => {
      const haystack = text.toLowerCase()
      return keywords.every(term => haystack.includes(term))
    }
  }
  const words = terms.map(term => {
    const literal = term.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&")
    return new RegExp("(?<![\\p{L}\\p{N}_])" + literal + "(?![\\p{L}\\p{N}_])", "iu")
  })
  return (text: string) => words.every(word => word.test(text))
}

const weights = ["sworn", "record", "unsworn"]

export function filterFactEvents(events: FactEvent[], filters: FactFilters, sort: FactSort, {
  documentLabel, documentWeight, typeLabel, sampleConflicts,
}: {
  documentLabel(id: string): string | undefined
  documentWeight?(id: string): string | undefined
  typeLabel(id: string): string
  sampleConflicts?: ReadonlySet<string>
}) {
  if (invalidFactDates(filters)) return []
  const hasDateFilter = Boolean(filters.from || filters.to)
  const from = filters.from ? Date.parse(filters.from) : -Infinity
  const to = filters.to ? Date.parse(filters.to) + day : Infinity
  const query = filters.query.trim()
  const match = query ? factMatcher(query, filters.whole) : undefined

  return events.filter(event => {
    if (!matchesFactStatus(event, filters.statuses)) return false
    if (filters.types.length && !filters.types.includes(event.type)) return false
    if (filters.doc && !event.sources.some(source => source.docId === filters.doc)) return false
    if (filters.actor && !event.actors.some(actor => actor.toLowerCase() === filters.actor)) return false
    if (filters.confidence && event.confidence !== filters.confidence) return false
    if (filters.key && !event.review.key) return false
    if (filters.conflict && (event.dateChosen || !(event.dateConflict ?? sampleConflicts?.has(event.id)))) return false
    const range = event.date.range
    if (filters.undated && range) return false
    if (hasDateFilter && (!range || range[1] <= from || range[0] >= to)) return false
    if (filters.quote === "unfixed" && event.sources.some(source => source.fixed)) return false
    if (filters.quote === "not_found" && !event.sources.some(source => source.status === "not_found")) return false
    if (filters.quote === "found" && (event.sources.some(source => source.status === "not_found") ||
      !event.sources.some(source => source.status === "found"))) return false
    if (filters.weight) {
      const present = event.sources.map(source => documentWeight?.(source.docId))
      if (filters.weight === "unsupported" ? !present.every(weight => weight === "unsworn")
        : weights.find(weight => present.includes(weight)) !== filters.weight) return false
    }
    return !match || match([
      event.title, event.description, event.date.text, event.review.note, typeLabel(event.type),
      ...event.actors, ...event.tags,
      ...event.sources.flatMap(source => [source.quote, documentLabel(source.docId)]),
    ].join("\n"))
  }).sort((left, right) => compareFacts(left, right, sort))
}
