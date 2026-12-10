import { useEffect, useId, useLayoutEffect, useRef, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Download, Files, FileSpreadsheet, FileText, GripVertical, Loader2, Plus, RefreshCw, X } from "lucide-react";
import type { EvidenceItem, EvidenceList, EvidenceView } from "@legalwork/types/lexorder-evidence";
import { LegalworkServerError, type LegalworkServerClient, type LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EvidenceSelect as Select, EvidenceSelectContent as SelectContent } from "./evidence-select";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/i18n";
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion";
import { readCaseToolDocument } from "../case-tools";
import { downloadEvidenceCatalog, evidenceQueryKey, exportEvidence, getEvidence, getLatestEvidenceExport, putEvidence } from "./evidence-client";
import { EvidenceFilePicker } from "./evidence-file-picker";
import { ClaimEvidencePanel } from "./claim-evidence-panel";
import { OfficeConvertButton, type OfficeConverter } from "./office-convert";
import { EvidenceCatalogStyle } from "./evidence-catalog-style";

type CaseProps = {
  client: LegalworkServerClient;
  workspaceId: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void;
  convertOffice?: OfficeConverter;
  /** Opens a new case chat with the proof-purpose request in its input box. */
  onAskAssistant?: () => void;
};
type EditorState = {
  savedList: EvidenceList;
  items: EvidenceItem[];
  pageNumberPosition: EvidenceList["pageNumberPosition"];
  includeSeparators: boolean;
  latestBundle: EvidenceView["latestBundle"];
  sources: EvidenceView["sources"];
  sourcesVerified: boolean;
  externalRevision: number | null;
};

function hasChanges(state: EditorState): boolean {
  return state.pageNumberPosition !== state.savedList.pageNumberPosition
    || state.includeSeparators !== (state.savedList.includeSeparators === true)
    || JSON.stringify(state.items) !== JSON.stringify(state.savedList.items);
}

function requestError(error: unknown, key: string): string {
  if (error instanceof LegalworkServerError) {
    return error.code === "lexorder_evidence_revision" ? t("lexorder.evidence.conflict") : error.message;
  }
  return error instanceof Error ? `${t(key)}: ${error.message}` : t(key);
}

function EvidenceEditor({ client, workspaceId, onOpenFile, onAskAssistant, convertOffice, view, viewUpdatedAt, refreshing, refresh, active }: CaseProps & {
  active: boolean;
  view: EvidenceView;
  viewUpdatedAt: number;
  refreshing: boolean;
  refresh: () => void;
}) {
  const [state, setState] = useState<EditorState>(() => ({
    savedList: view.list, items: view.list.items, pageNumberPosition: view.list.pageNumberPosition,
    includeSeparators: view.list.includeSeparators === true,
    latestBundle: view.latestBundle, sources: view.sources, sourcesVerified: true, externalRevision: null,
  }));
  const [operation, setOperation] = useState<"saving" | "exporting" | "catalog" | "source" | null>(null);
  const [section, setSection] = useState<"catalog" | "claims">("catalog");
  const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState<string | null>(null);
  const [picker, setPicker] = useState(false), [draggedId, setDraggedId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const reorderHelpId = useId();
  const sectionId = useId();
  const completedExport = useRef(view.latestBundle?.exportId);
  const sourceRequest = useRef(0), available = useRef(active);
  useLayoutEffect(() => {
    available.current = active;
    if (!active) setOperation(current => current === "source" ? null : current);
    return () => { available.current = false; sourceRequest.current += 1; };
  }, [active]);
  const queries = useQueryClient();
  const queryKey = evidenceQueryKey(client, workspaceId);
  const jobKey = [...queryKey, "export-job"];
  const jobs = useQuery({
    queryKey: jobKey,
    queryFn: ({ signal }) => getLatestEvidenceExport(client, workspaceId, signal),
    enabled: active,
    refetchInterval: query => {
      const status = query.state.data?.status;
      return active && (status === "queued" || status === "running") ? 750 : false;
    },
  });
  const exportJob = jobs.data;
  const progress = exportJob?.status === "running" ? exportJob.progress : null;
  const processing = operation !== null || exportJob?.status === "queued" || exportJob?.status === "running";
  const busy = processing || refreshing;
  const refreshFieldClassName = refreshing && !processing ? "disabled:bg-background disabled:opacity-100" : undefined;
  const dirty = hasChanges(state);
  useEffect(() => {
    setState(current => {
      if (view.list.revision < current.savedList.revision) return current;
      if (view.list.revision === current.savedList.revision && current.latestBundle
        && (!view.latestBundle || view.latestBundle.createdAt < current.latestBundle.createdAt)) return current;
      return hasChanges(current) ? {
        ...current, latestBundle: view.latestBundle, sources: view.sources, sourcesVerified: true,
        externalRevision: view.list.revision === current.savedList.revision ? null : view.list.revision,
      } : {
        savedList: view.list, items: view.list.items, pageNumberPosition: view.list.pageNumberPosition,
        includeSeparators: view.list.includeSeparators === true,
        latestBundle: view.latestBundle, sources: view.sources, sourcesVerified: true, externalRevision: null,
      };
    });
  }, [view, viewUpdatedAt]);
  useEffect(() => {
    if (!active || exportJob?.status !== "complete" || completedExport.current === exportJob.id) return;
    completedExport.current = exportJob.id;
    const { bundle: latestBundle } = exportJob;
    setState(current => current.latestBundle && current.latestBundle.createdAt >= latestBundle.createdAt
      ? current : { ...current, latestBundle, sourcesVerified: false });
    setNotice(t("lexorder.evidence.exported", { revision: latestBundle.listRevision }));
    void queries.invalidateQueries({ queryKey: ["project-files", workspaceId] });
    void queries.invalidateQueries({ queryKey: ["workspace-files", workspaceId] });
    const key = evidenceQueryKey(client, workspaceId);
    void queries.cancelQueries({ queryKey: key, exact: true }).then(() => queries.fetchQuery({
      queryKey: key,
      queryFn: ({ signal }) => getEvidence(client, workspaceId, signal),
      staleTime: 0,
    })).catch((failure: unknown) => {
      setError(t("lexorder.evidence.source_refresh_failed") + (failure instanceof Error ? ` ${failure.message}` : ""));
    });
  }, [active, client, exportJob, queries, workspaceId]);

  const updateItem = (id: string, patch: Partial<EvidenceItem>) => {
    setState(current => ({ ...current, items: current.items.map(item => item.id === id ? { ...item, ...patch } : item) }));
    setNotice(null);
  };
  const moveItem = (id: string, target: number) => {
    if (busy) return;
    const index = state.items.findIndex(item => item.id === id), item = state.items[index];
    if (!item || index === target || target < 0 || target >= state.items.length) return;
    const items = state.items.filter(value => value.id !== id);
    items.splice(target, 0, item);
    setState(current => ({ ...current, items }));
    setNotice(null);
    setAnnouncement(t("lexorder.evidence.moved", { name: item.name, position: target + 1 }));
  };
  const dropItem = (event: DragEvent<HTMLLIElement>, target: number) => {
    if (!draggedId || busy) return;
    event.preventDefault();
    moveItem(draggedId, target);
    setDraggedId(null);
  };
  const addFiles = (entries: LegalworkWorkspaceDirectoryEntry[]) => {
    setState(current => ({ ...current, items: [...current.items, ...entries.filter(entry => !current.items.some(item => item.path === entry.path))
      .map(entry => ({ id: crypto.randomUUID(), path: entry.path, name: entry.name.replace(/\.[^.]+$/, ""),
        source: "", purpose: "", isOriginal: null, group: "", generatedByAi: false }))] }));
    setNotice(null);
  };
  const persist = async (): Promise<EvidenceList> => {
    if (!dirty) return state.savedList;
    const savedList = await putEvidence(client, workspaceId, {
      revision: state.savedList.revision, items: state.items, pageNumberPosition: state.pageNumberPosition,
      includeSeparators: state.includeSeparators,
    });
    await queries.cancelQueries({ queryKey, exact: true });
    setState(current => ({
      ...current, savedList, items: savedList.items, pageNumberPosition: savedList.pageNumberPosition,
      includeSeparators: savedList.includeSeparators === true, externalRevision: null,
    }));
    void queries.invalidateQueries({ queryKey, exact: true });
    return savedList;
  };
  const save = async () => {
    if (busy || !form.current?.reportValidity()) return;
    setOperation("saving"); setError(null); setNotice(null);
    try {
      const saved = await persist();
      setNotice(t("lexorder.evidence.saved", { revision: saved.revision }));
    } catch (failure) { setError(requestError(failure, "lexorder.evidence.save_failed")); }
    finally { setOperation(null); }
  };
  const generate = async () => {
    if (busy || !form.current?.reportValidity()) return;
    setOperation("exporting"); setError(null); setNotice(null);
    try {
      const saved = await persist();
      const job = await exportEvidence(client, workspaceId, saved.revision);
      await queries.cancelQueries({ queryKey: jobKey, exact: true });
      queries.setQueryData(jobKey, job);
    } catch (failure) { setError(requestError(failure, "lexorder.evidence.export_failed")); }
    finally { setOperation(null); }
  };
  const openOutput = (path: string, focusTargetId: string) => { if (available.current) onOpenFile({ kind: "file", name: path.split("/").at(-1) ?? path, path }, focusTargetId); };
  const openSource = async (item: EvidenceItem, focusTargetId: string) => {
    if (!available.current || operation !== null) return;
    const sequence = ++sourceRequest.current;
    setOperation("source"); setError(null);
    try {
      const saved = state.latestBundle?.entries.find(entry => entry.id === item.id && entry.path === item.path);
      const expectedSha256 = saved?.sha256 ?? (await readCaseToolDocument(client, workspaceId, item.path)).expectedSha256;
      if (!available.current || sequence !== sourceRequest.current) return;
      onOpenFile({ kind: "file", path: item.path, name: item.path.split("/").at(-1) ?? item.name,
        sourceLocator: { expectedSha256, page: 1 } }, focusTargetId);
    } catch { if (available.current && sequence === sourceRequest.current) setError(t("lexorder.source.unavailable")); }
    finally { if (sequence === sourceRequest.current) setOperation(null); }
  };
  const bundle = state.latestBundle;
  const excelPath = bundle?.excelPath;
  const outputId = (kind: string) => `evidence-output-${encodeURIComponent(workspaceId + "/" + bundle?.exportId + "/" + kind)}`;
  const downloadCatalog = async (format: "docx" | "xlsx") => {
    if (busy || !bundle) return;
    setOperation("catalog"); setError(null); setNotice(null);
    try {
      const warnings = await downloadEvidenceCatalog(client, workspaceId, format, bundle.exportId);
      const downloaded = `已按上次合订本的页码映射下载 ${format === "xlsx" ? "Excel" : "Word"} 目录（清单修订 ${bundle.listRevision}）。`;
      setNotice(warnings?.length ? `${downloaded} ${t("lexorder.drafting.label_missing")}` : downloaded);
    } catch (failure) { setError(requestError(failure, "lexorder.evidence.export_failed")); }
    finally { setOperation(null); }
  };
  const sourcesChanged = state.sources.some(source => source.status === "changed" || source.status === "missing");
  const outputCurrent = bundle && state.sourcesVerified && !dirty && !sourcesChanged && bundle.listRevision === state.savedList.revision;
  const positions = [
    { value: "center", label: t("lexorder.evidence.page_center") },
    { value: "right", label: t("lexorder.evidence.page_right") },
  ];

  return <>
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="证据工作视图" onKeyDown={event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "catalog" : event.key === "End" ? "claims" : section === "catalog" ? "claims" : "catalog";
      setSection(next);
      event.currentTarget.querySelector<HTMLButtonElement>(`[data-section="${next}"]`)?.focus();
    }}>
      <Button type="button" role="tab" id={sectionId + "-catalog-tab"} aria-controls={sectionId + "-catalog"}
        data-section="catalog" tabIndex={section === "catalog" ? 0 : -1}
        aria-selected={section === "catalog"} variant={section === "catalog" ? "secondary" : "ghost"}
        onClick={() => setSection("catalog")}>证据目录</Button>
      <Button type="button" role="tab" id={sectionId + "-claims-tab"} aria-controls={sectionId + "-claims"}
        data-section="claims" tabIndex={section === "claims" ? 0 : -1}
        aria-selected={section === "claims"} variant={section === "claims" ? "secondary" : "ghost"}
        onClick={() => setSection("claims")}>主张与证据</Button>
    </div>
    <div role="tabpanel" id={sectionId + "-catalog"} aria-labelledby={sectionId + "-catalog-tab"} hidden={section !== "catalog"}>
    <form ref={form} className="space-y-5" aria-busy={busy} onSubmit={event => { event.preventDefault(); void save(); }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{[state.savedList.revision > 0 && t("lexorder.evidence.saved_revision", { revision: state.savedList.revision }),
          dirty && t("lexorder.evidence.unsaved")].filter(Boolean).join(" · ")}</p>
        <div className="flex flex-wrap items-center gap-1">
          <OfficeConvertButton client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} convertOffice={convertOffice} active={active && section === "catalog"} />
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => {
            setState(current => ({ ...current, sourcesVerified: false }));
            refresh();
          }}>
            <RefreshCw className={refreshing ? "animate-spin" : undefined} />{t("lexorder.evidence.refresh_sources")}
          </Button>
          {onAskAssistant && <Button type="button" size="sm" variant="ghost" disabled={busy || dirty} onClick={onAskAssistant}>请助手起草证明目的</Button>}
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setPicker(true)}>
            <Plus />{t("lexorder.evidence.add_files")}
          </Button>
        </div>
      </div>
      {state.externalRevision !== null && <div className="space-y-2">
        <p role="alert" className="text-sm text-destructive">{t("lexorder.evidence.external_change", { revision: state.externalRevision })}</p>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => {
          setState({ savedList: view.list, items: view.list.items, pageNumberPosition: view.list.pageNumberPosition,
            includeSeparators: view.list.includeSeparators === true,
            latestBundle: view.latestBundle, sources: view.sources, sourcesVerified: true, externalRevision: null });
          setError(null); setNotice(null);
        }}>{t("lexorder.evidence.reload_saved")}</Button>
      </div>}
      <p className="text-xs text-muted-foreground" id={reorderHelpId}>{t("lexorder.evidence.reorder_help")}</p>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      {!state.items.length ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("lexorder.evidence.empty")}</p>
        : <ol {...surfaceMotionGroup} className="space-y-3" aria-label={t("lexorder.evidence.title")}>
          {state.items.map((item, index) => {
            const source = state.sources.find(value => value.id === item.id);
            return <li key={item.id} {...surfaceMotionItem(index)} className="rounded-xl border p-3"
              onDragOver={event => { if (draggedId && !busy) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; } }}
              onDrop={event => dropItem(event, index)}>
              <div className="mb-3 flex items-center gap-1">
                <Button type="button" variant="ghost" size="icon-sm" disabled={busy} draggable={!busy}
                  className="cursor-grab active:cursor-grabbing" aria-label={t("lexorder.evidence.drag", { name: item.name })}
                  aria-describedby={reorderHelpId} onDragStart={event => {
                    event.dataTransfer.setData("text/plain", item.id); event.dataTransfer.effectAllowed = "move"; setDraggedId(item.id);
                  }} onDragEnd={() => setDraggedId(null)}><GripVertical /></Button>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{t("lexorder.evidence.item_number", { number: index + 1 })}</span>
                <Button type="button" variant="ghost" size="icon-sm" disabled={busy || index === 0}
                  aria-label={t("lexorder.evidence.move_up", { name: item.name })} title={t("lexorder.evidence.move_up", { name: item.name })}
                  onClick={() => moveItem(item.id, index - 1)}><ArrowUp /></Button>
                <Button type="button" variant="ghost" size="icon-sm" disabled={busy || index === state.items.length - 1}
                  aria-label={t("lexorder.evidence.move_down", { name: item.name })} title={t("lexorder.evidence.move_down", { name: item.name })}
                  onClick={() => moveItem(item.id, index + 1)}><ArrowDown /></Button>
                <Button type="button" variant="ghost" size="icon-sm" disabled={busy}
                  aria-label={t("lexorder.evidence.remove", { name: item.name })} title={t("lexorder.evidence.remove", { name: item.name })}
                  onClick={() => { setState(current => ({ ...current, items: current.items.filter(value => value.id !== item.id) })); setNotice(null); }}><X /></Button>
              </div>
              <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
                <Label className="grid gap-2">{t("lexorder.evidence.name")}<Input className={refreshFieldClassName} required maxLength={500} value={item.name} onChange={event => updateItem(item.id, { name: event.target.value })} /></Label>
                <Label className="grid gap-2">{t("lexorder.evidence.source")}<Input className={refreshFieldClassName} maxLength={2000} value={item.source} onChange={event => updateItem(item.id, { source: event.target.value })} /></Label>
                <Label className="grid gap-2 sm:col-span-2">{t("lexorder.evidence.purpose")}<Textarea className={refreshFieldClassName} maxLength={12000} value={item.purpose} onChange={event => updateItem(item.id, { purpose: event.target.value })} /></Label>
                <Label className="grid gap-2">{t("lexorder.evidence.group")}<Input className={refreshFieldClassName} maxLength={500} value={item.group} onChange={event => updateItem(item.id, { group: event.target.value })} /></Label>
                <Label className="grid gap-2">{t("lexorder.evidence.original")}
                  <Select active={active && section === "catalog"} value={item.isOriginal === null ? "unknown" : item.isOriginal ? "original" : "copy"}
                    items={[{ value: "unknown", label: t("lexorder.evidence.original_unknown") }, { value: "original", label: t("lexorder.evidence.original_document") }, { value: "copy", label: t("lexorder.evidence.original_copy") }]}
                    onValueChange={value => { if (value === "unknown" || value === "original" || value === "copy") updateItem(item.id, { isOriginal: value === "unknown" ? null : value === "original" }); }}>
                    <SelectTrigger aria-label={t("lexorder.evidence.original")}><SelectValue /></SelectTrigger>
                    <SelectContent active={active && section === "catalog"}><SelectItem value="unknown">{t("lexorder.evidence.original_unknown")}</SelectItem><SelectItem value="original">{t("lexorder.evidence.original_document")}</SelectItem><SelectItem value="copy">{t("lexorder.evidence.original_copy")}</SelectItem></SelectContent>
                  </Select>
                </Label>
              </fieldset>
              <p className="mt-3 break-all text-xs text-muted-foreground">{item.path}</p>
              <Button id={`evidence-source-${workspaceId}-${item.id}`} type="button" variant="outline" size="sm" disabled={operation !== null}
                onClick={() => void openSource(item, `evidence-source-${workspaceId}-${item.id}`)}><FileText />{t("lexorder.evidence.open_source")}</Button>
              {source && (source.status === "changed" || source.status === "missing") && <p role="status" className="mt-2 text-xs text-muted-foreground">
                {source.message ?? t(source.status === "changed" ? "lexorder.evidence.source_changed" : "lexorder.evidence.source_missing")}
              </p>}
            </li>;
          })}
        </ol>}
      <div className="flex flex-wrap items-center gap-3">
        <Label>{t("lexorder.evidence.page_position")}</Label>
        <Select active={active && section === "catalog"} value={state.pageNumberPosition} items={positions} disabled={busy} onValueChange={value => {
          if (value === "center" || value === "right") { setState(current => ({ ...current, pageNumberPosition: value })); setNotice(null); }
        }}>
          <SelectTrigger aria-label={t("lexorder.evidence.page_position")}><SelectValue /></SelectTrigger>
          <SelectContent active={active && section === "catalog"}>{positions.map(position => <SelectItem key={position.value} value={position.value}>{position.label}</SelectItem>)}</SelectContent>
        </Select>
        <Label className="flex items-center gap-2">
          <Checkbox checked={state.includeSeparators} disabled={busy} onCheckedChange={includeSeparators => {
            setState(current => ({ ...current, includeSeparators }));
            setNotice(null);
          }} />
          {t("lexorder.evidence.separators")}
        </Label>
      </div>
      {bundle && <section className="space-y-3 rounded-xl border p-4" aria-label={t("lexorder.evidence.latest_output")}>
        <div className="space-y-1">
          <h3 className="text-sm font-medium">{t("lexorder.evidence.latest_output")}</h3>
          <p className="text-xs text-muted-foreground">{t("lexorder.evidence.output_revision", { revision: bundle.listRevision, pages: bundle.pageCount })}</p>
          <p className="text-xs text-muted-foreground">{t(!state.sourcesVerified ? "lexorder.evidence.sources_unverified" : outputCurrent ? "lexorder.evidence.output_current" : "lexorder.evidence.output_previous")}</p>
          {!!bundle.warnings?.length && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.drafting.label_missing")}</p>}
          {sourcesChanged && <p role="status" className="text-xs text-muted-foreground">来源已变化；仍可按上次合订本的页码映射下载目录。新顺序和新材料需要重新生成合订本。</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button id={outputId("word")} type="button" variant="outline" size="sm" onClick={() => openOutput(bundle.catalogPath, outputId("word"))}><FileText />{t("lexorder.evidence.open_word")}</Button>
          <Button id={outputId("pdf")} type="button" variant="outline" size="sm" onClick={() => openOutput(bundle.pdfPath, outputId("pdf"))}><Files />{t("lexorder.evidence.open_pdf")}</Button>
          {excelPath && <Button id={outputId("excel")} type="button" variant="outline" size="sm" onClick={() => openOutput(excelPath, outputId("excel"))}><FileSpreadsheet />打开 Excel 目录</Button>}
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void downloadCatalog("docx")}><Download />下载上次 Word 目录</Button>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void downloadCatalog("xlsx")}><Download />下载上次 Excel 目录</Button>
          <EvidenceCatalogStyle key={bundle.exportId} client={client} workspaceId={workspaceId} path={bundle.catalogPath} exportId={bundle.exportId} disabled={busy} onOpenFile={onOpenFile} active={active && section === "catalog"} />
        </div>
        <p className="break-all text-xs text-muted-foreground">{bundle.pdfPath.split("/").slice(0, -1).join("/")}</p>
      </section>}
      <div aria-live="polite" className="space-y-2">
        {dirty && <p className="text-xs text-muted-foreground">{t("lexorder.evidence.save_before_leaving")}</p>}
        {operation && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{operation === "source" ? t("lexorder.source.checking") : operation === "catalog" ? "正在按上次页码映射导出目录…" : t(operation === "saving" ? "lexorder.evidence.saving" : "lexorder.evidence.exporting")}</p>}
        {exportJob?.status === "queued" && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.evidence.export_queued")}</p>}
        {progress && <div className="space-y-2 text-sm text-muted-foreground">
          <p role="status">{t(`lexorder.evidence.export_${progress.stage}`)}
            {progress.stage !== "writing" && ` ${progress.completed} / ${progress.total}`}
          </p>
          {progress.stage !== "writing" && <Progress aria-label={t(`lexorder.evidence.export_${progress.stage}`)} value={progress.completed} max={progress.total} />}
        </div>}
        {exportJob?.status === "failed" && <p role="alert" className="text-sm text-destructive">{exportJob.error.message}</p>}
        {jobs.error && <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">{requestError(jobs.error, "lexorder.evidence.export_progress_failed")}</p>
          <Button type="button" variant="outline" size="sm" disabled={jobs.isFetching} onClick={() => void jobs.refetch()}>{t("workspace_files.try_again")}</Button>
        </div>}
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
        {error && <p role="alert" className="break-all text-sm text-destructive">{error}</p>}
      </div>
      <DialogFooter className="items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">{t("lexorder.evidence.keep_originals")}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="submit" variant="outline" disabled={busy || !dirty}>{t("lexorder.evidence.save")}</Button>
          <Button type="button" disabled={busy || !state.items.length} onClick={() => void generate()}>导出 Word、Excel 和 PDF</Button>
        </div>
      </DialogFooter>
    </form>
    </div>
    <div role="tabpanel" id={sectionId + "-claims"} aria-labelledby={sectionId + "-claims-tab"} hidden={section !== "claims"}>
      {dirty && <p role="status" className="mb-3 text-xs text-muted-foreground">主张关系使用已保存的证据清单。当前清单还有未保存的编辑，可切回“证据目录”保存后继续。</p>}
      <ClaimEvidencePanel client={client} workspaceId={workspaceId} active={active && section === "claims"}
        evidenceRevision={state.savedList.revision} onOpenFile={onOpenFile} />
    </div>
    {picker && <EvidenceFilePicker client={client} workspaceId={workspaceId} existingPaths={state.items.map(item => item.path)} onAdd={addFiles} close={() => setPicker(false)} active={active && section === "catalog"} />}
  </>;
}

function EvidencePanel({ active, initialFocusId, onOpenFile, ...props }: CaseProps & { active: boolean; initialFocusId?: string }) {
  const root = useRef<HTMLElement>(null), available = useRef(active), returned = useRef<string | undefined>(undefined);
  useLayoutEffect(() => { available.current = active; return () => { available.current = false; }; }, [active]);
  const view = useQuery({
    queryKey: evidenceQueryKey(props.client, props.workspaceId),
    queryFn: ({ signal }) => getEvidence(props.client, props.workspaceId, signal),
    enabled: active,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (!active || !initialFocusId) { returned.current = undefined; return; }
    if (returned.current === initialFocusId) return;
    const target = document.getElementById(initialFocusId);
    if (target && root.current?.contains(target)) { target.focus(); returned.current = initialFocusId; }
  }, [active, initialFocusId, view.data]);
  if (!view.data) return <div className="space-y-2">
    {view.error ? <><p role="alert" className="break-all text-sm text-destructive">{requestError(view.error, "lexorder.evidence.load_failed")}</p>
      <Button variant="outline" size="sm" disabled={view.isFetching} onClick={() => void view.refetch()}>{t("workspace_files.try_again")}</Button></>
      : <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>}
  </div>;
  return <section ref={root} className="space-y-5">
    {view.error && <p role="alert" className="break-all text-sm text-destructive">{requestError(view.error, "lexorder.evidence.load_failed")}</p>}
    <EvidenceEditor {...props} active={active} onOpenFile={(...args) => { if (available.current) onOpenFile(...args); }}
      view={view.data} viewUpdatedAt={view.dataUpdatedAt} refreshing={view.isFetching} refresh={() => void view.refetch()} />
  </section>;
}

export function EvidenceWorkspaceContent({ active = true, ...props }: CaseProps & { active?: boolean; initialFocusId?: string }) {
  return <EvidencePanel key={JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId])} {...props} active={active} />;
}
