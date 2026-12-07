import type { EvidenceBundleMap, EvidenceItem, EvidenceView } from "@legalwork/types/lexorder-evidence";
import { createHash } from "node:crypto";
import { open, realpath, type FileHandle } from "node:fs/promises";
import { extname } from "node:path";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { assertEvidenceExportItems } from "./export-budget.js";

const MAX_SOURCE_BYTES = 64 * 1024 * 1024;
const MAX_TOTAL_SOURCE_BYTES = 256 * 1024 * 1024;

export type EvidenceSourceSnapshot = {
  item: EvidenceItem;
  kind: "pdf" | "png" | "jpeg";
  bytes: Uint8Array;
  sha256: string;
};

function sourceKind(path: string): EvidenceSourceSnapshot["kind"] {
  switch (extname(path).toLowerCase()) {
    case ".pdf": return "pdf";
    case ".png": return "png";
    case ".jpg": case ".jpeg": return "jpeg";
    default: throw new ApiError(400, "lexorder_evidence_format", "本次证据导出支持 PDF、JPG 和 PNG；其他材料请先另存为 PDF。");
  }
}

export function resolveEvidenceFile(workspace: WorkspaceRoots, file: string) {
  const kind = sourceKind(file);
  try { return { ...resolveWorkspaceFile(workspace, file), kind }; }
  catch (error) {
    if (error instanceof ApiError) {
      throw new ApiError(error.status, error.code, "请选用当前案件文件夹内的材料；不能引用其他案件或文件夹外的链接。", error.details);
    }
    throw error;
  }
}

async function openSource(path: string, name: string): Promise<FileHandle> {
  let handle: FileHandle | undefined;
  try {
    handle = await open(path, "r");
    if (!(await handle.stat()).isFile()) throw new Error("not_a_file");
    return handle;
  } catch {
    await handle?.close();
    throw new ApiError(422, "lexorder_evidence_source", `无法读取“${name}”的原材料。请检查文件是否仍在案件文件夹中、已下载且可访问。`, { path });
  }
}

async function readBounded(handle: FileHandle, limit: number, name: string): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of handle.createReadStream({ autoClose: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += bytes.byteLength;
    if (length > limit) throw new ApiError(413, "lexorder_evidence_source_limit", `“${name}”超过本次材料处理预算（单份 64 MiB、合计 256 MiB），请使用适当大小的副本。`);
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, length);
}

async function sourceSnapshot(path: string, name: string, remainingBytes: number) {
  const handle = await openSource(path, name);
  try {
    const before = await handle.stat();
    const limit = Math.min(MAX_SOURCE_BYTES, remainingBytes);
    if (before.size > limit) throw new ApiError(413, "lexorder_evidence_source_limit", `“${name}”超过本次材料处理预算（单份 64 MiB、合计 256 MiB），请使用适当大小的副本。`);
    const bytes = await readBounded(handle, limit, name);
    const after = await handle.stat();
    if (bytes.byteLength !== after.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) {
      throw new ApiError(409, "lexorder_evidence_source_busy", `“${name}”在读取时仍被修改，请等文件保存完成后重新导出。`);
    }
    return { bytes, sha256: createHash("sha256").update(bytes).digest("hex") };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(422, "lexorder_evidence_source", `未能完整读取“${name}”的原材料，请检查文件是否已下载且可访问后重试。`);
  } finally { await handle.close(); }
}

/** Freeze each physical source once; repeated references reuse its bytes and digest. */
export async function snapshotEvidenceSources(
  workspace: WorkspaceRoots, items: EvidenceItem[], onRead?: (completed: number) => void,
): Promise<EvidenceSourceSnapshot[]> {
  assertEvidenceExportItems(items.length);
  const versions = new Map<string, Awaited<ReturnType<typeof sourceSnapshot>>>();
  const result: EvidenceSourceSnapshot[] = [];
  let remainingBytes = MAX_TOTAL_SOURCE_BYTES;
  for (const item of items) {
    const file = resolveEvidenceFile(workspace, item.path);
    let canonical: string;
    try { canonical = await realpath(file.path); }
    catch { throw new ApiError(422, "lexorder_evidence_source", `找不到“${item.name}”的原材料。旧导出仍保留，请恢复或替换此材料后重新导出。`); }
    // Recheck the resolved target before opening it, including junction aliases.
    resolveWorkspaceFile(workspace, canonical);
    const key = process.platform === "win32" ? canonical.toLowerCase() : canonical;
    let version = versions.get(key);
    if (!version) {
      version = await sourceSnapshot(canonical, item.name, remainingBytes);
      remainingBytes -= version.bytes.byteLength;
      versions.set(key, version);
    }
    result.push({ item, kind: file.kind, ...version });
    onRead?.(result.length);
  }
  return result;
}

export async function evidenceSourceStates(workspace: WorkspaceRoots, items: EvidenceItem[], map: EvidenceBundleMap | null): Promise<EvidenceView["sources"]> {
  const entries = new Map(map?.entries.map(entry => [entry.id, entry]));
  const result: EvidenceView["sources"] = [];
  for (const item of items) {
    let handle: FileHandle | undefined;
    try {
      const file = resolveEvidenceFile(workspace, item.path);
      const canonical = await realpath(file.path);
      resolveWorkspaceFile(workspace, canonical);
      handle = await openSource(canonical, item.name);
      const before = await handle.stat();
      const previous = entries.get(item.id);
      if (!previous) {
        result.push({ id: item.id, status: "unexported", message: "尚未使用此材料版本导出。" });
        continue;
      }
      if (previous.path !== item.path) {
        result.push({ id: item.id, status: "changed", message: "来源已变化：材料路径已修改。上次目录仍按原映射导出。" });
        continue;
      }
      if (before.size !== previous.byteLength) {
        result.push({ id: item.id, status: "changed", message: "来源已变化；旧导出保留，可使用当前材料重新导出。" });
        continue;
      }
      const hash = createHash("sha256");
      for await (const chunk of handle.createReadStream({ autoClose: false })) hash.update(chunk);
      const digest = hash.digest("hex");
      const after = await handle.stat();
      const changed = digest !== previous.sha256 || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs;
      result.push(changed
        ? { id: item.id, status: "changed", message: "来源已变化；旧导出保留，可使用当前材料重新导出。" }
        : { id: item.id, status: "current" });
    } catch (error) {
      result.push({ id: item.id, status: "missing", message: "来源已变化：" + (error instanceof ApiError ? error.message : "来源已丢失或无法读取。") + "上次目录仍可按原映射导出。" });
    } finally { await handle?.close(); }
  }
  return result;
}
