// Port of casework/chronology.tsx from archive/codex/tauri-archive-20261126.
// Original chart → compact filter → event table and drawer interaction retained;
// the archived case/evidence service is replaced by the current record adapter.
import { useId, useRef, useState } from "react";
import { FileText, PlusIcon, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { GalleryButton } from "@/lexorder/tauri-workbench/gallery-button";
import { PageHeader } from "@/lexorder/tauri-workbench/page-header";
import { UnderstudyDialogContent, UnderstudyStatus, UnderstudySurface, UnderstudyTable } from "@/lexorder/tauri-workbench/understudy";
import { useWorkbenchLanguage } from "@/lexorder/tauri-workbench/workbench-language";
import type { LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import {
  chronologyDateLabel, chronologyDetails, chronologyTerms, isClearChronologyEvent,
  type ChronologyAutomatic, type ChronologyCreateInput, type ChronologyExportReceipt, type ChronologyReviewInput, type ChronologyStructureInput, type ChronologyView,
} from "@legalwork/types/lexorder-chronology";
import { ChronologyTimeline } from "./fact-chronology-timeline";
import { eventTypeName, toFactEvent, type FactEvent, type FactSort, type FactSortColumn } from "./fact-chronology-data";
import { ChronologyFilterBar } from "./fact-chronology-filter-bar";
import { FactEventCell } from "./fact-event-cell";
import { countFactTypes, emptyFactFilters, filterFactEvents, toggleFactFilter } from "./fact-chronology-filters";
import { FactDetail } from "./chronology-fact";
import { dirtyDraft, eventDraft, type EventDraft } from "../event-fields";
import { ManualEvent, StructureActions } from "../structure-actions";
import { cc, chronologyLocale, chronologyTime, type ChronologyCopyKey } from "../copy";
import { ChronologyFilePicker } from "../chronology-file-picker";
import { chronologySourceDisplay, chronologySourceEntry } from "../source-entry";
import type { ChronologyScope } from "../chronology-client";
import "./fact-chronology.css";

const factColumns: Array<{ column: FactSortColumn | null; label: "date" | "event" | "source" | "review" }> = [
  { column: "date", label: "date" }, { column: "title", label: "event" }, { column: null, label: "source" }, { column: "status", label: "review" },
];
const skipCopy = { needs_ocr: "skipNeedsOcr", excluded: "skipExcluded", too_large: "skipTooLarge", cap: "skipCap", unreadable: "skipUnreadable", busy: "skipBusy" } satisfies Record<ChronologyAutomatic["skipped"][number]["reason"], ChronologyCopyKey>;
export function TauriChronology({ scope, view, active, busy, extracting, notice, error, ocrLabel, eventScope, title, initialLanding, initialEventId,
  onRefresh, onExtract, onStop, onReview, onAdoptClear, onCreate, onStructure, onExport, onOpenExport, onOpenFile,
}: {
  scope: ChronologyScope; view: ChronologyView; active: boolean; busy: boolean; extracting: boolean;
  notice: string | null; error: string | null; ocrLabel?: string;
  eventScope?: ReadonlySet<string>; title?: string; initialLanding?: "review" | "undated" | "outside" | "key"; initialEventId?: string;
  onRefresh(): void; onExtract(paths: string[]): Promise<void>; onStop(): void;
  onReview(eventId: string, input: ChronologyReviewInput): Promise<ChronologyView>;
  onAdoptClear(count: number): Promise<void>;
  onCreate(input: ChronologyCreateInput): Promise<ChronologyView>;
  onStructure(input: ChronologyStructureInput): Promise<ChronologyView>;
  onExport(selection: "included" | "active", format: "docx" | "csv", includeOriginals: boolean): Promise<void>;
  onOpenExport(receipt: ChronologyExportReceipt, focusTargetId: string): Promise<void>;
  onOpenFile(entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string): void;
}) {
  const { t } = useWorkbenchLanguage(), terms = chronologyTerms(chronologyLocale());
  const [tab, setTab] = useState(initialLanding === "review" ? "review" : "timeline"), [filters, setFilters] = useState(() => ({ ...emptyFactFilters, undated: initialLanding === "undated", key: initialLanding === "key" }));
  const [sort, setSort] = useState<FactSort>({ column: "date", direction: "ascending" });
  const [factId, setFactId] = useState<string | undefined>(initialEventId), [timelineSelection, setTimelineSelection] = useState<string>();
  const [cluster, setCluster] = useState<FactEvent[]>(), clusterOpener = useRef<HTMLElement | null>(null);
  const [adoptAsk, setAdoptAsk] = useState(false), [dialog, setDialog] = useState<"extract" | "create" | "organize" | null>(null);
  const [paths, setPaths] = useState<string[]>([]), [picker, setPicker] = useState(false);
  const [picked, setPicked] = useState<string[]>([]), [organizing, setOrganizing] = useState(false);
  const [showOriginals, setShowOriginals] = useState(false), [includeOriginals, setIncludeOriginals] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, EventDraft>>({});
  const opener = useRef<HTMLElement | null>(null), search = useRef<HTMLInputElement | null>(null), outputId = useId();
  const record = view.record, sourceHashes = new Map(view.sources.map(source => [source.path, source.currentSha256]));
  const records = record.events.filter(event => (showOriginals || !chronologyDetails(event).replacementIds.length) && (!eventScope || eventScope.has(event.id)));
  const events = records.map(event => toFactEvent(event, sourceHashes)), factIndex = new Map(record.events.map(event => [event.id, event]));
  const names = new Map(events.flatMap(event => event.sources.map(source => [source.docId, source.docId] satisfies [string, string])));
  const visible = filterFactEvents(events, filters, sort, { documentLabel: id => names.get(id), typeLabel: eventTypeName });
  const typeCounts = countFactTypes(events, filters.statuses), selected = factId ? factIndex.get(factId) : undefined;
  const highlightedId = factId ?? timelineSelection, position = visible.findIndex(event => event.id === factId);
  const reviewQueue = events.filter(event => event.review.status === "unreviewed" || event.review.status === "disputed" || event.dateConflict);
  const confirmed = events.filter(event => event.review.status === "confirmed").length;
  const unsavedCount = Object.values(drafts).filter(dirtyDraft).length;
  const latest = view.exports.at(-1);
  const automatic = view.automatic ?? { extracted: [], skipped: [] }, autoPaths = new Set(automatic.extracted.map(item => item.path));
  const autoPending = record.events.filter(event => event.decision === "pending" && autoPaths.has(event.source.path)).length;
  const clearCount = eventScope ? 0 : record.events.filter(event => isClearChronologyEvent(event, record.events)).length;
  const showFact = (id: string, trigger?: HTMLElement) => {
    if (trigger) opener.current = trigger;
    setFactId(id);
  };
  const sortBy = (column: FactSortColumn) => setSort(current => ({ column,
    direction: current.column === column && current.direction === "ascending" ? "descending" : "ascending" }));
  const changeDraft = (eventId: string, update: (value: EventDraft) => EventDraft) => setDrafts(current => {
    const event = factIndex.get(eventId);
    if (!event) return current;
    const previous = current[eventId], next = update(previous ?? eventDraft(event, record.revision));
    return next === previous ? current : { ...current, [eventId]: next };
  });
  const selectRelated = (id: string) => { if (!records.some(event => event.id === id)) setShowOriginals(true); setFactId(id); };
  return <UnderstudySurface className="lw-tauri-chronology gallery-palette fact-demo-theme flex min-w-0 flex-col gap-5">
    <PageHeader className="gallery-workbench-heading" title={title ?? t("Case chronology", "本案时间线", "Sachverhaltschronologie")}
      meta={<span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>{t(`${events.length} events`, `${events.length} 条事件`, `${events.length} Ereignisse`)}</span>
        <Button variant="outline" size="xs" onClick={() => setTab("docs")}><FileText />{t(`${names.size} linked documents`, `${names.size} 份关联原件`, `${names.size} verknüpfte Dokumente`)}</Button>
      </span>} actions={<>
        {reviewQueue.length > 0 && <GalleryButton variant="primary" onClick={() => setTab("review")}>{t(`${reviewQueue.length} to review`, `${reviewQueue.length} 条待复核`, `${reviewQueue.length} zu prüfen`)}</GalleryButton>}
        {clearCount > 0 && <GalleryButton disabled={busy} onClick={() => setAdoptAsk(true)}>{cc("adoptClear", { n: clearCount })}</GalleryButton>}
        <GalleryButton disabled={busy} onClick={() => setDialog("extract")}><PlusIcon />{t("Add documents", "添加材料", "Material hinzufügen")}</GalleryButton>
        <GalleryButton disabled={busy} onClick={() => setDialog("create")}>{t("Record event", "记录事件", "Ereignis erfassen")}</GalleryButton>
        <GalleryButton disabled={busy || !events.length} onClick={() => void onExport("included", "csv", includeOriginals)}>{cc("exportCsv")}</GalleryButton>
        <GalleryButton disabled={busy || !events.length} onClick={() => void onExport("included", "docx", includeOriginals)}>{cc("exportWord")}</GalleryButton>
        {latest && <Button id={outputId} disabled={busy} onClick={() => void onOpenExport(latest, outputId)}>{latest.format === "csv" ? cc("openCsv") : cc("openWord")}</Button>}
      </>} />
    <div aria-live="polite" className="grid min-h-5 gap-1 text-sm" data-slot="chronology-feedback">
      {error && <p role="alert" className="text-destructive">{cc("error")}: {error}</p>}
      {notice && <p role="status" className="text-muted-foreground">{notice}</p>}
      {unsavedCount > 0 && <p role="status" className="text-xs text-muted-foreground">{cc("unsaved", { n: unsavedCount })}</p>}
      {autoPending > 0 && <p className="text-muted-foreground">{cc("autoSummary", { files: automatic.extracted.length, n: autoPending })}</p>}
      {!!automatic.skipped.length && <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">{cc("autoSkipped")} · {automatic.skipped.length}</summary>
        <ul className="grid gap-1 pt-1">{automatic.skipped.map(item => <li key={item.path} className="flex flex-wrap items-center gap-2">
          <span className="break-all">{item.path}</span><span>{cc(skipCopy[item.reason])}</span>
          {item.reason === "needs_ocr" && <Button size="xs" variant="outline" disabled={busy} onClick={() => void onExtract([item.path]).catch(() => {})}>{cc("autoOcr")}</Button>}
        </li>)}</ul></details>}
    </div>
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList aria-label={t("Chronology workspace", "事实时间线工作区", "Chronologie-Arbeitsbereich")}>
        <TabsTrigger value="timeline">{t("Timeline", "时间线", "Zeitachse")}</TabsTrigger>
        <TabsTrigger value="review">{t("Review and history", "复核与历史", "Prüfung und Verlauf")}</TabsTrigger>
        <TabsTrigger value="docs">{t("Documents", "材料", "Material")}</TabsTrigger>
      </TabsList>
      <TabsContent value="timeline" className="grid min-w-0 gap-4 pt-3">
        <ChronologyTimeline active={active} events={visible} typeCounts={typeCounts} selected={highlightedId} selectedTypes={filters.types}
          documentLabel={id => names.get(id)} onSelect={(event, trigger) => showFact(event.id, trigger)}
          onHighlight={id => { setTimelineSelection(id); return true; }}
          onCluster={(items, trigger) => { clusterOpener.current = trigger; setCluster(items); }}
          onType={id => setFilters(current => ({ ...current, types: toggleFactFilter(current.types, id) }))} />
        <ChronologyFilterBar events={events} visible={visible.length} typeCounts={typeCounts} filters={filters} setFilters={setFilters}
          documents={[...names]} source="case" searchLabel={t("Search events and quotes", "搜索事件和引文", "Ereignisse und Zitate suchen")} searchRef={search} />
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Button size="xs" variant="ghost" onClick={() => setOrganizing(current => !current)} aria-pressed={organizing}>{cc("relationships")}</Button>
          {picked.length > 0 && <><span>{cc("selectedEvents", { n: picked.length })}</span><Button size="xs" variant="outline" onClick={() => setDialog("organize")}>{t("Continue", "继续处理", "Fortfahren")}</Button></>}
          <label className="inline-flex items-center gap-1.5"><Checkbox checked={showOriginals} onCheckedChange={value => setShowOriginals(value === true)} />{cc("showOriginals")}</label>
        </div>
        {!visible.length ? <p role="status" className="text-sm text-muted-foreground">{events.length ? cc("noMatches") : cc("empty")}</p>
          : <div className="gallery-chronology-table"><UnderstudyTable aria-label={cc("table")} className="min-w-[48rem] table-fixed">
            <colgroup><col className="w-32" /><col /><col className="w-56" /><col className="w-32" /></colgroup>
            <TableHeader className="sticky top-0 z-10"><TableRow>{factColumns.map(({ column, label }) => <TableHead key={label} aria-sort={sort.column === column ? sort.direction : undefined}>
              {column ? <button type="button" className="rounded-sm font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring" onClick={() => sortBy(column)}>{cc(label)}{sort.column === column && (sort.direction === "ascending" ? " ↑" : " ↓")}</button> : cc(label)}
            </TableHead>)}</TableRow></TableHeader>
            <TableBody {...surfaceMotionGroup}>{visible.map((event, index) => {
              const fact = factIndex.get(event.id);
              if (!fact) return null;
              const details = chronologyDetails(fact);
              return <TableRow key={event.id} {...surfaceMotionItem(index)} className="align-top" data-state={event.id === highlightedId ? "selected" : undefined}>
                <TableCell className="whitespace-normal font-medium tabular-nums">{event.date.label}</TableCell>
                <TableCell className="min-w-52 whitespace-normal">{organizing && <Checkbox className="mb-1" aria-label={cc("select") + " " + event.title} checked={picked.includes(event.id)} onCheckedChange={value => setPicked(current => value === true ? [...new Set([...current, event.id])] : current.filter(id => id !== event.id))} />}
                  <FactEventCell event={event} selected={event.id === highlightedId} onOpen={trigger => showFact(event.id, trigger)} />
                  <span className="mt-1 inline-block ps-3.5 text-xs text-muted-foreground">{terms.nature[details.nature]}</span>
                </TableCell>
                <TableCell className="whitespace-normal"><ul className="grid gap-1">{details.assertions.map(assertion => <li key={assertion.id}>
                  <button type="button" id={"chronology-table-source-" + event.id + "-" + assertion.id} title={chronologySourceDisplay(assertion.source)}
                    className="block w-full min-w-0 rounded-sm text-start text-xs text-muted-foreground underline underline-offset-2 [overflow-wrap:anywhere] focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={click => { showFact(event.id, click.currentTarget); onOpenFile(chronologySourceEntry(assertion.source), "chronology-table-source-" + event.id + "-" + assertion.id); }}>
                    {chronologySourceDisplay(assertion.source)}</button>
                  <span className="text-xs text-muted-foreground">{chronologyDateLabel(assertion.date, chronologyLocale())}</span>
                </li>)}</ul></TableCell>
                <TableCell><UnderstudyStatus tone={details.disputed ? "warning" : "neutral"}>{terms.decision[fact.decision]}</UnderstudyStatus>
                  {details.disputed && <p className="text-xs">{cc("disputed")}</p>}
                  {event.dateConflict && <p className="text-xs">{cc("dateConflict")}</p>}
                </TableCell>
              </TableRow>;
            })}</TableBody>
          </UnderstudyTable></div>}
      </TabsContent>
      <TabsContent value="review" className="grid gap-4 pt-3">
        <section className="grid gap-2 rounded-md border p-4" aria-label={t("Review queue", "复核队列", "Prüfliste")}>
          <h2 className="font-medium">{t("Review queue", "复核队列", "Prüfliste")} · {reviewQueue.length}</h2>
          {!reviewQueue.length ? <p className="text-sm text-muted-foreground">{t("No events to review.", "暂无待复核事件。", "Keine offenen Ereignisse.")}</p> : <ul {...surfaceMotionGroup}>{reviewQueue.map((event, index) => <li key={event.id} {...surfaceMotionItem(index)} className="flex flex-wrap items-center gap-2 border-t py-1">
            <Button variant="link" className="h-auto whitespace-normal px-0 text-start" onClick={click => showFact(event.id, click.currentTarget)}>{event.title}</Button>
            {event.dateConflict && <UnderstudyStatus tone="warning">{cc("dateConflict")}</UnderstudyStatus>}
          </li>)}</ul>}
          <p className="text-xs text-muted-foreground">{cc("counts", { n: events.length, pending: reviewQueue.length, included: confirmed })}</p>
        </section>
        <div className="flex flex-wrap items-center gap-2"><label className="inline-flex items-center gap-1.5 text-sm"><Checkbox checked={includeOriginals} disabled={busy} onCheckedChange={value => setIncludeOriginals(value === true)} />{cc("includeOriginals")}</label>
          <Button variant="outline" disabled={busy} onClick={() => void onExport("active", "docx", includeOriginals)}>{cc("exportDraft")}</Button>
        </div>
      </TabsContent>
      <TabsContent value="docs" {...surfaceMotionGroup} className="grid gap-3 pt-3"><div className="flex flex-wrap gap-2"><GalleryButton disabled={busy} onClick={() => setDialog("extract")}>{t("Add documents", "添加材料", "Material hinzufügen")}</GalleryButton><Button size="sm" variant="ghost" disabled={busy} onClick={onRefresh}><RefreshCw />{cc("refresh")}</Button></div>
        {record.documents.map((document, index) => <section key={document.path} {...surfaceMotionItem(index)} className="grid gap-1 rounded-md border p-3 text-sm">
          <Button variant="link" disabled={document.sha256 === null} className="h-auto justify-start whitespace-normal p-0 text-start" onClick={() => { if (document.sha256 === null) return; onOpenFile({ kind: "file", path: document.path, name: document.path.split("/").at(-1) ?? document.path, sourceLocator: { expectedSha256: document.sha256 } }); }}>{document.path}</Button>
          <p>{document.status === "complete" ? cc("complete") : document.status === "partial" ? cc("partial") : cc("unreadable")} · {document.eventCount}</p>
          {document.notes.map((note, index) => <p key={index} className="text-xs text-muted-foreground">{note}</p>)}
        </section>)}
      </TabsContent>
    </Tabs>
    {!!view.exports.length && <section className="grid gap-2" aria-label={cc("receipts")}><h2 className="text-sm font-medium">{cc("receipts")} · {view.exports.length}</h2>
      <ul {...surfaceMotionGroup} className="grid gap-2">{[...view.exports].reverse().map((receipt, index) => <li key={receipt.id} {...surfaceMotionItem(index)} className="grid gap-1 rounded-md border p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><span>r{receipt.revision} · {receipt.eventCount} · {chronologyTime(receipt.createdAt)}</span>
          <Button id={outputId + "-" + receipt.id} size="sm" variant="outline" disabled={busy} onClick={() => void onOpenExport(receipt, outputId + "-" + receipt.id)}>{receipt.format === "csv" ? cc("openVersionCsv") : cc("openVersionWord")}</Button></div>
        <p className="break-all text-xs text-muted-foreground">{receipt.relativePath}</p>
        <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">{cc("versions")}</summary><p className="break-all">SHA-256: {receipt.sha256}</p>{receipt.sources.map(source => <p key={source.path + source.sha256} className="break-all">{source.path} · SHA-256: {source.sha256}</p>)}</details>
      </li>)}</ul>
    </section>}
    {selected && <FactDetail key={selected.id} event={selected} revision={record.revision} draft={drafts[selected.id] ?? eventDraft(selected, record.revision)}
      changeDraft={update => changeDraft(selected.id, update)} sourceHashes={sourceHashes} history={record.history ?? []} busy={busy} active={active}
      allEvents={record.events} onSelectRelated={selectRelated} position={position} total={visible.length}
      onClose={() => { setTimelineSelection(selected.id); setFactId(undefined); }}
      onPrevious={position > 0 ? () => setFactId(visible[position - 1].id) : undefined}
      onNext={position >= 0 && position < visible.length - 1 ? () => setFactId(visible[position + 1].id) : undefined}
      finalFocus={() => opener.current?.isConnected ? opener.current : search.current ?? false}
      onOpen={(source, focusId) => onOpenFile(chronologySourceEntry(source), focusId)} onReview={onReview}
      onOrganize={() => { setPicked([selected.id]); setDialog("organize"); }} />}
    {cluster && <Dialog open={active} onOpenChange={open => { if (active && !open) setCluster(undefined); }}><UnderstudyDialogContent keepMounted finalFocus={active ? () => clusterOpener.current?.isConnected ? clusterOpener.current : search.current ?? false : false}>
      <DialogTitle>{t("Events in this interval", "同一区间的事件", "Ereignisse in diesem Zeitraum")}</DialogTitle><DialogDescription>{t("Choose an event to review its details.", "选择一个事件核对详情。", "Ein Ereignis zur Prüfung auswählen.")}</DialogDescription>
      <ul className="max-h-72 overflow-auto">{cluster.map(event => <li key={event.id}><Button variant="link" className="h-auto whitespace-normal text-start" onClick={() => { setCluster(undefined); showFact(event.id); }}>{event.title}</Button></li>)}</ul>
    </UnderstudyDialogContent></Dialog>}
    {adoptAsk && <Dialog open={active} onOpenChange={open => { if (!open && !busy) setAdoptAsk(false); }}><UnderstudyDialogContent className="lw-tauri-chronology sm:max-w-md">
      <DialogTitle>{cc("adoptClearAsk", { n: clearCount })}</DialogTitle>
      <div className="flex justify-end gap-2">
        <Button variant="outline" disabled={busy} onClick={() => setAdoptAsk(false)}>{cc("cancel")}</Button>
        <Button disabled={busy} onClick={() => void onAdoptClear(clearCount).then(() => setAdoptAsk(false)).catch(() => setAdoptAsk(false))}>{cc("adopt2")}</Button>
      </div>
    </UnderstudyDialogContent></Dialog>}
    {dialog && <Dialog open={active} onOpenChange={open => { if (active && !open && !busy) setDialog(null); }}><UnderstudyDialogContent keepMounted finalFocus={active ? undefined : false} className="lw-tauri-chronology max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
      <DialogTitle>{dialog === "extract" ? t("Add documents", "添加材料", "Material hinzufügen") : dialog === "create" ? t("Record event", "记录事件", "Ereignis erfassen") : cc("relationships")}</DialogTitle>
      <DialogDescription>{dialog === "extract" ? cc("extractionHelp") : dialog === "create" ? cc("manualHelp") : cc("splitHelp")}</DialogDescription>
      {error && <p role="alert" className="text-sm text-destructive">{cc("error")}: {error}</p>}
      {dialog === "extract" && <div className="grid gap-3"><Button variant="outline" disabled={busy} onClick={() => setPicker(true)}>{cc("choose")}</Button>
        {!!paths.length && <ul className="max-h-40 overflow-auto text-sm">{paths.map(path => <li key={path}>{path}</li>)}</ul>}
        <p className="text-xs text-muted-foreground">{cc("ocrHelp")}{ocrLabel && " · " + ocrLabel}</p>
        <Button disabled={busy || !paths.length} onClick={() => void onExtract(paths).then(() => setDialog(null)).catch(() => {})}>{cc("extract", { n: paths.length })}</Button>
        {extracting && <Button variant="outline" onClick={onStop}>{cc("stop")}</Button>}
      </div>}
      {dialog === "create" && <ManualEvent embedded active={active} scope={scope} revision={record.revision} busy={busy} onCreate={async input => { const next = await onCreate(input); setDialog(null); const added = next.record.events.find(event => !factIndex.has(event.id)); if (added) setFactId(added.id); }} />}
      {dialog === "organize" && <StructureActions active={active} record={record} selectedIds={picked} busy={busy} onApply={async input => {
        const next = await onStructure(input); const added = next.record.events.find(event => !factIndex.has(event.id)); if (added) setFactId(added.id); setDialog(null);
      }} clear={() => setPicked([])} />}
    </UnderstudyDialogContent></Dialog>}
    {picker && <ChronologyFilePicker client={scope.client} workspaceId={scope.workspaceId} active={active} selectedPaths={paths} onSelect={setPaths} close={() => setPicker(false)} />}
  </UnderstudySurface>;
}
