import { lstat, mkdir, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { StorageAdapter } from "../file-storage/common.js";
import { ApiError } from "../errors.js";
import { withFileWriteLocks } from "../file-write-lock.js";
import {
  fileKey, hashFile, safeRemotePath, syncExcluded, syncProjectFiles,
  type FileBase, type FileBaseStore, type FileSyncOptions, type FileSyncResult,
} from "../project-file-sync.js";
import { isMissingFile, projectLexorderPath } from "./json-store.js";

const PREFIX = ".legalwork/";
const MAX_METADATA_FILES = 50_000;

/**
 * Whether a project goes to the firm's team platform by itself: upstream records every new (layout 2)
 * project there from the start, and every local one on sign-in, private to its owner. Lexorder keeps a
 * project on this computer until its owner shares it from the project's sharing settings.
 */
export const LEXORDER_RECORD_PROJECTS_AT_FIRM = false;

function metadataPath(path: string): boolean {
  return safeRemotePath(path) && (path.startsWith("lexorder/") || path === "legal-context.json"
    || /^legal-context \([^/]+\)\.json$/.test(path));
}

function metadataFolder(path: string): boolean {
  return safeRemotePath(path) && (path === "lexorder" || path.startsWith("lexorder/"));
}

/** Includes the ordinary engine's conflict copies; never includes project identity or sync bookkeeping. */
export function lexorderSyncPath(path: string): boolean {
  return path.startsWith(PREFIX) && metadataPath(path.slice(PREFIX.length));
}

/** Use this for restore/conflict actions too: support data can live apart from the document folder. */
export function lexorderSyncFileRoot(stateRoot: string, contentRoot: string, path: string): string {
  return resolve(lexorderSyncPath(path) ? stateRoot : contentRoot);
}

/** A file lookup also checks each existing component, as the case stores do. */
export async function resolveLexorderSyncFile(stateRoot: string, contentRoot: string, path: string): Promise<string> {
  if (lexorderSyncPath(path)) return projectLexorderPath(stateRoot, ...path.slice(PREFIX.length).split("/"));
  if (!safeRemotePath(path)) throw new ApiError(400, "lexorder_sync_path", "案件同步文件路径无效。");
  return join(resolve(contentRoot), ...path.split("/"));
}

/** The native document pass must not forget the separately compared metadata bases. */
export function documentFileBase(base: FileBaseStore): FileBaseStore {
  return {
    entries: () => new Map([...base.entries()].filter(([, entry]) => !lexorderSyncPath(entry.path))),
    put: (key, entry) => base.put(key, entry),
    drop: key => base.drop(key),
    ...(base.text ? { text: (key: string) => base.text?.(key) ?? null } : {}),
    ...(base.putText ? { putText: (key: string, text: string | null) => base.putText?.(key, text) } : {}),
  };
}

function metadataFileBase(base: FileBaseStore): FileBaseStore {
  return {
    entries: () => new Map([...base.entries()].flatMap(([, entry]): [string, FileBase][] => {
      if (!lexorderSyncPath(entry.path)) return [];
      const path = entry.path.slice(PREFIX.length);
      return [[fileKey(path), { ...entry, path }]];
    })),
    put: (key, entry) => base.put(PREFIX + key, { ...entry, path: PREFIX + entry.path }),
    drop: key => base.drop(PREFIX + key),
    // Domain records are kept whole on a conflict, including Markdown projections.
    // Omitting text/putText prevents the native engine from merging their bodies.
  };
}

type LocalMetadata = { path: string; absolute: string; size: number; mtimeMs: number };

async function localMetadata(stateRoot: string): Promise<Map<string, LocalMetadata>> {
  const result = new Map<string, LocalMetadata>();
  const root = await projectLexorderPath(stateRoot);
  const visit = async (relative: string): Promise<void> => {
    const absolute = await projectLexorderPath(stateRoot, ...relative.split("/"));
    const info = await lstat(absolute).catch((error: unknown) => {
      if (isMissingFile(error)) return undefined;
      throw error;
    });
    if (!info) return;
    if (info.isDirectory()) {
      if (relative !== "lexorder" && !relative.startsWith("lexorder/")) {
        throw new ApiError(400, "lexorder_sync_file_kind", "案件法域记录应为文件，当前路径是文件夹。");
      }
      for (const item of await readdir(absolute, { withFileTypes: true })) {
        if (!syncExcluded(item.name)) await visit(relative + "/" + item.name);
      }
    } else if (info.isFile() && metadataPath(relative)) {
      const path = PREFIX + relative;
      const key = fileKey(path);
      if (result.has(key)) throw new ApiError(409, "lexorder_sync_name_clash", "案件同步记录有仅大小写不同的重名文件，请保留两份并调整名称。");
      result.set(key, { path, absolute, size: info.size, mtimeMs: info.mtimeMs });
      if (result.size > MAX_METADATA_FILES) throw new ApiError(413, "lexorder_sync_too_many_files", "案件同步记录超过上游每轮文件数量上限。");
    } else if (relative === "lexorder" || !info.isFile()) {
      throw new ApiError(400, "lexorder_sync_file_kind", "案件同步记录包含不能同步的特殊文件。");
    }
  };
  const entries = await readdir(root, { withFileTypes: true }).catch((error: unknown) => {
    if (isMissingFile(error)) return [];
    throw error;
  });
  for (const item of entries) {
    if (item.name === "lexorder" || metadataPath(item.name)) await visit(item.name);
  }
  return result;
}

/** Used before a downloaded project is removed/revoked; metadata edits must count as unsent work. */
export async function pendingLexorderChanges(stateRoot: string, base: FileBaseStore): Promise<number> {
  const local = await localMetadata(stateRoot);
  const known = new Map([...base.entries()].filter(([, entry]) => lexorderSyncPath(entry.path)));
  let pending = 0;
  for (const [key, file] of local) {
    const previous = known.get(key);
    if (!previous || previous.size !== file.size ||
      (previous.mtimeMs !== file.mtimeMs && await hashFile(file.absolute) !== previous.sha256)) pending += 1;
  }
  for (const key of known.keys()) if (!local.has(key)) pending += 1;
  return pending;
}

type SyncRemote = FileSyncOptions["remote"];

function metadataStorage(remote: SyncRemote, stateRoot: string): SyncRemote {
  const pathAtFirm = (path: string) => {
    if (!metadataPath(path)) throw new ApiError(400, "lexorder_sync_path", "案件同步文件路径无效。");
    return PREFIX + path;
  };
  const checkedPath = async (path: string) => {
    const full = pathAtFirm(path);
    await projectLexorderPath(stateRoot, ...path.split("/"));
    return full;
  };
  const folderAtFirm = (path: string) => {
    if (path === "") return ".legalwork";
    if (!metadataFolder(path)) throw new ApiError(400, "lexorder_sync_path", "案件同步文件夹路径无效。");
    return PREFIX + path;
  };
  const relativePage = (page: Awaited<ReturnType<StorageAdapter["list"]>>) => ({
    ...page,
    entries: page.entries.filter(item => item.kind === "file" && lexorderSyncPath(item.path))
      .map(item => ({ ...item, path: item.path.slice(PREFIX.length) })),
  });
  const listFiles = remote.listFiles;
  return {
    // Reconciliation, like the native engine, requires a provider's versioned flat listFiles listing.
    ...(listFiles ? { listFiles: async (path: string, cursor?: string, signal?: AbortSignal) =>
      relativePage(await listFiles.call(remote, folderAtFirm(path), cursor, signal)) } : {}),
    download: async (path, destination) => remote.download(await checkedPath(path), destination),
    upload: async (path, source, contentType, condition) => remote.upload(await checkedPath(path), source, contentType, condition),
    ...(remote.deleteFile ? { deleteFile: async (path: string, condition?: Parameters<NonNullable<StorageAdapter["deleteFile"]>>[1]) => {
      const full = await checkedPath(path);
      await remote.deleteFile?.(full, condition);
    } } : {}),
  };
}

function addResults(documents: FileSyncResult, metadata: FileSyncResult): FileSyncResult {
  return {
    merged: documents.merged + metadata.merged,
    uploaded: documents.uploaded + metadata.uploaded,
    downloaded: documents.downloaded + metadata.downloaded,
    removedRemote: documents.removedRemote + metadata.removedRemote,
    removedLocal: documents.removedLocal + metadata.removedLocal,
    conflicts: [...documents.conflicts, ...metadata.conflicts.map(item => ({
      path: PREFIX + item.path, copyPath: PREFIX + item.copyPath,
    }))],
    skipped: [...documents.skipped, ...metadata.skipped.map(item => ({ ...item, path: PREFIX + item.path }))],
    heldDeletions: documents.heldDeletions + metadata.heldDeletions,
    stale: documents.stale || metadata.stale,
    pending: documents.pending + metadata.pending,
    waiting: documents.waiting || metadata.waiting,
  };
}

/**
 * What the case records here are now, by name, size and time (no content read): a round that sees the
 * same as the last quiet one has nothing of them to send.
 */
export async function lexorderMetadataFingerprint(stateRoot: string): Promise<string> {
  const local = await localMetadata(stateRoot);
  return JSON.stringify([...local.values()].map(file => [file.path, file.size, file.mtimeMs]).sort());
}

export type LexorderFileSyncOptions = FileSyncOptions & {
  metadata: boolean;
  /** Where the case records go at the firm (its file storage) when `remote` is not that, as for a layout 2 project's items. */
  metadataRemote?: SyncRemote;
};

/**
 * One native document pass plus one metadata pass, with the same store, remote,
 * conditional writes, retries, deletion handling and conflict UI. The metadata
 * pass is independent of document sharing/cloud-folder policy and follows the
 * existing metadata scope instead. Wire the related listing/dirty/action hooks
 * described in INTEGRATION-P11MJ.md together with this entry point.
 */
export async function syncLexorderProjectFiles(options: LexorderFileSyncOptions): Promise<FileSyncResult> {
  const { metadata: withMetadata, metadataRemote, ...documentOptions } = options;
  const firm = metadataRemote ?? options.remote;
  const stateRoot = options.stateRoot || options.root;
  await projectLexorderPath(stateRoot);
  if (withMetadata && options.reconcile && !firm.listFiles) {
    throw new ApiError(400, "storage_listing_unsupported", "律所同步存储未提供带版本的完整文件列表，无法核对案件记录。");
  }
  const documents = await syncProjectFiles({ ...documentOptions, base: documentFileBase(options.base) });
  if (!withMetadata) {
    for (const [key, entry] of options.base.entries()) if (lexorderSyncPath(entry.path)) options.base.drop(key);
    return documents;
  }
  options.signal?.throwIfAborted();
  const root = await projectLexorderPath(stateRoot);
  await mkdir(root, { recursive: true, mode: 0o700 });
  const local = await localMetadata(stateRoot);
  const paths = new Set([...local.values()].map(item => item.path));
  for (const entry of options.base.entries().values()) if (lexorderSyncPath(entry.path)) paths.add(entry.path);
  if (options.reconcile && firm.listFiles) {
    let cursor: string | undefined;
    const cursors = new Set<string>();
    do {
      const page = await firm.listFiles(".legalwork", cursor, options.signal);
      for (const entry of page.entries) if (entry.kind === "file" && lexorderSyncPath(entry.path)) paths.add(entry.path);
      cursor = page.nextCursor;
      if (cursor && cursors.has(cursor)) throw new ApiError(502, "lexorder_sync_listing", "律所同步返回了重复的文件分页，请稍后重试。");
      if (cursor) cursors.add(cursor);
    } while (cursor);
  }
  const locks = await Promise.all([...paths].map(path => resolveLexorderSyncFile(stateRoot, options.root, path)));
  const lockedKeys = new Set([...paths].map(fileKey));
  // Keep the native temporary/trash trees outside lexorder/, with their own
  // namespace so similarly named user documents cannot overwrite a trash copy.
  const syncStateRoot = await projectLexorderPath(stateRoot, "lexorder-sync");
  await projectLexorderPath(syncStateRoot, "sync-tmp");
  await projectLexorderPath(syncStateRoot, "sync-trash");
  const metadata = await withFileWriteLocks(locks, async () => {
    // A linked component introduced while waiting for a writer is rejected too.
    const current = await localMetadata(stateRoot);
    const result = await syncProjectFiles({
      // Only what applies to the records: the document pass's batch protocol, change tracking, hashes,
      // write notices and shallow walk belong to its own folder.
      signal: options.signal,
      reconcile: options.reconcile,
      allowDeletions: options.allowDeletions,
      label: options.label,
      maxFileBytes: options.maxFileBytes,
      settleMs: options.settleMs,
      now: options.now,
      enabled: true,
      root,
      stateRoot: syncStateRoot,
      remote: metadataStorage(firm, stateRoot),
      base: metadataFileBase(options.base),
      // Files first created while waiting have no held file lock. They wait for
      // the next round instead of racing their initial domain write.
      includes: path => metadataPath(path) && lockedKeys.has(fileKey(PREFIX + path)),
    });
    result.pending += [...current.keys()].filter(key => !lockedKeys.has(key)).length;
    return result;
  });
  return addResults(documents, metadata);
}
