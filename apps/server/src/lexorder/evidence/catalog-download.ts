import type { EvidenceCatalogDownload } from "@legalwork/types/lexorder-evidence";
import { ApiError } from "../../errors.js";
import type { WorkspaceRoots } from "../../project-storage-paths.js";
import { evidenceExportNames, readEvidenceBundleMap } from "./bundle-map.js";
import { renderEvidenceCatalog } from "./catalog-export.js";
import { renderEvidenceCatalogXlsx } from "./catalog-xlsx.js";

/** Read-only: source changes/deletions cannot prevent downloading the frozen catalog. */
export async function downloadEvidenceCatalog(
  workspace: WorkspaceRoots, format: "docx" | "xlsx", exportId?: string,
): Promise<EvidenceCatalogDownload> {
  const map = await readEvidenceBundleMap(workspace);
  if (!map) throw new ApiError(404, "lexorder_evidence_not_exported", "请先生成一次证据合订本，再按其页码映射导出目录。");
  if (exportId !== undefined && map.exportId !== exportId) {
    throw new ApiError(409, "lexorder_evidence_export_changed", "另一处已生成新的合订本。请刷新后下载对应目录；原有目录仍在历史导出文件夹中。");
  }
  const excel = format === "xlsx";
  const { bytes, warnings } = excel ? { bytes: renderEvidenceCatalogXlsx(map), warnings: [] } : renderEvidenceCatalog(map);
  return {
    fileName: excel ? evidenceExportNames.excel : evidenceExportNames.word,
    mimeType: excel ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    base64: Buffer.from(bytes).toString("base64"),
    exportId: map.exportId, listRevision: map.listRevision, createdAt: map.createdAt,
    ...(warnings.length ? { warnings } : {}),
  };
}
