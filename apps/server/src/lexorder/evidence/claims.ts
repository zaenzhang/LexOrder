import { ApiError } from "../../errors.js";
import { withFileWriteLocks } from "../../file-write-lock.js";
import type { WorkspaceRoots } from "../../project-storage-paths.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { EvidenceListSchema, type EvidenceList } from "../schema.js";
import { snapshotEvidenceSources } from "./sources.js";
import {
  ClaimEvidenceTableSchema, ClaimEvidenceWriteSchema,
  type ClaimEvidenceRelation, type ClaimEvidenceTable, type ClaimEvidenceView, type ClaimEvidenceWrite,
} from "./claims-schema.js";

async function metadataPath(workspace: WorkspaceRoots, filename: string): Promise<string> {
  try { return await projectLexorderPath(workspace.path, "lexorder", filename); }
  catch (error) {
    throw new ApiError(error instanceof ApiError ? error.status : 503, "lexorder_claim_evidence_metadata",
      error instanceof ApiError ? "案件主张记录不能使用链接文件或链接文件夹。" : "无法访问案件主张记录，请检查文件夹权限后重试。");
  }
}

async function readSavedTable(path: string): Promise<ClaimEvidenceTable> {
  try {
    const saved = await readJson(path);
    return saved === undefined
      ? { version: 1, status: "draft", revision: 0, updatedAt: "", claims: [], relations: [] }
      : ClaimEvidenceTableSchema.parse(saved);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_claim_evidence_unreadable", "主张与证据记录无法读取，请检查或恢复 claim-evidence.json。原记录和材料没有改动。");
  }
}

async function readSavedEvidence(path: string): Promise<EvidenceList> {
  try {
    const saved = await readJson(path);
    return saved === undefined
      ? { version: 1, revision: 0, updatedAt: "", items: [], pageNumberPosition: "center" }
      : EvidenceListSchema.parse(saved);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_evidence_list_unreadable", "证据清单无法读取，请检查或恢复 evidence-list.json。原记录和材料没有改动。");
  }
}

async function paths(workspace: WorkspaceRoots) {
  const [claims, evidence] = await Promise.all([
    metadataPath(workspace, "claim-evidence.json"),
    metadataPath(workspace, "evidence-list.json"),
  ]);
  return { claims, evidence };
}

/** Read metadata only; missing source files or an old bundle never prevent using this table. */
export async function readClaimEvidence(workspace: WorkspaceRoots): Promise<ClaimEvidenceView> {
  const path = await paths(workspace);
  return withFileWriteLocks([path.claims, path.evidence], async () => {
    const [table, evidence] = await Promise.all([readSavedTable(path.claims), readSavedEvidence(path.evidence)]);
    return { table, evidenceRevision: evidence.revision, evidence: evidence.items };
  });
}

/** The two views are projections; this is the only persisted relation table. */
export async function writeClaimEvidence(workspace: WorkspaceRoots, input: ClaimEvidenceWrite): Promise<ClaimEvidenceView> {
  const parsed = ClaimEvidenceWriteSchema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_claim_evidence_input", "请检查主张内容、关系编号和原件页码。", { issues: parsed.error.issues });
  const value = parsed.data;
  const path = await paths(workspace);
  return withFileWriteLocks([path.claims, path.evidence], async () => {
    const [current, evidence] = await Promise.all([readSavedTable(path.claims), readSavedEvidence(path.evidence)]);
    if (current.revision !== value.revision) {
      throw new ApiError(409, "lexorder_claim_evidence_revision", "主张与证据关系已在另一处修改。请刷新后核对两个版本，再保存。", {
        expectedRevision: value.revision, currentRevision: current.revision,
      });
    }
    if (evidence.revision !== value.evidenceRevision) {
      throw new ApiError(409, "lexorder_claim_evidence_catalog_revision", "证据目录已经变化。请刷新目录后核对挂接的证据，再保存；当前编辑内容仍可保留。", {
        expectedRevision: value.evidenceRevision, currentRevision: evidence.revision,
      });
    }
    if (current.revision === Number.MAX_SAFE_INTEGER) throw new ApiError(422, "lexorder_claim_evidence_revision_limit", "主张关系修订号已达到可记录范围，请联系维护人员。");
    const evidenceById = new Map(evidence.items.map(item => [item.id, item]));
    const previous = new Map(current.relations.map(relation => [relation.id, relation]));
    const newItems = new Map<string, EvidenceList["items"][number]>();
    for (const relation of value.relations) {
      if (previous.get(relation.id)?.evidenceId === relation.evidenceId) continue;
      const item = evidenceById.get(relation.evidenceId);
      if (!item) throw new ApiError(400, "lexorder_claim_evidence_reference", "新增关系须选择当前证据目录中的证据。已移出目录的历史关系可以保留或移除。", { relationId: relation.id, evidenceId: relation.evidenceId });
      newItems.set(item.id, item);
    }
    const fixedSources = new Map((await snapshotEvidenceSources(workspace, [...newItems.values()])).map(source => [source.item.id, source]));
    const relations: ClaimEvidenceRelation[] = value.relations.map(relation => {
      const item = evidenceById.get(relation.evidenceId);
      const old = previous.get(relation.id);
      if (old?.evidenceId === relation.evidenceId) return { ...relation, evidenceSnapshot: old.evidenceSnapshot };
      if (!item) {
        throw new ApiError(400, "lexorder_claim_evidence_reference", "新增关系须选择当前证据目录中的证据。已移出目录的历史关系可以保留或移除。", { relationId: relation.id, evidenceId: relation.evidenceId });
      }
      const fixed = fixedSources.get(item.id);
      if (!fixed) throw new Error("Missing validated evidence source snapshot");
      return { ...relation, evidenceSnapshot: { name: item.name, path: item.path, sha256: fixed.sha256 } };
    });
    const table: ClaimEvidenceTable = {
      version: 1, status: "draft", revision: current.revision + 1, updatedAt: new Date().toISOString(),
      claims: value.claims, relations,
    };
    try { await writeJson(await metadataPath(workspace, "claim-evidence.json"), table); }
    catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, "lexorder_claim_evidence_save", "主张与证据关系未能保存，请检查案件文件夹权限和可用空间后重试。");
    }
    return { table, evidenceRevision: evidence.revision, evidence: evidence.items };
  });
}
