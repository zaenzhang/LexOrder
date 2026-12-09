// Direct port from later Goose 70bc32b2; only host imports adapted.
import { useId, useState, type ReactNode } from "react"
import { useWorkbenchLanguage } from "./language"
import { Button } from "@/components/ui/button"
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { UnderstudyDialogContent, UnderstudyStatus } from "@/lexorder/tauri-workbench/understudy"

export type ReasonRequest = {
  title: string; detail?: ReactNode; confirm: string; destructive?: boolean
  /** Without a reason field the dialog is a plain confirmation. */
  needsReason?: boolean
  /** Prefilled, editable reason, so a routine action is one click. */
  defaultReason?: string
  /** A thrown error's message stays in the dialog, so the lawyer can try again without retyping. */
  run(reason: string): Promise<boolean>
}

/** One confirmation for a lawyer's action; the reason is required whenever the engine records one. */
export function ReasonDialog({ request, onClose, active = true }: { request: ReasonRequest | null; onClose(): void; active?: boolean }) {
  if (!request) return null
  return <ReasonDialogOpen request={request} onClose={onClose} active={active} />
}

function ReasonDialogOpen({ request, onClose, active }: { request: ReasonRequest; onClose(): void; active: boolean }) {
  const { t } = useWorkbenchLanguage()
  const [reason, setReason] = useState(request.defaultReason ?? "")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const fieldId = useId(), hintId = useId()
  const needsReason = request.needsReason !== false
  const missing = needsReason && !reason.trim()
  const close = () => { if (!busy) { setProblem(undefined); onClose() } }
  const submit = async () => {
    if (!active || busy || missing) return
    setBusy(true); setProblem(undefined)
    try { if (await request.run(reason.trim())) onClose() }
    catch (error) { setProblem(error instanceof Error ? error.message : String(error)) }
    finally { setBusy(false) }
  }
  return <Dialog open={active} onOpenChange={open => { if (active && !open) close() }}>
    <UnderstudyDialogContent keepMounted initialFocus={active ? undefined : false} finalFocus={active ? undefined : false} data-manager-dialog className="max-w-md" showCloseButton={!busy}>
      <DialogTitle>{request.title}</DialogTitle>
      {request.detail && <DialogDescription render={<div className="grid gap-1.5 text-sm leading-6 text-muted-foreground" />}>{request.detail}</DialogDescription>}
      {needsReason && <div className="grid gap-1.5">
        <Label htmlFor={fieldId}>{t("Reason", "理由")}</Label>
        <Textarea id={fieldId} aria-describedby={hintId} placeholder={t("Kept with the record", "随记录保存")} rows={2} value={reason}
          onChange={event => setReason(event.target.value)} />
        <p id={hintId} className="text-meta text-muted-foreground">{missing ? t("Enter a reason to confirm.", "填写理由后才能确认。") : t("Kept with the record; you can edit it.", "随记录保存，可以修改。")}</p>
      </div>}
      {problem && <p role="status" data-dialog-problem className="text-sm text-destructive">{problem}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" autoFocus={request.destructive || missing} onClick={close} disabled={busy}>{t("Cancel", "取消")}</Button>
        <Button variant={request.destructive ? "destructive" : "default"} autoFocus={!request.destructive && !missing} disabled={busy || missing} aria-busy={busy || undefined}
          aria-describedby={needsReason ? hintId : undefined} onClick={() => { void submit() }}>{request.confirm}</Button>
      </div>
    </UnderstudyDialogContent>
  </Dialog>
}

export function NotEnabled() {
  const { t } = useWorkbenchLanguage()
  return <UnderstudyStatus data-not-enabled>{t("Not enabled", "未启用")}</UnderstudyStatus>
}
