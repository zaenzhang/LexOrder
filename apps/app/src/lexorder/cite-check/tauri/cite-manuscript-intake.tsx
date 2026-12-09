// Directly ported from archive/codex/tauri-archive-20261126 desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/casework/cite-manuscript-intake.tsx; host imports adapted.
import { useRef, useState, type DragEvent } from "react"
import { FileUpIcon } from "lucide-react"
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { GalleryButton } from "@/lexorder/tauri-workbench/gallery-button"
import { UnderstudyDialogContent } from "@/lexorder/tauri-workbench/understudy"
import { useWorkbenchLanguage } from "./language"
import type { Material } from "./personal"
import { useCiteWorkspaceActive } from "./case-scope"

export function CiteManuscriptIntake({ open, busy, readback = false, canImport, canChooseFile, documents, status, error, onOpenChange,
  onChoose, onDrop, onMaterial, onRetry }: {
  open: boolean; busy: boolean; readback?: boolean; canImport: boolean; canChooseFile: boolean; documents: Material[]
  status: string; error: string; onOpenChange(open: boolean): void
  onChoose(): void; onDrop(files: File[]): void; onMaterial(document: Material): void; onRetry?: () => void
}) {
  const { t } = useWorkbenchLanguage()
  const active = useCiteWorkspaceActive()
  const choose = useRef<HTMLButtonElement>(null)
  const [dragging, setDragging] = useState(false)

  function drop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setDragging(false)
    if (canImport && !busy && !readback) onDrop(Array.from(event.dataTransfer.files))
  }

  return <Dialog open={active && open} onOpenChange={value => { if (active && !busy) onOpenChange(value) }}>
    <UnderstudyDialogContent keepMounted finalFocus={active ? undefined : false} className="max-h-[85dvh] overflow-y-auto sm:max-w-[620px]" showCloseButton={!busy}
      initialFocus={active ? canChooseFile ? choose : undefined : false}>
      <DialogTitle className="font-heading text-2xl font-normal">{t("New cite check", "新建文书核引")}</DialogTitle>
      <DialogDescription className="sr-only">{t("Choose the original to review.", "选择待核引的文书原件。")}</DialogDescription>
      {canImport && <section aria-label={t("Import the document", "导入文书")}
        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-xl border border-dashed border-border bg-muted/20 p-5 data-[dragging]:border-primary data-[dragging]:bg-primary/5"
        data-dragging={dragging || undefined} onDrop={drop}
        onDragOver={event => {
          event.preventDefault()
          event.dataTransfer.dropEffect = busy || readback ? "none" : "copy"
          if (!busy && !readback && event.dataTransfer.types.includes("Files")) setDragging(true)
        }}
        onDragLeave={event => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
        }}>
        <div className="grid size-10 place-items-center rounded-full bg-muted" aria-hidden><FileUpIcon size={17} /></div>
        <div className="grid min-w-0 gap-1">
          <strong>{t("Drop the document here", "将文书拖到这里")}</strong>
          <p className="text-muted-foreground">{t("PDF, DOCX, or TXT, up to 8 MiB. The exact original is retained with this report.", "支持 8 MiB 以内的 PDF、DOCX 或 TXT。精确原件随本报告留存。", "PDF, DOCX oder TXT bis 8 MiB. Das genaue Original wird mit diesem Bericht archiviert.")}</p>
        </div>
        {canChooseFile && <GalleryButton ref={choose} variant="primary" disabled={busy || readback} onClick={onChoose}>
          <FileUpIcon />{t("Choose a file", "选择文件")}
        </GalleryButton>}
      </section>}
      {documents.length > 0 && <details className="grid gap-2 text-sm" open={!canChooseFile || undefined}>
        <summary className="cursor-pointer">{t("Use an existing case document", "使用已入卷文书")}</summary>
        <ul className="my-2 grid max-h-48 gap-1 overflow-y-auto">
          {documents.map(document => <li key={document.id}>
            <GalleryButton className="h-auto! min-h-(--control-height) w-full justify-start whitespace-normal py-1.5 text-start [overflow-wrap:anywhere]" disabled={busy || readback}
              title={document.name} onClick={() => onMaterial(document)}>{document.name.split("/").at(-1)} · V{document.version}</GalleryButton>
          </li>)}
        </ul>
      </details>}
      {status && <p role="status">{status}</p>}
      {error && <div role="alert" className="grid gap-2 text-destructive">
        <p>{error}</p>
        {onRetry && <GalleryButton disabled={busy} onClick={onRetry}>{readback ? t("Retry reading", "只重试读取") : t("Retry import", "重试导入")}</GalleryButton>}
      </div>}
    </UnderstudyDialogContent>
  </Dialog>
}
