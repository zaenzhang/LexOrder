import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import {
  CORRESPONDENCE_MAX_FILE_BYTES,
  CORRESPONDENCE_MAX_TOTAL_BYTES,
  CorrespondenceEvidenceInputSchema,
  CorrespondenceImportResultSchema,
  type CorrespondenceEvidenceInput,
} from "../../../../../packages/types/src/lexorder-correspondence";
import { EvidenceListSchema } from "../../../../../packages/types/src/lexorder-evidence";

export function correspondencePath(workspaceId: string): string {
  return "/workspaces/" + encodeURIComponent(workspaceId);
}

export function correspondenceQueryKey(client: LegalworkServerClient, ...parts: string[]) {
  return ["lexorder-correspondence", client.baseUrl, client.credentialScope, ...parts];
}

export async function readCorrespondence(client: LegalworkServerClient, workspaceId: string, importId: string, signal?: AbortSignal) {
  return CorrespondenceImportResultSchema.parse(await client.lexorder(
    correspondencePath(workspaceId) + "/correspondence/" + encodeURIComponent(importId), { signal },
  ));
}

export async function addCorrespondenceEvidence(client: LegalworkServerClient, workspaceId: string, input: CorrespondenceEvidenceInput) {
  return EvidenceListSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/correspondence/evidence", {
    method: "POST", body: CorrespondenceEvidenceInputSchema.parse(input),
  }));
}

export function checkImportFiles(files: readonly File[]): void {
  if (files.length > 40) throw new Error("一次最多导入 40 个文件，请分批导入。");
  if (files.some(file => file.size === 0)) throw new Error("文件内容为空，请重新选择。");
  if (files.some(file => file.size > CORRESPONDENCE_MAX_FILE_BYTES)) throw new Error("单个文件不能超过 24 MiB。");
  if (files.reduce((total, file) => total + file.size, 0) > CORRESPONDENCE_MAX_TOTAL_BYTES) {
    throw new Error("本批文件合计不能超过 48 MiB，请分批导入。");
  }
}

/** Read user-selected bytes only; never fetch URLs from imported message content. */
export function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("无法读取文件：" + file.name));
    reader.onabort = () => reject(new Error("文件读取已取消。"));
    reader.onload = () => {
      if (typeof reader.result !== "string") return reject(new Error("无法读取文件：" + file.name));
      const separator = reader.result.indexOf(",");
      if (separator < 0) return reject(new Error("文件编码无效：" + file.name));
      resolve(reader.result.slice(separator + 1));
    };
    reader.readAsDataURL(file);
  });
}
