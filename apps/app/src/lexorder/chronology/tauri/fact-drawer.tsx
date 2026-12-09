// Ported from archive/codex/tauri-archive-20261126, desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/demo/fact-drawer.tsx. Host imports, live data and locales adapted.
import type { ReactNode } from "react"
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react"
import { useWorkbenchLanguage } from "@/lexorder/tauri-workbench/workbench-language"
import { Button } from "@/components/ui/button"
import { SheetClose, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"

export function FactDrawerHeader({ title, eyebrow, description, children, previous, next, locked }: {
  title: string
  eyebrow: ReactNode
  description: string
  children: ReactNode
  previous?: () => void
  next?: () => void
  locked?: boolean
}) {
  const { t } = useWorkbenchLanguage()
  return <SheetHeader className="fact-drawer-header" data-slot="fact-drawer-header">
    <div className="fact-drawer-titles">
      <p className="fact-drawer-eyebrow">{eyebrow}</p>
      <SheetTitle className="fact-drawer-title">{title}</SheetTitle>
      <SheetDescription className="sr-only">{description}</SheetDescription>
      <div className="fact-drawer-chips">{children}</div>
    </div>
    <div className="fact-drawer-nav">
      <Button size="icon-sm" variant="ghost" data-fact-navigation aria-label={t("Previous event", "上一事件", "Vorheriges Ereignis")} title={t("Previous event", "上一事件", "Vorheriges Ereignis")} disabled={!previous || locked} onClick={previous}>
        <ChevronLeftIcon />
      </Button>
      <Button size="icon-sm" variant="ghost" data-fact-navigation aria-label={t("Next event", "下一事件", "Nächstes Ereignis")} title={t("Next event", "下一事件", "Nächstes Ereignis")} disabled={!next || locked} onClick={next}>
        <ChevronRightIcon />
      </Button>
      <SheetClose render={<Button size="icon-sm" variant="ghost" disabled={locked} aria-label={t("Close event details", "关闭事件详情", "Ereignisdetails schließen")} title={t("Close event details", "关闭事件详情", "Ereignisdetails schließen")} />}>
        <XIcon />
      </SheetClose>
    </div>
  </SheetHeader>
}

// Later Goose EventDrawer/Group (4097b828), adapted to the current Sheet host.
export function FactDrawerGroup({ id, title, meta, open, onToggle, children }: {
  id: string
  title: string
  meta?: ReactNode
  open: boolean
  onToggle(id: string, open: boolean): void
  children: ReactNode
}) {
  return <details open={open} data-group={id} className="fact-drawer-group"
    onToggle={event => { if (event.currentTarget.open !== open) onToggle(id, event.currentTarget.open) }}>
    <summary className="fact-drawer-group-heading">
      <ChevronRightIcon aria-hidden />
      <span>{title}</span>
      <span className="fact-drawer-group-meta">{meta}</span>
    </summary>
    <div className="fact-drawer-group-content">{children}</div>
  </details>
}
