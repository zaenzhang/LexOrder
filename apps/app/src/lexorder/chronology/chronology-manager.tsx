import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChronologyManagerSnapshot, ChronologyViewListItem } from "@legalwork/types/lexorder-chronology-manager";
import type { LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { useWorkbenchLanguage } from "@/lexorder/tauri-workbench/workbench-language";
import { ChronologyManagerPage, TopicDialog, type ChronologyTarget, type TopicPorts } from "./manager";
import { chronologyQueryKey, extractChronology, type ChronologyScope } from "./chronology-client";
import { ChronologyFilePicker } from "./chronology-file-picker";
import { acknowledgeChronologyItem, chronologyManagerKey, deleteChronologyTopic, getChronologyManager, getManagerEvents, putChronologyTopic, registerChronologyMaterials, setChronologyMaterialScope } from "./chronology-manager-client";

/** The original Goose manager, connected to the owning case's saved fact base. */
export function ChronologyManager({ scope, active, caseTitle = "", onOpen, onOpenFile, onAskAssistant }: {
  scope: ChronologyScope; active: boolean;
  caseTitle?: string;
  onOpen(target: ChronologyTarget, triggerId?: string): void;
  onOpenFile(entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string): void;
  /** Opens a new case chat with the tidy-up request in its input box. */
  onAskAssistant?(): void;
}) {
  const { t } = useWorkbenchLanguage(), cache = useQueryClient();
  const key = chronologyManagerKey(scope);
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => getChronologyManager(scope, signal), enabled: active, refetchOnWindowFocus: false });
  const [topic, setTopic] = useState<{ id: string; view?: ChronologyViewListItem }>(), [picker, setPicker] = useState(false);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [opened, setOpened] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false), [error, setError] = useState<string>(), [notice, setNotice] = useState<string>();
  const available = useRef(active); available.current = active;
  const running = useRef(false), reading = useRef<AbortController | null>(null), root = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!active) reading.current?.abort(); }, [active]);
  useEffect(() => () => reading.current?.abort(), []);
  const problem = (failure: unknown) => failure instanceof Error ? failure.message : t("Could not complete this action.", "本次操作未能完成。", "Die Aktion konnte nicht abgeschlossen werden.");
  const save = async (write: () => Promise<ChronologyManagerSnapshot>) => {
    if (!available.current || running.current) return false;
    running.current = true; setBusy(true); setError(undefined);
    try { const next = await write(); await cache.cancelQueries({ queryKey: key, exact: true }); cache.setQueryData(key, next); return true; }
    catch (failure) { setError(problem(failure)); return false; }
    finally { running.current = false; setBusy(false); }
  };
  const triggerId = (kind: string) => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement) || !root.current?.contains(element)) return undefined;
    if (!element.id) element.id = `chronology-manager-${kind}`;
    return element.id;
  };
  const read = async (paths: readonly string[]) => {
    const snapshot = query.data;
    if (!snapshot || !available.current || running.current || !paths.length) return;
    running.current = true; setBusy(true); setError(undefined); setNotice(undefined);
    const controller = new AbortController(); reading.current = controller;
    try {
      let revision = snapshot.recordRevision;
      for (let offset = 0; offset < paths.length; offset += 50) {
        controller.signal.throwIfAborted();
        const next = await extractChronology(scope, { revision, paths: paths.slice(offset, offset + 50) }, controller.signal);
        revision = next.record.revision;
        cache.setQueryData(chronologyQueryKey(scope), next);
      }
      setNotice(t("Materials processed. Check their reading results below.", "材料已处理，请核对下方读取结果。", "Materialien verarbeitet. Bitte die Leseergebnisse unten prüfen."));
    } catch (failure) { setError(controller.signal.aborted ? t("Reading stopped. Saved results are retained.", "读取已停止，已保存的结果仍保留。", "Lesen gestoppt. Gespeicherte Ergebnisse bleiben erhalten.") : problem(failure)); }
    finally { reading.current = null; running.current = false; setBusy(false); void cache.invalidateQueries({ queryKey: key, exact: true }); }
  };
  if (!query.data) return <div className="p-6" role={query.error ? "alert" : "status"}>
    <p>{query.error ? problem(query.error) : t("Loading chronology manager…", "正在读取时间线管理…", "Chronologieverwaltung wird geladen…")}</p>
    {query.error && <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("Retry", "重试", "Erneut versuchen")}</Button>}
  </div>;
  const snapshot = query.data;
  const ports: TopicPorts = {
    caseId: snapshot.caseId, materials: snapshot.materials.map(row => ({ material: row.material, name: row.name })), views: snapshot.views.views,
    preview: (draft, signal) => getManagerEvents(scope, { draft, limit: 20 }, signal),
    page: (pick, text, cursor, signal) => getManagerEvents(scope, { viewId: pick.kind === "view" ? pick.viewId : undefined, outside: pick.kind === "outside", query: text, cursor, limit: 20 }, signal),
    matchAll: async (pick, text, signal) => (await getManagerEvents(scope, { viewId: pick.kind === "view" ? pick.viewId : undefined, outside: pick.kind === "outside", query: text, allIds: true }, signal)).eventIds,
    focus: null,
  };
  const feedback = (error || query.error || notice || snapshot.unavailableMaterials.length > 0) ? <div className="space-y-2">
    {(error || query.error) && <p role="alert" className="text-sm text-destructive">{error ?? problem(query.error)}</p>}
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    {snapshot.unavailableMaterials.length > 0 && <div role="status" className="text-sm text-muted-foreground">
      <p>{t("Some materials could not be checked. Refresh after resolving their reading problems.", "部分材料暂不能核对，请处理读取问题后刷新。", "Einige Materialien konnten nicht geprüft werden. Leseprobleme beheben und aktualisieren.")}</p>
      <ul>{snapshot.unavailableMaterials.map(item => <li key={item.path}>{item.path.split("/").at(-1)} · {item.message}</li>)}</ul>
    </div>}
  </div> : undefined;
  return <div ref={root} className="h-full min-h-0">
    <ChronologyManagerPage active={active} caseTitle={caseTitle} primary={snapshot.primary} views={snapshot.views}
      materials={snapshot.materials} reviews={snapshot.reviews} spreads={snapshot.spreads} drafts={snapshot.drafts} opened={opened} canAck busy={busy} notice={feedback}
      readStatus={<div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setPicker(true)}>{t("Choose matter materials", "从本案选择材料", "Aktenmaterialien auswählen")}</Button>
        <Button size="sm" variant="ghost" disabled={busy || query.isFetching} onClick={() => void query.refetch()}>{t("Refresh", "刷新", "Aktualisieren")}</Button>
        {onAskAssistant && <Button size="sm" variant="ghost" disabled={busy} onClick={onAskAssistant}>{t("Ask the assistant to tidy", "请助手整理", "Assistent ordnen lassen")}</Button>}
        {busy && reading.current && <Button size="sm" variant="ghost" onClick={() => reading.current?.abort()}>{t("Stop reading", "停止读取", "Lesen stoppen")}</Button>}
      </div>}
      on={{
        open: target => {
          if (!available.current) return;
          const focusTargetId = triggerId(`open-${target.viewId ?? "all"}-${target.show ?? "timeline"}-${target.eventId ?? ""}`);
          setOpened(current => ({ ...current, [target.viewId ?? target.chronologyId]: Date.now() }));
          onOpen(target, focusTargetId);
        },
        newTopic: () => { if (available.current) setTopic({ id: crypto.randomUUID() }); },
        editTopic: view => { if (available.current) setTopic({ id: view.viewId, view }); },
        read: rows => void read(rows.map(row => row.path)), ocr: row => void read([row.path]),
        scope: (row, included, reason) => save(() => setChronologyMaterialScope(scope, { managerRevision: snapshot.revision, recordRevision: snapshot.recordRevision, changes: [{ material: row.material, included, reason }] })),
        ack: (item, reason) => {
          const review = snapshot.reviews.find(value => value.eventId === item.eventId && value.flag === item.flag && value.contentHash === item.contentHash
            && value.materialVersionId === item.materialVersionId && value.comparisonDigest === item.comparisonDigest);
          if (!review) { setError(t("This review item changed. Refresh before continuing.", "这条待核对项已变化，请刷新后继续。", "Dieser Prüfpunkt wurde geändert. Bitte aktualisieren.")); return Promise.resolve(false); }
          return save(() => acknowledgeChronologyItem(scope, { managerRevision: snapshot.revision, recordRevision: snapshot.recordRevision,
            eventId: review.eventId, flag: review.flag, contentHash: review.contentHash, materialVersionId: review.materialVersionId, comparisonDigest: review.comparisonDigest, reason }));
        },
        openMaterial: row => {
          if (!available.current) return;
          onOpenFile({ kind: "file", path: row.path, name: row.name, sourceLocator: { expectedSha256: row.material.sha256 } }, triggerId(`material-${row.material.versionId}`));
        },
      }} />
    {picker && <ChronologyFilePicker client={scope.client} workspaceId={scope.workspaceId} active={active} selectedPaths={selectedMaterials} maxSelection={50}
      close={() => setPicker(false)} onSelect={paths => {
        setSelectedMaterials(paths);
        if (paths.length) void save(() => registerChronologyMaterials(scope, { managerRevision: snapshot.revision, recordRevision: snapshot.recordRevision, paths,
          reason: t("Selected from this matter's files", "从本案文件明确选择", "Aus den Dateien dieser Akte ausgewählt") })).then(saved => { if (saved) setSelectedMaterials([]); });
      }} />}
    {topic && <TopicDialog key={topic.id} active={active} view={topic.view} ports={ports} onClose={() => setTopic(undefined)}
      onSave={draft => save(() => putChronologyTopic(scope, topic.id, { managerRevision: snapshot.revision, expectedViewRevision: topic.view?.viewRevision ?? 0, view: draft }))}
      onDelete={topic.view ? () => save(() => deleteChronologyTopic(scope, topic.id, { managerRevision: snapshot.revision, expectedViewRevision: topic.view?.viewRevision ?? 0 })) : undefined} />}
  </div>;
}
