import { createHash } from "node:crypto";
import { open } from "node:fs/promises";
import { basename } from "node:path";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { readJson } from "../json-store.js";
import { EvidenceListSchema } from "../schema.js";
import { evidenceListPath } from "../evidence/store.js";
import { listMailImports, listWechatImports, readCorrespondenceImport } from "../mail/materials.js";
import { readChronology, readChronologyRecord, requireChronologyRevision, localChronologyActor } from "./store.js";
import { chronologyDateBounds, chronologyDetails, type ChronologyEvent, type ChronologyHistory, type ChronologyView } from "./schema.js";
import { ChronologyManagerSnapshotSchema, type ChronologyManagerSnapshot, type ChronologyManagerMaterial, type ChronologyManagerReview,
  ChronologyManagerEventsInputSchema, ChronologyManagerTopicPutSchema, ChronologyManagerTopicDeleteSchema, ChronologyManagerScopeSchema, ChronologyManagerAckSchema, ChronologyManagerRegisterMaterialsSchema } from "./manager-schema.js";
import { eventMaterials, managerDigest, managerEvent, materialKey, topicEvents } from "./manager-rules.js";
import { changeManager, readManagerState, requireTopic, validateTopicEvents, type ChronologyManagerState } from "./manager-store.js";

const live = (view: ChronologyView) => view.record.events.filter(event => !chronologyDetails(event).replacementIds.length);
function counts(events: ChronologyEvent[]) {
  const rows = events.map(managerEvent), materials = events.flatMap(eventMaterials);
  return { total: rows.length, dated: events.filter(event => chronologyDateBounds(event.date) !== null).length,
    undated: events.filter(event => chronologyDateBounds(event.date) === null).length, pending: rows.filter(row => row.reviewState === "needs_review").length,
    needsReview: rows.filter(row => row.reviewState === "needs_review" || row.reviewState === "disputed").length,
    confirmed: rows.filter(row => row.reviewState === "confirmed").length, disputed: rows.filter(row => row.reviewState === "disputed").length,
    rejected: rows.filter(row => row.reviewState === "rejected").length, key: rows.filter(row => row.isKey).length,
    materialCount: new Set(materials.map(item => item.materialId)).size, materialVersionCount: new Set(materials.map(materialKey)).size };
}
function spread(events: ChronologyEvent[]) {
  return { times: events.flatMap(event => { const bounds = chronologyDateBounds(event.date); return bounds ? [Date.parse(bounds.start)] : []; }),
    undated: events.filter(event => !chronologyDateBounds(event.date)).length };
}
function registeredFile(workspace: WorkspaceRoots, path: string) {
  const file = resolveWorkspaceFile(workspace, path);
  if (file.reference.split("/").some(part => [".legalwork", ".opencode", ".git"].includes(part.toLowerCase())))
    throw new ApiError(400, "lexorder_chronology_material_private", "不能把应用支持元数据作为案件材料纳入。");
  return file;
}
async function materialRows(workspace: WorkspaceRoots, view: ChronologyView, state: ChronologyManagerState, extraPaths: string[] = [], signal?: AbortSignal) {
  signal?.throwIfAborted();
  const current = new Map(view.sources.map(source => [source.path, source.currentSha256]));
  // A correspondence import is read through its registered transcript, never by
  // scanning the original message JSON, MIME headers or derivation manifests.
  const versions = new Map(view.record.events.flatMap(event => chronologyDetails(event).assertions.map(({ source }) => {
    const file = "kind" in source ? source.transcript : source;
    return { materialId: file.path, versionId: file.sha256, sha256: file.sha256 };
  })).map(item => [materialKey(item), item]));
  for (const document of view.record.documents) if (document.sha256) { const item = { materialId: document.path, versionId: document.sha256, sha256: document.sha256 }; versions.set(materialKey(item), item); }
  for (const scope of state.scopes) versions.set(materialKey(scope.material), scope.material);
  const unavailable = view.sources.filter(source => source.currentSha256 === null).map(source => ({ path: source.path, message: source.message ?? "固定出处当前不可读取。" }));
  const paths = new Set([...versions.values()].map(item => item.materialId));
  for (const path of extraPaths) paths.add(registeredFile(workspace, path).reference);
  try { const saved = await readJson(await evidenceListPath(workspace));
    if (saved !== undefined) for (const item of EvidenceListSchema.parse(saved).items) paths.add(item.path);
  } catch { unavailable.push({ path: "证据清单", message: "本案已登记证据清单暂时无法读取；未将其误报为没有材料。" }); }
  for (const list of [listMailImports, listWechatImports]) {
    let cursor: string | null = null, batches = 0;
    try { do {
      signal?.throwIfAborted();
      const page = await list(workspace, cursor);
      for (const item of page.imports) {
        const saved = await readCorrespondenceImport(workspace, item.importId);
        paths.add(saved.transcriptPath);
        const pinned = saved.generatedFiles.find(file => file.path === saved.transcriptPath);
        if (pinned) { const material = { materialId: pinned.path, versionId: pinned.sha256, sha256: pinned.sha256 }; versions.set(materialKey(material), material); }
      }
      cursor = page.nextCursor;
    } while (cursor && ++batches < 20);
    if (cursor) unavailable.push({ path: "通信导入记录", message: "本次仅列出前 1000 个已登记通信批次，请分批处理。" });
    } catch { signal?.throwIfAborted(); unavailable.push({ path: "通信导入记录", message: "部分已登记通信批次暂时无法读取，已有事实与摘录保留。" }); }
  }
  let bytes = 0;
  for (const path of paths) {
      signal?.throwIfAborted();
      if (!current.has(path)) {
        let handle;
        try {
          handle = await open(registeredFile(workspace, path).path, "r"); const before = await handle.stat();
          if (!before.isFile() || before.size > 64 * 1024 * 1024 || bytes + before.size > 256 * 1024 * 1024) throw new Error("材料超过本次来源核对预算，请分批读取。");
          const hash = createHash("sha256"); let size = 0;
          for await (const chunk of handle.createReadStream({ autoClose: false })) { signal?.throwIfAborted(); size += chunk.length; if (size > before.size) throw new Error("材料正在变化，请保存完成后刷新。"); hash.update(chunk); }
          const after = await handle.stat();
          if (size !== before.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) throw new Error("材料正在变化，请保存完成后刷新。");
          bytes += size; current.set(path, hash.digest("hex"));
        } catch (error) { signal?.throwIfAborted(); current.set(path, null); unavailable.push({ path, message: error instanceof Error ? error.message : "材料暂时无法读取。" }); }
        finally { await handle?.close(); }
      }
      const hash = current.get(path); if (hash) { const item = { materialId: path, versionId: hash, sha256: hash }; versions.set(materialKey(item), item); }
  }
  const scopeByPath = new Map(state.scopes.map(item => [materialKey(item.material), item]));
  const events = live(view);
  const rows: ChronologyManagerMaterial[] = [...versions.values()].map(material => {
    const path = material.materialId, hash = current.get(path) ?? null, scope = scopeByPath.get(materialKey(material));
    const document = view.record.documents.find(item => item.path === path && item.sha256 === material.sha256);
    const used = events.filter(event => eventMaterials(event).some(item => materialKey(item) === materialKey(material)));
    const stale = hash !== material.sha256;
    return { material, name: basename(path), path, currentSha256: hash,
      inclusion: scope?.included === false ? "excluded" : stale ? "superseded" : document || used.length || scope?.included ? "included" : "not_yet",
      reason: scope?.reason ?? null, supersededBy: stale ? hash : null, generation: document ? 1 : 0, eventCount: used.length,
      readState: !document && !used.length ? "unread" : (document ? document.status === "partial" : used.some(event => chronologyDetails(event).assertions.some(item => !item.source.complete))) ? "partial" : document?.status === "unreadable" ? "unread" : used.some(event => event.decision === "pending") ? "processed_unproposed" : "read",
      coverage: [], warnings: document?.status === "unreadable" ? [{ code: "MATERIAL_READ_FAILED", message: document.notes.join(" · ") }] : undefined };
  });
  return { rows, unavailable, current };
}
function reviewItems(view: ChronologyView, state: ChronologyManagerState, current: Map<string, string | null>) {
  const events = live(view), byId = new Map(events.map(event => [event.id, event])), result: ChronologyManagerReview[] = [];
  for (const event of events) {
    const details = chronologyDetails(event), row = managerEvent(event);
    const contentHash = managerDigest({ event: event.event, date: event.date, assertions: details.assertions, nature: details.nature, actors: details.actors });
    const versions = eventMaterials(event), changed = versions.filter(item => current.get(item.materialId) !== item.sha256);
    const candidates = [
      ...(changed.length ? [{ flag: "source_superseded", relatedEventIds: [], basis: "固定出处与当前文件版本不同或当前不可读取。" }] : []),
      ...["same_fact", "contradicts"].flatMap(kind => {
        const links = details.relations.filter(link => link.kind === kind && byId.has(link.eventId)), ids = links.map(link => link.eventId);
        return ids.length ? [{ flag: kind === "same_fact" ? "possible_duplicate" : "possible_conflict", relatedEventIds: ids.sort(),
          basis: (kind === "same_fact" ? "已保存的同一事实关系，待人工复核。" : "已保存的矛盾关系，待人工复核。") + links.map(link => link.note).join("；") }] : [];
      }),
    ];
    for (const candidate of candidates) {
      const flag = ChronologyManagerAckSchema.shape.flag.parse(candidate.flag);
      const related = candidate.relatedEventIds.flatMap(id => { const event = byId.get(id); return event ? [event] : []; });
      const comparisonDigest = managerDigest({ flag, contentHash, basis: candidate.basis, current: versions.map(item => [materialKey(item), current.get(item.materialId) ?? null]), related: related.map(event => ({ id: event.id, text: event.event, date: event.date, sources: eventMaterials(event) })) });
      const materialVersionId = changed[0] ? current.get(changed[0].materialId) ?? "unavailable" : versions[0]?.versionId ?? "manual";
      if (state.acknowledgements.some(ack => ack.key === managerDigest([event.id, flag, contentHash, materialVersionId, comparisonDigest]))) continue;
      result.push({ eventId: event.id, contentHash, materialVersionId, flag, comparisonDigest, basis: candidate.basis,
        sourcePinIds: versions.map(materialKey), relatedEventIds: candidate.relatedEventIds,
        title: event.event, date: row.dateDisplay, materialName: versions.map(item => basename(item.materialId)).join(" · "),
        related: related.map(event => ({ eventId: event.id, title: event.event, date: event.date.text })),
        sources: details.assertions.map(item => ({ name: basename(item.source.path), ...(item.source.page ? { page: item.source.page } : {}), ...("paragraph" in item.source ? { paragraph: item.source.paragraph } : {}) })) });
    }
  }
  return result;
}
async function managerContext(workspace: WorkspaceRoots, extraPaths: string[] = [], signal?: AbortSignal) {
  signal?.throwIfAborted();
  const [view, state] = await Promise.all([readChronology(workspace), readManagerState(workspace)]);
  return { view, state, materials: await materialRows(workspace, view, state, extraPaths, signal) };
}
function managerSnapshot(caseId: string, view: ChronologyView, state: ChronologyManagerState, materials: Awaited<ReturnType<typeof materialRows>>): ChronologyManagerSnapshot {
  const events = live(view), reviews = reviewItems(view, state, materials.current);
  const scopes = new Map(state.scopes.map(item => [materialKey(item.material), item]));
  const rows = materials.rows.map(row => { const scope = scopes.get(materialKey(row.material)); return { ...row, reason: scope?.reason ?? null,
    inclusion: scope?.included === false ? "excluded" : row.currentSha256 !== row.material.sha256 ? "superseded" : row.generation || row.eventCount || scope?.included ? "included" : "not_yet" }; });
  const views = state.topics.filter(topic => !topic.deleted).map(topic => { const selected = topicEvents(events, topic), total = counts(selected); return { ...topic, counts: { total: total.total, needsReview: total.needsReview, key: total.key } }; });
  const covered = new Set(views.flatMap(topic => topicEvents(events, topic).map(event => event.id)));
  return ChronologyManagerSnapshotSchema.parse({ caseId, revision: state.revision, recordRevision: view.record.revision,
    primary: { caseId, revision: state.revision, primaryChronologyId: caseId, archivedChronologyIds: [], timelines: [{ chronologyId: caseId, title: "全案事实库", revision: view.record.revision, updatedAt: view.record.updatedAt, allCounts: counts(events) }], unresolvedCounts: { [caseId]: reviews.length } },
    views: { caseId, chronologyId: caseId, revision: state.revision, views, outsideCount: events.filter(event => event.decision !== "excluded" && !covered.has(event.id)).length },
    materials: rows, reviews, unavailableMaterials: materials.unavailable,
    // This host stores extracted pending events in the fact base itself; there
    // is no separate pre-adoption preview queue to add to needsReview.
    drafts: 0,
    spreads: Object.fromEntries([[caseId, spread(events.filter(event => event.decision !== "excluded"))], ...views.map(topic => [topic.viewId, spread(topicEvents(events, topic))])]), capabilities: { focusPick: false } });
}
export async function readChronologyManager(workspace: WorkspaceRoots, caseId: string, signal?: AbortSignal): Promise<ChronologyManagerSnapshot> {
  const { view, state, materials } = await managerContext(workspace, [], signal); return managerSnapshot(caseId, view, state, materials);
}
export async function putChronologyTopic(workspace: WorkspaceRoots, caseId: string, id: string, input: z.infer<typeof ChronologyManagerTopicPutSchema>, author = localChronologyActor) {
  if (!z.uuid().safeParse(id).success) throw new ApiError(400, "lexorder_chronology_topic_id", "专题编号无效。");
  const { view, materials } = await managerContext(workspace); validateTopicEvents(view, input.view);
  const next = await changeManager(workspace, input.managerRevision, "topic_put", { id, ...input }, author, async state => {
    requireChronologyRevision(await readChronologyRecord(workspace), view.record.revision);
    const previous = state.topics.find(topic => topic.viewId === id);
    if ((previous?.viewRevision ?? 0) !== input.expectedViewRevision || previous?.deleted) throw new ApiError(409, "lexorder_chronology_topic_revision", "专题已变化，请刷新后按当前版本继续。");
    const next = { ...input.view, viewId: id, viewRevision: input.expectedViewRevision + 1, deleted: false };
    if (previous) state.topics[state.topics.indexOf(previous)] = next; else state.topics.push(next);
  });
  return managerSnapshot(caseId, view, next, materials);
}
export async function deleteChronologyTopic(workspace: WorkspaceRoots, caseId: string, id: string, input: z.infer<typeof ChronologyManagerTopicDeleteSchema>, author = localChronologyActor) {
  const { view, materials } = await managerContext(workspace);
  const next = await changeManager(workspace, input.managerRevision, "topic_delete", { id, ...input }, author, state => { const topic = requireTopic(state, id);
    if (topic.viewRevision !== input.expectedViewRevision) throw new ApiError(409, "lexorder_chronology_topic_revision", "专题已变化，请刷新后继续。");
    topic.deleted = true; topic.viewRevision++; });
  return managerSnapshot(caseId, view, next, materials);
}
export async function scopeChronologyMaterials(workspace: WorkspaceRoots, caseId: string, input: z.infer<typeof ChronologyManagerScopeSchema>, author = localChronologyActor) {
  const { view, state, materials } = await managerContext(workspace), snapshot = managerSnapshot(caseId, view, state, materials);
  if (snapshot.recordRevision !== input.recordRevision) throw new ApiError(409, "lexorder_chronology_revision", "全案事实库已变化，请刷新后继续。");
  for (const change of input.changes) if (!snapshot.materials.some(row => materialKey(row.material) === materialKey(change.material) && row.currentSha256 === change.material.sha256))
    throw new ApiError(409, "lexorder_chronology_material_version", "材料版本已变化或不属于本案，请刷新并核对当前原件。");
  if (input.changes.some(change => change.material.versionId !== change.material.sha256)) throw new ApiError(400, "lexorder_chronology_material_version", "本案材料版本须与原件摘要一致。");
  const next = await changeManager(workspace, input.managerRevision, "material_scope", input, author, async state => {
    requireChronologyRevision(await readChronologyRecord(workspace), input.recordRevision);
    for (const change of input.changes) { state.scopes = state.scopes.filter(item => materialKey(item.material) !== materialKey(change.material)); state.scopes.push({ ...change, at: new Date().toISOString(), actor: author }); }
  });
  return managerSnapshot(caseId, view, next, materials);
}
export async function registerChronologyMaterials(workspace: WorkspaceRoots, caseId: string, input: z.infer<typeof ChronologyManagerRegisterMaterialsSchema>, author = localChronologyActor, signal?: AbortSignal) {
  const paths = [...new Set(input.paths.map(path => registeredFile(workspace, path).reference))];
  const { view, materials } = await managerContext(workspace, paths, signal);
  requireChronologyRevision(view.record, input.recordRevision);
  const selected = paths.map(path => {
    const hash = materials.current.get(path);
    if (!hash) throw new ApiError(409, "lexorder_chronology_material_unavailable", "所选原件暂时无法可靠核对，本次未纳入；请保存后重试。", { path });
    return { materialId: path, versionId: hash, sha256: hash };
  });
  const next = await changeManager(workspace, input.managerRevision, "material_scope", { registered: selected, reason: input.reason }, author, async state => {
    signal?.throwIfAborted();
    requireChronologyRevision(await readChronologyRecord(workspace), input.recordRevision);
    for (const material of selected) { state.scopes = state.scopes.filter(item => materialKey(item.material) !== materialKey(material)); state.scopes.push({ material, included: true, reason: input.reason, at: new Date().toISOString(), actor: author }); }
  });
  return managerSnapshot(caseId, view, next, materials);
}
export async function acknowledgeChronologyReview(workspace: WorkspaceRoots, caseId: string, input: z.infer<typeof ChronologyManagerAckSchema>, author: ChronologyHistory["actor"] = localChronologyActor) {
  const { view, state, materials } = await managerContext(workspace), snapshot = managerSnapshot(caseId, view, state, materials);
  if (snapshot.recordRevision !== input.recordRevision) throw new ApiError(409, "lexorder_chronology_revision", "事实库已变化，请重新复看当前双方出处。");
  const item = snapshot.reviews.find(item => item.eventId === input.eventId && item.flag === input.flag && item.contentHash === input.contentHash && item.materialVersionId === input.materialVersionId && item.comparisonDigest === input.comparisonDigest);
  if (!item) throw new ApiError(409, "lexorder_chronology_review_changed", "复看项目或其固定出处已变化，请重新读取；本次未确认。");
  const next = await changeManager(workspace, input.managerRevision, "ack", input, author, async state => {
    requireChronologyRevision(await readChronologyRecord(workspace), input.recordRevision);
    state.acknowledgements.push({ key: managerDigest([item.eventId, item.flag, item.contentHash, item.materialVersionId, item.comparisonDigest]), reason: input.reason, at: new Date().toISOString(), actor: author });
  });
  return managerSnapshot(caseId, view, next, materials);
}
export async function chronologyManagerEvents(workspace: WorkspaceRoots, input: z.infer<typeof ChronologyManagerEventsInputSchema>) {
  const [view, state] = await Promise.all([readChronology(workspace), readManagerState(workspace)]);
  let events = live(view);
  const draft = input.draft ?? (input.viewId ? requireTopic(state, input.viewId) : undefined);
  if (draft) { validateTopicEvents(view, draft); events = topicEvents(events, draft); }
  else {
    events = events.filter(event => event.decision !== "excluded");
    if (input.outside) { const covered = new Set(state.topics.filter(topic => !topic.deleted).flatMap(topic => topicEvents(events, topic).map(event => event.id))); events = events.filter(event => !covered.has(event.id)); }
  }
  if (input.query?.trim()) events = events.filter(event => event.event.toLocaleLowerCase().includes(input.query!.trim().toLocaleLowerCase()));
  const binding = managerDigest({ manager: state.revision, record: view.record.revision, input: { ...input, cursor: undefined }, ids: events.map(event => event.id) });
  let offset = 0;
  if (input.cursor) { let cursor; try { cursor = z.strictObject({ offset: z.int().nonnegative(), binding: z.string() }).parse(JSON.parse(Buffer.from(input.cursor, "base64url").toString())); } catch { throw new ApiError(400, "lexorder_chronology_cursor", "专题分页位置无效。"); }
    if (cursor.binding !== binding) throw new ApiError(409, "lexorder_chronology_cursor_changed", "专题或事实库已变化，请从第一页重新读取。"); offset = cursor.offset; }
  const next = offset + input.limit;
  return { items: events.slice(offset, next).map(managerEvent), total: events.length, nextCursor: next < events.length ? Buffer.from(JSON.stringify({ offset: next, binding })).toString("base64url") : null,
    eventIds: input.allIds ? events.map(event => event.id) : [], managerRevision: state.revision, recordRevision: view.record.revision };
}
