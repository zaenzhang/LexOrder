import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import type { ChronologyCreateInput, ChronologyExportReceipt, ChronologyExportResult, ChronologyReviewInput, ChronologyStructureInput, ChronologyView } from "@legalwork/types/lexorder-chronology";
import { chronologyQueryKey, exportChronology, extractChronology, getChronology, reviewChronology, adoptClearChronology, verifyChronologyExport, createChronology, structureChronology } from "./chronology-client";
import { cc, chronologyLocale } from "./copy";
import { TauriChronology } from "./tauri/chronology-workbench";
import { chronologyManagerKey, getChronologyManager, getManagerEvents } from "./chronology-manager-client";
import { useWorkbenchLanguage } from "@/lexorder/tauri-workbench/workbench-language";

type Props = {
  client: LegalworkServerClient; workspaceId: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void;
  onExported?: (result: ChronologyExportResult) => void | Promise<void>;
  viewId?: string; landing?: "review" | "undated" | "outside" | "key"; initialEventId?: string;
};
const errorText = (error: unknown) => error instanceof Error ? error.message : cc("error");
function ChronologyWorkspace({ client, workspaceId, onOpenFile, onExported, active, viewId, landing, initialEventId }: Props & { active: boolean }) {
  const scope = { client, workspaceId }, queryKey = chronologyQueryKey(scope), queries = useQueryClient();
  const { t } = useWorkbenchLanguage();
  const view = useQuery({ queryKey, queryFn: ({ signal }) => getChronology(scope, signal), enabled: active, refetchOnWindowFocus: false });
  const ocr = useQuery({ queryKey: ["lexorder-chronology-ocr", client.baseUrl, client.credentialScope], queryFn: () => client.getOcrSettings(), enabled: active, refetchOnWindowFocus: false });
  const scoped = Boolean(viewId || landing === "outside");
  const manager = useQuery({ queryKey: chronologyManagerKey(scope), queryFn: ({ signal }) => getChronologyManager(scope, signal), enabled: active && scoped, refetchOnWindowFocus: false });
  const selectionKey = [...queryKey, "selection", viewId ?? "all", landing === "outside"];
  const selection = useQuery({ queryKey: selectionKey, queryFn: ({ signal }) => getManagerEvents(scope, { viewId, outside: landing === "outside", allIds: true }, signal), enabled: active && scoped, refetchOnWindowFocus: false });
  const topic = manager.data?.views.views.find(item => item.viewId === viewId && !item.deleted);
  const selectionReady = !scoped || Boolean(selection.data && manager.data && view.data && selection.data.recordRevision === view.data.record.revision
    && selection.data.managerRevision === manager.data.revision && (!viewId || topic));
  const eventScope = useMemo(() => scoped ? new Set(selection.data?.eventIds ?? []) : undefined, [scoped, selection.data?.eventIds]);
  useEffect(() => {
    if (!active || !scoped || !selection.data || !view.data || !manager.data) return;
    if (selection.data.recordRevision > view.data.record.revision) void view.refetch();
    if (selection.data.managerRevision > manager.data.revision) void manager.refetch();
    if (selection.data.recordRevision < view.data.record.revision || selection.data.managerRevision < manager.data.revision) void selection.refetch();
  }, [active, scoped, selection.data?.recordRevision, selection.data?.managerRevision, view.data?.record.revision, manager.data?.revision]);
  const [operation, setOperation] = useState<"extract" | "review" | "export" | "open" | null>(null);
  const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState<string | null>(null);
  const running = useRef(false), controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (!active) controller.current?.abort(); }, [active]);
  const busy = operation !== null || view.isFetching || !selectionReady || (scoped && (manager.isFetching || selection.isFetching));
  const start = (kind: "extract" | "review" | "export" | "open") => {
    if (running.current || busy) return false;
    running.current = true; setOperation(kind); setError(null); return true;
  };
  const finish = () => { running.current = false; setOperation(null); };
  const keepView = async (next: ChronologyView) => {
    await queries.cancelQueries({ queryKey, exact: true });
    queries.setQueryData<ChronologyView>(queryKey, current => current && current.record.revision > next.record.revision ? current : next);
    void queries.invalidateQueries({ queryKey: chronologyManagerKey(scope), exact: true });
    void queries.invalidateQueries({ queryKey: [...queryKey, "selection"] });
  };
  const extract = async (paths: string[]) => {
    if (!view.data || !paths.length || !start("extract")) throw new Error(cc("busy"));
    const abort = new AbortController(); controller.current = abort;
    try {
      const previous = view.data.record.events.length;
      const next = await extractChronology(scope, { revision: view.data.record.revision, paths }, abort.signal);
      await keepView(next); setNotice(cc("added", { n: next.record.events.length - previous }));
    } catch (failure) { setError(abort.signal.aborted ? cc("stopped") : errorText(failure)); throw failure; }
    finally { controller.current = null; finish(); }
  };
  const review = async (eventId: string, input: ChronologyReviewInput) => {
    if (!start("review")) throw new Error(cc("busy"));
    try { const next = await reviewChronology(scope, eventId, input); await keepView(next); setNotice(cc("saved")); return next; }
    catch (failure) { setError(errorText(failure)); throw failure; } finally { finish(); }
  };
  const adoptClear = async (n: number) => {
    if (!view.data || !start("review")) throw new Error(cc("busy"));
    try { await keepView(await adoptClearChronology(scope, view.data.record.revision)); setNotice(cc("adoptClearDone", { n })); }
    catch (failure) { setError(errorText(failure)); throw failure; } finally { finish(); }
  };
  const applyStructure = async (input: ChronologyStructureInput) => {
    if (!start("review")) throw new Error(cc("busy"));
    try { const next = await structureChronology(scope, input); await keepView(next); setNotice(cc("saved")); return next; }
    catch (failure) { setError(errorText(failure)); throw failure; } finally { finish(); }
  };
  const create = async (input: ChronologyCreateInput) => {
    if (!start("review")) throw new Error(cc("busy"));
    try { const next = await createChronology(scope, input); await keepView(next); setNotice(cc("saved")); return next; }
    catch (failure) { setError(errorText(failure)); throw failure; } finally { finish(); }
  };
  const exportWord = async (selection: "included" | "active", format: "docx" | "csv", includeOriginals: boolean) => {
    if (!view.data || !start("export")) return;
    try {
      const next = await exportChronology(scope, { revision: view.data.record.revision, selection, format, includeOriginals, locale: chronologyLocale(),
        ...(viewId && topic && manager.data ? { viewId, managerRevision: manager.data.revision, viewRevision: topic.viewRevision } : {}) });
      setNotice(cc("exported", { format: format === "docx" ? "Word" : "CSV", n: next.eventCount }));
      await queries.cancelQueries({ queryKey, exact: true });
      queries.setQueryData<ChronologyView>(queryKey, current => current && ({ ...current, exports: [...current.exports.filter(receipt => receipt.id !== next.id), next] }));
      await onExported?.(next);
      for (const prefix of ["project-files", "workspace-files"]) void queries.invalidateQueries({ queryKey: [prefix, workspaceId] });
    } catch (failure) { setError(errorText(failure)); } finally { finish(); }
  };
  const openExport = async (receipt: ChronologyExportReceipt, focusTargetId: string) => {
    if (!start("open")) return;
    try {
      const verified = await verifyChronologyExport(scope, receipt.id);
      onOpenFile({ kind: "file", path: verified.relativePath, name: verified.relativePath.split("/").at(-1) ?? verified.relativePath }, focusTargetId);
    } catch (failure) { setError(errorText(failure)); } finally { finish(); }
  };
  if (!view.data) return <div className="grid gap-3"><p role={view.error ? "alert" : "status"} className="text-sm text-muted-foreground">{view.error ? errorText(view.error) : cc("loading")}</p>
    {view.error && <Button variant="outline" disabled={view.isFetching} onClick={() => void view.refetch()}>{cc("refresh")}</Button>}</div>;
  const refresh = () => { void view.refetch(); if (scoped) { void manager.refetch(); void selection.refetch(); } };
  const selectionError = scoped && (selection.error || manager.error);
  return <>
    {scoped && !selectionReady && <p role={selectionError ? "alert" : "status"} className="text-sm text-muted-foreground">{selectionError ? errorText(selectionError) : t("Loading the selected scope. Wait or refresh to continue.", "正在读取本次范围，请稍候或刷新。", "Der gewählte Umfang wird geladen. Bitte warten oder aktualisieren.")}<Button size="sm" variant="ghost" onClick={refresh}>{cc("refresh")}</Button></p>}
    <TauriChronology scope={scope} view={view.data} active={active} busy={busy} extracting={operation === "extract"}
    eventScope={eventScope} title={topic?.name} initialLanding={landing} initialEventId={initialEventId}
    notice={notice} error={error ?? (view.error ? errorText(view.error) : null)} ocrLabel={ocr.data?.engines.find(item => item.id === ocr.data?.defaultEngineId)?.label}
    onRefresh={refresh} onExtract={extract} onStop={() => controller.current?.abort()} onReview={review} onAdoptClear={adoptClear}
    onCreate={create} onStructure={applyStructure} onExport={exportWord} onOpenExport={openExport} onOpenFile={onOpenFile} />
  </>;
}
export function ChronologyPanel(props: Props & { active?: boolean }) {
  return <ChronologyWorkspace key={props.client.baseUrl + "/" + props.client.credentialScope + "/" + props.workspaceId} {...props} active={props.active ?? true} />;
}
