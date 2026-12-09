import { chronologyDetails, chronologyTerms, chronologyDateLabel, chronologySourceLabel, type ChronologyEvent, type ChronologyHistory, type ChronologyExportReceipt } from "./schema.js";

export function relevantHistory(events: ChronologyEvent[], all: ChronologyEvent[], history: ChronologyHistory[]) {
  const ids = new Set(events.map(event => event.id));
  let changed = true;
  while (changed) {
    changed = false;
    for (const event of all) if (ids.has(event.id)) for (const id of chronologyDetails(event).originIds) if (!ids.has(id)) { ids.add(id); changed = true; }
  }
  return history.filter(entry => [...entry.before, ...entry.after].some(event => ids.has(event.id)))
    .map(entry => ({ ...entry, before: entry.before.filter(event => ids.has(event.id)), after: entry.after.filter(event => ids.has(event.id)) }));
}
function csvCell(value: unknown): string {
  let text = typeof value === "string" ? value : value === null || value === undefined ? "" : JSON.stringify(value);
  if (/^[\t\r\n]/u.test(text) || /^\s*[=+\-@]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

/** Production Tauri actions.ts CSV: one event per row, original readable columns,
 * followed by the current record's complete machine-readable source/history fields. */
export function chronologyCsv(events: ChronologyEvent[], revision: number, history: ChronologyHistory[], locale: "zh" | "en" | "de", allEvents: ChronologyEvent[], topicScope?: ChronologyExportReceipt["topicScope"]): Uint8Array {
  const headings = locale === "zh" ? ["日期", "事项", "性质", "内容", "固定出处", "核对状态", "关键事实", "复核备注", "事件分类", "记录时刻", "人物", "标签", "日期原文"]
    : locale === "de" ? ["Datum", "Ereignis", "Einordnung", "Inhalt", "Feste Quellen", "Prüfstatus", "Schlüsselereignis", "Prüfnotiz", "Ereignistyp", "Erfasste Uhrzeit", "Beteiligte", "Schlagwörter", "Datumswortlaut"]
      : ["Date", "Event", "Nature", "Content", "Fixed sources", "Review status", "Key event", "Review note", "Event type", "Recorded time", "Actors", "Tags", "Date as written"];
  const extra = ["event_id", "revision", "date_start", "date_end", "date_precision", "nature", "decision", "disputed", "confidence", "issues", "generated_by_ai", "contains_ai_history", "extracted_at", "reviewed_at", "source_id", "source_sha256", "source_dates", "quote", "assertions", "origin_ids", "replacement_ids", "relations", "decision_history"];
  const rows: unknown[][] = [[...headings, ...extra, ...(topicScope ? ["topic_name", "topic_revision", "manager_revision"] : [])]], terms = chronologyTerms(locale);
  for (const event of events) {
    const details = chronologyDetails(event);
    const eventHistory = relevantHistory([event], allEvents, history);
    const sourceLabel = (index: number) => {
      const assertion = details.assertions[index];
      return chronologySourceLabel(assertion.source, locale) + ` (${chronologyDateLabel(assertion.date, locale)})`;
    };
    rows.push([chronologyDateLabel(event.date, locale), event.event, terms.nature[details.nature], event.event,
      details.assertions.map((_, index) => sourceLabel(index)).join(" / "), terms.decision[event.decision], details.key, event.note,
      terms.eventType[details.eventType], "", details.actors.join("; "), "", event.date.text,
      event.id, revision, event.date.start, event.date.end, event.date.precision, details.nature, event.decision,
      details.disputed, details.confidence, details.issues, event.generatedByAi, eventHistory.some(entry => [...entry.before, ...entry.after].some(old => old.generatedByAi)), event.extractedAt, event.reviewedAt,
      details.assertions.map(item => item.id), details.assertions.map(item => ({ path: item.source.path, sha256: item.source.sha256 })),
      details.assertions.map(item => `${item.id}: ${chronologyDateLabel(item.date, locale)} (${item.date.precision}); ${item.date.text}`).join("\n"),
      details.assertions.map(item => `${item.id}: ${item.source.quote}`).join("\n"), details.assertions,
      details.originIds, details.replacementIds, details.relations,
      eventHistory,
      ...(topicScope ? [topicScope.name, topicScope.viewRevision, topicScope.managerRevision] : []),
    ]);
  }
  return Buffer.from("\ufeff" + rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n");
}
