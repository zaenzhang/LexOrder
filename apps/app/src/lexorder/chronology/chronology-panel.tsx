import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import type { ChronologyCreateInput, ChronologyExportReceipt, ChronologyExportResult, ChronologyReviewInput, ChronologyStructureInput, ChronologyView } from "@legalwork/types/lexorder-chronology";
import { chronologyQueryKey, exportChronology, extractChronology, getChronology, reviewChronology, verifyChronologyExport, createChronology, structureChronology } from "./chronology-client";
import { cc, chronologyLocale } from "./copy";
import { TauriChronology } from "./tauri/chronology-workbench";

type Props = {
  client: LegalworkServerClient; workspaceId: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void;
  onExported?: (result: ChronologyExportResult) => void | Promise<void>;
};
const errorText = (error: unknown) => error instanceof Error ? error.message : cc("error");
function ChronologyWorkspace({ client, workspaceId, onOpenFile, onExported, active }: Props & { active: boolean }) {
  const scope = { client, workspaceId }, queryKey = chronologyQueryKey(scope), queries = useQueryClient();
  const view = useQuery({ queryKey, queryFn: ({ signal }) => getChronology(scope, signal), enabled: active, refetchOnWindowFocus: false });
  const ocr = useQuery({ queryKey: ["lexorder-chronology-ocr", client.baseUrl, client.credentialScope], queryFn: () => client.getOcrSettings(), enabled: active, refetchOnWindowFocus: false });
  const [operation, setOperation] = useState<"extract" | "review" | "export" | "open" | null>(null);
  const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState<string | null>(null);
  const running = useRef(false), controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (!active) controller.current?.abort(); }, [active]);
  const busy = operation !== null || view.isFetching;
  const start = (kind: "extract" | "review" | "export" | "open") => {
    if (running.current || view.isFetching) return false;
    running.current = true; setOperation(kind); setError(null); return true;
  };
  const finish = () => { running.current = false; setOperation(null); };
  const keepView = async (next: ChronologyView) => {
    await queries.cancelQueries({ queryKey, exact: true });
    queries.setQueryData<ChronologyView>(queryKey, current => current && current.record.revision > next.record.revision ? current : next);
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
      const next = await exportChronology(scope, { revision: view.data.record.revision, selection, format, includeOriginals, locale: chronologyLocale() });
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
  return <TauriChronology scope={scope} view={view.data} active={active} busy={busy} extracting={operation === "extract"}
    notice={notice} error={error ?? (view.error ? errorText(view.error) : null)} ocrLabel={ocr.data?.engines.find(item => item.id === ocr.data?.defaultEngineId)?.label}
    onRefresh={() => void view.refetch()} onExtract={extract} onStop={() => controller.current?.abort()} onReview={review}
    onCreate={create} onStructure={applyStructure} onExport={exportWord} onOpenExport={openExport} onOpenFile={onOpenFile} />;
}
export function ChronologyPanel(props: Props & { active?: boolean }) {
  return <ChronologyWorkspace key={props.client.baseUrl + "/" + props.client.credentialScope + "/" + props.workspaceId} {...props} active={props.active ?? true} />;
}
