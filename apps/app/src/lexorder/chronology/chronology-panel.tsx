import { Fragment, useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Loader2, Plus, RefreshCw, X } from "lucide-react";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  chronologyDateLabel, chronologySourceLabel, sortChronologyEvents,
  type ChronologyDecision, type ChronologyEvent, type ChronologyExportResult, type ChronologyExportReceipt,
  type ChronologyReviewInput, type ChronologyView,
} from "@legalwork/types/lexorder-chronology";
import { chronologyQueryKey, exportChronology, extractChronology, getChronology, reviewChronology, verifyChronologyExport } from "./chronology-client";
import { ChronologyFilePicker } from "./chronology-file-picker";

type Props = {
  client: LegalworkServerClient;
  workspaceId: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void;
  onExported?: (result: ChronologyExportResult) => void | Promise<void>;
};
type EventDraft = { original: ChronologyEvent; revision: number; event: string; note: string };
const eventDraft = (event: ChronologyEvent, revision: number): EventDraft => ({ original: event, revision, event: event.event, note: event.note });
const decisions = { pending: "待取舍", included: "已采用", excluded: "已排除" };
const precisions = { day: "精确到日", month: "精确到月", year: "精确到年", range: "时间区间", unknown: "时间待核" };
const filters: Array<{ value: "all" | ChronologyDecision; label: string }> = [
  { value: "pending", label: "待取舍" }, { value: "included", label: "已采用" },
  { value: "excluded", label: "已排除" }, { value: "all", label: "全部" },
];
const errorText = (error: unknown) => error instanceof Error ? error.message : "操作未完成，请重试。";

function EventEditor({ event, revision, draft, changeDraft, changedSource, busy, onOpen, onReview }: {
  event: ChronologyEvent;
  revision: number;
  draft: EventDraft;
  changeDraft: (update: (current: EventDraft) => EventDraft) => void;
  changedSource: boolean;
  busy: boolean;
  onOpen: () => void;
  onReview: (eventId: string, input: ChronologyReviewInput) => Promise<ChronologyView>;
}) {
  const id = useId();
  const dirty = draft.event !== draft.original.event || draft.note !== draft.original.note;
  useEffect(() => {
    changeDraft(current => {
      // Another event's save only advances the shared revision; retain this editor's text.
      if (JSON.stringify(event) === JSON.stringify(current.original)) {
        return current.revision === revision ? current : { ...current, revision };
      }
      return current.event !== current.original.event || current.note !== current.original.note
        ? current : eventDraft(event, revision);
    });
  }, [event, revision, changeDraft]);
  const save = async (decision: ChronologyDecision, latestRevision?: number) => {
    if (busy || !draft.event.trim()) return;
    try {
      const next = await onReview(event.id, {
        revision: latestRevision ?? draft.revision, decision, event: draft.event, note: draft.note, generatedByAi: false,
      });
      const saved = next.record.events.find(item => item.id === event.id);
      if (saved) changeDraft(() => eventDraft(saved, next.record.revision));
    } catch { /* The panel displays the error and retains this unsaved draft. */ }
  };
  return <section className="min-w-0 space-y-3 wrap-anywhere rounded-[var(--lw-radius-xl)] border border-border p-4" aria-label="逐条取舍">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-medium">逐条取舍 · {chronologyDateLabel(event.date)}</h3>
      <Badge variant="outline">{decisions[event.decision]}</Badge>
    </div>
    <p className="text-sm text-muted-foreground">日期原文：{event.date.text} · {precisions[event.date.precision]}</p>
    <Label htmlFor={id + "-event"}>事件说明</Label>
    <Textarea id={id + "-event"} value={draft.event} maxLength={6000} required disabled={busy} autoFocus
      onChange={change => changeDraft(current => ({ ...current, event: change.target.value }))} />
    <Label htmlFor={id + "-note"}>律师备注</Label>
    <Textarea id={id + "-note"} value={draft.note} maxLength={4000} disabled={busy}
      onChange={change => changeDraft(current => ({ ...current, note: change.target.value }))} />
    <div className="space-y-2 rounded-[var(--lw-radius-lg)] bg-muted/40 p-3">
      <p className="break-all text-xs text-muted-foreground">{chronologySourceLabel(event.source)}</p>
      {changedSource && <p role="status" className="text-xs text-muted-foreground">来源已变化或无法核对；下面保留提取时的原文，不影响出件。</p>}
      {!event.source.complete && <p role="status" className="text-xs text-muted-foreground">这份材料的文字提取不完整，请对照原件核对。</p>}
      <blockquote tabIndex={0} role="region" aria-label="提取时的原文摘录" className="max-h-52 overflow-y-auto whitespace-pre-wrap break-words border-s-2 border-border ps-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{event.source.quote}</blockquote>
      <Button type="button" variant="outline" size="sm" onClick={onOpen}><FileText />打开原材料</Button>
    </div>
    {dirty && <p role="status" className="text-xs text-muted-foreground">事件说明或备注尚未保存，选择下方取舍动作后保存。</p>}
    {dirty && draft.revision !== revision && <div role="status" className="space-y-2 text-sm text-muted-foreground">
      <p>这条事件已在另一处修改，本处编辑仍保留。“按最新记录保存本处编辑”会替换最新事件说明和备注，保留最新取舍状态。</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" className="h-auto min-h-8 max-w-full whitespace-normal text-start" disabled={busy || !draft.event.trim()}
          onClick={() => void save(event.decision, revision)}>按最新记录保存本处编辑</Button>
        <Button type="button" variant="ghost" size="sm" className="h-auto min-h-8 max-w-full whitespace-normal text-start" disabled={busy}
          onClick={() => changeDraft(() => eventDraft(event, revision))}>放弃本处编辑，载入最新条目</Button>
      </div>
    </div>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" disabled={busy || !draft.event.trim()} onClick={() => void save("included")}>采用并保存</Button>
      <Button type="button" variant="outline" disabled={busy || !draft.event.trim()} onClick={() => void save("excluded")}>排除并保存</Button>
      <Button type="button" variant="ghost" disabled={busy || !draft.event.trim()} onClick={() => void save("pending")}>恢复待取舍</Button>
    </div>
  </section>;
}

function ChronologyWorkspace({ client, workspaceId, onOpenFile, onExported, active }: Props & { active: boolean }) {
  const tableHintId = useId();
  const scope = { client, workspaceId };
  const queryKey = chronologyQueryKey(scope);
  const queries = useQueryClient();
  const view = useQuery({ queryKey, queryFn: ({ signal }) => getChronology(scope, signal), enabled: active, refetchOnWindowFocus: false });
  const ocr = useQuery({
    queryKey: ["lexorder-chronology-ocr", client.baseUrl, client.credentialScope],
    queryFn: () => client.getOcrSettings(), enabled: active, refetchOnWindowFocus: false,
  });
  const [paths, setPaths] = useState<string[]>([]);
  const [picker, setPicker] = useState(false);
  const [filter, setFilter] = useState<"all" | ChronologyDecision>("pending");
  const [grouping, setGrouping] = useState<"date" | "source">("date");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, EventDraft>>({});
  const [operation, setOperation] = useState<"extract" | "review" | "export" | "open" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [output, setOutput] = useState<ChronologyExportReceipt | null>(null);
  const running = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const outputId = useId();
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (!active) controller.current?.abort(); }, [active]);
  const busy = operation !== null || view.isFetching;
  const start = (kind: "extract" | "review" | "export" | "open") => {
    if (running.current || view.isFetching) return false;
    running.current = true; setOperation(kind); setError(null); setNotice(null); return true;
  };
  const finish = () => { running.current = false; setOperation(null); };
  const keepView = async (next: ChronologyView) => {
    await queries.cancelQueries({ queryKey, exact: true });
    queries.setQueryData<ChronologyView>(queryKey, current => current && current.record.revision > next.record.revision ? current : next);
  };
  const extract = async () => {
    if (!view.data || !paths.length || !start("extract")) return;
    const abort = new AbortController(); controller.current = abort;
    try {
      const previousCount = view.data.record.events.length;
      const next = await extractChronology(scope, { revision: view.data.record.revision, paths }, abort.signal);
      await keepView(next);
      const incomplete = next.record.documents.filter(document => paths.includes(document.path) && document.status !== "complete").length;
      setNotice(`本次新增 ${next.record.events.length - previousCount} 条候选，原有取舍和修改已保留。${incomplete ? `${incomplete} 份材料未能完整读取，请展开“材料读取情况”查看。` : "请逐条核对日期、事件和出处。"}`);
    } catch (failure) {
      setError(abort.signal.aborted ? "已停止提取。请刷新查看已保存记录；本次不会覆盖既有取舍。" : errorText(failure));
    } finally { controller.current = null; finish(); }
  };
  const review = async (eventId: string, input: ChronologyReviewInput): Promise<ChronologyView> => {
    if (!start("review")) throw new Error("请等待当前操作完成。");
    try {
      const next = await reviewChronology(scope, eventId, input);
      await keepView(next); setNotice("本条取舍已保存。"); return next;
    } catch (failure) { setError(errorText(failure)); throw failure; }
    finally { finish(); }
  };
  const exportWord = async (selection: "included" | "active") => {
    if (!view.data || !start("export")) return;
    try {
      const next = await exportChronology(scope, { revision: view.data.record.revision, selection });
      setOutput(next); setNotice(`Word 已生成，共 ${next.eventCount} 条。`);
      await queries.cancelQueries({ queryKey, exact: true });
      queries.setQueryData<ChronologyView>(queryKey, current => current && ({ ...current, exports: [...current.exports.filter(receipt => receipt.id !== next.id), next] }));
      await onExported?.(next);
      void queries.invalidateQueries({ queryKey: ["project-files", workspaceId] });
      void queries.invalidateQueries({ queryKey: ["workspace-files", workspaceId] });
    } catch (failure) { setError(errorText(failure)); }
    finally { finish(); }
  };
  const openPath = (path: string, focusTargetId?: string) => onOpenFile({ kind: "file", path, name: path.split("/").at(-1) ?? path }, focusTargetId);
  const openExport = async (receipt: ChronologyExportReceipt, focusTargetId: string) => {
    if (!start("open")) return;
    try { const verified = await verifyChronologyExport(scope, receipt.id); setOutput(verified); openPath(verified.relativePath, focusTargetId); }
    catch (failure) { setError(errorText(failure)); }
    finally { finish(); }
  };
  const record = view.data?.record;
  const sourceHashes = new Map(view.data?.sources.map(source => [source.path, source.currentSha256]));
  const events = record ? sortChronologyEvents(record.events) : [];
  const visible = filter === "all" ? events : events.filter(event => event.decision === filter);
  const materialGroups = new Map<string, ChronologyEvent[]>();
  if (grouping === "source") for (const event of visible) {
    const group = materialGroups.get(event.source.path);
    if (group) group.push(event); else materialGroups.set(event.source.path, [event]);
  }
  const groups = grouping === "source" ? [...materialGroups].map(([label, events]) => ({ label, events })) : [{ label: "", events: visible }];
  const outputs = view.data?.exports ?? [];
  const selectedOutput = output ?? outputs.at(-1);
  const selected = events.find(event => event.id === selectedId);
  const unsavedCount = Object.values(drafts).filter(draft => draft.event !== draft.original.event || draft.note !== draft.original.note).length;
  const changeDraft = (event: ChronologyEvent, revision: number, update: (current: EventDraft) => EventDraft) => {
    setDrafts(current => {
      const previous = current[event.id];
      const next = update(previous ?? eventDraft(event, revision));
      return next === previous ? current : { ...current, [event.id]: next };
    });
  };
  const engine = ocr.data?.engines.find(item => item.id === ocr.data?.defaultEngineId);
  return <div className="min-w-0 space-y-4 wrap-anywhere">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-muted-foreground">{record
        ? `共 ${events.length} 条，待取舍 ${events.filter(event => event.decision === "pending").length} 条，已采用 ${events.filter(event => event.decision === "included").length} 条。`
        : view.isPending ? "正在读取案件大事记…" : "案件大事记尚未载入。"}</p>
      <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void view.refetch()}><RefreshCw />刷新</Button>
    </div>
    {view.error && <p role="alert" className="text-sm text-destructive">大事记读取失败：{errorText(view.error)}</p>}
    {unsavedCount > 0 && <p role="status" className="text-xs text-muted-foreground">{unsavedCount} 条有未保存编辑。切换条目会保留本处输入，请在离开案件前保存取舍。</p>}
    <section className="space-y-3 rounded-[var(--lw-radius-xl)] border border-border p-3" aria-label="从材料提取">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setPicker(true)}><Plus />选择材料</Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy || !record?.documents.length}
          onClick={() => setPaths([...(record?.documents ?? [])].sort((a, b) => b.extractedAt.localeCompare(a.extractedAt)).slice(0, 50).map(document => document.path))}>选入最近材料</Button>
        <Button type="button" size="sm" disabled={busy || !record || !paths.length} onClick={() => void extract()}>提取大事记（{paths.length} 份）</Button>
        {operation === "extract" && <Button type="button" variant="outline" size="sm" onClick={() => controller.current?.abort()}>停止提取</Button>}
      </div>
      {paths.length > 0 && <ul className="max-h-28 space-y-1 overflow-y-auto">{paths.map(path => <li key={path} className="flex min-w-0 items-center gap-2 text-sm">
        <span className="min-w-0 flex-1 truncate" title={path}>{path}</span>
        <Button type="button" variant="ghost" size="icon-xs" disabled={busy} aria-label={`取消选择 ${path}`}
          onClick={() => setPaths(current => current.filter(value => value !== path))}><X /></Button>
      </li>)}</ul>}
      <p className="text-xs text-muted-foreground">规则提取不调用语言模型。扫描材料沿用当前 OCR 设置；{engine
        ? engine.kind === "local" ? `当前为本机 OCR：${engine.label}。` : `当前为远程 OCR：${engine.label}，需要识别的材料将发送到该服务。`
        : "如使用远程 OCR，需要识别的材料会发送到已配置的服务；可在 OCR 设置中查看。"}</p>
      {ocr.error && <div role="alert" className="space-y-2 text-xs text-destructive">
        <p>OCR 设置读取失败，当前识别服务信息暂不可用：{errorText(ocr.error)}</p>
        <Button type="button" variant="outline" size="sm" disabled={ocr.isFetching} onClick={() => void ocr.refetch()}>重新读取 OCR 设置</Button>
      </div>}
      <p className="text-xs text-muted-foreground">只有年月就保留年月，没有固定页码就标明文本段。再次提取相同材料会保留已有取舍；来源变化后新增候选并保留旧摘录。</p>
    </section>
    {record && record.documents.length > 0 && <details className="space-y-2 rounded-[var(--lw-radius-lg)] border border-border p-3 text-sm">
      <summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">材料读取情况（{record.documents.length} 份，其中 {record.documents.filter(document => document.status !== "complete").length} 份待核对）</summary>
      <ul className="space-y-3">{record.documents.map(document => <li key={document.path}>
        <p className="break-all">{document.path} · {document.status === "complete" ? "文字读取完成" : document.status === "partial" ? "部分文字待核对" : "未能读取"} · {document.eventCount} 条候选</p>
        {document.notes.map((note, index) => <p key={index} className="text-xs text-muted-foreground">{note}</p>)}
      </li>)}</ul>
    </details>}
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="按取舍状态筛选">
      {filters.map(item => <Button key={item.value} type="button" size="sm" variant="choice" aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}</Button>)}
      <p className="text-xs text-muted-foreground">按已知时间排序，未明时间放在最后。</p>
    </div>
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="大事记排列方式">
      <Button type="button" size="sm" variant="choice" aria-pressed={grouping === "date"} onClick={() => setGrouping("date")}>按日期排列</Button>
      <Button type="button" size="sm" variant="choice" aria-pressed={grouping === "source"} onClick={() => setGrouping("source")}>按来源材料分组</Button>
    </div>
    {record && visible.length > 0 && <p id={tableHintId} className="text-xs text-muted-foreground">窄窗可左右滚动查看完整表格；键盘可先按 Tab 聚焦事件列表，再用左右方向键滚动。</p>}
    {record && <div tabIndex={0} role="region" aria-label="大事记事件列表" aria-describedby={visible.length ? tableHintId : undefined} className="max-h-80 min-w-0 max-w-full overflow-x-auto overflow-y-auto rounded-[var(--lw-radius-lg)] border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      {visible.length ? <table className="w-full min-w-[48rem] table-fixed text-left text-sm">
        <colgroup><col className="w-40" /><col className="w-64" /><col className="w-64" /><col className="w-24" /></colgroup>
        <thead className="sticky top-0 bg-background"><tr>{["日期", "事件", "出处", "取舍"].map(label => <th key={label} scope="col" className="p-3 font-medium">{label}</th>)}</tr></thead>
        <tbody>{groups.map(group => <Fragment key={group.label}>
          {group.label && <tr className="border-t border-border bg-muted/40"><th scope="rowgroup" colSpan={4} className="break-all p-3 font-medium">{group.label}</th></tr>}
          {group.events.map(event => <tr key={event.id} className="border-t border-border">
          <td className="p-3 align-top"><p>{chronologyDateLabel(event.date)}</p><p className="text-xs text-muted-foreground">{precisions[event.date.precision]}</p></td>
          <td className="max-w-xs p-3 align-top"><Button type="button" variant="link" className="h-auto max-w-full whitespace-normal p-0 text-left" aria-pressed={selectedId === event.id} onClick={() => setSelectedId(event.id)}>{event.event.length > 180 ? event.event.slice(0, 180) + "…" : event.event}</Button>
            {drafts[event.id] && (drafts[event.id].event !== drafts[event.id].original.event || drafts[event.id].note !== drafts[event.id].original.note) && <p className="text-xs text-muted-foreground">有未保存编辑</p>}</td>
          <td className="max-w-xs break-words p-3 align-top text-xs"><p>{chronologySourceLabel(event.source)}</p>
            {sourceHashes.get(event.source.path) !== event.source.sha256 && <p className="text-muted-foreground">来源已变化或无法核对</p>}</td>
          <td className="p-3 align-top">{decisions[event.decision]}</td>
        </tr>)}</Fragment>)}</tbody>
      </table> : <p role="status" className="p-4 text-sm text-muted-foreground">{events.length ? "这个筛选条件下没有条目。" : "尚无大事记。选择材料后提取，再逐条取舍。"}</p>}
    </div>}
    {selected && record && <EventEditor key={selected.id} event={selected} revision={record.revision}
      draft={drafts[selected.id] ?? eventDraft(selected, record.revision)}
      changeDraft={update => changeDraft(selected, record.revision, update)}
      changedSource={sourceHashes.get(selected.source.path) !== selected.source.sha256} busy={busy}
      onOpen={() => openPath(selected.source.path)} onReview={review} />}
    <div aria-live="polite" className="space-y-2">
      {operation && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{operation === "extract" ? "正在读取材料并提取，扫描件可能需要较长时间…" : operation === "review" ? "正在保存取舍…" : operation === "open" ? "正在核对导出版本…" : "正在生成 Word…"}</p>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {error && <p role="alert" className="text-sm text-destructive">操作提示：{error}</p>}
    </div>
    <div className="flex flex-wrap gap-2 border-t border-border pt-3">
      <Button type="button" variant="outline" disabled={busy || !record} onClick={() => void exportWord("included")}><FileText />导出已采用 Word</Button>
      <Button type="button" variant="outline" disabled={busy || !record} onClick={() => void exportWord("active")}>导出草稿（含待取舍）</Button>
      {selectedOutput && <Button id={outputId} type="button" disabled={busy} onClick={() => void openExport(selectedOutput, outputId)}>打开大事记 Word</Button>}
    </div>
    {selectedOutput && <div className="space-y-1 text-xs text-muted-foreground">
      <p>所选导出：修订 {selectedOutput.revision}，{selectedOutput.eventCount} 条。{record && record.revision !== selectedOutput.revision ? "当前大事记已有修改，可重新导出。" : ""}</p>
      {selectedOutput.warnings.map(warning => <p key={warning}>{warning}</p>)}
    </div>}
    {outputs.length > 0 && <section className="space-y-3" aria-label="大事记导出回执">
      <h2 className="text-sm font-medium">导出回执（{outputs.length}）</h2>
      <ul className="space-y-2">{[...outputs].reverse().map(receipt => <li key={receipt.id} className="space-y-2 rounded-xl border border-border p-3 text-sm">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><p className="min-w-0 wrap-anywhere">修订 {receipt.revision} · {receipt.selection === "included" ? "已采用" : "含待取舍"} · {receipt.eventCount} 条 · {new Date(receipt.createdAt).toLocaleString()}</p>
          <Button id={`${outputId}-${receipt.id}`} type="button" size="sm" variant="outline" disabled={busy} onClick={() => void openExport(receipt, `${outputId}-${receipt.id}`)}>打开此版 Word</Button></div>
        <p className="break-all text-xs text-muted-foreground">{receipt.relativePath}</p>
        <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">查看文件与来源版本</summary>
          <p className="break-all">导出文件 SHA-256：{receipt.sha256}</p>
          {receipt.sources.map(source => <p key={source.path + source.sha256} className="break-all">{source.path} · SHA-256：{source.sha256}</p>)}
        </details>
      </li>)}</ul>
    </section>}
    {picker && <ChronologyFilePicker client={client} workspaceId={workspaceId} selectedPaths={paths} onSelect={setPaths} close={() => setPicker(false)} />}
  </div>;
}

export function ChronologyPanel(props: Props & { active?: boolean }) {
  return <ChronologyWorkspace key={props.client.baseUrl + "/" + props.client.credentialScope + "/" + props.workspaceId}
    {...props} active={props.active ?? true} />;
}
