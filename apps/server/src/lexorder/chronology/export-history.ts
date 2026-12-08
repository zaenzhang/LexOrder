import { createHash } from "node:crypto";
import { open, type FileHandle } from "node:fs/promises";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { ChronologyExportHistorySchema, ChronologyExportReceiptSchema, type ChronologyExportReceipt } from "./schema.js";

const historyPath = (workspace: WorkspaceRoots) => projectLexorderPath(workspace.path, "lexorder", "chronology-exports.json");

export async function readChronologyExports(workspace: WorkspaceRoots): Promise<ChronologyExportReceipt[]> {
  try {
    const stored = await readJson(await historyPath(workspace));
    return stored === undefined ? [] : ChronologyExportHistorySchema.parse(stored).exports;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_chronology_exports_unreadable", "大事记导出回执无法读取，请检查案件文件夹；已有文书保持不变。");
  }
}

export async function saveChronologyExportReceipt(workspace: WorkspaceRoots, value: ChronologyExportReceipt): Promise<void> {
  const receipt = ChronologyExportReceiptSchema.parse(value);
  const path = await historyPath(workspace);
  await withFileWriteLock(path, async () => {
    const exports = await readChronologyExports(workspace);
    const previous = exports.find(item => item.id === receipt.id);
    if (previous) {
      if (JSON.stringify(previous) !== JSON.stringify(receipt)) throw new ApiError(409, "lexorder_chronology_export_conflict", "导出回执标识已对应另一版本，请保留原回执。");
      return;
    }
    await writeJson(path, { version: 1, exports: [...exports, receipt] });
  });
}

/** Read the exact recorded output. Never substitute another same-name or latest file. */
export async function verifyChronologyExport(workspace: WorkspaceRoots, id: string): Promise<ChronologyExportReceipt> {
  const receipt = (await readChronologyExports(workspace)).find(item => item.id === id);
  if (!receipt) throw new ApiError(404, "lexorder_chronology_export_missing", "找不到本案这份导出回执。");
  const target = resolveWorkspaceFile(workspace, receipt.relativePath);
  let handle: FileHandle | undefined;
  try {
    handle = await open(target.path, "r");
    const before = await handle.stat();
    if (!before.isFile() || before.size > 64 * 1024 * 1024) throw new ApiError(409, "lexorder_chronology_export_changed", "这份导出文书已变化，不能作为原回执版本打开。请在文件中核对。");
    const bytes = await handle.readFile();
    const after = await handle.stat();
    if (bytes.length !== after.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs
      || createHash("sha256").update(bytes).digest("hex") !== receipt.sha256) {
      throw new ApiError(409, "lexorder_chronology_export_changed", "这份导出文书已变化，不能作为原回执版本打开。请在文件中核对。");
    }
    return receipt;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(404, "lexorder_chronology_export_unavailable", "原导出文件已删除、改名或当前无法读取；回执仍保留原路径和摘要，请在文件中核对。");
  } finally { await handle?.close(); }
}
