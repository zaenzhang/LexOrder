import { ChevronRightIcon } from "lucide-react"
import { useWorkbenchLanguage } from "./language"

export function CaseHistoryEmpty({ title, description }: { title: string; description?: string }) {
  return <div className="gallery-history-empty">
    <p className="font-medium">{title}</p>
    {description && <p className="text-muted-foreground">{description}</p>}
  </div>
}

export function CaseHistoryRow({ title, subtitle, summary, detail, progress, updatedAt, disabled, onOpen }: {
  title: string; subtitle?: string; summary: string; detail?: string;
  progress?: { done: number; total: number }; updatedAt?: string | null; disabled?: boolean; onOpen(): void
}) {
  const { locale, t } = useWorkbenchLanguage()
  const date = updatedAt ? new Date(updatedAt) : undefined
  const validDate = date && Number.isFinite(date.getTime())
  return <button type="button" disabled={disabled} onClick={onOpen} className="gallery-tool-history-row gallery-history-card">
    <span className="gallery-history-identity">
      <strong>{title}</strong>
      {subtitle && <span className="gallery-history-secondary">{subtitle}</span>}
    </span>
    <span className="gallery-history-progress">
      {progress && progress.total > 0 && <meter className="gallery-history-meter" min={0} max={progress.total} value={progress.done} aria-hidden="true" />}
      <span>{summary}</span>
      {detail && <span className="gallery-history-secondary">{detail}</span>}
    </span>
    {validDate && <span className="gallery-history-date">
      <span className="gallery-history-secondary">{t("Updated", "更新于")}</span>
      <time dateTime={updatedAt!}>{new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale, { dateStyle: "medium", ...(updatedAt!.length === 10 && { timeZone: "UTC" }) }).format(date)}</time>
    </span>}
    <ChevronRightIcon className="gallery-history-chevron" aria-hidden />
  </button>
}
