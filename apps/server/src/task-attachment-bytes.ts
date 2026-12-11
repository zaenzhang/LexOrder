import { readEigenweltConnection } from "./eigenwelt-connection-store.js";
import { intakeDownloadAttachment, requireIntakeClient } from "./eigenwelt-intake.js";
import { ensureFreshPlatformToken } from "./eigenwelt-refresh.js";
import { ApiError } from "./errors.js";
import { taskStore } from "./task-store.js";
import { connectedTaskOrgId } from "./tasks-api.js";
import type { ServerConfig } from "./types.js";

/**
 * A task attachment's bytes, from this machine when they are here. An intake
 * attachment is fetched from the firm's platform the first time it is needed
 * and kept from then on, which needs the firm to be connected that one time.
 */
export async function taskAttachmentBytes(config: ServerConfig, taskId: string, attachmentId: string): Promise<Uint8Array> {
  const store = await taskStore(config);
  const cached = await store.readAttachment(taskId, attachmentId);
  if (cached) return cached;
  await ensureFreshPlatformToken(config).catch(() => null);
  const connection = await readEigenweltConnection(config);
  if (!connectedTaskOrgId(connection)) {
    throw new ApiError(409, "task_attachment_offline", "This file is still on the platform. Sign in with Eigenwelt to fetch it.");
  }
  const download = await intakeDownloadAttachment(requireIntakeClient(connection), taskId, attachmentId);
  const bytes = new Uint8Array(download.bytes);
  await store.cacheAttachment(taskId, attachmentId, bytes);
  return bytes;
}
