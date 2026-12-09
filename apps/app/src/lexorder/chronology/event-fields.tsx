import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChronologyNatureSchema, ChronologyEventTypeSchema, ChronologyConfidenceSchema, ChronologyDateBasisSchema, chronologyDetails, chronologyTerms,
  type ChronologyDate, type ChronologyEvent, type ChronologyReviewInput } from "@legalwork/types/lexorder-chronology";
import { cc, chronologyLocale, issueText } from "./copy";

export function Choice({ label, value, options, onChange, disabled = false, active = true }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; disabled?: boolean; active?: boolean }) {
  const id = useId(), [open, setOpen] = useState(false);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  return <div className="min-w-0 space-y-1"><Label htmlFor={id}>{label}</Label><Select items={options} value={value} open={active && open} onOpenChange={next => setOpen(active && next)} onValueChange={next => { if (active && next !== null) onChange(next); }} disabled={disabled}>
    <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger><SelectContent finalFocus={active ? undefined : false}>{options.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
  </Select></div>;
}
export function DateFields({ value, onChange, disabled = false, active = true }: { value: ChronologyDate; onChange: (value: ChronologyDate) => void; disabled?: boolean; active?: boolean }) {
  const id = useId();
  const precision = (next: string) => {
    const text = value.text;
    if (next === "unknown") onChange({ precision: "unknown", text, start: null, end: null });
    else if (next === "range") onChange({ precision: "range", text, start: value.start ?? "", end: value.end ?? value.start ?? "" });
    else if (next === "day" || next === "month" || next === "year") onChange({ precision: next, text, start: value.start ?? "", end: null });
  };
  return <fieldset disabled={disabled} className="grid min-w-0 gap-3 sm:grid-cols-2">
    <Choice active={active} label={cc("precision")} value={value.precision} options={["day", "month", "year", "range", "unknown"].map(key => ({ value: key, label: key === "day" ? cc("day") : key === "month" ? cc("month") : key === "year" ? cc("year") : key === "range" ? cc("range") : cc("unknownDate") }))} onChange={precision} disabled={disabled} />
    <Label className="grid gap-1" htmlFor={id + "-raw"}>{cc("dateRaw")}<Input id={id + "-raw"} value={value.text} maxLength={500} onChange={event => onChange({ ...value, text: event.currentTarget.value })} /></Label>
    {value.precision !== "unknown" && <Label className="grid gap-1" htmlFor={id + "-start"}>{cc("start")}<Input id={id + "-start"} type={value.precision === "day" ? "date" : value.precision === "month" ? "month" : "text"} value={value.start} onChange={event => onChange({ ...value, start: event.currentTarget.value })} /></Label>}
    {value.precision === "range" && <Label className="grid gap-1" htmlFor={id + "-end"}>{cc("end")}<Input id={id + "-end"} value={value.end} onChange={event => onChange({ ...value, end: event.currentTarget.value })} /></Label>}
  </fieldset>;
}
export type EventMetadata = NonNullable<ChronologyReviewInput["metadata"]>;
export const emptyMetadata = (): EventMetadata => ({ nature: "uncertain", eventType: "unspecified", actors: [], disputed: false, key: false, confidence: "unknown", issues: [] });
export const splitLines = (value: string) => [...new Set(value.split(/\r?\n/u).map(item => item.trim()).filter(Boolean))];
export function metadataFor(event: ChronologyEvent): EventMetadata {
  const details = chronologyDetails(event);
  return { nature: details.nature, eventType: details.eventType, actors: details.actors, disputed: details.disputed, key: details.key, confidence: details.confidence, issues: details.issues };
}
export function MetadataFields({ value, onChange, disabled = false, active = true }: { value: EventMetadata; onChange: (value: EventMetadata) => void; disabled?: boolean; active?: boolean }) {
  const terms = chronologyTerms(chronologyLocale()), id = useId();
  return <fieldset disabled={disabled} className="grid min-w-0 gap-3 sm:grid-cols-2">
    <Choice active={active} label={cc("nature")} value={value.nature} options={ChronologyNatureSchema.options.map(key => ({ value: key, label: terms.nature[key] }))} onChange={key => onChange({ ...value, nature: ChronologyNatureSchema.parse(key) })} disabled={disabled} />
    <Choice active={active} label={cc("eventType")} value={value.eventType} options={ChronologyEventTypeSchema.options.map(key => ({ value: key, label: terms.eventType[key] }))} onChange={key => onChange({ ...value, eventType: ChronologyEventTypeSchema.parse(key) })} disabled={disabled} />
    <Label className="grid gap-1" htmlFor={id + "-actors"}>{cc("actor")}<Textarea id={id + "-actors"} rows={2} placeholder={cc("actorsHelp")} value={value.actors.join("\n")} onChange={event => onChange({ ...value, actors: splitLines(event.currentTarget.value) })} /></Label>
    <Label className="grid gap-1" htmlFor={id + "-issues"}>{cc("issues")}<Textarea id={id + "-issues"} rows={2} value={value.issues.map(issueText).join("\n")} onChange={event => onChange({ ...value, issues: splitLines(event.currentTarget.value) })} /></Label>
    <Choice active={active} label={cc("confidence")} value={value.confidence} options={ChronologyConfidenceSchema.options.map(key => ({ value: key, label: terms.confidence[key] }))} onChange={key => onChange({ ...value, confidence: ChronologyConfidenceSchema.parse(key) })} disabled={disabled} />
    <div className="flex flex-wrap items-center gap-4"><Label><Checkbox checked={value.disputed} onCheckedChange={checked => onChange({ ...value, disputed: checked === true })} />{cc("disputed")}</Label><Label><Checkbox checked={value.key} onCheckedChange={checked => onChange({ ...value, key: checked === true })} />{cc("key")}</Label></div>
  </fieldset>;
}
export type EventDraft = { original: ChronologyEvent; revision: number; event: string; note: string; date: ChronologyDate; metadata: EventMetadata; assertions: NonNullable<ChronologyReviewInput["assertions"]> };
export function eventDraft(event: ChronologyEvent, revision: number): EventDraft {
  return { original: event, revision, event: event.event, note: event.note, date: event.date, metadata: metadataFor(event),
    assertions: chronologyDetails(event).assertions.map(({ id, date, nature, basis, note }) => ({ id, date, nature, basis, note })) };
}
export function dirtyDraft(draft: EventDraft) {
  const original = eventDraft(draft.original, draft.revision);
  return JSON.stringify([draft.event, draft.note, draft.date, draft.metadata, draft.assertions]) !== JSON.stringify([original.event, original.note, original.date, original.metadata, original.assertions]);
}
export { ChronologyNatureSchema, ChronologyDateBasisSchema };
