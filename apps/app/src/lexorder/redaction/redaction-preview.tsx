import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, FileText, Folder, LocateFixed, RefreshCw } from "lucide-react";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import type {
  RedactionCandidate,
  RedactionDestination,
  RedactionDocument,
  RedactionKind,
  RedactionPreview as PreviewData,
  RedactionResult,
  RedactionSegment,
} from "@legalwork/types/lexorder-redaction";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { applyRedaction, getRedactionOptions, previewRedaction, redactionQueryKey, restoreRedaction } from "./client";

type Props = {
  client: LegalworkServerClient;
  workspaceId: string;
  sessionId?: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void;
  active?: boolean;
  initialFocusId?: string;
};
type CandidateGroup = { mappingId: string; kind: RedactionKind; candidates: RedactionCandidate[] };
type Work = "preview" | "apply" | "restore";
type Choice = { value: string; label: string };
const candidatePageSize = 50;

const kindNames: Record<RedactionKind, string> = {
  person: "姓名", organization: "机构名称", resident_id: "身份证号", mobile: "手机号",
  landline: "固定电话", bank_card: "银行卡号", credit_code: "统一社会信用代码",
  passport: "护照号", plate: "车牌号", email: "邮箱", wechat: "微信号", address: "详细地址",
};
const sourceNames = { pattern: "规则识别", dictionary: "案件名单", model: "模型补充" };
const confidenceNames = { high: "高", medium: "中", low: "低" };

function errorText(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "请求未完成，请重试。";
}

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN");
}

function Notes({ notes }: { notes: readonly string[] }) {
  const items = [...new Set(notes.filter(Boolean))];
  if (!items.length) return null;
  return <ul className="list-disc space-y-1 wrap-anywhere ps-4 text-sm text-[var(--lw-text-secondary)]">
    {items.map(note => <li key={note}>{note}</li>)}
  </ul>;
}

function ChoiceField({ label, value, choices, disabled, onChange, active }: {
  label: string; value: string; choices: Choice[]; disabled: boolean; onChange: (value: string) => void;
  active: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  return <div className="grid min-w-0 gap-2">
    <Label htmlFor={id}>{label}</Label>
    <Select value={value} items={choices} disabled={disabled} open={active && open} onOpenChange={value => { if (active) setOpen(value); }} onValueChange={next => { if (active && next !== null) onChange(next); }}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent finalFocus={active ? undefined : false}>{choices.map(choice => <SelectItem key={choice.value} value={choice.value}>{choice.label}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}

function Destination({ destination, purpose }: { destination: RedactionDestination; purpose: string }) {
  return <p className="wrap-anywhere text-sm text-[var(--lw-text-secondary)]">
    {purpose}：{destination.execution === "remote" ? "远程" : "本地"} · {destination.label} · {destination.destination}
    {destination.model && <span> · {destination.model}</span>}
  </p>;
}

function RedactionFiles({ client, workspaceId, paths, disabled, onChange, active }: {
  client: LegalworkServerClient; workspaceId: string; paths: string[]; disabled: boolean; onChange: (paths: string[]) => void; active: boolean;
}) {
  const [directory, setDirectory] = useState("");
  const [search, setSearch] = useState("");
  const id = useId();
  const listing = useQuery({
    queryKey: [...redactionQueryKey(client, workspaceId), "files", directory],
    queryFn: () => client.listWorkspaceDirectory(workspaceId, directory),
    enabled: active,
  });
  const entries = (listing.data?.entries ?? []).filter(entry => !entry.name.startsWith(".")
    && (entry.kind === "dir" || /\.(txt|md|markdown|docx|pdf)$/i.test(entry.name))
    && entry.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(b.kind === "dir") - Number(a.kind === "dir") || a.name.localeCompare(b.name, "zh-CN"));
  return <div className="min-w-0 space-y-3">
    <div className="flex min-w-0 items-center gap-2">
      <Button type="button" variant="ghost" size="icon-sm" aria-label="上一级文件夹" disabled={disabled || !directory}
        onClick={() => { setDirectory(directory.split("/").slice(0, -1).join("/")); setSearch(""); }}><ArrowLeft /></Button>
      <span className="min-w-0 flex-1 truncate text-sm" title={directory}>{directory || "案件材料"}</span>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="刷新文件列表" disabled={disabled || listing.isFetching}
        onClick={() => void listing.refetch()}><RefreshCw /></Button>
    </div>
    <Input value={search} disabled={disabled} aria-label="筛选材料" placeholder="按文件名筛选" autoComplete="off"
      onChange={event => setSearch(event.target.value)} />
    <div className="max-h-52 overflow-y-auto rounded-[var(--lw-radius-lg)] border" aria-busy={listing.isFetching}>
      {listing.isPending ? <p role="status" className="p-3 text-sm">正在读取案件材料…</p>
        : listing.error ? <p role="alert" className="break-words p-3 text-sm text-destructive">读取材料失败：{errorText(listing.error)}</p>
          : !entries.length ? <p role="status" className="p-3 text-sm text-[var(--lw-text-secondary)]">{search ? "没有匹配的文件或文件夹，请修改或清空筛选词。" : "此处没有可选材料。支持 TXT、Markdown、DOCX 和 PDF。"}</p>
            : <ul {...surfaceMotionGroup}>{entries.map((entry, index) => <li key={entry.path} {...surfaceMotionItem(index)}>
              {entry.kind === "dir" ? <Button type="button" variant="ghost" disabled={disabled} className="min-w-0 w-full justify-start"
                onClick={() => { setDirectory(entry.path); setSearch(""); }}><Folder /><span className="min-w-0 truncate">{entry.name}</span></Button>
                : <Label className="flex min-w-0 cursor-pointer items-center gap-3 rounded-[var(--lw-radius-lg)] px-3 py-2 hover:bg-accent" htmlFor={`${id}-${index}`}>
                    <Checkbox id={`${id}-${index}`} checked={paths.includes(entry.path)} disabled={disabled}
                      onCheckedChange={checked => onChange(checked ? [...new Set([...paths, entry.path])] : paths.filter(path => path !== entry.path))} />
                    <FileText className="size-4 shrink-0" /><span className="min-w-0 truncate" title={entry.path}>{entry.name}</span>
                  </Label>}
            </li>)}</ul>}
    </div>
    {listing.data?.truncated && <p className="text-sm text-[var(--lw-text-secondary)]">文件列表过长，当前只显示部分内容。请进入具体文件夹查找。</p>}
    {paths.length > 0 && <div className="space-y-2">
      <div className="flex items-center justify-between gap-2"><p className="text-sm">已选 {paths.length} 份材料</p>
        <Button type="button" size="xs" variant="ghost" disabled={disabled} onClick={() => onChange([])}>清空选择</Button></div>
      <ul {...surfaceMotionGroup} className="max-h-32 space-y-1 overflow-y-auto text-sm">{paths.map((path, index) => <li key={path} {...surfaceMotionItem(index)} className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 break-all">{path}</span>
        <Button type="button" size="xs" variant="ghost" disabled={disabled} aria-label={`移除 ${path}`}
          onClick={() => onChange(paths.filter(item => item !== path))}>移除</Button>
      </li>)}</ul>
    </div>}
  </div>;
}

function groupCandidates(candidates: RedactionCandidate[]): CandidateGroup[] {
  const groups = new Map<string, CandidateGroup>();
  for (const candidate of candidates) {
    const group = groups.get(candidate.mappingId);
    if (group) group.candidates.push(candidate);
    else groups.set(candidate.mappingId, { mappingId: candidate.mappingId, kind: candidate.kind, candidates: [candidate] });
  }
  return [...groups.values()];
}

function candidateContext(segment: RedactionSegment | undefined, candidate: RedactionCandidate): string {
  if (!segment) return candidate.original;
  const start = Math.max(0, candidate.start - 20), end = Math.min(segment.text.length, candidate.end + 24);
  return (start ? "…" : "") + segment.text.slice(start, end).replace(/\s+/g, " ") + (end < segment.text.length ? "…" : "");
}

function TextSegment({ segment, candidates, selected, replacements, redacted, pdf, focusedId, onFocus, register }: {
  segment: RedactionSegment; candidates: RedactionCandidate[]; selected: Record<string, boolean>;
  replacements: Record<string, string>; redacted: boolean; pdf: boolean; focusedId: string | null;
  onFocus: (candidate: RedactionCandidate) => void; register?: (id: string, element: HTMLButtonElement | null) => void;
}) {
  let cursor = 0;
  const pieces = candidates.map(candidate => {
    // The server emits non-overlapping offsets. Defensive bounds checks keep a stale
    // or malformed response from duplicating unrelated text in the preview.
    if (candidate.start < cursor || candidate.end <= candidate.start || candidate.end > segment.text.length
      || segment.text.slice(candidate.start, candidate.end) !== candidate.original) return null;
    const before = segment.text.slice(cursor, candidate.start);
    cursor = candidate.end;
    const checked = selected[candidate.id] === true;
    const value = redacted && checked ? (pdf ? "■（遮盖）" : replacements[candidate.mappingId] ?? candidate.replacement) : candidate.original;
    return <Fragment key={candidate.id}>{before}<button type="button"
      ref={element => register?.(candidate.id, element)}
      title={`${kindNames[candidate.kind]} · ${checked ? "将脱敏" : "保留原文"}`}
      aria-label={`定位${kindNames[candidate.kind]}：${redacted && checked ? "脱敏内容" : candidate.original}`}
      className={`inline whitespace-pre-wrap rounded-[var(--lw-radius-sm)] text-left underline decoration-dotted underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${checked ? "bg-accent text-accent-foreground" : "bg-muted/50 text-[var(--lw-text-secondary)]"} ${focusedId === candidate.id ? "ring-2 ring-ring" : ""}`}
      onClick={() => onFocus(candidate)}>{value || "（空代称）"}</button></Fragment>;
  });
  return <section className="space-y-2">
    <h4 className="text-xs font-medium text-[var(--lw-text-secondary)]">{segment.label}</h4>
    <div className="whitespace-pre-wrap wrap-anywhere text-sm leading-7">{pieces}{segment.text.slice(cursor) || (segment.text.length ? "" : "（无可提取文字）")}</div>
  </section>;
}

function ResultFiles({ result, restored, onOpenFile, workspaceId, active }: { result: RedactionResult; restored: boolean; onOpenFile: Props["onOpenFile"]; workspaceId: string; active: boolean }) {
  return <section className="shrink-0 space-y-3 rounded-[var(--lw-radius-lg)] border p-4" aria-live="polite">
    <h3 className="font-medium">{restored ? "已另存还原副本" : "已生成脱敏副本"}：{result.files.length} 份</h3>
    <ul {...surfaceMotionGroup} className="space-y-2">{result.files.map((file, index) => {
      const focusTargetId = `redaction-result-${encodeURIComponent(workspaceId + "/" + result.batchId + "/" + file.path)}`;
      return <li key={file.path} {...surfaceMotionItem(index)} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
      <div className="min-w-0 flex-1"><p className="break-all">{file.path}</p><p className="break-all text-xs text-[var(--lw-text-secondary)]">原件：{file.sourcePath}</p></div>
      <Button id={focusTargetId} type="button" variant="outline" size="sm" disabled={!active}
        onClick={() => { if (active) onOpenFile({ kind: "file", path: file.path, name: file.path.split("/").at(-1) ?? file.path }, focusTargetId); }}>打开副本</Button>
    </li>; })}</ul>
    <Notes notes={result.warnings} />
  </section>;
}

function RedactionEditor({ client, workspaceId, sessionId, onOpenFile, active, initialFocusId }: Props & { active: boolean }) {
  const id = useId();
  const [paths, setPaths] = useState<string[]>([]);
  const [filesOpen, setFilesOpen] = useState(true);
  const [nameModelId, setNameModelId] = useState("");
  const [ocrEngineId, setOcrEngineId] = useState("");
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [replacements, setReplacements] = useState<Record<string, string>>({});
  const [activeDocumentId, setActiveDocumentId] = useState("");
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ candidateId: string; target: "candidate" | "text" } | null>(null);
  const [candidateFilter, setCandidateFilter] = useState("");
  const [candidatePage, setCandidatePage] = useState(0);
  const [work, setWork] = useState<Work | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ value: RedactionResult; restored: boolean } | null>(null);
  const [restoreBatchId, setRestoreBatchId] = useState("");
  const request = useRef<{ sequence: number; controller: AbortController | null; kind: Work | null }>({ sequence: 0, controller: null, kind: null });
  const busy = useRef(false);
  const mounted = useRef(true);
  const root = useRef<HTMLElement>(null), available = useRef(active), returned = useRef<string | undefined>(undefined);
  const candidateNodes = useRef(new Map<string, HTMLDivElement>());
  const textNodes = useRef(new Map<string, HTMLButtonElement>());
  const options = useQuery({
    queryKey: redactionQueryKey(client, workspaceId, sessionId),
    queryFn: ({ signal }) => getRedactionOptions(client, workspaceId, sessionId, signal),
    enabled: active,
    refetchOnWindowFocus: false,
  });
  useLayoutEffect(() => {
    available.current = active;
    if (!active && request.current.kind === "preview") {
      request.current.sequence += 1; request.current.controller?.abort();
      request.current.controller = null; request.current.kind = null; busy.current = false; setWork(null);
    }
    return () => { available.current = false; };
  }, [active]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; request.current.sequence += 1; request.current.controller?.abort(); };
  }, []);
  useEffect(() => {
    if (!active || !focusedId) return;
    candidateNodes.current.get(focusedId)?.scrollIntoView({ block: "nearest" });
    textNodes.current.get(focusedId)?.scrollIntoView({ block: "nearest" });
  }, [active, focusedId, activeDocumentId, candidatePage, candidateFilter]);
  useEffect(() => {
    if (!active || !focusRequest) return;
    const node = focusRequest.target === "text" ? textNodes.current.get(focusRequest.candidateId)
      : candidateNodes.current.get(focusRequest.candidateId)?.querySelector<HTMLElement>('[role="checkbox"]');
    node?.focus();
    setFocusRequest(null);
  }, [active, focusRequest]);
  useEffect(() => {
    if (!active || !initialFocusId) { returned.current = undefined; return; }
    if (returned.current === initialFocusId) return;
    const target = document.getElementById(initialFocusId);
    if (target && root.current?.contains(target)) { target.focus(); returned.current = initialFocusId; }
  }, [active, initialFocusId, result]);

  const candidatesBySegment = useMemo(() => {
    const bySegment = new Map<string, RedactionCandidate[]>();
    for (const candidate of preview?.candidates ?? []) {
      const current = bySegment.get(candidate.segmentId);
      if (current) current.push(candidate);
      else bySegment.set(candidate.segmentId, [candidate]);
    }
    for (const items of bySegment.values()) items.sort((a, b) => a.start - b.start || b.end - a.end);
    return bySegment;
  }, [preview]);
  const documentsById = useMemo(() => new Map((preview?.documents ?? []).map(document => [document.id, document])), [preview]);
  const segmentsById = useMemo(() => new Map((preview?.documents ?? []).flatMap(document => document.segments.map(segment => [segment.id, segment] satisfies [string, RedactionSegment]))), [preview]);
  const filteredCandidates = useMemo(() => {
    const filter = candidateFilter.trim().toLocaleLowerCase("zh-CN");
    return (preview?.candidates ?? []).filter(candidate => !filter || [candidate.original,
      replacements[candidate.mappingId] ?? candidate.replacement, documentsById.get(candidate.documentId)?.path ?? ""]
      .some(value => value.toLocaleLowerCase("zh-CN").includes(filter)));
  }, [candidateFilter, preview, replacements, documentsById]);
  const candidatePageCount = Math.max(1, Math.ceil(filteredCandidates.length / candidatePageSize));
  const displayedCandidatePage = Math.min(candidatePage, candidatePageCount - 1);
  const groups = useMemo(() => groupCandidates(filteredCandidates.slice(displayedCandidatePage * candidatePageSize,
    (displayedCandidatePage + 1) * candidatePageSize)), [filteredCandidates, displayedCandidatePage]);
  const activeDocument: RedactionDocument | undefined = documentsById.get(activeDocumentId);
  const checkedCount = preview?.candidates.filter(candidate => selected[candidate.id] === true).length ?? 0;
  const missingReplacement = preview?.candidates.some(candidate => selected[candidate.id] && !(replacements[candidate.mappingId] ?? candidate.replacement).trim()) ?? false;
  const chosenNameModel = options.data?.nameModels.find(model => model.id === nameModelId);
  const effectiveOcrId = ocrEngineId || options.data?.defaultOcrEngineId;
  const chosenOcr = options.data?.ocrEngines.find(engine => engine.id === effectiveOcrId);
  const hasPdf = paths.some(path => /\.pdf$/i.test(path));

  function invalidatePreview() {
    request.current.sequence += 1;
    request.current.controller?.abort();
    setPreview(null); setSelected({}); setReplacements({}); setFocusedId(null); setError(null); setCandidateFilter(""); setCandidatePage(0);
  }
  function focusCandidate(candidate: RedactionCandidate, target: "candidate" | "text" = "candidate") {
    setActiveDocumentId(candidate.documentId); setFocusedId(candidate.id);
    setFocusRequest({ candidateId: candidate.id, target });
    setCandidateFilter("");
    const index = preview?.candidates.findIndex(item => item.id === candidate.id) ?? -1;
    setCandidatePage(index < 0 ? 0 : Math.floor(index / candidatePageSize));
  }
  async function run<T>(kind: Work, operation: (signal: AbortSignal) => Promise<T>, apply: (value: T) => void) {
    if (!available.current || busy.current) return;
    busy.current = true;
    const controller = new AbortController();
    const sequence = request.current.sequence + 1;
    request.current = { sequence, controller, kind };
    setWork(kind); setError(null);
    try {
      const value = await operation(controller.signal);
      if (mounted.current && request.current.sequence === sequence) apply(value);
    } catch (failure) {
      if (mounted.current && request.current.sequence === sequence && !controller.signal.aborted) setError(errorText(failure));
    } finally {
      if (mounted.current && request.current.sequence === sequence) { busy.current = false; setWork(null); request.current.controller = null; request.current.kind = null; }
    }
  }
  function identify() {
    if (!active || !paths.length || !options.data || work) return;
    setResult(null);
    void run("preview", signal => previewRedaction(client, workspaceId, {
      paths, ...(nameModelId ? { nameModelId } : {}), ...(effectiveOcrId ? { ocrEngineId: effectiveOcrId } : {}), ...(sessionId ? { sessionId } : {}),
    }, signal), value => {
      setPreview(value);
      setSelected(Object.fromEntries(value.candidates.map(candidate => [candidate.id, true])));
      setReplacements(Object.fromEntries(value.candidates.map(candidate => [candidate.mappingId, candidate.replacement])));
      setActiveDocumentId(value.documents[0]?.id ?? ""); setFocusedId(null); setCandidateFilter(""); setCandidatePage(0); setFilesOpen(false);
    });
  }
  function generate() {
    if (!active || !preview || work || missingReplacement) return;
    const selectedMappings = new Set(preview.candidates.filter(candidate => selected[candidate.id] === true).map(candidate => candidate.mappingId));
    void run("apply", signal => applyRedaction(client, workspaceId, {
      previewId: preview.previewId, mapRevision: preview.mapRevision,
      selections: preview.candidates.map(candidate => ({ candidateId: candidate.id, selected: selected[candidate.id] === true,
        replacement: selectedMappings.has(candidate.mappingId) ? replacements[candidate.mappingId] ?? candidate.replacement : candidate.replacement })),
    }, signal), value => {
      setResult({ value, restored: false }); setRestoreBatchId(value.batchId);
      // The persisted mapping has advanced. A subsequent copy requires a fresh preview.
      setPreview(null); setSelected({}); setReplacements({}); setFocusedId(null);
      if (available.current) void options.refetch();
    });
  }
  function restore() {
    if (!active || !restoreBatchId || work) return;
    void run("restore", signal => restoreRedaction(client, workspaceId, { batchId: restoreBatchId }, signal), value => {
      setResult({ value, restored: true }); if (available.current) void options.refetch();
    });
  }

  return <section ref={root} className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto wrap-anywhere" aria-label="材料脱敏工作台" aria-busy={work !== null}>
    <div className="shrink-0 space-y-4">
      <details open={filesOpen} onToggle={event => setFilesOpen(event.currentTarget.open)} className="space-y-3">
        <summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring text-sm font-medium">选择材料 · 已选 {paths.length} 份</summary>
        <RedactionFiles client={client} workspaceId={workspaceId} paths={paths} active={active} disabled={!active || work !== null}
          onChange={next => { invalidatePreview(); setPaths(next); }} />
      </details>
      {options.isPending ? <p role="status" className="text-sm">正在读取识别方式…</p>
        : options.error ? <Alert variant="destructive"><AlertTitle>读取识别方式失败</AlertTitle><AlertDescription>{errorText(options.error)}</AlertDescription>
            <Button type="button" variant="outline" size="sm" className="mt-2 w-fit" disabled={options.isFetching} onClick={() => void options.refetch()}>重试</Button></Alert>
          : options.data && <div className="space-y-2">
              <Notes notes={options.data.warnings} />
              <div className="grid gap-3 sm:grid-cols-2">
                <ChoiceField active={active} label="人名、机构名补充识别" value={nameModelId} disabled={work !== null}
                  choices={[{ value: "", label: "仅使用案件名单与规则" }, ...options.data.nameModels.map(model => ({ value: model.id, label: model.label }))]}
                  onChange={value => { invalidatePreview(); setNameModelId(value); }} />
                {hasPdf && <ChoiceField active={active} label="扫描页文字识别" value={ocrEngineId} disabled={work !== null}
                  choices={[{ value: "", label: "自动选择本地 OCR" }, ...options.data.ocrEngines.filter(engine => engine.regions).map(engine => ({ value: engine.id, label: engine.label }))]}
                  onChange={value => { invalidatePreview(); setOcrEngineId(value); }} />}
              </div>
              {!chosenNameModel && <p className="text-xs text-[var(--lw-text-secondary)]">未选择模型时，只处理案件信息里登记的当事人姓名和名称；材料中出现的其他人名、机构名不会被处理。</p>}
              {chosenNameModel && <><Destination destination={chosenNameModel} purpose="名称识别目的地" />
                <p className="text-xs text-[var(--lw-text-secondary)]">点击「识别并预览」后，材料文字将发送到上述模型，用于补充姓名和机构名称候选。</p></>}
              {hasPdf && (chosenOcr ? <><Destination destination={chosenOcr} purpose="PDF 页面识别目的地" />
                <p className="text-xs text-[var(--lw-text-secondary)]">需要识别的页面图像会交给上述 OCR 处理，以定位扫描页中的信息。</p></>
                : <p className="text-sm text-[var(--lw-text-secondary)]">尚无可定位的本地 OCR。扫描材料需要可返回位置的 OCR 才能生成遮盖副本。</p>)}
            </div>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={!paths.length || !options.data || work !== null} onClick={identify}>{work === "preview" ? "正在识别…" : "识别并预览"}</Button>
        <p className="text-sm text-[var(--lw-text-secondary)]">案号和法院名称默认保留。原件始终保留。</p>
      </div>
      {error && <Alert variant="destructive"><AlertTitle>操作未完成</AlertTitle><AlertDescription className="wrap-anywhere">{error}</AlertDescription></Alert>}
    </div>

    {preview && <section className="flex min-h-96 min-w-0 flex-1 flex-col gap-3" aria-label="逐项核对脱敏内容">
      <div className="shrink-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-medium">{preview.documents.length} 份材料 · 发现 {preview.candidates.length} 处信息 · 已勾选 {checkedCount} 处</h3>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" disabled={work !== null} onClick={() => setSelected(Object.fromEntries(preview.candidates.map(candidate => [candidate.id, true])))}>全部脱敏</Button>
            <Button type="button" variant="ghost" size="sm" disabled={work !== null} onClick={() => setSelected(Object.fromEntries(preview.candidates.map(candidate => [candidate.id, false])))}>全部保留</Button>
          </div>
        </div>
        <Notes notes={preview.warnings} />
        {preview.destinations.length > 0 && <details className="text-sm"><summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring text-[var(--lw-text-secondary)]">本次识别使用的目的地</summary>
          <div className="mt-2 space-y-1">{preview.destinations.map(destination => <Destination key={destination.id} destination={destination} purpose="识别服务" />)}</div>
        </details>}
        <ChoiceField active={active} label="正在核对的材料" value={activeDocumentId} choices={preview.documents.map(document => ({ value: document.id, label: document.path }))}
          disabled={work !== null} onChange={value => { setActiveDocumentId(value); setFocusedId(null); }} />
        {activeDocument && <Notes notes={activeDocument.warnings} />}
        {activeDocument?.format === "pdf" && <p className="text-sm text-[var(--lw-text-secondary)]">下方为文字核对视图。PDF 副本使用黑块遮盖，可能覆盖同一文字块或 OCR 行；不写入代称，原文字层、批注和文档属性不带入副本。</p>}
      </div>
      <div className="grid min-h-0 min-w-0 flex-1 gap-3 lg:grid-cols-3">
        <div {...surfaceMotionGroup} className="grid min-h-0 min-w-0 gap-3 md:grid-cols-2 lg:col-span-2">
          {[false, true].map((redacted, index) => <section key={String(redacted)} {...surfaceMotionItem(index)} className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[var(--lw-radius-lg)] border">
            <h4 className="shrink-0 border-b bg-muted/30 px-3 py-2 text-sm font-medium">{redacted ? "脱敏预览" : "原文"}</h4>
            <div tabIndex={0} role="region" aria-label={redacted ? "脱敏预览文字" : "原文文字"} className="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
              {activeDocument?.segments.map(segment => <TextSegment key={segment.id} segment={segment} candidates={candidatesBySegment.get(segment.id) ?? []}
                selected={selected} replacements={replacements} redacted={redacted} pdf={activeDocument.format === "pdf"} focusedId={focusedId} onFocus={focusCandidate}
                register={redacted ? undefined : (candidateId, element) => { if (element) textNodes.current.set(candidateId, element); else textNodes.current.delete(candidateId); }} />)}
              {activeDocument && !activeDocument.segments.length && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">没有可显示的文字。请查看材料提示。</p>}
            </div>
          </section>)}
        </div>
        <aside {...surfaceMotionGroup} className="min-h-0 min-w-0 space-y-3 overflow-y-auto rounded-[var(--lw-radius-lg)] border p-3" aria-label="脱敏候选列表">
          <p className="text-xs text-[var(--lw-text-secondary)]">逐处勾选决定是否处理。修改代称会同步本批同一主体的所有出现位置。</p>
          <Input value={candidateFilter} aria-label="筛选脱敏候选" placeholder="筛选原文、代称或文件" autoComplete="off"
            onChange={event => { setCandidateFilter(event.target.value); setCandidatePage(0); }} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--lw-text-secondary)]">
            <span>{filteredCandidates.length} 处 · 第 {displayedCandidatePage + 1} / {candidatePageCount} 页</span>
            <div className="flex gap-1"><Button type="button" variant="ghost" size="xs" disabled={displayedCandidatePage === 0}
              onClick={() => setCandidatePage(displayedCandidatePage - 1)}>上一页</Button>
              <Button type="button" variant="ghost" size="xs" disabled={displayedCandidatePage + 1 >= candidatePageCount}
                onClick={() => setCandidatePage(displayedCandidatePage + 1)}>下一页</Button></div>
          </div>
          {!groups.length && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{preview.candidates.length ? "没有匹配的候选，请调整筛选条件。" : "本次没有识别到候选信息。请结合原文检查是否有遗漏。"}</p>}
          {groups.map((group, groupIndex) => <section key={group.mappingId} {...surfaceMotionItem(groupIndex)} className="space-y-2 rounded-[var(--lw-radius-lg)] border p-3">
            <h4 className="wrap-anywhere text-sm font-medium">{kindNames[group.kind]} · {[...new Set(group.candidates.map(candidate => candidate.original))].join(" / ")}</h4>
            <Label htmlFor={`${id}-replacement-${groupIndex}`}>统一代称</Label>
            <Input id={`${id}-replacement-${groupIndex}`} value={replacements[group.mappingId] ?? group.candidates[0]?.replacement ?? ""} disabled={work !== null} autoComplete="off" spellCheck={false} maxLength={1024}
              onChange={event => { const value = event.target.value; setReplacements(current => ({ ...current, [group.mappingId]: value })); }} />
            <ul className="space-y-3">{group.candidates.map(candidate => {
              const document = documentsById.get(candidate.documentId), segment = segmentsById.get(candidate.segmentId);
              return <li key={candidate.id}><div ref={element => { if (element) candidateNodes.current.set(candidate.id, element); else candidateNodes.current.delete(candidate.id); }}
                className={`space-y-1 rounded-[var(--lw-radius-sm)] p-1 ${focusedId === candidate.id ? "bg-accent" : ""}`}>
                <div className="flex items-start gap-2">
                  <Label className="min-w-0 flex-1 items-start gap-2 leading-5" htmlFor={`${id}-candidate-${candidate.id}`}>
                    <Checkbox id={`${id}-candidate-${candidate.id}`} className="mt-0.5" disabled={work !== null} checked={selected[candidate.id] === true}
                      onCheckedChange={checked => setSelected(current => ({ ...current, [candidate.id]: checked === true }))} />
                    <span className="min-w-0 break-all text-xs">{document?.path} · {segment?.label}</span>
                  </Label>
                  <Button type="button" variant="ghost" size="icon-xs" aria-label={`定位 ${candidate.original}`} title="定位原文" onClick={() => focusCandidate(candidate, "text")}><LocateFixed /></Button>
                </div>
                <p className="break-words text-xs">{candidateContext(segment, candidate)}</p>
                <p className="text-xs text-[var(--lw-text-secondary)]">{sourceNames[candidate.source]} · 置信度{confidenceNames[candidate.confidence]}</p>
                <Notes notes={candidate.notes ?? []} />
              </div></li>;
            })}</ul>
          </section>)}
        </aside>
      </div>
      <div className="shrink-0 space-y-2">
        {missingReplacement && <p role="alert" className="text-sm text-destructive">请为已勾选的信息填写代称。</p>}
        <Button type="button" disabled={work !== null || missingReplacement} onClick={generate}>{work === "apply" ? "正在生成副本…" : `生成 ${preview.documents.length} 份脱敏副本`}</Button>
      </div>
    </section>}

    {result && <ResultFiles result={result.value} restored={result.restored} onOpenFile={onOpenFile} workspaceId={workspaceId} active={active} />}
    <div className="shrink-0 space-y-3 border-t pt-3">
      <p className="text-sm text-[var(--lw-text-secondary)]">映射表和恢复材料可以还原原文，请与对外副本分开保管。</p>
      <details className="space-y-3">
        <summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring text-sm font-medium">还原之前生成的材料</summary>
        {options.isPending ? <p role="status" className="text-sm text-[var(--lw-text-secondary)]">正在读取可还原批次…</p>
          : options.error && !options.data ? <p role="alert" className="text-sm text-destructive">可还原批次读取失败，请在上方重新读取识别方式。</p>
          : options.data?.batches.length ? <>
          <ChoiceField active={active} label="选择批次" value={restoreBatchId} disabled={work !== null}
            choices={[{ value: "", label: "请选择已生成的批次" }, ...options.data.batches.map(batch => ({ value: batch.id, label: `${formatTime(batch.createdAt)} · ${batch.fileCount} 份 · ${batch.id.slice(0, 8)}` }))]}
            onChange={setRestoreBatchId} />
          <p className="text-sm text-[var(--lw-text-secondary)]">还原会从本地恢复材料另存完整原文副本，不覆盖原件或已生成的脱敏副本。</p>
          <Button type="button" variant="outline" disabled={!restoreBatchId || work !== null} onClick={restore}>{work === "restore" ? "正在还原…" : "另存还原副本"}</Button>
        </> : <p className="text-sm text-[var(--lw-text-secondary)]">此案件还没有可还原的批次。</p>}
      </details>
    </div>
  </section>;
}

export function RedactionWorkspaceContent({ active = true, ...props }: Props) {
  const scope = JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId, props.sessionId ?? ""]);
  return <RedactionEditor key={scope} {...props} active={active} />;
}
