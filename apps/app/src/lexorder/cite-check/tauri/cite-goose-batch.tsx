import { ct } from "./copy";
// Directly ported from archive/codex/tauri-archive-20261126 desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/casework/cite-goose-batch.tsx; host imports adapted.
import { useLeaveGuard } from "./workbench-leave"
import { useCaseRequests, useCiteWorkspaceActive } from "./case-scope"
import { useRef, useState } from "react"
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { GalleryButton } from "@/lexorder/tauri-workbench/gallery-button"
import { UnderstudyDialogContent, UnderstudyStatus } from "@/lexorder/tauri-workbench/understudy"
import { citeSupport, type CitationSummary } from "./cite-check-types"
import { errorMessage, type Material } from "./personal"

type Target = { id: string; revision: number }
type BatchRow = Pick<CitationSummary, "id" | "revision" | "authority">
type Skipped = { id: string; reason: string }
type Scope = { items: (Target & { claim: string; manuscript: string; source: string })[]; skipped: Skipped[]; model?: string; provider?: string }
type Outcome = { batchId: string; sessionId?: string; ready: number; failed: number; uncertain: number; skipped: Skipped[] }
type Receipt = { id: string; state: string; model: string; origin: string;
  receipt?: { batchId?: string; sessionId?: string; error?: string } | null;
  result?: { state: keyof typeof citeSupport; note?: string; quote?: string | null } | null }
const runStates: Record<string, string> = { QUEUED: "待运行", DISPATCHED: "已发出", READY: "已回切原文", FAILED: "失败", UNCERTAIN: "结果未确认" }
const maxBatchItems = 500

export function CiteGooseBatch({ matterId, manuscript, rows, onClose, onOpen, onUpdated }: {
  matterId: string; manuscript: Material; rows: BatchRow[]; onClose(): void; onOpen?(id: string): void; onUpdated(): void | Promise<void>
}) {
  const active = useCiteWorkspaceActive()
  const { writeCase, readCase } = useCaseRequests()
  const [selection, setSelection] = useState(() => new Set(rows.map(row => row.id)))
  const [scope, setScope] = useState<Scope>()
  const [targets, setTargets] = useState<Target[]>([])
  const [outcome, setOutcome] = useState<Outcome>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [history, setHistory] = useState<{ row: BatchRow; runs: Receipt[]; issue?: string }[]>()
  const batch = useRef<string | undefined>(undefined)
  const doc = { documentId: manuscript.id }
  function label(id: string) { return rows.find(row => row.id === id)?.authority ?? id }

  const pendingRead = useRef(false)
  async function retryRead() { await readHistory(); await onUpdated(); pendingRead.current = false }
  const leave = useLeaveGuard(() => ({ dirty: Boolean(scope) && !outcome, busy,
    retryRead: pendingRead.current ? retryRead : undefined }))
  async function preview() {
    setBusy(true); setError(""); setScope(undefined); setOutcome(undefined); batch.current = undefined
    try {
      const items = rows.filter(row => selection.has(row.id)).map(({ id, revision }) => ({ id, revision }))
      const preview = await writeCase<Scope>(matterId, "preview-cite-goose", { ...doc, items })
      setTargets(items); setScope(preview)
    } catch (reason) { setError(errorMessage(reason)) }
    finally { setBusy(false) }
  }
  async function readHistory() {
    const result: NonNullable<typeof history> = []
    const selected = rows.filter(row => selection.has(row.id))
    for (let i = 0; i < selected.length; i += 4) {
      result.push(...await Promise.all(selected.slice(i, i + 4).map(async row => {
        try {
          const { runs } = await readCase<{ runs: Receipt[] }>(matterId, "cite-check", { citation: row.id, revision: String(row.revision), view: "runs" })
          return { row, runs: runs.filter(run => run.receipt?.batchId) }
        } catch (reason) { return { row, runs: [], issue: errorMessage(reason) } }
      })))
    }
    setHistory(result)
  }
  async function send() {
    if (!scope?.model || !scope.provider || !scope.items.length || busy || pendingRead.current) return
    setBusy(true); setError("")
    try {
      batch.current ??= crypto.randomUUID()
      const result = await writeCase<Outcome>(matterId, "run-cite-goose", {
        ...doc, items: targets, batchId: batch.current, model: scope.model, provider: scope.provider, confirmed: true,
      })
      setOutcome(result)
      pendingRead.current = true
      await retryRead()
    } catch (reason) { setError(errorMessage(reason)) }
    finally { setBusy(false) }
  }
  function clearScope() { setScope(undefined); setOutcome(undefined); setHistory(undefined); setError(""); batch.current = undefined }
  return <Dialog open={active} onOpenChange={open => { if (active && !open) void leave?.request(onClose) }}>
    <UnderstudyDialogContent keepMounted finalFocus={active ? undefined : false} className="grid max-h-[88dvh] gap-3 overflow-y-auto sm:max-w-2xl">
      <DialogTitle>{ct("Goose 核引")}</DialogTitle>
      <DialogDescription>{manuscript.name} · V{manuscript.version}{" " + ct("· 已选") + " "}{selection.size} / {rows.length}{" " + ct("处引用")}</DialogDescription>
      <details className="cite-record-disclosure"><summary>{ct("选择核查范围")}</summary><fieldset disabled={busy} className="grid max-h-52 gap-1 overflow-y-auto border p-2">
        <label><input type="checkbox" checked={rows.length > 0 && selection.size === rows.length} onChange={event => {
          setSelection(new Set(event.target.checked ? rows.map(row => row.id) : [])); clearScope()
        }} />{" " + ct("全选")}</label>
        {rows.map((row, i) => <label key={row.id}><input type="checkbox" checked={selection.has(row.id)} onChange={event => {
          const next = new Set(selection); if (event.target.checked) next.add(row.id); else next.delete(row.id)
          setSelection(next); clearScope()
        }} /> {i + 1}. {row.authority}</label>)}</fieldset></details>
      {selection.size > maxBatchItems && <p role="status">{ct("本批最多可选") + " "}{maxBatchItems}{" " + ct("处。当前选中") + " "}{selection.size}{" " + ct("处，请取消至少") + " "}{selection.size - maxBatchItems}{" " + ct("处，余项可在下一批核查。")}</p>}
      <div className="flex flex-wrap gap-2"><GalleryButton disabled={!selection.size || selection.size > maxBatchItems || busy} onClick={() => void preview()}>{ct("预览 Goose 核查范围")}</GalleryButton>
        <GalleryButton disabled={!selection.size || busy} onClick={async () => { setBusy(true); try { await readHistory() } finally { setBusy(false) } }}>{ct("读取逐条回执")}</GalleryButton></div>
      {scope && <section className="grid gap-2" aria-label={ct("Goose 核查预览")}>
        <p>{ct("可发送") + " "}{scope.items.length}{" " + ct("处，跳过") + " "}{scope.skipped.length}{" " + ct("处。")}</p>
        {scope.items.length > 0 && <details className="cite-record-disclosure"><summary>{ct("核对文书、主张与法源原文")}</summary>
          <ol className="grid max-h-72 gap-2 overflow-auto">{scope.items.map(item => <li key={item.id} className="grid gap-1 rounded-md border p-2 text-sm">
            <b>{label(item.id)}</b><p>{ct("待核主张")}{item.claim}</p><blockquote>{ct("文书原文")}{item.manuscript}</blockquote><blockquote>{ct("法源原文")}{item.source}</blockquote></li>)}</ol></details>}
        {scope.skipped.map(item => <p key={item.id} className="text-sm">{label(item.id)} · {item.reason}</p>)}
        {scope.provider && scope.model ? <p className="text-sm">Goose · {scope.provider} / {scope.model}</p>
          : <p role="status">{ct("请在 Goose 的模型设置中选择供方与模型。")}</p>}
        {!outcome && <GalleryButton variant="primary" className="justify-self-start" disabled={!scope.items.length || !scope.provider || !scope.model || busy}
          onClick={() => void send()}>{busy ? ct("正在处理…") : "确认使用 Goose 核查 " + scope.items.length + " 处"}</GalleryButton>}
      </section>}
      {outcome && <section role="status"><p>{ct("完成") + " "}{outcome.ready}{" " + ct("· 失败") + " "}{outcome.failed}{" " + ct("· 结果未确认") + " "}{outcome.uncertain}{" " + ct("· 跳过") + " "}{outcome.skipped.length}</p>
        {outcome.skipped.map(item => <p className="text-sm" key={item.id}>{label(item.id)} · {item.reason}</p>)}
        {outcome.sessionId && <p className="break-all text-xs text-muted-foreground">{ct("Goose 会话") + " "}{outcome.sessionId}</p>}</section>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {history && <section className="grid gap-2" aria-label={ct("逐条 Goose 回执")}>
        <h3 className="font-medium">{ct("逐条回执")}</h3>
        {history.map(({ row, runs, issue }) => <article key={row.id} className="grid gap-1 border-b pb-2 text-sm">
          {onOpen ? <button className="cite-external-link justify-self-start" disabled={busy} onClick={() => { onClose(); onOpen(row.id) }}>{row.authority} · V{row.revision}</button>
            : <b>{row.authority} · V{row.revision}</b>}
          {issue && <p role="alert">{issue}</p>}
          {!issue && !runs.length && <span className="text-muted-foreground">{ct("此修订暂无 Goose 回执。")}</span>}
          {runs.map(run => <div key={run.id}><UnderstudyStatus>{runStates[run.state] ?? run.state}</UnderstudyStatus>
            {run.receipt?.error && <p>{run.receipt.error}</p>}{run.result && <><p>{ct(citeSupport[run.result.state])} · {run.result.note}</p>
            {run.result.quote && <blockquote>{run.result.quote}</blockquote>}</>}</div>)}
        </article>)}</section>}
      <GalleryButton disabled={busy} className="justify-self-start" onClick={() => void leave?.request(onClose)}>{ct("关闭")}</GalleryButton>
    </UnderstudyDialogContent>
  </Dialog>
}
