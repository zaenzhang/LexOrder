import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { CorrespondenceImportResultSchema, WechatImportInputSchema, type WechatImportInput } from "../../../../../packages/types/src/lexorder-correspondence";
import { correspondencePath } from "../correspondence/client";

export async function importWechat(client: LegalworkServerClient, workspaceId: string, input: WechatImportInput) {
  return CorrespondenceImportResultSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/wechat/import", {
    method: "POST", body: WechatImportInputSchema.parse(input),
  }));
}
