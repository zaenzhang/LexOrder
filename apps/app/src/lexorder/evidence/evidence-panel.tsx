import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Files, FileText, GripVertical, Loader2, Plus, RefreshCw, X } from "lucide-react";
import type { EvidenceItem, EvidenceList, EvidenceView } from "@legalwork/types/lexorder-evidence";
import { LegalworkServerError, type LegalworkServerClient, type LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/i18n";
import { evidenceQueryKey, exportEvidence, getEvidence, putEvidence } from "./evidence-client";
import { EvidenceFilePicker } from "./evidence-file-picker";

type CaseProps = {
  client: LegalworkServerClient;
  workspaceId: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry) => void;
};
type EditorState = {
  savedList: EvidenceList;
  items: EvidenceItem[];
  pageNumberPosition: EvidenceList["pageNumberPosition"];
  latestBundle: EvidenceView["latestBundle"];
  sources: EvidenceView["sources"];
  sourcesVerified: boolean;
  externalRevision: number | null;
};

function hasChanges(state: EditorState): boolean {
  return state.pageNumberPosition !== state.savedList.pageNumberPosition
    || JSON.stringify(state.items) !== JSON.stringify(state.savedList.items);
}

function requestError(error: unknown, key: string): string {
  if (error instanceof LegalworkServerError) {
    return error.code === "lexorder_evidence_revision" ? t("lexorder.evidence.conflict") : error.message;
  }
  return error instanceof Error ? `${t(key)}: ${error.message}` : t(key);
}

function EvidenceEditor({ client, workspaceId, onOpenFile, view, viewUpdatedAt, refreshing, refresh }: CaseProps & {
  view: EvidenceView;
  viewUpdatedAt: number;
  refreshing: boolean;
  refresh: () => void;
}) {
  const [state, setState] = useState<EditorState>(() => ({
    savedList: view.list, items: view.list.items, pageNumberPosition: view.list.pageNumberPosition,
    latestBundle: view.latestBundle, sources: view.sources, sourcesVerified: true, externalRevision: null,
  }));
  const [operation, setOperation] = useState<"saving" | "exporting" | null>(null);
  const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState<string | null>(null);
  const [picker, setPicker] = useState(false), [draggedId, setDraggedId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const reorderHelpId = useId();
  const queries = useQueryClient();
  const queryKey = evidenceQueryKey(client, workspaceId);
  const busy = operation !== null || refreshing;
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
        latestBundle: view.latestBundle, sources: view.sources, sourcesVerified: true, externalRevision: null,
      };
    });
  }, [view, viewUpdatedAt]);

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
        source: "", purpose: "", isOriginal: false, group: "" }))] }));
    setNotice(null);
  };
  const persist = async (): Promise<EvidenceList> => {
    if (!dirty) return state.savedList;
    const savedList = await putEvidence(client, workspaceId, {
      revision: state.savedList.revision, items: state.items, pageNumberPosition: state.pageNumberPosition,
    });
    await queries.cancelQueries({ queryKey, exact: true });
    setState(current => ({ ...current, savedList, items: savedList.items, pageNumberPosition: savedList.pageNumberPosition, externalRevision: null }));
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
      const latestBundle = await exportEvidence(client, workspaceId, saved.revision);
      await queries.cancelQueries({ queryKey, exact: true });
      setState(current => ({ ...current, latestBundle, sourcesVerified: false }));
      setNotice(t("lexorder.evidence.exported", { revision: latestBundle.listRevision }));
      void queries.invalidateQueries({ queryKey: ["project-files", workspaceId] });
      void queries.invalidateQueries({ queryKey: ["workspace-files", workspaceId] });
      try {
        await queries.fetchQuery({ queryKey, queryFn: ({ signal }) => getEvidence(client, workspaceId, signal), staleTime: 0 });
      } catch (failure) {
        setError(t("lexorder.evidence.source_refresh_failed") + (failure instanceof Error ? ` ${failure.message}` : ""));
      }
    } catch (failure) { setError(requestError(failure, "lexorder.evidence.export_failed")); }
    finally { setOperation(null); }
  };
  const openOutput = (path: string) => onOpenFile({ kind: "file", name: path.split("/").at(-1) ?? path, path });
  const bundle = state.latestBundle;
  const sourcesChanged = state.sources.some(source => source.status === "changed" || source.status === "missing");
  const outputCurrent = bundle && state.sourcesVerified && !dirty && !sourcesChanged && bundle.listRevision === state.savedList.revision;
  const positions = [
    { value: "center", label: t("lexorder.evidence.page_center") },
    { value: "right", label: t("lexorder.evidence.page_right") },
  ];

  return <>
    <form ref={form} className="space-y-5" onSubmit={event => { event.preventDefault(); void save(); }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{t("lexorder.evidence.saved_revision", { revision: state.savedList.revision })}
          {dirty ? ` · ${t("lexorder.evidence.unsaved")}` : ""}</p>
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => {
            setState(current => ({ ...current, sourcesVerified: false }));
            refresh();
          }}>
            <RefreshCw className={refreshing ? "animate-spin" : undefined} />{t("lexorder.evidence.refresh_sources")}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setPicker(true)}>
            <Plus />{t("lexorder.evidence.add_files")}
          </Button>
        </div>
      </div>
      {state.externalRevision !== null && <div className="space-y-2">
        <p role="alert" className="text-sm text-destructive">{t("lexorder.evidence.external_change", { revision: state.externalRevision })}</p>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => {
          setState({ savedList: view.list, items: view.list.items, pageNumberPosition: view.list.pageNumberPosition,
            latestBundle: view.latestBundle, sources: view.sources, sourcesVerified: true, externalRevision: null });
          setError(null); setNotice(null);
        }}>{t("lexorder.evidence.reload_saved")}</Button>
      </div>}
      <p className="text-xs text-muted-foreground" id={reorderHelpId}>{t("lexorder.evidence.reorder_help")}</p>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      {!state.items.length ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("lexorder.evidence.empty")}</p>
        : <ol className="space-y-3" aria-label={t("lexorder.evidence.title")}>
          {state.items.map((item, index) => {
            const source = state.sources.find(value => value.id === item.id);
            return <li key={item.id} className="rounded-xl border p-3"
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
                <Label className="grid gap-2">{t("lexorder.evidence.name")}<Input required maxLength={500} value={item.name} onChange={event => updateItem(item.id, { name: event.target.value })} /></Label>
                <Label className="grid gap-2">{t("lexorder.evidence.source")}<Input maxLength={2000} value={item.source} onChange={event => updateItem(item.id, { source: event.target.value })} /></Label>
                <Label className="grid gap-2 sm:col-span-2">{t("lexorder.evidence.purpose")}<Textarea maxLength={12000} value={item.purpose} onChange={event => updateItem(item.id, { purpose: event.target.value })} /></Label>
                <Label className="grid gap-2">{t("lexorder.evidence.group")}<Input maxLength={500} value={item.group} onChange={event => updateItem(item.id, { group: event.target.value })} /></Label>
                <Label className="flex items-center gap-2 self-end pb-2"><Checkbox checked={item.isOriginal} onCheckedChange={checked => updateItem(item.id, { isOriginal: checked })} />{t("lexorder.evidence.original")}</Label>
              </fieldset>
              <p className="mt-3 break-all text-xs text-muted-foreground">{item.path}</p>
              {source && (source.status === "changed" || source.status === "missing") && <p role="status" className="mt-2 text-xs text-muted-foreground">
                {source.message ?? t(source.status === "changed" ? "lexorder.evidence.source_changed" : "lexorder.evidence.source_missing")}
              </p>}
            </li>;
          })}
        </ol>}
      <div className="flex flex-wrap items-center gap-3">
        <Label>{t("lexorder.evidence.page_position")}</Label>
        <Select value={state.pageNumberPosition} items={positions} disabled={busy} onValueChange={value => {
          if (value === "center" || value === "right") { setState(current => ({ ...current, pageNumberPosition: value })); setNotice(null); }
        }}>
          <SelectTrigger aria-label={t("lexorder.evidence.page_position")}><SelectValue /></SelectTrigger>
          <SelectContent>{positions.map(position => <SelectItem key={position.value} value={position.value}>{position.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {bundle && <section className="space-y-3 rounded-xl border p-4" aria-label={t("lexorder.evidence.latest_output")}>
        <div className="space-y-1">
          <h3 className="text-sm font-medium">{t("lexorder.evidence.latest_output")}</h3>
          <p className="text-xs text-muted-foreground">{t("lexorder.evidence.output_revision", { revision: bundle.listRevision, pages: bundle.pageCount })}</p>
          <p className="text-xs text-muted-foreground">{t(!state.sourcesVerified ? "lexorder.evidence.sources_unverified" : outputCurrent ? "lexorder.evidence.output_current" : "lexorder.evidence.output_previous")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => openOutput(bundle.catalogPath)}><FileText />{t("lexorder.evidence.open_word")}</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => openOutput(bundle.pdfPath)}><Files />{t("lexorder.evidence.open_pdf")}</Button>
        </div>
        <p className="break-all text-xs text-muted-foreground">{bundle.pdfPath.split("/").slice(0, -1).join("/")}</p>
      </section>}
      <div aria-live="polite" className="space-y-2">
        {dirty && <p className="text-xs text-muted-foreground">{t("lexorder.evidence.save_before_leaving")}</p>}
        {operation && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t(operation === "saving" ? "lexorder.evidence.saving" : "lexorder.evidence.exporting")}</p>}
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
        {error && <p role="alert" className="break-all text-sm text-destructive">{error}</p>}
      </div>
      <DialogFooter className="items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">{t("lexorder.evidence.keep_originals")}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="submit" variant="outline" disabled={busy || !dirty}>{t("lexorder.evidence.save")}</Button>
          <Button type="button" disabled={busy || !state.items.length} onClick={() => void generate()}>{t("lexorder.evidence.export")}</Button>
        </div>
      </DialogFooter>
    </form>
    {picker && <EvidenceFilePicker client={client} workspaceId={workspaceId} existingPaths={state.items.map(item => item.path)} onAdd={addFiles} close={() => setPicker(false)} />}
  </>;
}

function EvidencePanel(props: CaseProps & { active: boolean }) {
  const view = useQuery({
    queryKey: evidenceQueryKey(props.client, props.workspaceId),
    queryFn: ({ signal }) => getEvidence(props.client, props.workspaceId, signal),
    enabled: props.active,
    refetchOnWindowFocus: false,
  });
  if (!view.data) return <div className="space-y-2">
    {view.error ? <><p role="alert" className="break-all text-sm text-destructive">{requestError(view.error, "lexorder.evidence.load_failed")}</p>
      <Button variant="outline" size="sm" disabled={view.isFetching} onClick={() => void view.refetch()}>{t("workspace_files.try_again")}</Button></>
      : <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>}
  </div>;
  return <>
    {view.error && <p role="alert" className="break-all text-sm text-destructive">{requestError(view.error, "lexorder.evidence.load_failed")}</p>}
    <EvidenceEditor {...props} view={view.data} viewUpdatedAt={view.dataUpdatedAt} refreshing={view.isFetching} refresh={() => void view.refetch()} />
  </>;
}

export function EvidenceButton(props: CaseProps) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" variant="ghost" size="sm" className="shrink-0"><Files />{t("lexorder.evidence.title")}</Button>} />
    <DialogContent keepMounted className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>{t("lexorder.evidence.title")} <span className="ml-2 text-xs font-normal text-muted-foreground">{t("lexorder.evidence.draft")}</span></DialogTitle>
        <DialogDescription>{t("lexorder.evidence.description")}</DialogDescription>
      </DialogHeader>
      <EvidencePanel key={props.client.baseUrl + "/" + props.workspaceId} {...props} active={open}
        onOpenFile={entry => { props.onOpenFile(entry); setOpen(false); }} />
    </DialogContent>
  </Dialog>;
}
