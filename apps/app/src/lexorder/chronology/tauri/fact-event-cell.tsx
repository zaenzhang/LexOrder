// Ported from archive/codex/tauri-archive-20261126, desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/demo/fact-event-cell.tsx. Host imports, live data and locales adapted.
import { useWorkbenchLanguage } from "@/lexorder/tauri-workbench/workbench-language"
import { Badge } from "@/components/ui/badge"
import type { FactEvent } from "./fact-chronology-data"

export function FactEventCell({ event, selected, onOpen }: {
  event: FactEvent
  selected: boolean
  onOpen(trigger: HTMLButtonElement): void
}) {
  const { t } = useWorkbenchLanguage()
  return <>
    <button id={"chronology-event-" + event.id} type="button" aria-pressed={selected} data-event-title data-fact-navigation
      onClick={click => onOpen(click.currentTarget)}
      className="flex items-baseline gap-1.5 rounded-sm text-start font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
      <i data-fact-type={event.type} aria-hidden className="size-2 shrink-0 rounded-full bg-current text-muted-foreground" />
      {event.review.key && <span aria-label={t("Key event", "关键事件", "Schlüsselereignis")}>★</span>}
      {event.title}
    </button>
    {event.description && <p className="mt-0.5 line-clamp-2 ps-3.5 text-xs leading-relaxed text-muted-foreground">{event.description}</p>}
    {event.planned && <Badge variant="outline" className="mt-1 ms-3.5">{t("Planned", "计划", "Geplant")}</Badge>}
  </>
}
