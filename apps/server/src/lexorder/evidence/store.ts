import {
  EvidenceListSchema, EvidenceListWriteSchema,
  type EvidenceList, type EvidenceListWrite, type EvidenceView,
} from "../schema.js";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import type { WorkspaceRoots } from "../../project-storage-paths.js";
import { readJson, writeJson } from "../json-store.js";
import { evidenceMetadataPath, readEvidenceBundleMap } from "./bundle-map.js";
import { evidenceSourceStates, resolveEvidenceFile } from "./sources.js";
import { assertEvidenceExportItems } from "./export-budget.js";

export const evidenceListPath = (workspace: WorkspaceRoots) => evidenceMetadataPath(workspace, "evidence-list.json");

async function readSavedList(workspace: WorkspaceRoots): Promise<EvidenceList> {
  try {
    const saved = await readJson(await evidenceListPath(workspace));
    return saved === undefined
      ? { version: 1, revision: 0, updatedAt: "", items: [], pageNumberPosition: "center" }
      : EvidenceListSchema.parse(saved);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_evidence_list_unreadable", "证据清单无法读取。原材料没有改动，请检查案件文件夹权限或恢复 evidence-list.json。");
  }
}

function requireRevision(list: EvidenceList, revision: number) {
  if (list.revision !== revision) {
    throw new ApiError(409, "lexorder_evidence_revision", "证据清单已在另一处修改。请重新加载清单，再保存或导出。", { expectedRevision: revision, currentRevision: list.revision });
  }
}

export async function readEvidenceView(workspace: WorkspaceRoots): Promise<EvidenceView> {
  // Both files are replaced atomically. The map records the exact revision it used.
  const [list, latestBundle] = await Promise.all([readSavedList(workspace), readEvidenceBundleMap(workspace)]);
  // Keep the last export's removed entries visible when their original files later disappear.
  const ids = new Set(list.items.map(item => item.id));
  const sources = [...list.items, ...(latestBundle?.entries.filter(entry => !ids.has(entry.id)) ?? [])];
  return { list, latestBundle, sources: await evidenceSourceStates(workspace, sources, latestBundle) };
}

export async function writeEvidenceList(workspace: WorkspaceRoots, input: EvidenceListWrite): Promise<EvidenceList> {
  const parsed = EvidenceListWriteSchema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_evidence_input", "请检查证据名称、材料路径和证据编号，编号不能重复。", { issues: parsed.error.issues });
  assertEvidenceExportItems(parsed.data.items.length);
  const path = await evidenceListPath(workspace);
  return withFileWriteLock(path, async () => {
    const current = await readSavedList(workspace);
    requireRevision(current, parsed.data.revision);
    if (current.revision === Number.MAX_SAFE_INTEGER) throw new ApiError(422, "lexorder_evidence_revision_limit", "清单修订号已达到可记录范围，请联系维护人员。");
    const includeSeparators = parsed.data.includeSeparators ?? current.includeSeparators;
    const priorItems = new Map(current.items.map(item => [item.id, item]));
    const list: EvidenceList = {
      version: 1, revision: current.revision + 1, updatedAt: new Date().toISOString(),
      pageNumberPosition: parsed.data.pageNumberPosition,
      ...(includeSeparators === undefined ? {} : { includeSeparators }),
      items: parsed.data.items.map(item => {
        const generatedByAi = item.generatedByAi ?? priorItems.get(item.id)?.generatedByAi;
        return { ...item, path: resolveEvidenceFile(workspace, item.path).reference,
          ...(generatedByAi === undefined ? {} : { generatedByAi }) };
      }),
    };
    try { await writeJson(path, list); }
    catch { throw new ApiError(503, "lexorder_evidence_save", "证据清单未能保存，请检查案件文件夹权限和可用空间后重试。"); }
    return list;
  });
}

export async function readEvidenceExportList(workspace: WorkspaceRoots, revision: number): Promise<EvidenceList> {
  if (!Number.isSafeInteger(revision) || revision < 0) throw new ApiError(400, "lexorder_evidence_revision", "请传入当前证据清单的修订号。");
  const list = await readSavedList(workspace);
  requireRevision(list, revision);
  if (!list.items.length) throw new ApiError(400, "lexorder_evidence_empty", "请先添加至少一份 PDF 或图片，再导出证据目录和合订本。");
  return list;
}
