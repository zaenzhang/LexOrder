import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import type { WorkspaceRoots } from "../../project-storage-paths.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { ChronologyFixedMaterialSchema, ChronologyViewDraftSchema, type ChronologyViewDraft } from "./manager-schema.js";
import { materialKey, topicEvents } from "./manager-rules.js";
import type { ChronologyHistory, ChronologyView } from "./schema.js";

const TopicSchema = ChronologyViewDraftSchema.safeExtend({ viewId: z.uuid(), viewRevision: z.int().positive(), deleted: z.boolean() });
const actor = z.strictObject({ kind: z.enum(["client", "agent"]), role: z.string(), sessionId: z.string().nullable() });
const ManagerStateSchema = z.strictObject({ version: z.literal(1), revision: z.int().nonnegative(),
  topics: z.array(TopicSchema).max(200),
  scopes: z.array(z.strictObject({ material: ChronologyFixedMaterialSchema, included: z.boolean(), reason: z.string(), at: z.iso.datetime(), actor })).max(2000),
  acknowledgements: z.array(z.strictObject({ key: z.string(), reason: z.string(), at: z.iso.datetime(), actor })).max(2000),
  history: z.array(z.strictObject({ revision: z.int().positive(), action: z.enum(["topic_put", "topic_delete", "material_scope", "ack"]), at: z.iso.datetime(), actor, value: z.unknown() })).max(2000),
});
export type ChronologyManagerState = z.infer<typeof ManagerStateSchema>;
const statePath = (workspace: WorkspaceRoots) => projectLexorderPath(workspace.path, "lexorder", "chronology-manager.json");
export async function readManagerState(workspace: WorkspaceRoots): Promise<ChronologyManagerState> {
  try { const saved = await readJson(await statePath(workspace)); return saved === undefined
    ? { version: 1, revision: 0, topics: [], scopes: [], acknowledgements: [], history: [] } : ManagerStateSchema.parse(saved); }
  catch (error) { if (error instanceof ApiError) throw error; throw new ApiError(503, "lexorder_chronology_manager_unreadable", "时间线管理记录无法读取；原事实与材料保持不变。"); }
}
export function requireManagerRevision(state: ChronologyManagerState, revision: number): void {
  if (state.revision !== revision) throw new ApiError(409, "lexorder_chronology_manager_revision", "时间线管理已变化，请刷新后按当前版本继续。", { currentRevision: state.revision, expectedRevision: revision });
}
export async function changeManager(workspace: WorkspaceRoots, expected: number, action: ChronologyManagerState["history"][number]["action"],
  value: unknown, author: ChronologyHistory["actor"], change: (state: ChronologyManagerState) => void | Promise<void>): Promise<ChronologyManagerState> {
  return withFileWriteLock(await statePath(workspace), async () => {
    const state = await readManagerState(workspace); requireManagerRevision(state, expected);
    if (state.revision >= Number.MAX_SAFE_INTEGER || state.history.length >= 2000) throw new ApiError(413, "lexorder_chronology_manager_limit", "时间线管理历史已达到本案上限；本次未覆盖记录。");
    await change(state);
    state.revision++;
    state.history.push({ revision: state.revision, action, at: new Date().toISOString(), actor: author, value });
    const parsed = ManagerStateSchema.safeParse(state);
    if (!parsed.success) throw new ApiError(413, "lexorder_chronology_manager_limit", "时间线管理记录超过本案上限；本次未覆盖记录。");
    await writeJson(await statePath(workspace), parsed.data); return parsed.data;
  });
}
export function requireTopic(state: ChronologyManagerState, id: string) {
  const topic = state.topics.find(topic => topic.viewId === id && !topic.deleted);
  if (!topic) throw new ApiError(404, "lexorder_chronology_topic_missing", "本案专题不存在或已删除。");
  return topic;
}
export function validateTopicEvents(view: ChronologyView, draft: ChronologyViewDraft) {
  if (draft.mode === "focus_pick") throw new ApiError(409, "lexorder_chronology_focus_unavailable", "当前引擎没有可用的按重点挑选能力；可使用按条件或手动选择。");
  const ids = new Set(view.record.events.map(event => event.id));
  if ([...draft.includeEventIds, ...draft.excludeEventIds].some(id => !ids.has(id))) throw new ApiError(409, "lexorder_chronology_topic_event", "专题包含不属于本案当前事实库的事件，请刷新后重新选择。");
  if (draft.rules.some(rule => rule.field === "date" && rule.window.from > rule.window.to)) throw new ApiError(400, "lexorder_chronology_topic_date", "专题起始日期不能晚于结束日期。");
  for (const rule of draft.rules) if (rule.field === "material" && rule.values.some(material => material.versionId !== material.sha256))
    throw new ApiError(400, "lexorder_chronology_material_version", "本案材料版本须与实际原件摘要一致。");
}
export async function readChronologyMaterialPolicy(workspace: WorkspaceRoots) {
  return new Map((await readManagerState(workspace)).scopes.map(item => [materialKey(item.material), item.included]));
}
export function requireParticipatingChronologyMaterials(policy: ReadonlyMap<string, boolean>, materials: { path: string; sha256: string | null }[]) {
  const excluded = materials.filter(item => item.sha256 !== null && policy.get(materialKey({ materialId: item.path, versionId: item.sha256, sha256: item.sha256 })) === false).map(item => item.path);
  if (excluded.length) throw new ApiError(409, "lexorder_chronology_material_excluded", "所选材料已标为不参与，请先在时间线管理中明确重新纳入。", { paths: excluded });
}
export async function resolveManagerExport(workspace: WorkspaceRoots, view: ChronologyView, input: { viewId?: string; managerRevision?: number; viewRevision?: number }) {
  if (!input.viewId) {
    if (input.managerRevision !== undefined || input.viewRevision !== undefined) throw new ApiError(400, "lexorder_chronology_topic_export", "专题版本必须同时指定专题，不能静默改为全案导出。");
    return undefined;
  }
  const state = await readManagerState(workspace);
  if (input.managerRevision === undefined || input.viewRevision === undefined) throw new ApiError(400, "lexorder_chronology_topic_export", "专题导出须绑定当前管理版本与专题版本。");
  requireManagerRevision(state, input.managerRevision);
  const topic = requireTopic(state, input.viewId);
  if (topic.viewRevision !== input.viewRevision) throw new ApiError(409, "lexorder_chronology_topic_revision", "专题已变化，请刷新后重新确认导出范围。");
  validateTopicEvents(view, topic);
  return { events: topicEvents(view.record.events, topic), scope: { viewId: topic.viewId, name: topic.name, viewRevision: topic.viewRevision, managerRevision: state.revision } };
}
