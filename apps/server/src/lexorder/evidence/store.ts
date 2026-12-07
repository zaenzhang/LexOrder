import {
  EvidenceListSchema, EvidenceListWriteSchema,
  type EvidenceBundleMap, type EvidenceList, type EvidenceListWrite, type EvidenceView,
} from "../schema.js";
import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { readJson, writeJson } from "../json-store.js";
import { readMatterFacts } from "../matter/store.js";
import { buildEvidencePdf } from "./bundle.js";
import { renderEvidenceCatalog } from "./catalog-export.js";
import { renderEvidenceCatalogXlsx } from "./catalog-xlsx.js";
import { createEvidenceBundleMap, evidenceExportNames, evidenceMetadataPath, readEvidenceBundleMap, writeEvidenceBundleMap } from "./bundle-map.js";
import { evidenceSourceStates, resolveEvidenceFile, snapshotEvidenceSources } from "./sources.js";
import { assertEvidenceExportItems, assertEvidenceOutputBytes } from "./export-budget.js";

const listPath = (workspace: WorkspaceRoots) => evidenceMetadataPath(workspace, "evidence-list.json");

async function readSavedList(workspace: WorkspaceRoots): Promise<EvidenceList> {
  try {
    const saved = await readJson(await listPath(workspace));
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
  const saved = await withFileWriteLock(await listPath(workspace), async () => {
    const [list, latestBundle] = await Promise.all([readSavedList(workspace), readEvidenceBundleMap(workspace)]);
    return { list, latestBundle };
  });
  // Keep the last export's removed entries visible when their original files later disappear.
  const ids = new Set(saved.list.items.map(item => item.id));
  const sources = [...saved.list.items, ...(saved.latestBundle?.entries.filter(entry => !ids.has(entry.id)) ?? [])];
  return { ...saved, sources: await evidenceSourceStates(workspace, sources, saved.latestBundle) };
}

export async function writeEvidenceList(workspace: WorkspaceRoots, input: EvidenceListWrite): Promise<EvidenceList> {
  const parsed = EvidenceListWriteSchema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_evidence_input", "请检查证据名称、材料路径和证据编号，编号不能重复。", { issues: parsed.error.issues });
  assertEvidenceExportItems(parsed.data.items.length);
  const path = await listPath(workspace);
  return withFileWriteLock(path, async () => {
    const current = await readSavedList(workspace);
    requireRevision(current, parsed.data.revision);
    if (current.revision === Number.MAX_SAFE_INTEGER) throw new ApiError(422, "lexorder_evidence_revision_limit", "清单修订号已达到可记录范围，请联系维护人员。");
    const list: EvidenceList = {
      version: 1, revision: current.revision + 1, updatedAt: new Date().toISOString(),
      pageNumberPosition: parsed.data.pageNumberPosition,
      items: parsed.data.items.map(item => ({ ...item, path: resolveEvidenceFile(workspace, item.path).reference })),
    };
    try { await writeJson(path, list); }
    catch { throw new ApiError(503, "lexorder_evidence_save", "证据清单未能保存，请检查案件文件夹权限和可用空间后重试。"); }
    return list;
  });
}

async function publishExport(workspace: WorkspaceRoots, map: EvidenceBundleMap, pdf: Uint8Array, catalog: Uint8Array, excel: Uint8Array) {
  const mapJson = JSON.stringify(map, null, 2) + "\n";
  assertEvidenceOutputBytes(pdf.byteLength, catalog.byteLength, excel.byteLength, Buffer.byteLength(mapJson, "utf8"));
  const parent = resolveWorkspaceFile(workspace, "证据导出").path;
  const folder = `证据导出/${map.exportId}`;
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

export async function exportEvidence(workspace: WorkspaceRoots, revision: number): Promise<EvidenceBundleMap> {
  if (!Number.isSafeInteger(revision) || revision < 0) throw new ApiError(400, "lexorder_evidence_revision", "请传入当前证据清单的修订号。");
  return withFileWriteLock(await listPath(workspace), async () => {
    const list = await readSavedList(workspace);
    requireRevision(list, revision);
    if (!list.items.length) throw new ApiError(400, "lexorder_evidence_empty", "请先添加至少一份 PDF 或图片，再导出证据目录和合订本。");
    const createdAt = new Date().toISOString();
    const matter = await readMatterFacts(workspace.path).catch((error: unknown) => {
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, "lexorder_evidence_matter", "案件基本信息无法读取，请检查案件记录后重新导出。原材料和历史导出保留。");
    });
    const sources = await snapshotEvidenceSources(workspace, list.items);
    const bundle = await buildEvidencePdf(sources, list.pageNumberPosition, createdAt);
    const exportId = `${createdAt.replace(/[-:.]/g, "")}-${randomUUID()}`;
    const map = createEvidenceBundleMap(workspace, list, matter, bundle, createdAt, exportId);
    await publishExport(workspace, map, bundle.bytes, renderEvidenceCatalog(map), renderEvidenceCatalogXlsx(map));
    return map;
  });
}
