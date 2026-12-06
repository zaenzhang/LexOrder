import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, open, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import type {
  AppMessagePage, AppMessagesImportInput, AppMessagesImportResult, AppMessagesPreview,
  AppMessagesReadInput, AppResult,
} from "@legalwork/types/lexorder-im-apps";
import { ApiError } from "../../../errors.js";
import { withFileWriteLock } from "../../../file-write-lock.js";
import { oauthVaultPath } from "../../../file-storage/oauth/vault.js";
import { resolveWorkspaceFile } from "../../../project-storage-paths.js";
import type { ServerConfig, WorkspaceInfo } from "../../../types.js";
import { isMissingFile } from "../../json-store.js";
import { appPlatformSchema } from "./schema.js";

const snapshotLifetimeMs = 15 * 60 * 1000;
const maxSnapshots = 32;
const maxSnapshotBytes = 2 * 1024 * 1024;
const maxCachedBytes = 16 * 1024 * 1024;
const maxTranscriptBytes = 4 * 1024 * 1024;
const maxManifestBytes = 64 * 1024;
const platforms = { feishu: "飞书", dingtalk: "钉钉", wecom: "企业微信" };
const hash = (bytes: Uint8Array | string): string => createHash("sha256").update(bytes).digest("hex");
const timestamp = z.iso.datetime({ offset: true });
const identifier = z.string().min(1).max(2048);
const messageSchema = z.strictObject({
  id: identifier, groupId: identifier, sentAt: timestamp.nullable(), senderId: identifier.nullable(),
  messageType: z.string().min(1).max(128), text: z.string(), rawContent: z.string(),
});
const pageSchema: z.ZodType<AppMessagePage> = z.strictObject({
  messages: z.array(messageSchema).max(50), nextPageToken: z.string().max(4096).nullable(),
  hasMore: z.boolean(), notice: z.string().max(8192),
});
const sourceSchema = z.strictObject({
  version: z.literal(1), kind: z.literal("im-apps"), status: z.literal("draft"),
  platform: appPlatformSchema, groupId: identifier,
  window: z.strictObject({ startAt: timestamp.nullable(), endAt: timestamp.nullable() }),
  pagination: z.strictObject({
    requestedPageSize: z.number().int().min(1).max(50).nullable(),
    requestedPageToken: z.string().max(4096).nullable(), nextPageToken: z.string().max(4096).nullable(),
    hasMore: z.boolean(),
  }),
  messages: z.array(messageSchema).max(50), notice: z.string().max(8192),
});
type MessageSource = z.infer<typeof sourceSchema>;
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const manifestSchema = z.strictObject({
  version: z.literal(1), kind: z.literal("im-apps"), status: z.literal("draft"),
  platform: appPlatformSchema, groupId: identifier, sourceSha256: digest,
  messageCount: z.number().int().min(1).max(50), retrievedAt: timestamp, importedAt: timestamp,
  folder: z.string(), sourcePath: z.string(), transcriptPath: z.string(), manifestPath: z.string(),
  sourceByteLength: z.number().int().min(1).max(maxSnapshotBytes),
  transcriptSha256: digest, transcriptByteLength: z.number().int().min(1).max(maxTranscriptBytes),
});
type ImportManifest = z.infer<typeof manifestSchema>;
type Snapshot = {
  binding: string; sourceBytes: Buffer; sourceSha256: string;
  retrievedAt: string; expiresAt: number;
};
const snapshots = new Map<string, Snapshot>();
let cachedBytes = 0;

function removeSnapshot(id: string): void {
  const saved = snapshots.get(id);
  if (!saved) return;
  cachedBytes -= saved.sourceBytes.byteLength;
  snapshots.delete(id);
}

function pruneSnapshots(now: number): void {
  for (const [id, snapshot] of snapshots) if (snapshot.expiresAt <= now) removeSnapshot(id);
}

function binding(config: Pick<ServerConfig, "configPath">, workspace: WorkspaceInfo, input: {
  platform: AppMessagesReadInput["platform"]; expectedRevision: number;
}): string {
  const content = resolveWorkspaceFile(workspace, ".", { allowRoot: true }).path;
  return hash(JSON.stringify([
    resolve(oauthVaultPath(config)), workspace.id, resolve(workspace.path), content,
    input.platform, input.expectedRevision,
  ]));
}

/** Only service-fetched results enter this cache. The browser receives a handle, never an import payload. */
export function cacheAppMessages(
  config: Pick<ServerConfig, "configPath">, workspace: WorkspaceInfo,
  input: AppMessagesReadInput, result: AppResult<AppMessagePage>,
): AppMessagesPreview {
  if (result.status === "unsupported") return result;
  const parsed = pageSchema.safeParse(result.value);
  if (!parsed.success || parsed.data.messages.some(message => message.groupId !== input.groupId)) {
    throw new ApiError(502, "lexorder_im_apps_message_response", "平台返回的消息格式或群编号不一致，未生成入卷预览。");
  }
  const page = parsed.data;
  if (page.hasMore && !page.nextPageToken) {
    throw new ApiError(502, "lexorder_im_apps_message_cursor", "平台表示还有消息但未返回分页位置，请重新读取。");
  }
  const source: MessageSource = {
    version: 1, kind: "im-apps", status: "draft", platform: input.platform, groupId: input.groupId,
    window: { startAt: input.startAt ?? null, endAt: input.endAt ?? null },
    pagination: {
      requestedPageSize: input.pageSize ?? null, requestedPageToken: input.pageToken ?? null,
      nextPageToken: page.nextPageToken, hasMore: page.hasMore,
    },
    messages: page.messages, notice: page.notice,
  };
  // No snapshot ID or retrieval time enters these bytes, so rereading an identical page reuses its import.
  const sourceBytes = Buffer.from(JSON.stringify(source, null, 2) + "\n", "utf8");
  if (sourceBytes.byteLength > maxSnapshotBytes) {
    throw new ApiError(413, "lexorder_im_apps_message_size", "本页消息超过 2 MiB，请缩小时间范围或每页条数后再读取。");
  }
  const now = Date.now();
  const scope = binding(config, workspace, input);
  pruneSnapshots(now);
  while (snapshots.size >= maxSnapshots || cachedBytes + sourceBytes.byteLength > maxCachedBytes) {
    const oldest = snapshots.keys().next().value;
    if (!oldest) break;
    removeSnapshot(oldest);
  }
  const snapshotId = randomUUID();
  const expiresAt = now + snapshotLifetimeMs;
  snapshots.set(snapshotId, {
    binding: scope, sourceBytes, sourceSha256: hash(sourceBytes),
    retrievedAt: new Date(now).toISOString(), expiresAt,
  });
  cachedBytes += sourceBytes.byteLength;
  return {
    status: "ok", message: result.message,
    value: { ...page, snapshotId, expiresAt: new Date(expiresAt).toISOString() },
  };
}

const markdownText = (value: string): string => value.replace(/([\\`*_{}\[\]<>#!|])/gu, "\\$1");
const singleLine = (value: string): string => markdownText(value.replace(/[\r\n\u0000-\u001f\u007f]+/gu, " "));

function transcript(source: MessageSource, retrievedAt: string, sourceSha256: string): Buffer {
  const lines = [
    `# ${platforms[source.platform]}群消息（整理稿·草稿）`, "",
    `群编号：${singleLine(source.groupId)}`, `读取时间：${retrievedAt}`, `本页消息：${source.messages.length} 条`,
    `查询开始：${source.window.startAt ?? "未限定"}；查询结束：${source.window.endAt ?? "未限定"}`,
    `平台消息 JSON 的 SHA-256：${sourceSha256}`, "",
    "本文件按平台返回顺序整理；来源为同目录的平台消息.json。rawContent 保留平台消息体文本，JSON 是接口记录整理，不是平台出具的证明。",
    "发言人仅记录平台 ID；时间缺失时留空，不推定身份、送达、生效或其他法律事实。附件、图片及外链内容未下载。",
    source.pagination.hasMore ? "本次仅保存这一页，平台还有后续消息；需要时继续翻页并另行存入案件。" : "已保存本页结果；本页内容受本次时间范围、应用权限及平台可见范围限制。",
    ...(source.notice ? [singleLine(source.notice)] : []), "",
  ];
  for (const [index, message] of source.messages.entries()) {
    lines.push(
      `## ${index + 1}. ${singleLine(message.senderId ?? "发言人 ID 未提供")}`, "",
      `平台消息编号：${singleLine(message.id)}`,
      `平台时间：${message.sentAt ?? "未提供或无法解析"}；消息类型：${singleLine(message.messageType)}`,
      `出处：平台消息.json 的 messages[${index}]；来源 SHA-256：${sourceSha256}`, "",
      ...message.text.replace(/\r\n?/gu, "\n").split("\n").map(line => `> ${markdownText(line)}`),
      ...(message.text ? [] : ["> 无可整理的文字，请查看平台消息 JSON 中的 rawContent。"]), "",
    );
  }
  const bytes = Buffer.from(lines.join("\n") + "\n", "utf8");
  if (bytes.byteLength > maxTranscriptBytes) {
    throw new ApiError(413, "lexorder_im_apps_transcript_size", "本页整理稿过大，请减少每页消息数后再存入案件。");
  }
  return bytes;
}

/** Read generated files with a bound even if their length changes during the read. */
async function boundedFile(workspace: WorkspaceInfo, reference: string, limit: number): Promise<Buffer> {
  const file = resolveWorkspaceFile(workspace, reference).path;
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink()) throw new Error("import_file_kind");
  const handle = await open(file, "r");
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.size > limit) throw new Error("import_file_size");
    const chunks: Buffer[] = [];
    let length = 0;
    while (true) {
      const buffer = Buffer.alloc(Math.min(64 * 1024, limit - length + 1));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
      if (!bytesRead) break;
      length += bytesRead;
      if (length > limit) throw new Error("import_file_size");
      chunks.push(buffer.subarray(0, bytesRead));
    }
    resolveWorkspaceFile(workspace, reference);
    return Buffer.concat(chunks, length);
  } finally { await handle.close(); }
}

function receipt(manifest: ImportManifest, reused: boolean): AppMessagesImportResult {
  return {
    status: "draft", folder: manifest.folder, sourcePath: manifest.sourcePath,
    transcriptPath: manifest.transcriptPath, manifestPath: manifest.manifestPath,
    messageCount: manifest.messageCount, sourceSha256: manifest.sourceSha256, reused,
  };
}

async function recoverImport(
  workspace: WorkspaceInfo, folder: string, snapshot: Snapshot, source: MessageSource,
): Promise<AppMessagesImportResult | undefined> {
  const target = resolveWorkspaceFile(workspace, folder).path;
  try {
    const info = await lstat(target);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("import_directory_kind");
  } catch (error) {
    if (isMissingFile(error)) return undefined;
    throw new ApiError(409, "lexorder_im_apps_material_conflict", "同名材料位置已存在或不可读取，未覆盖现有内容，请检查该文件夹。");
  }
  try {
    const manifestBytes = await boundedFile(workspace, `${folder}/导入记录.json`, maxManifestBytes);
    const json: unknown = JSON.parse(manifestBytes.toString("utf8"));
    const saved = manifestSchema.parse(json);
    if (saved.folder !== folder || saved.platform !== source.platform || saved.groupId !== source.groupId
      || saved.sourcePath !== `${folder}/平台消息.json` || saved.transcriptPath !== `${folder}/整理稿（草稿）.md`
      || saved.manifestPath !== `${folder}/导入记录.json` || saved.sourceSha256 !== snapshot.sourceSha256
      || saved.messageCount !== source.messages.length || saved.sourceByteLength !== snapshot.sourceBytes.byteLength) {
      throw new Error("import_manifest_changed");
    }
    const sourceBytes = await boundedFile(workspace, saved.sourcePath, maxSnapshotBytes);
    const transcriptBytes = await boundedFile(workspace, saved.transcriptPath, maxTranscriptBytes);
    const expectedTranscript = transcript(source, saved.retrievedAt, saved.sourceSha256);
    if (!sourceBytes.equals(snapshot.sourceBytes) || hash(sourceBytes) !== saved.sourceSha256
      || transcriptBytes.byteLength !== saved.transcriptByteLength || hash(transcriptBytes) !== saved.transcriptSha256
      || !transcriptBytes.equals(expectedTranscript)) {
      throw new Error("import_content_changed");
    }
    return receipt(saved, true);
  } catch {
    throw new ApiError(409, "lexorder_im_apps_material_changed", "同名导入目录的内容或摘要已变化，未覆盖现有材料，请检查平台消息和导入记录。");
  }
}

/** The service checks the current settings revision before this call; a handle also binds that revision. */
export async function importAppMessages(
  config: Pick<ServerConfig, "configPath">, workspace: WorkspaceInfo, input: AppMessagesImportInput,
): Promise<AppMessagesImportResult> {
  pruneSnapshots(Date.now());
  const snapshot = snapshots.get(input.snapshotId);
  if (!snapshot) {
    throw new ApiError(410, "lexorder_im_apps_snapshot_expired", "消息预览已过期、已被释放或服务已重启，请重新读取群消息后再存入案件。");
  }
  if (snapshot.binding !== binding(config, workspace, input)) {
    throw new ApiError(409, "lexorder_im_apps_snapshot_scope", "消息预览不属于当前案件、平台或应用设置，请在当前案件重新读取。");
  }
  const json: unknown = JSON.parse(snapshot.sourceBytes.toString("utf8"));
  const source = sourceSchema.parse(json);
  if (!source.messages.length) throw new ApiError(400, "lexorder_im_apps_empty_messages", "本页没有消息，无需存入案件。");
  const parent = "即时通信导入";
  const folder = `${parent}/${source.platform}-${snapshot.sourceSha256}`;
  const target = resolveWorkspaceFile(workspace, folder).path;
  return withFileWriteLock(target, async () => {
    if (snapshot.expiresAt <= Date.now()) {
      throw new ApiError(410, "lexorder_im_apps_snapshot_expired", "消息预览已过期，请重新读取后再存入案件。");
    }
    const existing = await recoverImport(workspace, folder, snapshot, source);
    if (existing) return existing;
    const transcriptBytes = transcript(source, snapshot.retrievedAt, snapshot.sourceSha256);
    const manifest: ImportManifest = {
      version: 1, kind: "im-apps", status: "draft", platform: source.platform, groupId: source.groupId,
      sourceSha256: snapshot.sourceSha256, messageCount: source.messages.length,
      retrievedAt: snapshot.retrievedAt, importedAt: new Date().toISOString(),
      folder, sourcePath: `${folder}/平台消息.json`, transcriptPath: `${folder}/整理稿（草稿）.md`,
      manifestPath: `${folder}/导入记录.json`, sourceByteLength: snapshot.sourceBytes.byteLength,
      transcriptSha256: hash(transcriptBytes), transcriptByteLength: transcriptBytes.byteLength,
    };
    const stagingReference = `${parent}/.${source.platform}-${snapshot.sourceSha256}.${randomUUID()}.tmp`;
    let stagingCreated = false;
    let published = false;
    try {
      await mkdir(resolveWorkspaceFile(workspace, parent).path, { recursive: true, mode: 0o700 });
      const staging = resolveWorkspaceFile(workspace, stagingReference).path;
      await mkdir(staging, { mode: 0o700 });
      stagingCreated = true;
      const files = [
        { name: "平台消息.json", bytes: snapshot.sourceBytes },
        { name: "整理稿（草稿）.md", bytes: transcriptBytes },
        { name: "导入记录.json", bytes: Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8") },
      ];
      for (const file of files) {
        await writeFile(resolveWorkspaceFile(workspace, `${stagingReference}/${file.name}`).path,
          file.bytes, { flag: "wx", mode: 0o600 });
      }
      // Another process may have completed the same content while this process was writing its staging folder.
      const appeared = await recoverImport(workspace, folder, snapshot, source);
      if (appeared) return appeared;
      resolveWorkspaceFile(workspace, stagingReference);
      resolveWorkspaceFile(workspace, folder);
      await rename(staging, target);
      published = true;
      return receipt(manifest, false);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof Error && "code" in error && ["EEXIST", "ENOTEMPTY"].includes(String(error.code))) {
        const concurrent = await recoverImport(workspace, folder, snapshot, source);
        if (concurrent) return concurrent;
      }
      throw new ApiError(503, "lexorder_im_apps_material_save", "群消息材料未能完整保存，请检查案件文件夹权限和可用空间后重试；现有材料未被覆盖。");
    } finally {
      if (stagingCreated && !published) {
        try { await rm(resolveWorkspaceFile(workspace, stagingReference).path, { recursive: true, force: true }); }
        catch { /* Leave an inaccessible staging directory instead of removing an unchecked path. */ }
      }
    }
  });
}
