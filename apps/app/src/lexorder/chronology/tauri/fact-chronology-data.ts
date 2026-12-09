// Presentation contract from the archived Tauri workbench. Persisted records remain
// in lexorder-chronology; this adapter never substitutes Gallery reference data.
import {
  chronologyDateBounds, chronologyDateConflict, chronologyDateLabel, chronologyDetails,
  chronologyTerms, ChronologyEventTypeSchema,
  type ChronologyDate, type ChronologyEvent, type ChronologySource,
} from "@legalwork/types/lexorder-chronology";
import { currentLocale } from "@/i18n";

export type FactDate = {
  start: string; end: string; time: string; precision: string; text: string;
  basis: string; label: string; range: [number, number] | null;
};
export type FactSource = {
  docId: string; quote: string; page: number | null; offset: number | null;
  length: number | null; status: string; fixed?: boolean; date: FactDate;
  assertionId: string; original: ChronologySource;
};
export const reviewStatus = { unreviewed: "待取舍", confirmed: "已采用", disputed: "有争议", excluded: "已排除" };
export type FactReview = { status: keyof typeof reviewStatus; verified: boolean; key: boolean; note: string; at?: number };
export const reviewStatuses: FactReview["status"][] = ["unreviewed", "confirmed", "disputed", "excluded"];
export const englishReviewStatus: Record<FactReview["status"], string> = {
  unreviewed: "Needs review", confirmed: "Included", disputed: "Disputed", excluded: "Excluded",
};
export const germanReviewStatus: Record<FactReview["status"], string> = {
  unreviewed: "Offen", confirmed: "Übernommen", disputed: "Umstritten", excluded: "Ausgeschlossen",
};
export type FactEvent = {
  id: string; title: string; description: string; type: string; actors: string[]; tags: string[];
  confidence: "low" | "medium" | "high" | null; date: FactDate; planned: boolean;
  dateChosen: boolean; dateConflict?: boolean; review: FactReview; sources: FactSource[];
};
export const eventTypes = ChronologyEventTypeSchema.options.map(id => ({ id }));
export function eventTypeName(value: string) {
  const parsed = ChronologyEventTypeSchema.safeParse(value);
  return parsed.success ? chronologyTerms(currentLocale()).eventType[parsed.data] : value;
}
export function eventOrder(left: FactEvent, right: FactEvent) {
  const start = left.date.range?.[0], other = right.date.range?.[0];
  // Undated events keep the order they were read in; their id is a hash.
  if (start === undefined || other === undefined) return start === other ? 0 : start === undefined ? 1 : -1;
  return start - other || left.date.time.localeCompare(right.date.time) || left.id.localeCompare(right.id);
}
export type FactSortColumn = "date" | "title" | "status";
export type FactSort = { column: FactSortColumn; direction: "ascending" | "descending" };
const statusOrder: FactReview["status"][] = ["unreviewed", "disputed", "confirmed", "excluded"];
export function compareFacts(left: FactEvent, right: FactEvent, sort: FactSort) {
  const difference = sort.column === "date" ? eventOrder(left, right)
    : sort.column === "title" ? left.title.localeCompare(right.title)
      : statusOrder.indexOf(left.review.status) - statusOrder.indexOf(right.review.status);
  // Undated events stay at the end in both directions.
  const undated = sort.column === "date" && (!left.date.range || !right.date.range);
  return sort.direction === "ascending" || undated ? difference : -difference;
}
export function toFactDate(value: ChronologyDate): FactDate {
  const bounds = chronologyDateBounds(value);
  // Calendar bounds are drawing coordinates only. The saved partial date and its
  // precision are not expanded into an asserted day or a local-time instant.
  const range: [number, number] | null = bounds
    ? [Date.parse(bounds.start + "T00:00:00Z"), Date.parse(bounds.end + "T00:00:00Z") + 86_400_000] : null;
  return { start: value.start ?? "", end: value.end ?? "", time: "", precision: value.precision,
    text: value.text, basis: "", label: chronologyDateLabel(value, currentLocale()), range };
}
export function sourceVersionsMatch(source: ChronologySource, sourceHashes: ReadonlyMap<string, string | null>) {
  return sourceHashes.get(source.path) === source.sha256
    && (!("kind" in source) || sourceHashes.get(source.transcript.path) === source.transcript.sha256);
}
export function toFactEvent(event: ChronologyEvent, sourceHashes: ReadonlyMap<string, string | null>): FactEvent {
  const details = chronologyDetails(event);
  const firstLine = event.event.split("\n")[0];
  return {
    id: event.id, title: firstLine.length > 180 ? firstLine.slice(0, 177) + "…" : firstLine,
    description: event.event.includes("\n") ? event.event.slice(event.event.indexOf("\n") + 1) : firstLine.length > 180 ? event.event : "",
    type: details.eventType, actors: details.actors, tags: [],
    confidence: details.confidence === "unknown" ? null : details.confidence,
    date: toFactDate(event.date), planned: details.nature === "planned", dateChosen: false,
    dateConflict: chronologyDateConflict(event),
    review: { status: event.decision === "excluded" ? "excluded" : details.disputed ? "disputed" : event.decision === "included" ? "confirmed" : "unreviewed",
      verified: event.decision === "included" && !event.generatedByAi && event.reviewedAt !== null,
      key: details.key, note: event.note, ...(event.reviewedAt ? { at: Date.parse(event.reviewedAt) } : {}) },
    sources: details.assertions.map(assertion => ({
      docId: assertion.source.path, quote: assertion.source.quote, page: assertion.source.page,
      offset: "kind" in assertion.source ? null : assertion.source.start,
      length: "kind" in assertion.source ? null : assertion.source.end - assertion.source.start,
      status: sourceVersionsMatch(assertion.source, sourceHashes) ? "found" : "changed",
      fixed: sourceVersionsMatch(assertion.source, sourceHashes),
      date: toFactDate(assertion.date), assertionId: assertion.id, original: assertion.source,
    })),
  };
}
