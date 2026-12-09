import { createHash } from "node:crypto";
import { chronologyDateBounds, chronologyDetails, type ChronologyEvent } from "./schema.js";
import type { ChronologyEventRow, ChronologyEventType, ChronologyFixedMaterial, ChronologyViewDraft, ChronologyViewRule } from "./manager-schema.js";

export const managerDigest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const materialKey = (material: ChronologyFixedMaterial) => JSON.stringify([material.materialId, material.sha256]);
export function eventMaterials(event: ChronologyEvent): ChronologyFixedMaterial[] {
  return chronologyDetails(event).assertions.flatMap(({ source }) => [source, ...("kind" in source ? [source.transcript] : [])])
    .map(source => ({ materialId: source.path, versionId: source.sha256, sha256: source.sha256 }));
}
const eventTypes: Record<ReturnType<typeof chronologyDetails>["eventType"], ChronologyEventType> = {
  unspecified: "other", communication: "correspondence", meeting: "meeting", agreement: "contract_change", payment: "payment",
  performance: "delivery_performance", notice: "notice_demand", decision: "ruling", filing: "procedural_step", other: "other",
};
export function managerEvent(event: ChronologyEvent): ChronologyEventRow {
  const details = chronologyDetails(event);
  return { eventId: event.id, title: event.event, dateDisplay: event.date.text, type: eventTypes[details.eventType], isKey: details.key,
    reviewState: event.decision === "excluded" ? "rejected" : details.disputed ? "disputed" : event.decision === "included" ? "confirmed" : "needs_review" };
}
function matchesRule(event: ChronologyEvent, rule: ChronologyViewRule): boolean {
  const row = managerEvent(event);
  switch (rule.field) {
    case "type": return rule.op === "in" ? rule.values.includes(row.type) : !rule.values.includes(row.type);
    case "reviewState": return rule.op === "in" ? rule.values.includes(row.reviewState) : !rule.values.includes(row.reviewState);
    case "isKey": return row.isKey === rule.value;
    case "keyword": return [event.event, ...chronologyDetails(event).assertions.map(item => item.source.quote)].join("\n").toLocaleLowerCase().includes(rule.value.toLocaleLowerCase());
    case "material": {
      const versions = new Set(eventMaterials(event).map(materialKey));
      const hit = rule.values.some(material => versions.has(materialKey(material)));
      return rule.op === "in" ? hit : !hit;
    }
    case "date": {
      const from = Date.parse(rule.window.from + "T00:00:00Z"), to = Date.parse(rule.window.to + "T23:59:59.999Z");
      return [event.date, ...chronologyDetails(event).assertions.map(item => item.date)].some(date => {
        const bounds = chronologyDateBounds(date);
        return bounds !== null && Date.parse(bounds.start) <= to && Date.parse(bounds.end) >= from;
      });
    }
  }
}
/** R20: matched rules plus explicit inclusions, then explicit exclusions. Manual topics start empty. */
export function topicEvents(events: ChronologyEvent[], draft: ChronologyViewDraft): ChronologyEvent[] {
  const included = new Set(draft.includeEventIds), excluded = new Set(draft.excludeEventIds);
  // Goose's default scope omits rejected facts. Explicit picks or a rejected
  // review-state rule may still include them for review; this never adopts them.
  const explicitRejected = draft.mode === "rules" && draft.rules.some(rule => rule.field === "reviewState" && rule.op === "in" && rule.values.includes("rejected"));
  return events.filter(event => !excluded.has(event.id) && (event.decision !== "excluded" || included.has(event.id) || explicitRejected)
    && (included.has(event.id) || draft.mode === "rules"
    && (!draft.rules.length || (draft.match === "all" ? draft.rules.every(rule => matchesRule(event, rule)) : draft.rules.some(rule => matchesRule(event, rule))))));
}
