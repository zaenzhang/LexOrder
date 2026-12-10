import { EvidenceBundleMapSchema, type EvidenceBundleMap, type EvidenceList } from "../schema.js";
import { dirname, join } from "node:path";
import type { MatterFacts } from "@legalwork/types/lexorder-matter";
import { ApiError } from "../../errors.js";
import { canonicalFilePath } from "../../file-write-lock.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";

export const evidenceExportNames = {
  pdf: "证据合订本（草稿）.pdf",
  word: "证据目录（草稿）.docx",
  excel: "证据目录（草稿）.xlsx",
  // Dot-led, so the project file list leaves this machine-read file out.
  map: ".页码映射.json",
};

/** Only the catalog bound to this case's persisted batch may opt into catalog row pagination. */
export async function assertEvidenceCatalogIdentity(workspace: WorkspaceRoots, exportId: string, sourcePath: string): Promise<void> {
  const unavailable = () => new ApiError(409, "lexorder_evidence_catalog_identity", "原证据目录的出件记录不匹配或不可用，请返回原批次核对后重试。");
  // The page map is saved beside the catalog; it must name this export and this catalog.
  const mapFile = resolveWorkspaceFile(workspace, join(dirname(sourcePath), evidenceExportNames.map));
  const saved = await readJson(mapFile.path).catch(() => { throw unavailable(); });
  const result = EvidenceBundleMapSchema.safeParse(saved);
  if (!result.success || result.data.exportId !== exportId) throw unavailable();
  const catalog = resolveWorkspaceFile(workspace, result.data.catalogPath), recordedMap = resolveWorkspaceFile(workspace, result.data.mapPath);
  const [sourceKey, catalogKey, mapKey, recordedMapKey] = await Promise.all([
    canonicalFilePath(sourcePath), canonicalFilePath(catalog.path), canonicalFilePath(mapFile.path), canonicalFilePath(recordedMap.path),
  ]);
  if (sourceKey !== catalogKey || mapKey !== recordedMapKey) throw unavailable();
}

export async function evidenceMetadataPath(workspace: WorkspaceRoots, filename: string): Promise<string> {
  try { return await projectLexorderPath(workspace.path, "lexorder", filename); }
  catch (error) {
    throw new ApiError(error instanceof ApiError ? error.status : 503, "lexorder_evidence_metadata",
      error instanceof ApiError ? "案件证据记录目录不能使用链接文件或链接文件夹。" : "无法访问案件证据记录目录，请检查文件夹权限后重试。");
  }
}

/** This persisted map is the sole source of catalog ordering and page ranges. */
export async function readEvidenceBundleMap(workspace: WorkspaceRoots): Promise<EvidenceBundleMap | null> {
  try {
    const saved = await readJson(await evidenceMetadataPath(workspace, "evidence-bundle-map.json"));
    return saved === undefined ? null : EvidenceBundleMapSchema.parse(saved);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_evidence_map_unreadable", "上次导出的页码映射无法读取。历史文件仍在“证据导出”文件夹中；请恢复案件记录中的 evidence-bundle-map.json 后重新打开面板。");
  }
}

/** entries are the actual copied PDF pages, never a second estimate of pagination. */
export function createEvidenceBundleMap(
  workspace: WorkspaceRoots, list: EvidenceList, matter: MatterFacts,
  bundle: Pick<EvidenceBundleMap, "entries" | "pageCount">, createdAt: string, exportId: string, folder: string,
): EvidenceBundleMap {
  const reference = (name: string) => resolveWorkspaceFile(workspace, `${folder}/${name}`).reference;
  return EvidenceBundleMapSchema.parse({
    version: 1, exportId, createdAt, listRevision: list.revision,
    pageCount: bundle.pageCount, pageNumberPosition: list.pageNumberPosition,
    pdfPath: reference(evidenceExportNames.pdf), catalogPath: reference(evidenceExportNames.word),
    excelPath: reference(evidenceExportNames.excel), mapPath: reference(evidenceExportNames.map),
    matter, entries: bundle.entries,
  });
}

/** The case's serial export job updates this pointer after publishing its complete folder. */
export async function writeEvidenceBundleMap(workspace: WorkspaceRoots, map: EvidenceBundleMap): Promise<void> {
  await writeJson(await evidenceMetadataPath(workspace, "evidence-bundle-map.json"), EvidenceBundleMapSchema.parse(map));
}
