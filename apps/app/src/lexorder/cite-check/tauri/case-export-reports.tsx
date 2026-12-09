import { useCaseRequests } from "./case-scope"
import { useEffect, useState } from "react"
import { ChevronDownIcon, FileTextIcon } from "lucide-react"
import { useWorkbenchLanguage } from "./language"
import { Button } from "@/components/ui/button"
import { UnderstudyStatus } from "@/lexorder/tauri-workbench/understudy"
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion"
type WorkbenchView = "cite"
import { isReportForWorkspace, type WorkspaceScope } from "./personal"

function reportLabel(file: string) {
  file = file.split("/").at(-1) ?? file
  const saved = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z_[\da-f-]{36}_(.+)$/u.exec(file)
  if (!saved) return { name: file }
  const [, day, hour, minute, second, millisecond, name] = saved
  return { name, timestamp: `${day}T${hour}:${minute}:${second}.${millisecond}Z` }
}

function ExportReportPanel({ view, scope }: { view: WorkbenchView; scope: WorkspaceScope }) {
  const { personal } = useCaseRequests()
  const { t, locale } = useWorkbenchLanguage()
  const [files, setFiles] = useState<string[]>()
  const [unavailable, setUnavailable] = useState(false)
  const [openError, setOpenError] = useState(false)
  const [opening, setOpening] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    let latest = 0
    async function refresh() {
      const request = ++latest
      try {
        const reports = await personal.listReports()
        if (!active || request !== latest) return
        setFiles(reports.find(report => report.view === view)?.files ?? [])
        setUnavailable(false)
      } catch {
        if (active && request === latest) setUnavailable(true)
      }
    }
    function reportSaved(event: Event) {
      const detail: unknown = (event as CustomEvent<unknown>).detail
      if (isReportForWorkspace(detail, scope) && detail.view === view && detail.path) void refresh()
    }
    void refresh()
    window.addEventListener("lexorder-report-saved", reportSaved)
    window.addEventListener("focus", refresh)
    return () => {
      active = false
      window.removeEventListener("lexorder-report-saved", reportSaved)
      window.removeEventListener("focus", refresh)
    }
  }, [view, scope.id, scope.folder, personal, attempt])

  async function open(file: string) {
    setOpenError(false)
    setOpening(true)
    try { await personal.openReport(view, file) }
    catch {
      setOpenError(true)
      setAttempt(value => value + 1)
    }
    finally { setOpening(false) }
  }

  const count = files?.length ?? 0
  const title = t("Exported reports", "已导出的报告")
  const summary = <>
    <FileTextIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    <span className="min-w-0 font-medium">{title}</span>
    <span className="ms-auto" role="status">
      <UnderstudyStatus tone={unavailable ? "warning" : count ? "success" : "neutral"}>
        {unavailable ? t("Could not read reports", "无法读取报告") : !files ? t("Checking…", "正在检查…")
          : count ? t(`${count} ${count === 1 ? "report" : "reports"} saved`, `已保存 ${count} 份报告`) : t("No reports saved", "暂无报告")}
      </UnderstudyStatus>
    </span>
  </>
  const row = "flex min-w-0 items-center gap-2 px-4 py-2.5 text-sm"
  const date = new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale, { dateStyle: "medium", timeStyle: "short" })

  return <section aria-label={title} className="rounded-lg border bg-card text-card-foreground">
    {count > 0 && !unavailable ? <details className="group">
      <summary className={`${row} cursor-pointer list-none rounded-lg hover:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden`}>
        {summary}<ChevronDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground group-open:rotate-180 motion-safe:transition-transform" />
      </summary>
      <ul {...surfaceMotionGroup} className="max-h-56 overflow-auto border-t px-2 py-1.5">
        {files?.map((file, index) => {
          const { name, timestamp } = reportLabel(file)
          const savedAt = timestamp ? new Date(timestamp) : undefined
          return <li key={file} {...surfaceMotionItem(index)}>
            <Button id={"cite-saved-export:" + file} size="sm" variant="ghost" className="h-auto w-full justify-start whitespace-normal py-2 text-start" disabled={opening}
              title={file} onClick={() => void open(file)}>
              <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
              {savedAt && Number.isFinite(savedAt.getTime()) && <time dateTime={timestamp} className="ms-auto shrink-0 text-xs font-normal text-muted-foreground">{date.format(savedAt)}</time>}
            </Button>
          </li>
        })}
      </ul>
    </details> : <div className={row}>
      {summary}
      {unavailable && <Button size="xs" variant="outline" onClick={() => setAttempt(value => value + 1)}>{t("Retry", "重试")}</Button>}
    </div>}
    {openError && <p role="alert" className="border-t px-4 py-2 text-sm text-destructive">{t("The saved export is missing, changed, or unavailable. The original receipt remains; exporting again creates a different file.", "已导出的原文件缺失、已变化或无法读取。原回执保留；再次导出会生成另一份文件。", "Die ursprüngliche Exportdatei fehlt, wurde geändert oder ist nicht verfügbar. Der Nachweis bleibt erhalten; ein erneuter Export erzeugt eine andere Datei.")}</p>}
  </section>
}

export function CaseExportReports({ view, scope }: { view: WorkbenchView; scope?: WorkspaceScope }) {
  return scope ? <ExportReportPanel key={`${scope.id}:${view}`} view={view} scope={scope} /> : null
}
