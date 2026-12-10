import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import type { EvidenceBundleMap, EvidenceExportProgress, EvidenceList } from "@legalwork/types/lexorder-evidence";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { readMatterFacts } from "../matter/store.js";
import { createEvidenceBundleMap, evidenceExportNames, writeEvidenceBundleMap } from "./bundle-map.js";
import { buildEvidencePdf } from "./bundle.js";
import { renderEvidenceCatalog } from "./catalog-export.js";
import { renderEvidenceCatalogXlsx } from "./catalog-xlsx.js";
import { assertEvidenceOutputBytes } from "./export-budget.js";
import { snapshotEvidenceSources } from "./sources.js";

export type EvidenceWorkerInput = { workspace: WorkspaceRoots; list: EvidenceList; exportId: string; createdAt: string; folder: string };

async function publishExport(workspace: WorkspaceRoots, map: EvidenceBundleMap, folder: string, pdf: Uint8Array, catalog: Uint8Array, excel: Uint8Array) {
  const mapJson = JSON.stringify(map, null, 2) + "\n";
  assertEvidenceOutputBytes(pdf.byteLength, catalog.byteLength, excel.byteLength, Buffer.byteLength(mapJson, "utf8"));
  const parent = resolveWorkspaceFile(workspace, "证据导出").path;
  const temporary = `证据导出/.${map.exportId}.tmp`;
  const target = resolveWorkspaceFile(workspace, folder).path;
  const staging = resolveWorkspaceFile(workspace, temporary).path;
  let published = false;
  let stagingCreated = false;
  try {
    await mkdir(parent, { recursive: true, mode: 0o700 });
    resolveWorkspaceFile(workspace, temporary);
    await mkdir(staging, { mode: 0o700 });
    stagingCreated = true;
    await writeFile(join(staging, evidenceExportNames.pdf), pdf, { mode: 0o600, flag: "wx" });
    await writeFile(join(staging, evidenceExportNames.word), catalog, { mode: 0o600, flag: "wx" });
    await writeFile(join(staging, evidenceExportNames.excel), excel, { mode: 0o600, flag: "wx" });
    await writeFile(join(staging, evidenceExportNames.map), mapJson, { mode: 0o600, flag: "wx" });
    resolveWorkspaceFile(workspace, folder);
    resolveWorkspaceFile(workspace, temporary);
    await rename(staging, target);
    published = true;
    await writeEvidenceBundleMap(workspace, map);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_evidence_export_write", published
      ? "导出文件已保存在“证据导出”文件夹，但最新导出记录未能保存。请检查案件文件夹权限和可用空间。"
      : "导出文件未能写入。请检查案件文件夹权限和可用空间后重试；原材料及历史导出保留。");
  } finally {
    if (stagingCreated && !published) {
      try { resolveWorkspaceFile(workspace, temporary); await rm(staging, { recursive: true, force: true }); }
      catch { /* Leave an inaccessible temporary folder for recovery. */ }
    }
  }
}

async function run({ workspace, list, exportId, createdAt, folder }: EvidenceWorkerInput, progress: (value: EvidenceExportProgress) => void) {
  const matter = await readMatterFacts(workspace.path).catch((error: unknown) => {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_evidence_matter", "案件基本信息无法读取，请检查案件记录后重新导出。原材料和历史导出保留。");
  });
  const sources = await snapshotEvidenceSources(workspace, list.items, completed => {
    progress({ stage: "reading", completed, total: list.items.length });
  });
  const bundle = await buildEvidencePdf(sources, list.pageNumberPosition, createdAt, { includeSeparators: list.includeSeparators, progress });
  const map = createEvidenceBundleMap(workspace, list, matter, bundle, createdAt, exportId, folder);
  const catalog = renderEvidenceCatalog(map);
  if (catalog.warnings.length) map.warnings = catalog.warnings;
  await publishExport(workspace, map, folder, bundle.bytes, catalog.bytes, renderEvidenceCatalogXlsx(map));
}

const port = parentPort;
if (!port) throw new Error("Evidence export requires its worker thread.");
const input: EvidenceWorkerInput = workerData;
try {
  await run(input, progress => port.postMessage({ progress }));
  port.postMessage({ complete: true });
} catch (error) {
  port.postMessage(error instanceof ApiError ? { error: { code: error.code, message: error.message } } : { failed: true });
} finally {
  port.close();
}
