import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { CorrespondenceImportHistorySchema, CorrespondenceImportResultSchema, WechatImportInputSchema, WechatReextractInputSchema, type WechatImportInput, type WechatReextractInput } from "../../../../../packages/types/src/lexorder-correspondence";
import { correspondencePath } from "../correspondence/client";

export async function listWechatImports(client: LegalworkServerClient, workspaceId: string, cursor?: string, signal?: AbortSignal) {
  return CorrespondenceImportHistorySchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/wechat/imports" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""), { signal }));
}

export async function importWechat(client: LegalworkServerClient, workspaceId: string, input: WechatImportInput) {
  return CorrespondenceImportResultSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/wechat/import", {
    method: "POST", body: WechatImportInputSchema.parse(input),
  }));
}

export async function reextractWechat(client: LegalworkServerClient, workspaceId: string, input: WechatReextractInput) {
  return CorrespondenceImportResultSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/wechat/reextract", {
    method: "POST", body: WechatReextractInputSchema.parse(input),
  }));
}
