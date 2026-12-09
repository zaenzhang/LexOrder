import { ct } from "./copy";
// Directly ported from archive/codex/tauri-archive-20261126 desktop/Lexorder-Goose-Desktop/lexorder/workbench/features/casework/cite-check-model.tsx; host imports adapted.
import { useCaseRequests } from "./case-scope"
import { useEffect, useState } from "react"
import { GalleryButton } from "@/lexorder/tauri-workbench/gallery-button"
import { UnderstudyStatus } from "@/lexorder/tauri-workbench/understudy"
import { citeSupport, type CitationDetail } from "./cite-check-types"
import { errorMessage } from "./personal"
import { CiteGooseBatch } from "./cite-goose-batch"

const states = { QUEUED: "排队中", DISPATCHED: "正在分析", READY: "辅助结果已返回", FAILED: "分析失败", UNCERTAIN: "结果未确认" }
const errors: Record<string, string> = { STALE: "核引或权限已变化", PROVIDER: "供方调用失败", UNAVAILABLE: "模型不可用",
  INTERRUPTED: "调用结果未确认", OUTPUT_LIMIT: "模型输出截断", INVALID_RESULT: "结果或原文回切失败" }
type Run = { id: string; state: keyof typeof states; model: string; origin: string;
  receipt: { sentCharacters?: number; usage?: { inputTokens: number; outputTokens: number }; error?: string;
    sessionId?: string | null; batchUsage?: { inputTokens: number; outputTokens: number }; provider?: string;
    preprocessing?: { state: string; hitCount: number } } | null;
  result: { state: keyof typeof citeSupport; note: string; quote: string | null } | null }

export function CiteModel({ matterId, detail }: { matterId: string; detail: CitationDetail }) {
  const { readCase } = useCaseRequests()
  const [active, setActive] = useState(false)
  const [runs, setRuns] = useState<Run[]>()
  const [refresh, setRefresh] = useState(0)
  const [review, setReview] = useState(false)
  const [error, setError] = useState("")
  const { id, revision } = detail

  useEffect(() => {
    if (!active) return
    let current = true
    let poll: ReturnType<typeof setTimeout>
    async function load() {
      try {
        const { runs } = await readCase<{ runs: Run[] }>(matterId, "cite-check", { citation: id, revision: String(revision), view: "runs" })
        if (!current) return
        setRuns(runs)
        if (runs.some(run => run.state === "QUEUED" || run.state === "DISPATCHED")) poll = setTimeout(() => void load(), 1800)
      } catch (reason) { if (current) setError(errorMessage(reason)) }
    }
    void load()
    return () => { current = false; clearTimeout(poll) }
  }, [matterId, active, id, revision, refresh])

  function refreshReceipts() {
    setActive(true)
    setError("")
    setRefresh(value => value + 1)
  }

  return <section aria-label={ct("核引辅助分析")} className="grid gap-2 rounded-md border p-3">
    <div className="flex flex-wrap gap-2">
      {detail.canWrite && detail.current && !detail.needsRecheck && <GalleryButton onClick={() => setReview(true)}>{ct("用 Goose 核查这条引用")}</GalleryButton>}
      <GalleryButton onClick={refreshReceipts}>{ct("读取辅助分析回执")}</GalleryButton>
    </div>
    {review && <CiteGooseBatch matterId={matterId} manuscript={detail.manuscript.document} rows={[{ id, revision, authority: detail.entry.authority }]}
      onClose={() => setReview(false)} onUpdated={refreshReceipts} />}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {active && !runs && !error && <p role="status">{ct("正在读取回执…")}</p>}
    {runs?.length === 0 && <p>{ct("此修订暂无辅助分析回执。")}</p>}
    {runs?.map(run => <article key={run.id} className="grid gap-1 rounded-md border p-2" aria-label={ct("核引模型回执")}>
      <UnderstudyStatus className="justify-self-start">{states[run.state]}</UnderstudyStatus>
      <p>{run.receipt?.provider ?? run.origin} · {run.model}</p>
      {run.receipt?.sessionId && <p>{ct("Goose 会话") + " "}{run.receipt.sessionId}</p>}
      {run.receipt?.batchUsage && <p>{ct("整批用量 · 输入") + " "}{run.receipt.batchUsage.inputTokens}{" " + ct("tokens · 输出") + " "}{run.receipt.batchUsage.outputTokens} tokens</p>}
      {run.receipt?.error && <p role="alert">{errors[run.receipt.error] ?? run.receipt.error}</p>}
      {run.receipt?.sentCharacters != null && <p>{ct("实发") + " "}{run.receipt.sentCharacters}{" " + ct("字符")}</p>}
      {run.receipt?.usage && <p>{ct("输入") + " "}{run.receipt.usage.inputTokens}{" " + ct("tokens · 输出") + " "}{run.receipt.usage.outputTokens} tokens</p>}
      {run.receipt?.preprocessing && <p>{ct("Rust 预处理 ·") + " "}{run.receipt.preprocessing.state} · {run.receipt.preprocessing.hitCount}{" " + ct("条提示")}</p>}
      {run.result && <>
        <p>{ct("辅助判断 ·") + " "}{ct(citeSupport[run.result.state])}</p>
        <p>{run.result.note}</p>
        {run.result.quote && <blockquote aria-label={ct("已回切法源引文")} className="whitespace-pre-wrap break-words">{run.result.quote}</blockquote>}
      </>}
    </article>)}
  </section>
}
