import { z } from "zod";
import { ApiError } from "../../errors.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { createMailAccounts } from "./accounts.js";
import { importMail } from "./import.js";
import { queueAutomaticChronology } from "../chronology/automatic.js";
import {
  MailComposeInputSchema, MailError, MailMessageRefSchema, MailOperationSchema,
  MailSearchInputSchema, checkConnection, createMailClient, providerPresets,
  type MailOperation,
} from "./runtime.js";
import type { CorrespondenceImportOptions } from "./materials.js";

const accountInput = z.strictObject({ accountId: z.uuid() });
const referenceInput = z.strictObject({ ref: MailMessageRefSchema });

export function correspondenceRendering(config: Pick<ServerConfig, "renderHtmlPdf">, signal?: AbortSignal): CorrespondenceImportOptions {
  const render = config.renderHtmlPdf;
  return render ? { renderTranscriptPdf: html => render({
    html, sourceUrl: "https://lexorder.invalid/local-transcript", title: "通信记录整理稿（草稿）",
  }, signal ? AbortSignal.any([signal, AbortSignal.timeout(120_000)]) : AbortSignal.timeout(120_000)) } : {};
}

/** Preserve actionable public errors without copying server responses or credentials. */
export function mailApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof MailError) return new ApiError(error.uncertain ? 502 : 422, "lexorder_" + error.code,
    error.message, { uncertain: error.uncertain });
  if (error instanceof z.ZodError) return new ApiError(400, "lexorder_mail_input", "请检查邮箱、邮件或材料参数。");
  return new ApiError(503, "lexorder_mail_unavailable", "邮箱操作未完成，请检查账号设置、网络和客户端服务状态。");
}

export function createMailService(config: ServerConfig, onMaterialChange: () => void = () => {}) {
  const accounts = createMailAccounts(config);
  const client = createMailClient(id => accounts.resolve(id));
  const writable = () => {
    if (config.readOnly) throw new ApiError(403, "server_read_only", "服务器当前只读，无法导入、写草稿或发信。");
  };
  return {
    accounts,
    providers: () => ({ providers: providerPresets }),
    async check(accountId: string) { return checkConnection(await accounts.resolve(z.uuid().parse(accountId))); },
    async execute(workspace: WorkspaceInfo, operation: MailOperation, value: unknown, signal?: AbortSignal) {
      try {
        MailOperationSchema.parse(operation);
        switch (operation) {
          case "accounts": return { accounts: await accounts.list() };
          case "mailboxes": return { mailboxes: await client.listMailboxes(accountInput.parse(value).accountId) };
          case "search": return await client.search(MailSearchInputSchema.parse(value));
          case "read": return await client.read(referenceInput.parse(value).ref);
          case "import": {
            writable();
            const { ref } = referenceInput.parse(value);
            const exported = await client.exportMessage(ref);
            const imported = await importMail(workspace, {
              rawBase64: exported.raw.toString("base64"), originalName: "原始邮件.eml", source: ref,
            }, correspondenceRendering(config, signal));
            onMaterialChange();
            queueAutomaticChronology(workspace, [imported.transcriptPath]);
            return imported;
          }
          case "draft": writable(); return await client.saveDraft(MailComposeInputSchema.parse(value));
          case "send": writable(); return await client.send(MailComposeInputSchema.parse(value));
        }
      } catch (error) { throw mailApiError(error); }
    },
  };
}
