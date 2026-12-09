// The original casework/chronology-fact.tsx drawer, bound to the current
// chronology record/CAS API instead of the archived evidence-items service.
import { useEffect, useRef, useState } from "react";
import { ChevronRightIcon, StarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet } from "@/components/ui/sheet";
import { UnderstudySheetContent, UnderstudyStatus } from "@/lexorder/tauri-workbench/understudy";
import { useWorkbenchLanguage } from "@/lexorder/tauri-workbench/workbench-language";
import {
  chronologyDateConflict, chronologyDateLabel, chronologyDetails, chronologySourceLabel, chronologyTerms,
  ChronologyDateBasisSchema, ChronologyNatureSchema,
  type ChronologyDecision, type ChronologyEvent, type ChronologyHistory, type ChronologyReviewInput, type ChronologySource, type ChronologyView,
} from "@legalwork/types/lexorder-chronology";
import { FactDrawerGroup, FactDrawerHeader } from "./fact-drawer";
import { sourceVersionsMatch } from "./fact-chronology-data";
import { DateFields, MetadataFields, Choice, dirtyDraft, eventDraft, type EventDraft } from "../event-fields";
import { cc, chronologyLocale, issueText } from "../copy";
import { chronologySourceDisplay } from "../source-entry";

export function FactDetail({ event, revision, draft, changeDraft, sourceHashes, history, busy, active, position, total,
  onClose, onPrevious, onNext, onOpen, onReview, onOrganize, finalFocus, allEvents, onSelectRelated,
}: {
  event: ChronologyEvent; revision: number; draft: EventDraft; position: number; total: number;
  changeDraft(update: (value: EventDraft) => EventDraft): void;
  sourceHashes: ReadonlyMap<string, string | null>; history: ChronologyHistory[]; busy: boolean; active: boolean;
  allEvents: ChronologyEvent[]; onSelectRelated(id: string): void;
  onClose(): void; onPrevious?: () => void; onNext?: () => void; finalFocus(): HTMLElement | false;
  onOpen(source: ChronologySource, focusTargetId: string): void;
  onOrganize(): void;
  onReview(eventId: string, input: ChronologyReviewInput): Promise<ChronologyView>;
}) {
  const { t } = useWorkbenchLanguage(), terms = chronologyTerms(chronologyLocale());
  const [editing, setEditing] = useState(false);
  // Keep the open review visible after saving; reopening a decided event starts closed.
  const [groups, setGroups] = useState<Record<string, boolean>>(() => ({ review: event.decision === "pending" }));
  const [openSources, setOpenSources] = useState<Record<string, boolean>>({});
  const editor = useRef<HTMLDivElement>(null);
  const details = chronologyDetails(event), dirty = dirtyDraft(draft);
  const eventHistory = history.filter(entry => [...entry.before, ...entry.after].some(old => old.id === event.id));
  const historyDate = new Intl.DateTimeFormat(chronologyLocale() === "zh" ? "zh-CN" : chronologyLocale(), { dateStyle: "medium", timeStyle: "short" });
  const isOpen = (id: string, initial: boolean) => groups[id] ?? initial;
  const toggle = (id: string, open: boolean) => setGroups(current => ({ ...current, [id]: open }));
  useEffect(() => { if (active && editing) editor.current?.querySelector("textarea")?.focus(); }, [active, editing]);
  useEffect(() => {
    changeDraft(current => JSON.stringify(event) === JSON.stringify(current.original)
      ? current.revision === revision ? current : { ...current, revision }
      : dirtyDraft(current) ? current : eventDraft(event, revision));
  }, [event, revision, changeDraft]);
  const save = async (decision: ChronologyDecision, latestRevision?: number, metadata = draft.metadata) => {
    if (busy || !draft.event.trim()) return;
    try {
      const next = await onReview(event.id, { revision: latestRevision ?? draft.revision,
        decision, event: draft.event, note: draft.note, generatedByAi: false,
        date: draft.date, metadata, assertions: draft.assertions });
      const saved = next.record.events.find(item => item.id === event.id);
      if (saved) { changeDraft(() => eventDraft(saved, next.record.revision)); setEditing(false); }
    } catch { /* The owning page retains the error and this exact draft. */ }
  };
  return <Sheet open={active} modal={false} disablePointerDismissal onOpenChange={open => { if (active && !open && !busy) onClose(); }}>
    <UnderstudySheetContent className="lw-tauri-chronology gallery-palette fact-demo-theme fact-drawer" showCloseButton={false} showOverlay={false}
      keepMounted finalFocus={active ? finalFocus : false}>
      <FactDrawerHeader title={event.event.length > 180 ? event.event.slice(0, 177) + "…" : event.event}
        eyebrow={<><i data-fact-type={details.eventType} aria-hidden className="size-2 shrink-0 rounded-full bg-current text-muted-foreground" />
          {terms.eventType[details.eventType]}{position >= 0 && <span className="tabular-nums"> · {position + 1} / {total}</span>}</>}
        description={t("Review the event against its fixed sources.", "对照固定出处复核本条记录。", "Eintrag anhand seiner festen Quellen prüfen.")}
        previous={onPrevious} next={onNext} locked={busy}>
        <UnderstudyStatus>{terms.decision[event.decision]}</UnderstudyStatus>
        <UnderstudyStatus>{terms.nature[details.nature]}</UnderstudyStatus>
        {details.key && <UnderstudyStatus tone="warning">★ {cc("key")}</UnderstudyStatus>}
        {details.disputed && <UnderstudyStatus tone="warning">{cc("disputed")}</UnderstudyStatus>}
      </FactDrawerHeader>
      <div className="fact-drawer-body" data-slot="fact-drawer-body" aria-busy={busy} tabIndex={0}>
        <FactDrawerGroup id="fact" title={t("The fact", "事实内容", "Sachverhalt")} meta={chronologyDateLabel(event.date, chronologyLocale())} open={isOpen("fact", true)} onToggle={toggle}>
          <section className="fact-drawer-section">
            <p className="fact-drawer-date">{chronologyDateLabel(event.date, chronologyLocale())}</p>
            {event.date.text !== chronologyDateLabel(event.date, chronologyLocale()) && <p className="fact-drawer-derived">{event.date.text}</p>}
            <p className="whitespace-pre-wrap wrap-anywhere">{event.event}</p>
          </section>
            <dl className="fact-drawer-details"><dt>{cc("eventType")}</dt><dd>{terms.eventType[details.eventType]}</dd>
              {!!details.actors.length && <><dt>{cc("actor")}</dt><dd>{details.actors.join("; ")}</dd></>}
              {details.confidence !== "unknown" && <><dt>{cc("confidence")}</dt><dd>{terms.confidence[details.confidence]}</dd></>}
            </dl>
        </FactDrawerGroup>
        {(details.issues.length > 0 || chronologyDateConflict(event)) && <FactDrawerGroup id="quality" title={t("Suggestions", "待复核提示", "Prüfhinweise")}
          meta={details.issues.length || undefined} open={isOpen("quality", true)} onToggle={toggle}>
          {!!details.issues.length && <ul className="grid list-disc gap-1 ps-4 text-sm">{details.issues.map((issue, index) => <li key={index}>{issueText(issue)}</li>)}</ul>}
          {chronologyDateConflict(event) && <section className="fact-drawer-date-conflict"><h3>{cc("dateConflict")}</h3>
            <ul>{details.assertions.map(assertion => <li key={assertion.id}><span>{chronologyDateLabel(assertion.date, chronologyLocale())}</span>
              <span className="fact-drawer-citation">{chronologySourceDisplay(assertion.source)}</span></li>)}</ul>
          </section>}
        </FactDrawerGroup>}
        <FactDrawerGroup id="sources" title={t("Material records", "材料记录", "Materialeinträge")} meta={details.assertions.length} open={isOpen("sources", true)} onToggle={toggle}>
          {details.assertions.map((original, position) => {
            const assertion = draft.assertions.find(item => item.id === original.id);
            if (!assertion) return null;
            const update = (patch: Partial<typeof assertion>) => changeDraft(current => ({ ...current,
              assertions: current.assertions.map(item => item.id === assertion.id ? { ...item, ...patch } : item) }));
            const focusId = "chronology-source-" + event.id + "-" + assertion.id;
            const expanded = openSources[assertion.id] ?? position === 0;
            return <details key={assertion.id} open={expanded} className="fact-drawer-source"
              onToggle={change => { const open = change.currentTarget.open; if (open !== expanded) setOpenSources(current => ({ ...current, [assertion.id]: open })); }}>
              <summary className="fact-drawer-source-heading"><ChevronRightIcon aria-hidden />
                <span title={chronologySourceDisplay(original.source)}>{chronologySourceDisplay(original.source)}</span>
              </summary>
              <div className="fact-drawer-source-body">
              <blockquote className="fact-drawer-quote whitespace-pre-wrap">{original.source.quote}</blockquote>
              <p className="text-xs">{chronologyDateLabel(assertion.date, chronologyLocale())} · {terms.nature[assertion.nature]} · {terms.basis[assertion.basis]}</p>
              <Button id={focusId} size="xs" variant="ghost" className="justify-self-start" onClick={() => onOpen(original.source, focusId)}>{cc("openOriginal")}</Button>
              {!sourceVersionsMatch(original.source, sourceHashes) && <p role="status" className="text-xs text-muted-foreground">{cc("changed")}</p>}
              {!original.source.complete && <p className="text-xs text-muted-foreground">{cc("incomplete")}</p>}
              <details className="text-xs"><summary className="cursor-pointer">{cc("versions")}</summary><p className="break-all">SHA-256: {original.source.sha256}</p>
                {"kind" in original.source && <p className="break-all">{original.source.transcript.path} · SHA-256: {original.source.transcript.sha256}</p>}
              </details>
              {editing && <details className="grid gap-3"><summary className="cursor-pointer text-sm">{t("Edit this source's interpretation", "编辑此来源的解读", "Einordnung dieser Quelle bearbeiten")}</summary>
                <DateFields active={active} value={assertion.date} onChange={date => update({ date })} disabled={busy} />
                <Choice active={active} label={cc("nature")} value={assertion.nature} options={ChronologyNatureSchema.options.map(value => ({ value, label: terms.nature[value] }))} onChange={value => update({ nature: ChronologyNatureSchema.parse(value) })} disabled={busy} />
                <Choice active={active} label={cc("basis")} value={assertion.basis} options={ChronologyDateBasisSchema.options.map(value => ({ value, label: terms.basis[value] }))} onChange={value => update({ basis: ChronologyDateBasisSchema.parse(value) })} disabled={busy} />
                <Label className="grid gap-1">{cc("note")}<Textarea value={assertion.note} maxLength={1000} disabled={busy} onChange={change => update({ note: change.target.value })} /></Label>
              </details>}
              </div>
            </details>;
          })}
        </FactDrawerGroup>
        <FactDrawerGroup id="review" title={t("Review", "核对", "Prüfung")} meta={terms.decision[event.decision]} open={isOpen("review", event.decision === "pending")} onToggle={toggle}>
          <div className="fact-drawer-review">
            <Button size="sm" disabled={busy || !draft.event.trim()} onClick={() => void save("included")}>{cc("adopt")}</Button>
            <Button size="sm" variant="outline" disabled={busy || !draft.event.trim()} onClick={() => void save("excluded")}>{cc("exclude")}</Button>
            <Button size="sm" variant="ghost" disabled={busy || !draft.event.trim()} onClick={() => void save("pending")}>{cc("pending")}</Button>
            <Button size="sm" data-review-key variant="secondary" disabled={busy} aria-pressed={draft.metadata.key}
              onClick={() => void save(event.decision, undefined, { ...draft.metadata, key: !draft.metadata.key })}><StarIcon fill={draft.metadata.key ? "currentColor" : "none"} />{cc("key")}</Button>
            <Button size="sm" data-review-planned variant="secondary" disabled={busy} aria-pressed={draft.metadata.nature === "planned"}
              onClick={() => void save(event.decision, undefined, { ...draft.metadata, nature: draft.metadata.nature === "planned" ? "uncertain" : "planned" })}>{t("Only planned", "仅为计划", "Nur geplant")}</Button>
          </div>
          {editing && <div ref={editor} className="grid gap-3" data-slot="fact-drawer-editor" aria-label={t("Edit event", "编辑事件", "Ereignis bearbeiten")}>
            <Label className="grid gap-1">{cc("event")}<Textarea value={draft.event} maxLength={6000} disabled={busy}
              onChange={change => changeDraft(current => ({ ...current, event: change.target.value }))} /></Label>
            <DateFields active={active} value={draft.date} onChange={date => changeDraft(current => ({ ...current, date }))} disabled={busy} />
            <MetadataFields active={active} value={draft.metadata} onChange={metadata => changeDraft(current => ({ ...current, metadata }))} disabled={busy} />
          </div>}
          <Textarea className="fact-drawer-note" aria-label={cc("note")} placeholder={cc("note")} value={draft.note} maxLength={4000} disabled={busy}
            onChange={change => changeDraft(current => ({ ...current, note: change.target.value }))} />
          {dirty && <p role="status" className="text-xs text-muted-foreground">{cc("dirty")}</p>}
          {dirty && draft.revision !== revision && <div role="status" className="grid gap-2 text-sm"><p>{cc("conflict")}</p>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void save(event.decision, revision)}>{cc("saveLatest")}</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => changeDraft(() => eventDraft(event, revision))}>{cc("discard")}</Button>
          </div>}
        </FactDrawerGroup>
        <FactDrawerGroup id="history" title={cc("history")} meta={t(`${eventHistory.length} changes`, `${eventHistory.length} 条记录`, `${eventHistory.length} Änderungen`)} open={isOpen("history", false)} onToggle={toggle}>
          {!eventHistory.length && <p>{cc("noHistory")}</p>}
          {eventHistory.slice().reverse().map(entry => <details key={entry.revision} className="rounded-md border p-3 text-sm">
            <summary className="cursor-pointer">{cc(entry.action === "extract" ? "extractionHistory" : entry.action === "create" ? "createdHistory" : entry.action === "review" ? "reviewedHistory" : entry.action === "merge" ? "mergedHistory" : entry.action === "split" ? "splitHistory" : "linkedHistory")} · {historyDate.format(new Date(entry.at))}</summary>
            {!!entry.reason && <p>{entry.reason}</p>}
            {[{ key: "before", label: cc("before"), values: entry.before }, { key: "after", label: cc("after"), values: entry.after }].map(stage => <div key={stage.key}><h4 className="mt-2 font-medium">{stage.label}</h4>
              {stage.values.filter(old => old.id === event.id).map(old => <div key={old.id} className="grid gap-1 border-s-2 ps-2"><p>{old.event}</p><p>{chronologyDateLabel(old.date, chronologyLocale())} · {terms.nature[chronologyDetails(old).nature]} · {terms.decision[old.decision]}</p><p>{old.note}</p>
                {chronologyDetails(old).assertions.map(item => {
                  const focusId = "chronology-history-source-" + event.id + "-" + entry.revision + "-" + stage.key + "-" + item.id;
                  const name = item.source.path.slice(Math.max(item.source.path.lastIndexOf("/"), item.source.path.lastIndexOf("\\")) + 1);
                  return <p key={item.id} className="text-xs"><span>{chronologyDateLabel(item.date, chronologyLocale())} · </span>
                    <button id={focusId} type="button" className="text-start underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
                      onClick={() => onOpen(item.source, focusId)}>{chronologySourceLabel({ ...item.source, path: name }, chronologyLocale())}</button>
                  </p>;
                })}
              </div>)}
            </div>)}
          </details>)}
        </FactDrawerGroup>
        {(details.originIds.length > 0 || details.replacementIds.length > 0 || details.relations.length > 0) && <section className="fact-drawer-section" aria-label={cc("relationships")}>
          <h3 className="fact-drawer-label">{cc("relationships")}</h3>
          {[{ label: cc("origins"), ids: details.originIds }, { label: cc("replacements"), ids: details.replacementIds }].filter(group => group.ids.length).map(group => <div key={group.label}><p className="text-xs text-muted-foreground">{group.label}</p>
            {group.ids.map(id => <Button key={id} size="sm" variant="link" className="h-auto whitespace-normal px-0 text-start" onClick={() => onSelectRelated(id)}>{allEvents.find(item => item.id === id)?.event ?? id}</Button>)}
          </div>)}
          {details.relations.map(link => <div key={link.eventId} className="grid gap-1 border-t pt-2"><p className="text-xs text-muted-foreground">{cc(link.kind)} · {link.note}</p>
            <Button size="sm" variant="link" className="h-auto whitespace-normal px-0 text-start" onClick={() => onSelectRelated(link.eventId)}>{allEvents.find(item => item.id === link.eventId)?.event ?? link.eventId}</Button>
          </div>)}
        </section>}
      </div>
      <div className="fact-drawer-footer" data-slot="fact-drawer-footer">
        {editing ? <><Button size="sm" disabled={busy || !draft.event.trim()} onClick={() => void save(event.decision)}>{t("Save changes", "保存修改", "Änderungen speichern")}</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>{t("Back to event", "返回事件", "Zurück zum Ereignis")}</Button></>
          : <Button size="sm" variant="outline" disabled={busy} onClick={() => { toggle("review", true); setEditing(true); }}>{t("Edit event", "编辑事件", "Ereignis bearbeiten")}</Button>}
        <Button size="sm" variant="ghost" disabled={busy} onClick={onOrganize}>{cc("relationships")}</Button>
      </div>
    </UnderstudySheetContent>
  </Sheet>;
}
