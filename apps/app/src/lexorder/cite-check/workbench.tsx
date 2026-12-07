import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Download, FileSearch, RefreshCw, X } from "lucide-react";
import { LegalworkServerError } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { CITE_CHECK_MAX_TEXT } from "@legalwork/types/lexorder-cite-check";
import {
  CITE_WORKBENCH_MAX_FILE_BYTES,
  type CiteCheckMarkStatus,
  type CiteCheckMarkValue,
  type CiteCheckMarksSnapshot,
  type CiteWorkbenchView,
} from "../../../../../packages/types/src/lexorder-cite-workbench";
import type { CiteCheckScope } from "./cite-check-client";
import { JurisdictionCoverage } from "./jurisdiction-coverage";
import { downloadCiteWorkbench, getCiteWorkbench, runCiteWorkbench, saveCiteWorkbenchMark } from "./workbench-client";
import { CitationSummary, markLabel, WorkbenchCitation } from "./workbench-citation";
import { workbenchText as text } from "./workbench-copy";
import { referenceTitle, workbenchLocation, WorkbenchReader } from "./workbench-reader";
import { getWorkbenchSelectionContext, useWorkbenchSelectionRecovery, WorkbenchSelectionNotice } from "./workbench-selection-context";

type MarkDraft = { value: CiteCheckMarkValue; expectedRevision: number; version: number };
type SaveFailure = { message: string; stale: boolean };
type DetachedDraft = { key: string; documentTitle: string; reference: string; value: CiteCheckMarkValue };
type Operation = "run" | "export" | "reload";
type BeforeClose = () => Promise<boolean>;
export type CiteCheckWorkbenchProps = CiteCheckScope & { initialText?: string };
type InternalProps = CiteCheckWorkbenchProps & { active?: boolean; registerBeforeClose?: (callback: BeforeClose | null) => void };
const emptyMark: CiteCheckMarkValue = { status: null, note: "" };
const rowsPerPage = 25;
const filters: Array<"all" | "unmarked" | CiteCheckMarkStatus> = ["all", "unmarked", "confirmed", "needs_change", "uncertain"];
const displayTime = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
const sameValue = (first: CiteCheckMarkValue, second: CiteCheckMarkValue) => first.status === second.status && first.note === second.note;
const errorMessage = (error: unknown, fallback: string) => error instanceof LegalworkServerError
  ? error.status === 403 ? "权限被拒绝，请检查当前连接的访问权限。" : `${fallback} ${error.message}`
  : fallback;

function scopeKey(scope: CiteCheckScope): string {
  return JSON.stringify([scope.client.baseUrl, scope.client.credentialScope, scope.workspaceId, scope.sessionId]);
}

export function CiteCheckWorkbench(props: InternalProps) {
  return <ScopedWorkbench key={scopeKey(props)} {...props} />;
}

function ScopedWorkbench({ initialText = "", active = true, registerBeforeClose, ...scope }: InternalProps) {
  const [view, setView] = useState<CiteWorkbenchView | null>(null);
  const currentView = useRef<CiteWorkbenchView | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [operation, setOperation] = useState<Operation | null>(null);
  const currentOperation = useRef<Operation | null>(null);
  const [drafts, setDrafts] = useState<Record<string, MarkDraft>>({});
  const currentDrafts = useRef<Record<string, MarkDraft>>({});
  const [failures, setFailures] = useState<Record<string, SaveFailure>>({});
  const currentFailures = useRef<Record<string, SaveFailure>>({});
  const [savingRow, setSavingRow] = useState<string | null>(null);
  const [detachedDrafts, setDetachedDrafts] = useState<DetachedDraft[]>([]);
  const pending = useRef(new Set<string>());
  const savePromise = useRef<Promise<boolean> | null>(null);
  const draftVersion = useRef(0);
  const noteTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const mounted = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selection, setSelection] = useState(0);
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [page, setPage] = useState(0);
  const [sourceOpen, setSourceOpen] = useState(true);
  const [kind, setKind] = useState<"text" | "docx" | "pdf">("text");
  const [sourceText, setSourceText] = useState(initialText);
  const [title, setTitle] = useState(text("default_title"));
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [asOf, setAsOf] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const formId = useId();
  const { registerReference, requestFocus } = useWorkbenchSelectionRecovery();

  function applyView(next: CiteWorkbenchView) {
    currentView.current = next;
    if (mounted.current) setView(next);
  }
  function changeDrafts(update: (value: Record<string, MarkDraft>) => Record<string, MarkDraft>) {
    const next = update(currentDrafts.current);
    currentDrafts.current = next;
    if (mounted.current) setDrafts(next);
  }
  function failure(rowId: string, value: SaveFailure | null) {
    const next = { ...currentFailures.current };
    if (value) next[rowId] = value;
    else delete next[rowId];
    currentFailures.current = next;
    if (mounted.current) setFailures(next);
  }
  function cancelNoteTimer(rowId: string) {
    const timer = noteTimers.current.get(rowId);
    if (timer !== undefined) clearTimeout(timer);
    noteTimers.current.delete(rowId);
  }
  function cancelNoteTimers() {
    for (const timer of noteTimers.current.values()) clearTimeout(timer);
    noteTimers.current.clear();
  }
  function savedMark(rowId: string) {
    return currentView.current?.marks?.marks.find(mark => mark.rowId === rowId);
  }
  function updateDraft(rowId: string, update: (value: CiteCheckMarkValue) => CiteCheckMarkValue) {
    const saved = savedMark(rowId);
    changeDrafts(current => {
      const value = update(current[rowId]?.value ?? { status: saved?.status ?? null, note: saved?.note ?? "" });
      return { ...current, [rowId]: {
        value: { status: value.status, note: value.note },
        expectedRevision: current[rowId]?.expectedRevision ?? saved?.revision ?? 0,
        version: ++draftVersion.current,
      } };
    });
  }
  function acceptMarks(next: CiteCheckMarksSnapshot) {
    const latest = currentView.current;
    if (!latest?.result || latest.result.document.id !== next.documentId || latest.result.report.id !== next.reportId) {
      throw new Error("标记对应的文书已变化。");
    }
    applyView({ ...latest, marks: next });
  }

  // One queue owns writes, including rapid mark clicks and edits during a save.
  // A response only clears the exact local draft it saved; later typing is retained.
  function drainSaves(): Promise<boolean> {
    if (savePromise.current) return savePromise.current;
    savePromise.current = Promise.resolve().then(async () => {
      let success = true;
      while (pending.current.size) {
        const rowId = pending.current.values().next().value;
        if (rowId === undefined) break;
        pending.current.delete(rowId);
        const draft = currentDrafts.current[rowId];
        const result = currentView.current?.result;
        if (!draft || !result) continue;
        if (sameValue(draft.value, savedMark(rowId) ?? emptyMark)) {
          changeDrafts(current => { const next = { ...current }; delete next[rowId]; return next; });
          failure(rowId, null);
          continue;
        }
        if (mounted.current) setSavingRow(rowId);
        failure(rowId, null);
        try {
          const next = await saveCiteWorkbenchMark(scope, rowId, {
            documentId: result.document.id, reportId: result.report.id,
            expectedRevision: draft.expectedRevision, ...draft.value,
          });
          acceptMarks(next);
          const stored = next.marks.find(mark => mark.rowId === rowId);
          if (!stored) throw new Error("服务器未返回保存后的标记。");
          changeDrafts(current => {
            const latest = current[rowId];
            const updated = { ...current };
            if (!latest || latest.version === draft.version) delete updated[rowId];
            else {
              updated[rowId] = { ...latest, expectedRevision: stored.revision };
              pending.current.add(rowId);
            }
            return updated;
          });
        } catch (error) {
          success = false;
          pending.current.delete(rowId);
          const stale = error instanceof LegalworkServerError && error.status === 409;
          failure(rowId, { stale, message: stale ? text("stale") : errorMessage(error, text("mark_error")) });
        }
      }
      return success;
    }).finally(() => {
      savePromise.current = null;
      if (mounted.current) setSavingRow(null);
    });
    return savePromise.current;
  }
  function queueSave(rowId: string) {
    cancelNoteTimer(rowId);
    pending.current.add(rowId);
    return drainSaves();
  }
  function flushDrafts(except?: string): Promise<boolean> {
    cancelNoteTimers();
    if (except) pending.current.delete(except);
    for (const rowId of Object.keys(currentDrafts.current)) if (rowId !== except) pending.current.add(rowId);
    return drainSaves();
  }
  function noteChanged(rowId: string, note: string) {
    updateDraft(rowId, value => ({ ...value, note }));
    cancelNoteTimer(rowId);
    if (!currentFailures.current[rowId]?.stale) {
      noteTimers.current.set(rowId, setTimeout(() => { void queueSave(rowId); }, 650));
    }
  }
  function markChanged(rowId: string, status: CiteCheckMarkStatus | null) {
    updateDraft(rowId, value => ({ ...value, status }));
    void queueSave(rowId);
  }

  function begin(next: Operation): boolean {
    if (currentOperation.current) return false;
    currentOperation.current = next;
    setOperation(next); setActionError(null);
    return true;
  }
  function finish() {
    currentOperation.current = null;
    if (mounted.current) setOperation(null);
  }
  function replaceResult(next: CiteWorkbenchView) {
    const previous = currentView.current?.result;
    const sameReport = !!previous && next.result !== null && previous.report.id === next.result.report.id && previous.document.id === next.result.document.id;
    if (previous && !sameReport) {
      const unsaved = Object.entries(currentDrafts.current).map(([rowId, draft]) => {
        const row = previous.report.rows.find(item => item.id === rowId);
        return { key: `${previous.report.id}:${rowId}:${draft.version}`, documentTitle: previous.document.title,
          reference: row ? referenceTitle(row) : text("reference_number", { number: rowId }), value: draft.value };
      });
      if (mounted.current && unsaved.length) setDetachedDrafts(current => [...current, ...unsaved]);
    }
    applyView(next);
    if (sameReport) {
      changeDrafts(current => {
        const remaining = { ...current };
        for (const [rowId, draft] of Object.entries(current)) {
          const stored = next.marks?.marks.find(mark => mark.rowId === rowId);
          if (sameValue(draft.value, stored ?? emptyMark)) {
            delete remaining[rowId]; failure(rowId, null);
          } else if (draft.expectedRevision !== (stored?.revision ?? 0)) {
            failure(rowId, { stale: true, message: text("stale") });
          }
        }
        return remaining;
      });
    } else {
      cancelNoteTimers(); pending.current.clear();
      changeDrafts(() => ({}));
      currentFailures.current = {};
      if (mounted.current) {
        setFailures({}); setSelectedId(next.result?.report.rows[0]?.id ?? null);
        setPage(0); setFilter("all"); setSelection(0); setSourceOpen(next.result === null);
      }
    }
  }

  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController(); controller.current = abort;
    void getCiteWorkbench(scope, abort.signal).then(next => {
      if (!abort.signal.aborted) { replaceResult(next); setLoadError(null); }
    }).catch(error => {
      if (!abort.signal.aborted) setLoadError(errorMessage(error, text("load_error")));
    }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => {
      abort.abort(); controller.current?.abort();
      mounted.current = false; cancelNoteTimers();
      void flushDrafts();
    };
  }, [scope.client.baseUrl, scope.client.credentialScope, scope.workspaceId, scope.sessionId]);

  useEffect(() => {
    registerBeforeClose?.(async () => !currentOperation.current && await flushDrafts());
    return () => registerBeforeClose?.(null);
  }, [registerBeforeClose]);

  useEffect(() => {
    // The dialog keeps drafts mounted while closed; refresh its server snapshot on reopening.
    if (active && !loading && currentView.current && !currentOperation.current) void reload();
  }, [active]);

  async function reload() {
    if (!begin("reload")) return;
    try {
      await flushDrafts();
      const next = await getCiteWorkbench(scope);
      replaceResult(next); setLoadError(null);
    } catch (error) { setActionError(errorMessage(error, text("load_error"))); }
    finally { finish(); }
  }
  async function run() {
    if (!begin("run")) return;
    const abort = new AbortController(); controller.current = abort;
    try {
      if (!await flushDrafts()) return;
      const common = { title: kind === "text" ? title : file?.name.slice(0, 200) ?? title,
        asOf: asOf || undefined, expectedReportId: currentView.current?.result?.report.id ?? null };
      const input = kind === "text" ? { ...common, kind, text: sourceText } : file ? { ...common, kind, file } : null;
      if (!input) return;
      const next = await runCiteWorkbench(scope, input, abort.signal);
      if (mounted.current && !abort.signal.aborted) replaceResult(next);
    } catch (error) { if (!abort.signal.aborted) setActionError(errorMessage(error, text("run_error"))); }
    finally { finish(); }
  }
  async function download(format: "docx" | "xlsx") {
    if (!begin("export")) return;
    try {
      if (!await flushDrafts()) return;
      const result = currentView.current?.result;
      if (result) await downloadCiteWorkbench(scope, { format, documentId: result.document.id, reportId: result.report.id });
    } catch (error) { setActionError(errorMessage(error, text("export_error"))); }
    finally { finish(); }
  }
  async function retry(rowId: string) {
    const previousFailure = currentFailures.current[rowId];
    if (!begin("reload")) return;
    try {
      await flushDrafts(rowId);
      const latest = await getCiteWorkbench(scope);
      const current = currentView.current?.result;
      if (!current || !latest.result || latest.result.report.id !== current.report.id || latest.result.document.id !== current.document.id || !latest.marks) {
        replaceResult(latest);
        return;
      }
      acceptMarks(latest.marks);
      const draft = currentDrafts.current[rowId];
      if (!draft) return;
      const saved = savedMark(rowId);
      if (!sameValue(draft.value, saved ?? emptyMark) && draft.expectedRevision !== (saved?.revision ?? 0) && !previousFailure?.stale) {
        failure(rowId, { stale: true, message: text("stale") });
        return;
      }
      changeDrafts(values => ({ ...values, [rowId]: { ...draft, expectedRevision: saved?.revision ?? 0 } }));
      await queueSave(rowId);
    } catch (error) { failure(rowId, { stale: previousFailure?.stale ?? false, message: errorMessage(error, text("mark_error")) }); }
    finally { finish(); }
  }

  const result = view?.result;
  const marks = new Map(view?.marks?.marks.map(mark => [mark.rowId, mark]));
  const rows = result?.report.rows ?? [];
  const marked = rows.filter(row => marks.get(row.id)?.status != null).length;
  const filtered = rows.filter(row => filter === "all" || (marks.get(row.id)?.status ?? "unmarked") === filter);
  const actualPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / rowsPerPage) - 1));
  const visible = filtered.slice(actualPage * rowsPerPage, (actualPage + 1) * rowsPerPage);
  const selected = rows.find(row => row.id === selectedId);
  const selectionContext = getWorkbenchSelectionContext({ selectedId, rows, filtered, visible, rowsPerPage });
  const busy = operation !== null || loading;
  const ready = kind === "text" ? Boolean(sourceText.trim()) && sourceText.length <= CITE_CHECK_MAX_TEXT && Boolean(title.trim()) : Boolean(file);
  const selectedSaved = selected ? marks.get(selected.id) : undefined;
  const selectedDraft = selected ? drafts[selected.id] : undefined;
  const unsavedCount = Object.keys(drafts).length;
  function select(rowId: string) { setSelectedId(rowId); setSelection(value => value + 1); }

  return <div lang="zh-CN" className="min-w-0 space-y-4 [overflow-wrap:anywhere]" aria-busy={busy}>
    {loading && <p role="status" className="text-sm text-muted-foreground">{text("loading")}</p>}
    {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
    {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
    {unsavedCount > 0 && <p role="status" className="text-xs text-muted-foreground">
      {text(savingRow ? "saving_all" : "unsaved_count", { count: unsavedCount })}
    </p>}
    {detachedDrafts.length > 0 && <section className="space-y-3 rounded-[var(--lw-radius-xl)] border border-border bg-muted/30 p-4" aria-label={text("detached_title")}>
      <h2 className="font-medium">{text("detached_title")}</h2>
      <p className="text-xs text-muted-foreground">{text("detached_description")}</p>
      {detachedDrafts.map(draft => <div key={draft.key} className="space-y-2">
        <p className="break-words text-sm font-medium">{draft.documentTitle} · {draft.reference}</p>
        <Textarea readOnly aria-label={text("detached_copy")} className="max-h-48 resize-y" rows={4}
          onFocus={event => event.currentTarget.select()}
          value={`${draft.documentTitle}\n${draft.reference}\n${text("lawyer_mark")}：${markLabel(draft.value.status)}\n${text("note")}：${draft.value.note || text("no_note")}`} />
      </div>)}
    </section>}
    {(sourceOpen || !result) && <form className="space-y-3 rounded-[var(--lw-radius-xl)] border border-border p-4" onSubmit={event => {
      event.preventDefault(); if (!busy && ready && !loadError) void run();
    }}>
      <Tabs value={kind} onValueChange={value => {
        if (value === "text" || value === "docx" || value === "pdf") { setKind(value); setFile(null); setFileError(null); }
      }}>
        <TabsList className="w-full flex-wrap group-data-horizontal/tabs:h-auto" aria-label={text("source")}>
          <TabsTrigger value="text" className="h-auto min-w-0 whitespace-normal px-2" disabled={busy}>{text("text")}</TabsTrigger>
          <TabsTrigger value="docx" className="h-auto min-w-0 whitespace-normal px-2" disabled={busy}>{text("docx")}</TabsTrigger>
          <TabsTrigger value="pdf" className="h-auto min-w-0 whitespace-normal px-2" disabled={busy}>{text("pdf")}</TabsTrigger>
        </TabsList>
        <TabsContent value="text" className="space-y-2">
          <Label htmlFor={formId + "-title"}>{text("document_title")}</Label>
          <Input id={formId + "-title"} value={title} maxLength={200} disabled={busy} onChange={event => setTitle(event.target.value)} />
          <Label htmlFor={formId + "-text"}>{text("paste")}</Label>
          <Textarea id={formId + "-text"} rows={5} className="max-h-56 resize-y" value={sourceText} disabled={busy}
            onChange={event => setSourceText(event.target.value)} aria-invalid={sourceText.length > CITE_CHECK_MAX_TEXT}
            aria-describedby={sourceText.length > CITE_CHECK_MAX_TEXT ? formId + "-text-error" : undefined} />
          {sourceText.length > CITE_CHECK_MAX_TEXT && <p id={formId + "-text-error"} role="alert" className="text-xs text-destructive">{text("text_limit", { limit: CITE_CHECK_MAX_TEXT })}</p>}
        </TabsContent>
        {kind !== "text" && <TabsContent value={kind} className="mt-3 space-y-2">
          <input ref={fileInput} hidden type="file" accept={kind === "docx" ? ".docx" : ".pdf"} onChange={event => {
            const next = event.currentTarget.files?.[0]; event.currentTarget.value = "";
            if (!next) return;
            const validExtension = kind === "docx" ? /\.docx$/i.test(next.name) : /\.pdf$/i.test(next.name);
            const error = !validExtension || !next.size ? text("file_invalid") : next.size > CITE_WORKBENCH_MAX_FILE_BYTES
              ? text("file_limit", { limit: CITE_WORKBENCH_MAX_FILE_BYTES / 1024 / 1024 }) : null;
            setFileError(error); setFile(error ? null : next);
          }} />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}>{text("choose_file")}</Button>
            {file && <><span className="break-all text-sm">{file.name}</span>
              <Button type="button" size="icon-xs" variant="ghost" disabled={busy} aria-label={text("remove_file")} onClick={() => setFile(null)}><X /></Button></>}
          </div>
          <p className="text-xs text-muted-foreground">{text("file_limit", { limit: CITE_WORKBENCH_MAX_FILE_BYTES / 1024 / 1024 })}</p>
          {fileError && <p role="alert" className="text-xs text-destructive">{fileError}</p>}
        </TabsContent>}
      </Tabs>
      <p className="text-xs text-muted-foreground">{text("data_destination")}</p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Label htmlFor={formId + "-date"}>{text("date")}</Label>
          <Input id={formId + "-date"} className="w-auto" type="date" lang="zh-CN" value={asOf} disabled={busy}
            onChange={event => setAsOf(event.target.value)} aria-describedby={formId + "-date-hint"} />
          <p id={formId + "-date-hint"} className="text-xs text-muted-foreground">{text("date_hint")}</p>
        </div>
        <Button type="submit" disabled={busy || !ready || !!loadError}><FileSearch />{text(operation === "run" ? "running" : "start")}</Button>
      </div>
    </form>}
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1" aria-live="polite">
        {(result || (!loading && !loadError)) && <p className="font-medium">{result ? rows.length ? text("progress", { total: rows.length, marked, remaining: rows.length - marked }) : text("no_references") : text("empty")}</p>}
        {result && <p className="text-xs text-muted-foreground">{text("checked_at", { time: displayTime.format(new Date(result.report.checkedAt)), date: result.report.asOf })}</p>}
        {result && <p className="text-xs text-muted-foreground">{text(result.source === "engine" ? "source_engine" : "source_ts")}{result.source !== "engine" && ` · ${text("engine_pending")}`}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {result && <Button type="button" size="sm" variant="ghost" disabled={busy} aria-expanded={sourceOpen} onClick={() => setSourceOpen(value => !value)}>{text("replace_document")}</Button>}
        <Button type="button" size="sm" variant="ghost" disabled={busy || savingRow !== null} onClick={() => void reload()}><RefreshCw />{text("refresh")}</Button>
        <Button type="button" size="sm" variant="outline" disabled={busy || !result} onClick={() => void download("docx")}><Download />{text(operation === "export" ? "exporting" : "export_word")}</Button>
        <Button type="button" size="sm" variant="outline" disabled={busy || !result} onClick={() => void download("xlsx")}><Download />{text(operation === "export" ? "exporting" : "export_excel")}</Button>
      </div>
    </div>
    {result && <>
      <JurisdictionCoverage coverage={result.report.jurisdictionCoverage} />
      <p className="text-xs text-muted-foreground">{text("export_saved")}</p>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <WorkbenchReader document={result.document} selected={selected} selection={selection} />
        <section className="min-w-0 space-y-3" aria-label={text("references")}>
          <div className="space-y-2">
            <h2 className="font-medium">{text("references")}</h2>
            <div role="group" className="flex flex-wrap gap-1" aria-label={text("filter")}>
              {filters.map(value => <Button key={value} type="button" size="xs" variant="choice" aria-pressed={filter === value}
                onClick={() => { setFilter(value); setPage(0); }}>{text(value)}</Button>)}
            </div>
          </div>
          <div className="max-h-64 space-y-1 overflow-y-auto rounded-[var(--lw-radius-xl)] border border-border p-2">
            {!visible.length && <p role="status" className="p-2 text-sm text-muted-foreground">{text("none_filtered")}</p>}
            {visible.map(row => <button key={row.id} type="button" aria-pressed={selectedId === row.id}
              ref={node => { registerReference(row.id, node); }}
              className={`block w-full space-y-1 rounded-[var(--lw-radius-lg)] border p-3 text-start outline-none transition-colors duration-[var(--lw-duration-fast)] ease-[var(--lw-ease-standard)] motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring/40 ${selectedId === row.id ? "border-border bg-muted/60" : "border-transparent hover:bg-muted/40"}`}
              onClick={() => select(row.id)}>
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 break-words text-sm font-medium">{text("reference_number", { number: rows.indexOf(row) + 1 })} · {referenceTitle(row)}</span>
                <Badge variant="outline" className="shrink-0">{markLabel(marks.get(row.id)?.status ?? null)}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{workbenchLocation(row.citation.location)}</p>
              <CitationSummary row={row} />
              {drafts[row.id] && <span className="text-xs text-muted-foreground">{text(savingRow === row.id ? "saving" : "dirty")}</span>}
              {failures[row.id] && <span className="block text-xs text-destructive">{failures[row.id].message}</span>}
            </button>)}
          </div>
          {filtered.length > rowsPerPage && <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{text("range", { first: actualPage * rowsPerPage + 1, last: actualPage * rowsPerPage + visible.length, total: filtered.length })}</span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="xs" disabled={!actualPage} onClick={() => setPage(actualPage - 1)}>{text("previous")}</Button>
              <Button type="button" variant="outline" size="xs" disabled={(actualPage + 1) * rowsPerPage >= filtered.length} onClick={() => setPage(actualPage + 1)}>{text("next")}</Button>
            </div>
          </div>}
          {selected && selectionContext && <WorkbenchSelectionNotice context={selectionContext} reference={referenceTitle(selected)} onReveal={() => {
            requestFocus(selected.id);
            if (selectionContext.kind === "outside-filter") setFilter("all");
            setPage(selectionContext.page);
            select(selected.id);
          }} />}
          {selected ? <WorkbenchCitation key={selected.id} row={selected} original={result.originals[selected.id]} saved={selectedSaved}
            value={selectedDraft?.value ?? selectedSaved ?? emptyMark} dirty={!!selectedDraft} saving={savingRow === selected.id} busy={busy}
            revisions={view?.marks?.revisions.filter(revision => revision.rowId === selected.id) ?? []} failure={failures[selected.id]}
            onLocate={() => select(selected.id)} onStatus={status => markChanged(selected.id, status)} onNote={note => noteChanged(selected.id, note)}
            onSave={() => { void queueSave(selected.id); }} onRetry={() => { void retry(selected.id); }} />
            : <p className="text-sm text-muted-foreground">{text("choose_reference")}</p>}
        </section>
      </div>
    </>}
  </div>;
}

export function CiteCheckWorkbenchButton({ label, ...props }: CiteCheckWorkbenchProps & { label?: string }) {
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const beforeClose = useRef<BeforeClose | null>(null);
  const registerBeforeClose = useCallback((callback: BeforeClose | null) => { beforeClose.current = callback; }, []);
  // Keep failed or superseded drafts in this mounted screen when the dialog is closed.
  const close = () => { void beforeClose.current?.(); setOpen(false); };
  return <Dialog open={open} onOpenChange={next => { if (next) { setHasOpened(true); setOpen(true); } else close(); }}>
    <DialogTrigger render={<Button type="button" variant="outline" size="sm"><FileSearch />{label ?? text("open")}</Button>} />
    <DialogContent keepMounted lang="zh-CN" showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[calc(100vw-2rem)] xl:max-w-7xl">
      <DialogHeader className="pe-10"><DialogTitle>{text("title")}</DialogTitle><DialogDescription>{text("description")}</DialogDescription></DialogHeader>
      <Button type="button" variant="ghost" size="icon-sm" className="absolute end-4 top-4" aria-label={text("close")} onClick={close}><X /></Button>
      {hasOpened && <CiteCheckWorkbench {...props} active={open} registerBeforeClose={registerBeforeClose} />}
    </DialogContent>
  </Dialog>;
}
