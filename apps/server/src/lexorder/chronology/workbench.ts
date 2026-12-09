import { createHash } from "node:crypto";
import { stat } from "node:fs/promises";
import { extractCorpusText } from "../../corpus/extract.js";
import type { DocumentPreparation } from "../../document-preparation/service.js";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { chronologyDetails, chronologyDateConflict, ChronologyMaterialSchema, ChronologyCreateInputSchema, ChronologyStructureInputSchema,
  type ChronologyAssertion, type ChronologyCreateInput, type ChronologyStructureInput, type ChronologyEvent, type ChronologyRecord } from "./schema.js";
import { localChronologyActor, mutateChronology, readChronologyRecord, requireChronologyRevision } from "./store.js";

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export async function readChronologyMaterial(workspace: WorkspaceRoots, path: string, preparation: DocumentPreparation, signal: AbortSignal) {
  const location = resolveWorkspaceFile(workspace, path), info = await stat(location.path);
  if (!info.isFile() || info.size > 64 * 1024 * 1024) throw new ApiError(413, "lexorder_chronology_source_size", "请选择不超过 64 MiB 的本案材料。");
  const document = await extractCorpusText(workspace, location.reference, preparation, signal);
  if (document.pages.reduce((sum, page) => sum + page.text.length, 0) > 2_000_000) throw new ApiError(413, "lexorder_chronology_source_text", "材料文字超过单次读取范围，请拆分后核对。");
  return ChronologyMaterialSchema.parse({ path: location.reference, sha256: document.hash, complete: document.complete,
    sections: document.pages.map((page, index) => ({ section: index + 1, page: page.page, text: page.text, complete: page.status === "complete", extraction: page.source ?? document.extraction })) });
}
function activeEvent(record: ChronologyRecord, id: string) {
  const event = record.events.find(item => item.id === id);
  if (!event) throw new ApiError(404, "lexorder_chronology_event", "找不到本案这条事件。");
  if (chronologyDetails(event).replacementIds.length) throw new ApiError(409, "lexorder_chronology_replaced", "这条是已保留的原记录，请选择当前合并或拆分结果继续操作。");
  return event;
}

export async function createChronologyEvent(workspace: WorkspaceRoots, input: ChronologyCreateInput, preparation: DocumentPreparation,
  signal: AbortSignal, actor = localChronologyActor) {
  const value = ChronologyCreateInputSchema.parse(input);
  const { revision, ...request } = value;
  const id = digest(["manual-chronology", value.requestId]), hash = digest(request);
  const current = await readChronologyRecord(workspace);
  const previous = current.events.find(event => event.id === id);
  if (previous) return mutateChronology(workspace, revision, "create", "", () => ({ before: [], after: [] }), actor, { id, hash });
  if (!previous) requireChronologyRevision(current, revision);
  const location = resolveWorkspaceFile(workspace, value.path);
  const info = await stat(location.path);
  if (!info.isFile() || info.size > 64 * 1024 * 1024) throw new ApiError(413, "lexorder_chronology_source_size", "请选择不超过 64 MiB 的本案材料。");
  const document = await extractCorpusText(workspace, location.reference, preparation, signal);
  if (document.hash !== value.expectedSha256) throw new ApiError(409, "lexorder_chronology_source_changed", "材料与填写时的版本不同，请重新核对原文；本次未新增事件。");
  const matches: { section: number; page: typeof document.pages[number]; start: number }[] = [];
  for (const [index, page] of document.pages.entries()) {
    if (value.section !== undefined && value.section !== index + 1) continue;
    let start = page.text.indexOf(value.quote);
    while (start >= 0) {
      if (value.start === undefined || start === value.start) matches.push({ section: index + 1, page, start });
      start = page.text.indexOf(value.quote, start + 1);
    }
  }
  if (matches.length !== 1) throw new ApiError(409, "lexorder_chronology_quote", matches.length ? "引句出现多次，请指定提取段编号和起始位置，不能默认选择第一处。" : "所填引句不在该版本材料中，请复制逐字原文后重试。");
  const match = matches[0], now = new Date().toISOString();
  const source = { path: location.reference, sha256: document.hash, page: match.page.page, section: match.section, sectionLabel: "", paragraph: match.page.text.slice(0, match.start).split(/\r?\n/u).length,
    start: match.start, end: match.start + value.quote.length, quote: value.quote, extraction: match.page.source ?? document.extraction, complete: document.complete && match.page.status === "complete" };
  const event: ChronologyEvent = { id, event: value.event, date: value.date, source, decision: "pending", note: "", extractedAt: now, reviewedAt: null, generatedByAi: actor.kind === "agent",
    details: { ...value.metadata, assertions: [{ id, source, date: value.date, nature: value.metadata.nature, basis: "reviewer", note: "" }], relations: [], originIds: [], replacementIds: [], creationHash: hash } };
  return mutateChronology(workspace, revision, "create", "", () => ({ before: [], after: [event] }), actor, { id, hash });
}

export async function structureChronology(workspace: WorkspaceRoots, input: ChronologyStructureInput, actor = localChronologyActor) {
  const value = ChronologyStructureInputSchema.parse(input);
  const { revision, ...request } = value;
  const hash = digest(request);
  const token = value.action === "link" ? undefined : { id: digest(["chronology-structure", value.requestId, 0]), hash };
  return mutateChronology(workspace, revision, value.action, value.reason, record => {
    if (value.action === "link") {
      if (value.eventIds[0] === value.eventIds[1]) throw new ApiError(400, "lexorder_chronology_relation", "请选择两条不同事件。");
      const before = value.eventIds.map(id => activeEvent(record, id));
      const after = before.map((event, index) => {
        const details = chronologyDetails(event), other = before[1 - index];
        return { ...event, details: { ...details, relations: [...details.relations.filter(item => item.eventId !== other.id), { eventId: other.id, kind: value.relation, note: value.reason }] } };
      });
      return JSON.stringify(before) === JSON.stringify(after) ? { before: [], after: [] } : { before, after };
    }
    if (!token) throw new Error("Missing structure identity");
    if (value.action === "merge") {
      if (new Set(value.eventIds).size !== value.eventIds.length) throw new ApiError(400, "lexorder_chronology_merge", "合并记录不能重复。");
      const before = value.eventIds.map(id => activeEvent(record, id));
      const first = before[0], details = before.map(chronologyDetails);
      const assertions = [...new Map(details.flatMap(item => item.assertions).map(item => [item.id, item])).values()];
      if (assertions.length > 100) throw new ApiError(413, "lexorder_chronology_sources", "合并后超过 100 条来源，请分组关联或拆分核对。");
      const actors = [...new Set(details.flatMap(item => item.actors))], issues = [...new Set(details.flatMap(item => item.issues))];
      if (actors.length > 50 || issues.length > 20) throw new ApiError(413, "lexorder_chronology_merge_size", "合并后人物或待核项超过范围，请保留独立事件并使用关联。");
      const sameDates = before.every(event => JSON.stringify(event.date) === JSON.stringify(first.date));
      const merged: ChronologyEvent = { ...first, id: token.id, event: value.event, decision: "pending", reviewedAt: null, note: value.reason, extractedAt: new Date().toISOString(),
        date: sameDates ? first.date : { precision: "unknown", start: null, end: null, text: "?" }, generatedByAi: before.some(event => event.generatedByAi) || actor.kind === "agent",
        details: { nature: details.every(item => item.nature === details[0].nature) ? details[0].nature : "uncertain", eventType: details.every(item => item.eventType === details[0].eventType) ? details[0].eventType : "unspecified",
          actors, disputed: details.some(item => item.disputed), key: details.some(item => item.key), confidence: "unknown", issues,
          assertions, relations: [], originIds: value.eventIds, replacementIds: [], creationHash: hash } };
      if (chronologyDateConflict(merged)) merged.details = { ...chronologyDetails(merged), disputed: true };
      return { before, after: [...before.map(event => ({ ...event, details: { ...chronologyDetails(event), replacementIds: [merged.id] } })), merged] };
    }
    const original = activeEvent(record, value.eventId), details = chronologyDetails(original);
    const parts = value.parts.map((part, index): ChronologyEvent => {
      const ids = new Set(part.assertionIds);
      if (ids.size !== part.assertionIds.length || [...ids].some(id => !details.assertions.some(item => item.id === id))) throw new ApiError(409, "lexorder_chronology_split", "拆分来源不属于原记录，请刷新后重新选择。");
      const assertions: ChronologyAssertion[] = details.assertions.filter(item => ids.has(item.id));
      return { ...original, id: digest(["chronology-structure", value.requestId, index]), event: part.event, date: part.date, source: assertions[0].source,
        decision: "pending", reviewedAt: null, generatedByAi: original.generatedByAi || actor.kind === "agent", extractedAt: new Date().toISOString(),
        details: { ...details, nature: part.nature, eventType: part.eventType, actors: part.actors, assertions, originIds: [original.id], replacementIds: [], relations: [], creationHash: hash } };
    });
    return { before: [original], after: [{ ...original, details: { ...details, replacementIds: parts.map(item => item.id) } }, ...parts] };
  }, actor, token);
}
