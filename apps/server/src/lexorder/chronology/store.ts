import { createHash } from "node:crypto";
import { open, stat, type FileHandle } from "node:fs/promises";
import { extname } from "node:path";
import { CORPUS_EXTENSIONS, extractCorpusText } from "../../corpus/extract.js";
import type { DocumentPreparation } from "../../document-preparation/service.js";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { extractChronologyCandidates } from "./extract.js";
import { correspondenceChronologyReader } from "./correspondence.js";
import { readChronologyExports } from "./export-history.js";
import { readChronologyMaterialPolicy, requireParticipatingChronologyMaterials } from "./manager-store.js";
import {
  ChronologyAutomaticSchema, ChronologyExtractInputSchema, ChronologyRecordSchema, ChronologyReviewInputSchema,
  chronologyDetails, isClearChronologyEvent, type ChronologyAutomatic, type ChronologyHistory,
  sortChronologyEvents, type ChronologyDocument, type ChronologyEvent, type ChronologyExtractInput,
  type ChronologyRecord, type ChronologyReviewInput, type ChronologyView,
} from "./schema.js";

const MAX_FILE_BYTES = 64 * 1024 * 1024;
const MAX_BATCH_BYTES = 256 * 1024 * 1024;
const recordPath = (workspace: WorkspaceRoots) => projectLexorderPath(workspace.path, "lexorder", "chronology.json");
export const localChronologyActor: ChronologyHistory["actor"] = { kind: "client", role: "local", sessionId: null };

function historyFor(record: ChronologyRecord, action: ChronologyHistory["action"], reason: string, before: ChronologyEvent[], after: ChronologyEvent[], actor: ChronologyHistory["actor"]) {
  if ((record.history?.length ?? 0) >= 10000) throw new ApiError(422, "lexorder_chronology_history_limit", "时间线历史已达到本案记录上限；本次未覆盖记录，请先归档历史。");
  return [...(record.history ?? []), { revision: record.revision + 1, at: new Date().toISOString(), action, reason, before, after, actor }];
}

/** All structured writes share one optimistic revision and one before/after journal. Sources are never rewritten. */
export async function mutateChronology(workspace: WorkspaceRoots, revision: number, action: ChronologyHistory["action"], reason: string,
  change: (record: ChronologyRecord) => { before: ChronologyEvent[]; after: ChronologyEvent[] }, actor = localChronologyActor,
  token?: { id: string; hash: string }): Promise<ChronologyView> {
  const record = await withFileWriteLock(await recordPath(workspace), async () => {
    const current = await readChronologyRecord(workspace);
    if (token) {
      const previous = current.events.find(event => event.id === token.id);
      if (previous) {
        if (previous.details?.creationHash !== token.hash) throw new ApiError(409, "lexorder_chronology_request_conflict", "这次操作编号已用于另一份内容，请核对已有记录。");
        return current;
      }
    }
    requireChronologyRevision(current, revision);
    const delta = change(current);
    if (!delta.after.length) return current;
    const events = new Map(current.events.map(event => [event.id, event]));
    for (const event of delta.after) events.set(event.id, event);
    if (events.size > 2000) throw new ApiError(413, "lexorder_chronology_size", "当前案件最多保存 2000 条事件及原记录，本次未覆盖已有内容。");
    const updated = ChronologyRecordSchema.parse({ ...current, revision: current.revision + 1, updatedAt: new Date().toISOString(),
      events: sortChronologyEvents([...events.values()]), history: historyFor(current, action, reason, delta.before, delta.after, actor) });
    await writeJson(await recordPath(workspace), updated);
    return updated;
  });
  return viewFor(workspace, record);
}

export async function readChronologyRecord(workspace: WorkspaceRoots): Promise<ChronologyRecord> {
  try {
    const stored = await readJson(await recordPath(workspace));
    return stored === undefined
      ? { version: 1, status: "draft", revision: 0, updatedAt: "", events: [], documents: [] }
      : ChronologyRecordSchema.parse(stored);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_chronology_unreadable", "大事记记录无法读取，请检查案件文件夹或恢复 chronology.json；原材料保持不变。");
  }
}

export function requireChronologyRevision(record: ChronologyRecord, revision: number): void {
  if (!Number.isSafeInteger(revision) || revision < 0) {
    throw new ApiError(400, "lexorder_chronology_revision", "请传入当前大事记修订号。");
  }
  if (record.revision !== revision) {
    throw new ApiError(409, "lexorder_chronology_revision", "大事记已在另一处修改。请刷新后按最新记录继续；本次没有覆盖已有内容。", {
      expectedRevision: revision, currentRevision: record.revision,
    });
  }
  if (record.revision === Number.MAX_SAFE_INTEGER) {
    throw new ApiError(422, "lexorder_chronology_revision_limit", "大事记修订号已达到可记录范围，请联系维护人员。");
  }
}

async function sourceStates(workspace: WorkspaceRoots, record: ChronologyRecord): Promise<ChronologyView["sources"]> {
  const paths = [...new Set([...record.documents.map(document => document.path), ...record.events.flatMap(event => chronologyDetails(event).assertions
    .flatMap(item => "kind" in item.source ? [item.source.path, item.source.transcript.path] : [item.source.path]))])];
  const result: ChronologyView["sources"] = [];
  let remaining = MAX_BATCH_BYTES;
  for (const path of paths) {
    let handle: FileHandle | undefined;
    try {
      const location = resolveWorkspaceFile(workspace, path);
      handle = await open(location.path, "r");
      const before = await handle.stat();
      if (!before.isFile()) throw new Error("材料不是可读取的普通文件。");
      if (before.size > MAX_FILE_BYTES || before.size > remaining) {
        result.push({ path, currentSha256: null, message: "本次未重新核对来源摘要：材料超过读取预算；已有摘录仍可导出。" });
        continue;
      }
      const hash = createHash("sha256");
      let bytes = 0;
      for await (const chunk of handle.createReadStream({ autoClose: false })) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        bytes += buffer.length;
        if (bytes > MAX_FILE_BYTES || bytes > remaining) throw new Error("材料在读取时增长，来源状态尚待刷新。");
        hash.update(buffer);
      }
      remaining -= bytes;
      const after = await handle.stat();
      if (bytes !== after.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) {
        result.push({ path, currentSha256: null, message: "来源正在变化，请待材料保存完成后刷新；已有摘录仍可导出。" });
      } else result.push({ path, currentSha256: hash.digest("hex") });
    } catch (error) {
      result.push({ path, currentSha256: null, message: error instanceof ApiError
        ? error.message : "来源已变化或无法读取；文件可能已删除、移动或尚未下载，已有摘录仍保留。" });
    } finally { await handle?.close(); }
  }
  return result;
}

const automaticPath = (workspace: WorkspaceRoots) => projectLexorderPath(workspace.path, "lexorder", "chronology-automatic.json");
export async function readAutomaticChronology(workspace: WorkspaceRoots): Promise<ChronologyAutomatic> {
  const parsed = ChronologyAutomaticSchema.safeParse(await readJson(await automaticPath(workspace)).catch(() => undefined));
  return parsed.success ? parsed.data : { extracted: [], skipped: [] };
}
/** Keeps one entry per file, newest last; the oldest entries leave first past 200. */
export async function recordAutomaticChronology(workspace: WorkspaceRoots, path: string, outcome: { eventCount: number } | { reason: ChronologyAutomatic["skipped"][number]["reason"] }) {
  const file = await automaticPath(workspace);
  await withFileWriteLock(file, async () => {
    const current = await readAutomaticChronology(workspace), at = new Date().toISOString();
    const extracted = current.extracted.filter(item => item.path !== path), skipped = current.skipped.filter(item => item.path !== path);
    if ("reason" in outcome) skipped.push({ path, reason: outcome.reason, at }); else extracted.push({ path, eventCount: outcome.eventCount, at });
    await writeJson(file, { extracted: extracted.slice(-200), skipped: skipped.slice(-200) });
  });
}

async function viewFor(workspace: WorkspaceRoots, record: ChronologyRecord): Promise<ChronologyView> {
  const [sources, exports, automatic] = await Promise.all([sourceStates(workspace, record), readChronologyExports(workspace), readAutomaticChronology(workspace)]);
  // A file the lawyer has since extracted by hand is no longer waiting.
  const read = new Set(record.documents.map(document => document.path));
  return { record, sources, exports, automatic: { ...automatic, skipped: automatic.skipped.filter(item => !read.has(item.path)) } };
}

export async function readChronology(workspace: WorkspaceRoots): Promise<ChronologyView> {
  return viewFor(workspace, await readChronologyRecord(workspace));
}

/** Adds exact-source candidates. Repeating extraction never resets a lawyer's disposition. */
export async function extractChronology(
  workspace: WorkspaceRoots,
  input: ChronologyExtractInput,
  preparation: DocumentPreparation,
  signal: AbortSignal,
  actor = localChronologyActor,
  /** Native text only, and a failing file throws instead of being recorded as unreadable. */
  automatic = false,
): Promise<ChronologyView> {
  const parsed = ChronologyExtractInputSchema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_chronology_input", "请选择材料并使用当前大事记修订号。", { issues: parsed.error.issues });
  requireChronologyRevision(await readChronologyRecord(workspace), parsed.data.revision);
  const materialPolicy = await readChronologyMaterialPolicy(workspace);
  const sources = [...new Map(parsed.data.paths.map(path => {
    const source = resolveWorkspaceFile(workspace, path);
    return [source.reference, source];
  })).values()];
  const candidates: ChronologyEvent[] = [];
  const documents: ChronologyDocument[] = [];
  const budget = { remaining: MAX_BATCH_BYTES };
  const readCorrespondence = correspondenceChronologyReader(workspace, signal, budget);
  for (const source of sources) {
    signal.throwIfAborted();
    const extractedAt = new Date().toISOString();
    try {
      const correspondence = await readCorrespondence(source.reference, extractedAt);
      if (correspondence) {
        requireParticipatingChronologyMaterials(materialPolicy, [correspondence.document]);
        candidates.push(...correspondence.events);
        documents.push(correspondence.document);
      } else {
        if (!CORPUS_EXTENSIONS.has(extname(source.path).toLowerCase())) {
          throw new Error("此材料暂不支持文字提取；DOC 请先用 Word 或 WPS 另存为 DOCX 或 PDF。");
        }
        const info = await stat(source.path);
        if (!info.isFile() || info.size > MAX_FILE_BYTES || info.size > budget.remaining) {
          throw new Error("材料须为普通文件，单份不超过 64 MiB，本次合计不超过 256 MiB。请分批选择。");
        }
        budget.remaining -= info.size;
        const read = await extractCorpusText(workspace, source.reference, preparation, signal, { nativeOnly: automatic });
        // A Word file is only incomplete for its pictures and tracked changes, which reading again cannot fill in.
        const word = extname(source.path).toLowerCase() === ".docx" && !read.complete;
        const extracted = word ? { ...read, complete: true, issue: undefined, pages: read.pages.map(page => ({ ...page, status: "complete" as const })) } : read;
        requireParticipatingChronologyMaterials(materialPolicy, [{ path: source.reference, sha256: extracted.hash }]);
        const events = extractChronologyCandidates(source.reference, extracted, extractedAt);
        candidates.push(...events);
        documents.push({
          path: source.reference, sha256: extracted.hash, extractedAt,
          status: extracted.complete ? "complete" : "partial", eventCount: events.length,
          notes: [
            ...(word ? ["Word 文档中的图片和修订痕迹没有读取，请对照原件。"] : []),
            ...(!extracted.complete ? ["材料部分文字未能可靠读取，请对照原件并检查 OCR 设置；未发现候选不代表没有事件。"] : []),
            ...(extracted.issue ? [extracted.issue.slice(0, 4000)] : []),
            ...(!events.length ? ["本次未提取到含日期的事件，请人工核对材料；这不是对案件事实的否定结论。"] : []),
          ],
        });
      }
    } catch (error) {
      if (automatic || error instanceof ApiError && error.code === "lexorder_chronology_material_excluded") throw error;
      signal.throwIfAborted();
      documents.push({
        path: source.reference, sha256: null, extractedAt, status: "unreadable", eventCount: 0,
        notes: [error instanceof Error ? error.message.slice(0, 4000) || "未能读取材料。" : "未能读取材料，请检查格式、文件权限和 OCR 设置。"],
      });
    }
    if (candidates.length > 2000) {
      throw new ApiError(413, "lexorder_chronology_count", "本次材料合计超过 2000 条日期候选，请分批选择；本次未保存，已有大事记保留。");
    }
  }
  signal.throwIfAborted();
  const record = await withFileWriteLock(await recordPath(workspace), async () => {
    signal.throwIfAborted();
    requireParticipatingChronologyMaterials(await readChronologyMaterialPolicy(workspace), documents);
    const current = await readChronologyRecord(workspace);
    requireChronologyRevision(current, parsed.data.revision);
    const events = new Map(current.events.map(event => [event.id, event]));
    for (const event of candidates) if (!events.has(event.id)) events.set(event.id, event);
    const materialRecords = new Map(current.documents.map(document => [document.path, document]));
    for (const document of documents) materialRecords.set(document.path, document);
    if (events.size > 2000 || materialRecords.size > 200) {
      throw new ApiError(413, "lexorder_chronology_size", "当前案件大事记最多保存 2000 条候选及 200 份材料记录。本次未写入，请缩小材料范围。已有记录保留。");
    }
    const updated = ChronologyRecordSchema.parse({
      ...current, revision: current.revision + 1, updatedAt: new Date().toISOString(),
      events: sortChronologyEvents([...events.values()]), documents: [...materialRecords.values()],
      history: historyFor(current, "extract", sources.map(source => source.reference).join("\n").slice(0, 2000), [], candidates.filter(event => !current.events.some(old => old.id === event.id)), actor),
    });
    signal.throwIfAborted();
    await writeJson(await recordPath(workspace), updated);
    return updated;
  });
  return viewFor(workspace, record);
}

export async function reviewChronologyEvent(
  workspace: WorkspaceRoots, eventId: string, input: ChronologyReviewInput, actor = localChronologyActor,
): Promise<ChronologyView> {
  const parsed = ChronologyReviewInputSchema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_chronology_review_input", "请检查大事记取舍、事件说明和备注。", { issues: parsed.error.issues });
  return mutateChronology(workspace, parsed.data.revision, "review", parsed.data.note ?? "", current => {
    const event = current.events.find(item => item.id === eventId);
    if (!event) throw new ApiError(404, "lexorder_chronology_event", "找不到这条大事记，请刷新后重试。");
    const { decision, note, generatedByAi, event: description } = parsed.data;
    const previousDetails = chronologyDetails(event);
    const updates = new Map(parsed.data.assertions?.map(item => [item.id, item]));
    if ([...updates.keys()].some(id => !previousDetails.assertions.some(item => item.id === id))) throw new ApiError(409, "lexorder_chronology_source", "所选来源不属于这条事件，本次未改写原文。");
    const details = { ...previousDetails, ...parsed.data.metadata,
      assertions: previousDetails.assertions.map(item => updates.has(item.id) ? { ...item, ...updates.get(item.id) } : item) };
    const next: ChronologyEvent = {
      ...event, decision, event: description ?? event.event, note: note ?? event.note,
      reviewedAt: decision === "pending" ? null : new Date().toISOString(),
      generatedByAi: event.generatedByAi || Boolean(generatedByAi),
      date: parsed.data.date ?? event.date, details,
    };
    return { before: [event], after: [next] };
  }, actor);
}

/** Adopts every clear pending event, one ordinary review (and history entry) each, starting from the caller's revision. */
export async function adoptClearChronologyEvents(
  workspace: WorkspaceRoots, revision: number, actor = localChronologyActor,
): Promise<{ adopted: number; view: ChronologyView }> {
  const record = await readChronologyRecord(workspace);
  requireChronologyRevision(record, revision);
  let view = await viewFor(workspace, record), adopted = 0;
  for (const event of record.events.filter(item => isClearChronologyEvent(item, record.events))) {
    view = await reviewChronologyEvent(workspace, event.id, { revision: view.record.revision, decision: "included" }, actor);
    adopted++;
  }
  return { adopted, view };
}
