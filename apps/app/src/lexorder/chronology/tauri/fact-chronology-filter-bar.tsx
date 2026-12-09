// Ported from archive/codex/tauri-archive-20261126, desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/demo/fact-chronology-filter-bar.tsx. Host imports, live data and locales adapted.
import { useRef, type Dispatch, type Ref, type SetStateAction } from "react"
import { SearchIcon, SlidersHorizontalIcon, StarIcon, XIcon } from "lucide-react"
import { useWorkbenchLanguage } from "@/lexorder/tauri-workbench/workbench-language"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { englishReviewStatus, germanReviewStatus, reviewStatuses, eventTypeName, eventTypes, reviewStatus, type FactEvent, type FactReview } from "./fact-chronology-data"
import { emptyFactFilters, factFilterCount, hasFactFilters, invalidFactDates, toggleFactFilter, type FactFilters } from "./fact-chronology-filters"

type Option = readonly [id: string, label: string]
const selectClass = "h-8 max-w-56 rounded-md border bg-background px-2 text-xs"

function FilterSelect({ name, empty, value, options, onChange }: {
  name: string
  empty: string
  value: string
  options: readonly Option[]
  onChange(value: string): void
}) {
  return <select aria-label={name} className={selectClass} value={value} onChange={event => onChange(event.target.value)}>
    <option value="">{empty}</option>
    {options.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
  </select>
}

const quoteOptions = {
  gallery: [["found", "已定位"], ["not_found", "未找到引文"]],
  case: [["found", "有可回查引文"], ["unfixed", "无固定出处"]],
} as const
const englishQuoteOptions = {
  gallery: [["found", "Located"], ["not_found", "Quotation not found"]],
  case: [["found", "Fixed quotation"], ["unfixed", "No fixed source"]],
} as const
const germanQuoteOptions = {
  gallery: [["found", "Gefunden"], ["not_found", "Zitat nicht gefunden"]],
  case: [["found", "Festes Zitat vorhanden"], ["unfixed", "Keine feste Quelle"]],
} as const
const confidenceOptions = [["high", "高置信度"], ["medium", "中置信度"], ["low", "低置信度"]] as const
const englishConfidenceOptions = [["high", "High"], ["medium", "Medium"], ["low", "Low"]] as const
const weightOptions = [
  ["sworn", "宣誓材料"], ["record", "同期记录"], ["unsworn", "事后陈述"], ["unsupported", "无一手来源"],
] as const
const englishWeightOptions = [
  ["sworn", "Sworn material"], ["record", "Contemporaneous record"], ["unsworn", "Later account"], ["unsupported", "No primary source"],
] as const
const selectedChip = "aria-pressed:border-ring aria-pressed:bg-accent"
const chip = "h-7 rounded-md px-2.5 text-xs " + selectedChip

export function ChronologyFilterBar({
  filters, setFilters, events, visible, typeCounts, documents, source, searchLabel, searchRef,
}: {
  filters: FactFilters
  setFilters: Dispatch<SetStateAction<FactFilters>>
  events: FactEvent[]
  visible: number
  typeCounts: ReadonlyMap<string, number>
  documents: readonly Option[]
  source: keyof typeof quoteOptions
  searchLabel: string
  searchRef?: Ref<HTMLInputElement>
}) {
  const { language, locale, t } = useWorkbenchLanguage()
  const disclosure = useRef<HTMLButtonElement>(null)
  const count = factFilterCount(filters)
  const actors = new Map<string, { label: string; count: number }>()
  const statuses = new Map<FactReview["status"], number>()
  for (const event of events) {
    for (const label of event.actors) {
      const id = label.toLowerCase()
      actors.set(id, { label: actors.get(id)?.label ?? label, count: (actors.get(id)?.count ?? 0) + 1 })
    }
    statuses.set(event.review.status, (statuses.get(event.review.status) ?? 0) + 1)
  }
  const actorOptions = [...actors].sort((left, right) => right[1].count - left[1].count || left[1].label.localeCompare(right[1].label))
    .map<Option>(([id, { label, count }]) => [id, label + " (" + count + ")"])

  function set<K extends keyof FactFilters>(key: K, value: FactFilters[K]) {
    setFilters(current => ({ ...current, [key]: value }))
  }

  return <Collapsible className="grid gap-2.5" aria-label={t("Filter events", "筛选事实", "Ereignisse filtern")}>
    <div className="flex flex-wrap items-center gap-2">
      <InputGroup className="h-8 w-72">
        <InputGroupAddon><SearchIcon /></InputGroupAddon>
        <InputGroupInput ref={searchRef} type="search" aria-label={searchLabel} placeholder={searchLabel}
          value={filters.query} onChange={event => set("query", event.target.value)} />
      </InputGroup>
      <CollapsibleTrigger render={<Button ref={disclosure} variant="outline" size="sm" />}
        className={count ? "border-ring text-(--info)" : undefined}>
        <SlidersHorizontalIcon data-icon="inline-start" />{t("Filter", "筛选", "Filter")}{count > 0 && " (" + count + ")"}
      </CollapsibleTrigger>
      {hasFactFilters(filters) && <Button size="sm" variant="ghost" onClick={() => { setFilters(emptyFactFilters); disclosure.current?.focus() }}>
        <XIcon data-icon="inline-start" />{t("Clear filters", "清除筛选", "Filter löschen")}
      </Button>}
      <span role="status" className="text-xs tabular-nums text-muted-foreground">{t(`${visible} / ${events.length} events shown`, `${visible} / ${events.length} 条可见要点`, `${visible} / ${events.length} Ereignisse angezeigt`)}</span>
    </div>
    <CollapsibleContent role="group" aria-label={t("Event filters", "事实筛选条件", "Ereignisfilter")} className="grid gap-2 rounded-md border bg-card px-3 py-2.5" data-fact-filter-panel>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 text-xs">
          <Checkbox checked={filters.whole}
            onCheckedChange={checked => set("whole", checked === true)} />{t("Whole words only", "仅匹配完整词", "Nur ganze Wörter")}
        </label>
        <FilterSelect name={t("Filter by source", "出处筛选", "Nach Quelle filtern")} empty={t("All documents", "全部材料", "Alle Dokumente")} value={filters.doc} options={documents} onChange={value => set("doc", value)} />
        <FilterSelect name={t("Filter by actor", "人物筛选", "Nach Beteiligten filtern")} empty={t("All actors", "全部人物", "Alle Beteiligten")} value={filters.actor} options={actorOptions} onChange={value => set("actor", value)} />
        {source === "gallery" && <FilterSelect name={t("Filter by confidence", "置信度筛选", "Nach Sicherheit filtern")} empty={t("All confidence levels", "全部置信度", "Alle Sicherheitsstufen")} value={filters.confidence}
          options={language === "en" ? englishConfidenceOptions : confidenceOptions} onChange={value => set("confidence", value)} />}
        <FilterSelect name={t("Filter by quotation", "引文筛选", "Nach Zitat filtern")} empty={t("All quotation statuses", "全部引文状态", "Alle Zitatstatus")} value={filters.quote}
          options={(locale === "de" ? germanQuoteOptions : language === "en" ? englishQuoteOptions : quoteOptions)[source]} onChange={value => set("quote", value)} />
        {source === "gallery" && <FilterSelect name={t("Filter by source weight", "来源权重筛选", "Nach Quellengewicht filtern")} empty={t("All source weights", "全部来源权重", "Alle Quellengewichte")} value={filters.weight}
          options={language === "en" ? englishWeightOptions : weightOptions} onChange={value => set("weight", value)} />}
        <div role="group" aria-label={t("Date range", "日期范围", "Zeitraum")} className="flex items-center gap-1.5 text-xs">
          <Input type="date" aria-label={t("Start date", "起始日期", "Anfangsdatum")} className="h-8 w-33 px-2 text-xs" value={filters.from} onChange={event => set("from", event.target.value)} />
          <span aria-hidden>{t("to", "至", "bis")}</span>
          <Input type="date" aria-label={t("End date", "截止日期", "Enddatum")} className="h-8 w-33 px-2 text-xs" value={filters.to} onChange={event => set("to", event.target.value)} />
        </div>
      </div>
      {invalidFactDates(filters) && <p role="alert" className="text-xs text-destructive">{t("The start date must be on or before the end date.", "起始日期须在截止日期当日或之前。", "Das Anfangsdatum muss vor oder am Enddatum liegen.")}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("Filter by review status", "复核状态筛选", "Nach Prüfstatus filtern")} className="flex flex-wrap gap-1">
          {reviewStatuses.map(status => {
            return <Button key={status} variant="outline" size="sm" className={chip} aria-pressed={filters.statuses.includes(status)}
              onClick={() => setFilters(current => ({ ...current, statuses: toggleFactFilter(current.statuses, status) }))}>
              {t(englishReviewStatus[status], reviewStatus[status], germanReviewStatus[status])}<span aria-hidden className="text-muted-foreground">{statuses.get(status) ?? 0}</span>
            </Button>
          })}
        </div>
        <Button size="sm" variant="outline" className={chip} aria-pressed={filters.key} onClick={() => set("key", !filters.key)}>
          <StarIcon data-icon="inline-start" />{t("Key events only", "仅关键事实", "Nur Schlüsselereignisse")}
        </Button>
        <Button size="sm" variant="outline" className={chip} aria-pressed={filters.conflict} onClick={() => set("conflict", !filters.conflict)}>{t("Date conflicts only", "仅日期冲突", "Nur Datumswidersprüche")}</Button>
        <Button size="sm" variant="outline" className={chip} aria-pressed={filters.undated} onClick={() => set("undated", !filters.undated)}>{t("Undated events only", "仅无明确日期", "Nur undatierte Ereignisse")}</Button>
      </div>
      <div role="group" aria-label={t("Filter by event type", "事件类型筛选", "Nach Ereignistyp filtern")} className="flex flex-wrap gap-1">
        {eventTypes.filter(({ id }) => typeCounts.has(id)).map(({ id }) => <Button key={id} size="sm" variant="outline"
          className={"h-6 rounded-full px-2 text-xs " + selectedChip}
          aria-pressed={filters.types.includes(id)} onClick={() => setFilters(current => ({ ...current, types: toggleFactFilter(current.types, id) }))}>
          <i data-fact-type={id} aria-hidden className="size-2 rounded-full bg-current text-muted-foreground" />
          {eventTypeName(id)}<span aria-hidden className="text-muted-foreground">{typeCounts.get(id)}</span>
        </Button>)}
      </div>
    </CollapsibleContent>
  </Collapsible>
}
