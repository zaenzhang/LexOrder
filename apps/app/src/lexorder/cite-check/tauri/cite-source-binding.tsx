import { ct } from "./copy";
// Directly ported from archive/codex/tauri-archive-20261126 desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/casework/cite-source-binding.tsx; host imports adapted.
import { useLeaveGuard } from "./workbench-leave"
import { useCaseRequests, useCiteWorkspaceActive } from "./case-scope"
import { useRef, useState, type FormEvent } from "react"
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { GalleryButton } from "@/lexorder/tauri-workbench/gallery-button"
import { UnderstudyDialogContent } from "@/lexorder/tauri-workbench/understudy"
import { CiteIdentityFields, emptyIdentity } from "./cite-check-editor"
import type { CiteIdentity, CitationSummary } from "./cite-check-types"
import { errorMessage, type Material } from "./personal"

export type SourceBinding = { rows: CitationSummary[]; source: Material | null; label: string }
type Receipt = { items: { index: number; id: string; revision: number }[]; failed: { index: number; message: string }[] }

export function CiteSourceBinding({ matterId, binding, rows, onClose, onSaved }: {
  matterId: string; binding: SourceBinding; rows: CitationSummary[]; onClose(): void; onSaved(): Promise<void>
}) {
  const active = useCiteWorkspaceActive()
  const { inspectMaterial, writeCase, selectCitation } = useCaseRequests()
  const { source } = binding
  const [selected, setSelected] = useState(new Set(binding.rows.map(row => row.id)))
  const [identity, setIdentity] = useState<CiteIdentity>(() => rows.find(row => source && row.assignedSource?.documentId === source.id)?.assignedSource?.identity ?? emptyIdentity)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const pendingRead = useRef(false)
  const writing = useRef(false)
  async function retryRead() { await onSaved(); pendingRead.current = false }
  const leave = useLeaveGuard(() => ({ dirty: selected.size > 0, busy: busy || writing.current,
    retryRead: pendingRead.current ? retryRead : undefined }))
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!selected.size || busy || pendingRead.current || writing.current) return
    writing.current = true
    setBusy(true); setErrors([])
    let saved = 0
    const remaining = new Set(selected)
    const failures: string[] = []
    try {
      let sourceInput = null
      if (source) {
        const first = binding.rows.find(row => selected.has(row.id))
        if (first) await selectCitation(first.id)
        const inspected = await inspectMaterial(matterId, source.id)
        const runId = inspected.items[0]?.runId
        if (!runId) throw Error("此法源版本暂无可读取的固定片段。" + inspected.status.label + "。" + inspected.status.detail)
        sourceInput = { documentId: inspected.items[0].documentId, parseRunId: runId, identity }
      }
      const targets = rows.filter(row => selected.has(row.id))
      if (targets.length !== selected.size) throw Error(ct("部分核引已变化，请关闭后重新选择。"))
      for (let offset = 0; offset < targets.length; offset += 64) {
        const batch = targets.slice(offset, offset + 64)
        const result = await writeCase<Receipt>(matterId, "bind-cite-source", {
          items: batch.map(({ id, revision }) => ({ id, revision })), source: sourceInput,
        })
        for (const row of result.items) { remaining.delete(row.id); saved++ }
        for (const failed of result.failed) failures.push((batch[failed.index]?.authority ?? "核引") + " · " + failed.message)
        if (result.items.length + result.failed.length !== batch.length) failures.push(ct("部分核引缺少绑定回执，请重读后核对。"))
      }
    } catch (reason) { failures.push(errorMessage(reason)) }
    if (saved) {
      pendingRead.current = true
      try { await retryRead() } catch (reason) { failures.push("已保存，读取最新记录失败 · " + errorMessage(reason)) }
    }
    setSelected(remaining); setErrors(failures); writing.current = false; setBusy(false)
    if (!failures.length) onClose()
  }
  return <Dialog open={active} onOpenChange={open => { if (active && !open) void leave?.request(onClose) }}>
    <UnderstudyDialogContent keepMounted finalFocus={active ? undefined : false} className="max-h-[88dvh] overflow-y-auto">
      <DialogTitle>{source ? ct("固定法源文件") : ct("移除法源绑定")}</DialogTitle>
      <DialogDescription>{binding.label}{source && " · " + source.name + " · V" + source.version}</DialogDescription>
      <form onSubmit={submit} className="grid gap-3">
        <fieldset disabled={busy || pendingRead.current} className="grid gap-2"><legend className="pb-1 text-sm font-medium">{ct("应用到文书中的引用")}</legend>
          {binding.rows.map((row, i) => <label key={row.id} className="flex items-baseline gap-2 text-sm"><input type="checkbox" checked={selected.has(row.id)}
            onChange={event => setSelected(prev => { const next = new Set(prev); if (event.target.checked) next.add(row.id); else next.delete(row.id); return next })} />
            {i + 1}. {row.authority}</label>)}
        </fieldset>
        {source && <fieldset disabled={busy || pendingRead.current} className="grid gap-2"><legend className="pb-1 text-sm font-medium">{ct("核对文件身份")}</legend>
          <CiteIdentityFields identity={identity} update={(key, value) => setIdentity(previous => ({ ...previous, [key]: value }))} /></fieldset>}
        <p className="text-sm text-muted-foreground">{source ? ct("按每处引用分别定位；尚无法唯一定位的条目保留待核状态。") : ct("受影响的引文、定位、支持判断及人工决定需要重新核对。")}</p>
        {errors.length > 0 && <div role="alert" className="text-sm text-destructive">{errors.map((line, i) => <p key={i}>{line}</p>)}</div>}
        <div className="flex gap-2"><GalleryButton type="submit" variant="primary" disabled={!selected.size || busy}>{busy ? ct("正在保存…") : "确认" + (source ? ct("绑定") : ct("移除")) + " " + selected.size + " 处引用"}</GalleryButton>
          <GalleryButton type="button" disabled={busy || pendingRead.current} onClick={() => void leave?.request(onClose)}>{ct("关闭")}</GalleryButton></div>
      </form>
    </UnderstudyDialogContent>
  </Dialog>
}
