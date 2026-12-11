import { createHash } from "node:crypto";
import { ApiError } from "../../errors.js";
import { taskAttachmentBytes } from "../../task-attachment-bytes.js";
import { taskStore } from "../../task-store.js";
import type { ServerConfig } from "../../types.js";

type Original = { filename: string; size: number; sha256: string | null };

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : null;

/**
 * Which attachment is the mail itself: the team platform names it in the
 * submission (`rawPayload.original`), since a forwarded mail is an .eml
 * attachment too.
 */
export function originalOfSubmission(submission: unknown): Original | null {
  const original = record(record(record(submission)?.rawPayload)?.original);
  if (!original || typeof original.filename !== "string" || typeof original.size !== "number") return null;
  return { filename: original.filename, size: original.size, sha256: typeof original.sha256 === "string" ? original.sha256 : null };
}

/** The mail an intake task came from, as the firm's mailbox server kept it, and the project the task belongs to. */
export async function taskOriginalMail(config: ServerConfig, taskId: string): Promise<{ bytes: Uint8Array; projectId: string | null }> {
  const store = await taskStore(config);
  const task = store.getTask(taskId);
  if (!task || task.deletedAt) throw new ApiError(404, "lexorder_task_mail_missing", "找不到这个任务。");
  const original = originalOfSubmission(store.getSubmission(taskId));
  const attachment = original && task.attachments.find(item => item.filename === original.filename && item.size === original.size);
  if (!original || !attachment) throw new ApiError(409, "lexorder_task_mail_original", "这个任务没有随附原信。");
  const bytes = await taskAttachmentBytes(config, taskId, attachment.id);
  if (original.sha256 && createHash("sha256").update(bytes).digest("hex") !== original.sha256) {
    throw new ApiError(409, "lexorder_task_mail_changed", "原信与团队服务器记录的摘要不符，没有存入。");
  }
  return { bytes, projectId: task.projectId ?? null };
}
