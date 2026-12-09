import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { chronologyDetails, chronologyTerms, ChronologyRelationSchema, ChronologyNatureSchema, ChronologyEventTypeSchema,
  type ChronologyCreateInput, type ChronologyDate, type ChronologyMaterial, type ChronologyRecord, type ChronologyStructureInput } from "@legalwork/types/lexorder-chronology";
import { Choice, DateFields, MetadataFields, emptyMetadata, splitLines } from "./event-fields";
import { cc, chronologyLocale } from "./copy";
import { ChronologyFilePicker } from "./chronology-file-picker";
import { readChronologyMaterial, type ChronologyScope } from "./chronology-client";

export function StructureActions({ record, selectedIds, busy, onApply, clear, active = true }: { record: ChronologyRecord; selectedIds: string[]; busy: boolean; onApply: (input: ChronologyStructureInput) => Promise<void>; clear: () => void; active?: boolean }) {
  const [event, setEvent] = useState(""), [reason, setReason] = useState(""), [relation, setRelation] = useState("related"), [splitting, setSplitting] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const selected = selectedIds.flatMap(id => record.events.find(event => event.id === id) ?? []), original = selected[0];
  type Part = Extract<ChronologyStructureInput, { action: "split" }>["parts"][number];
  const newPart = (): Part => ({ event: "", date: original?.date ?? { precision: "unknown", text: cc("unknownDate"), start: null, end: null }, nature: original ? chronologyDetails(original).nature : "uncertain", eventType: original ? chronologyDetails(original).eventType : "unspecified", actors: [], assertionIds: original ? chronologyDetails(original).assertions.map(item => item.id) : [] });
  const [parts, setParts] = useState<Part[]>([]);
  const terms = chronologyTerms(chronologyLocale()), canAct = selected.every(event => !chronologyDetails(event).replacementIds.length);
  useEffect(() => { setSplitting(false); setParts([]); setRequestId(crypto.randomUUID()); }, [selectedIds.join("|")]);
  const apply = async (input: ChronologyStructureInput) => { try { await onApply(input); setRequestId(crypto.randomUUID()); setSplitting(false); clear(); } catch { /* Parent retains the error and all form fields. */ } };
  return <details className="space-y-3 rounded-xl border p-3" open={selected.length > 0}>
    <summary className="cursor-pointer text-sm font-medium">{cc("relationships")} · {cc("selectedEvents", { n: selected.length })}</summary>
    <ul className="space-y-1 text-sm">{selected.map(event => <li key={event.id}>{event.event} · {terms.nature[chronologyDetails(event).nature]}</li>)}</ul>
    {selected.length > 0 && <Button variant="ghost" size="sm" disabled={busy} onClick={clear}>{cc("clear")}</Button>}
    {selected.length >= 2 && <div className="grid gap-3">
      <Label className="grid gap-1">{cc("mergedText")}<Textarea value={event} maxLength={6000} disabled={busy} onChange={change => setEvent(change.currentTarget.value)} /></Label>
      <Choice active={active} label={cc("relationships")} value={relation} options={ChronologyRelationSchema.options.map(value => ({ value, label: cc(value) }))} onChange={setRelation} disabled={busy} />
    </div>}
    {selected.length > 0 && <Label className="grid gap-1">{cc("reason")}<Textarea value={reason} maxLength={1000} disabled={busy} onChange={event => setReason(event.currentTarget.value)} /></Label>}
    <div className="flex flex-wrap gap-2">
      {selected.length >= 2 && <Button disabled={busy || !canAct || !event.trim() || !reason.trim() || selected.length > 20} onClick={() => void apply({ action: "merge", revision: record.revision, requestId, eventIds: selected.map(item => item.id), event, reason })}>{cc("merge")}</Button>}
      {selected.length === 2 && <Button variant="outline" disabled={busy || !canAct || !reason.trim()} onClick={() => void apply({ action: "link", revision: record.revision, eventIds: [selected[0].id, selected[1].id], relation: ChronologyRelationSchema.parse(relation), reason })}>{cc("link")}</Button>}
      {selected.length === 1 && <Button variant="outline" disabled={busy || !canAct} onClick={() => { setSplitting(true); setParts([newPart(), newPart()]); }}>{cc("split")}</Button>}
    </div>
    {splitting && original && <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{cc("splitHelp")}</p>
      {parts.map((part, index) => {
        const update = (patch: Partial<Part>) => setParts(current => current.map((item, position) => position === index ? { ...item, ...patch } : item));
        return <fieldset key={index} disabled={busy} className="space-y-3 rounded-lg border p-3"><legend className="px-1 text-sm">{index + 1}</legend>
          <Label className="grid gap-1">{cc("event")}<Textarea value={part.event} maxLength={6000} onChange={event => update({ event: event.currentTarget.value })} /></Label>
          <DateFields active={active} value={part.date} onChange={date => update({ date })} disabled={busy} />
          <div className="grid gap-3 sm:grid-cols-2"><Choice active={active} label={cc("nature")} value={part.nature} options={ChronologyNatureSchema.options.map(value => ({ value, label: terms.nature[value] }))} onChange={value => update({ nature: ChronologyNatureSchema.parse(value) })} disabled={busy} />
            <Choice active={active} label={cc("eventType")} value={part.eventType} options={ChronologyEventTypeSchema.options.map(value => ({ value, label: terms.eventType[value] }))} onChange={value => update({ eventType: ChronologyEventTypeSchema.parse(value) })} disabled={busy} /></div>
          <Label className="grid gap-1">{cc("actor")}<Textarea value={part.actors.join("\n")} onChange={event => update({ actors: splitLines(event.currentTarget.value) })} /></Label>
          <div className="space-y-2">{chronologyDetails(original).assertions.map(source => <Label key={source.id} className="flex items-start gap-2 text-xs"><Checkbox checked={part.assertionIds.includes(source.id)} onCheckedChange={checked => update({ assertionIds: checked ? [...part.assertionIds, source.id] : part.assertionIds.filter(id => id !== source.id) })} /><span className="break-all">{source.source.path} · {source.source.quote}</span></Label>)}</div>
          {parts.length > 2 && <Button variant="ghost" size="sm" onClick={() => setParts(current => current.filter((_item, position) => position !== index))}>{cc("cancel")}</Button>}
        </fieldset>;
      })}
      <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy || parts.length >= 10} onClick={() => setParts(current => [...current, newPart()])}>{cc("addPart")}</Button>
        <Button disabled={busy || !reason.trim() || parts.some(part => !part.event.trim() || !part.assertionIds.length)} onClick={() => void apply({ action: "split", revision: record.revision, requestId, eventId: original.id, parts, reason })}>{cc("saveSplit")}</Button></div>
    </div>}
  </details>;
}

export function ManualEvent({ scope, revision, busy, onCreate, embedded = false, active = true }: { scope: ChronologyScope; revision: number; busy: boolean; onCreate: (input: ChronologyCreateInput) => Promise<void>; embedded?: boolean; active?: boolean }) {
  const [picker, setPicker] = useState(false), [paths, setPaths] = useState<string[]>([]), [material, setMaterial] = useState<ChronologyMaterial | null>(null);
  const [section, setSection] = useState("1"), [event, setEvent] = useState(""), [quote, setQuote] = useState(""), [start, setStart] = useState<number>();
  const [date, setDate] = useState<ChronologyDate>({ precision: "unknown", text: cc("unknownDate"), start: null, end: null });
  const [metadata, setMetadata] = useState(emptyMetadata);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID()), [reading, setReading] = useState(false), [error, setError] = useState<string | null>(null);
  const sourceText = useRef<HTMLTextAreaElement | null>(null), controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const current = material?.sections.find(item => String(item.section) === section);
  const read = async () => {
    if (!paths[0]) return;
    const abort = new AbortController(); controller.current = abort; setReading(true); setError(null);
    try { const result = await readChronologyMaterial(scope, paths[0], abort.signal); setMaterial(result); setSection(String(result.sections[0]?.section ?? 1)); setQuote(""); setStart(undefined); }
    catch (error) { if (!abort.signal.aborted) setError(error instanceof Error ? error.message : cc("error")); }
    finally { setReading(false); controller.current = null; }
  };
  const submit = async () => {
    if (!material || !current) return;
    try { await onCreate({ revision, requestId, event, date, metadata, path: material.path, expectedSha256: material.sha256, quote, section: current.section, start }); setRequestId(crypto.randomUUID()); setEvent(""); setQuote(""); }
    catch { /* The parent keeps the operation error without discarding this draft. */ }
  };
  return <details className={embedded ? "space-y-3" : "space-y-3 rounded-xl border p-3"} open={embedded || undefined}><summary className={embedded ? "hidden" : "cursor-pointer text-sm font-medium"}>{cc("manual")}</summary>{!embedded && <p className="text-sm text-muted-foreground">{cc("manualHelp")}</p>}
    <div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" disabled={busy || reading} onClick={() => setPicker(true)}>{cc("choose")}</Button>{paths[0] && <span className="break-all text-xs">{paths[0]}</span>}<Button variant="outline" size="sm" disabled={busy || reading || !paths.length} onClick={() => void read()}>{reading ? cc("loading") : cc("readMaterial")}</Button></div>
    {error && <p role="alert" className="text-sm text-destructive">{cc("error")}: {error}</p>}
    {material && <div className="space-y-3"><Choice active={active} label={cc("sourceSection")} value={section} options={material.sections.map(item => ({ value: String(item.section), label: `${item.section}${item.page === null ? "" : " · " + item.page}` }))} onChange={value => { setSection(value); setQuote(""); setStart(undefined); }} />
      {!material.complete && <p className="text-sm text-muted-foreground">{cc("incomplete")}</p>}
      <Textarea ref={sourceText} aria-label={cc("sourceSection")} readOnly rows={8} value={current?.text ?? ""} />
      <Button size="sm" variant="outline" disabled={!current || busy} onClick={() => { const element = sourceText.current; if (element && element.selectionEnd > element.selectionStart) { setQuote(element.value.slice(element.selectionStart, element.selectionEnd)); setStart(element.selectionStart); } }}>{cc("useSelection")}</Button>
      <Label className="grid gap-1">{cc("quote")}<Textarea value={quote} maxLength={6000} onChange={event => { setQuote(event.currentTarget.value); setStart(undefined); }} /></Label>
      <Label className="grid gap-1">{cc("event")}<Textarea value={event} maxLength={6000} onChange={event => setEvent(event.currentTarget.value)} /></Label>
      <DateFields active={active} value={date} onChange={setDate} disabled={busy} /><MetadataFields active={active} value={metadata} onChange={setMetadata} disabled={busy} />
      <Button disabled={busy || reading || !event.trim() || !quote.trim()} onClick={() => void submit()}>{cc("create")}</Button>
    </div>}
    {picker && <ChronologyFilePicker client={scope.client} workspaceId={scope.workspaceId} active={active} selectedPaths={paths} maxSelection={1} onSelect={value => { setPaths(value); setMaterial(null); }} close={() => setPicker(false)} />}
  </details>;
}
