import { useWorkbenchLanguage } from "./language"
import { UnderstudyStatus } from "@/lexorder/tauri-workbench/understudy"
import { InfoTip } from "./section"
/** Shown only for materials the engine marks as disclosed or confidential; it informs and never blocks. */
export function UsageRestricted({ notice }: { notice: string }) {
  const { t } = useWorkbenchLanguage()
  const text = t("This material is marked as disclosed or confidential. Follow the use limits that apply to it.", notice)
  return <span className="inline-flex shrink-0 items-center gap-1" data-testid="usage-restricted" title={text}>
    <UnderstudyStatus tone="warning">{t("Use restricted", "使用受限")}</UnderstudyStatus><InfoTip text={text} />
  </span>
}
