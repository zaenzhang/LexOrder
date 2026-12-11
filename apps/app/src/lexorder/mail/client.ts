import { z } from "zod";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import {
  MailAccountInputSchema, MailAccountSummarySchema, MailComposeInputSchema,
  MailConnectionResultSchema, MailDraftResultSchema, MailMailboxSchema,
  MailMessageRefSchema, MailMessageViewSchema, MailSearchInputSchema,
  MailSearchResultSchema, MailSendResultSchema,
  MailImportHistorySchema,
  type MailAccountInput, type MailComposeInput, type MailMessageRef, type MailSearchInput,
} from "../../../../../packages/lexorder-mail-mcp/src/schemas";
import type { MailProviderPreset } from "../../../../../packages/lexorder-mail-mcp/src/providers";
import { CorrespondenceImportResultSchema, CorrespondenceImportIdSchema, MailImportInputSchema, type MailImportInput } from "../../../../../packages/types/src/lexorder-correspondence";
import { correspondencePath, correspondenceQueryKey } from "../correspondence/client";

export const mailAccountsKey = (client: LegalworkServerClient) => correspondenceQueryKey(client, "mail-accounts");
export const mailAccountStateKey = (client: LegalworkServerClient) => [...mailAccountsKey(client), "state"];
export const mailProvidersKey = (client: LegalworkServerClient) => correspondenceQueryKey(client, "mail-providers");

const AccountStateSchema = z.object({
  accounts: MailAccountSummarySchema.array(),
  mcp: z.object({ available: z.boolean(), reason: z.string().optional() }).optional(),
});

export async function getMailAccountState(client: LegalworkServerClient, signal?: AbortSignal) {
  return AccountStateSchema.parse(await client.lexorder("/mail/accounts", { signal }));
}

export async function listMailAccounts(client: LegalworkServerClient, signal?: AbortSignal) {
  return (await getMailAccountState(client, signal)).accounts;
}

export async function listMailProviders(client: LegalworkServerClient, signal?: AbortSignal) {
  const result = await client.lexorder<{ providers: MailProviderPreset[] }>("/mail/providers", { signal });
  return result.providers;
}

export async function saveMailAccount(client: LegalworkServerClient, input: MailAccountInput) {
  const result = await client.lexorder("/mail/accounts", { method: "POST", body: MailAccountInputSchema.parse(input) });
  return z.object({ account: MailAccountSummarySchema, note: z.string().optional() }).parse(result);
}

export async function removeMailAccount(client: LegalworkServerClient, accountId: string) {
  const result = await client.lexorder("/mail/accounts/" + encodeURIComponent(accountId) + "/remove", { method: "POST", body: {} });
  return z.object({ removed: z.literal(true), note: z.string().optional() }).parse(result);
}

export async function checkMailAccount(client: LegalworkServerClient, accountId: string) {
  return MailConnectionResultSchema.parse(await client.lexorder("/mail/accounts/" + encodeURIComponent(accountId) + "/check", { method: "POST", body: {} }));
}

export async function listMailboxes(client: LegalworkServerClient, workspaceId: string, accountId: string) {
  const result = await client.lexorder<{ mailboxes: unknown }>(correspondencePath(workspaceId) + "/mail/mailboxes", { method: "POST", body: { accountId } });
  return MailMailboxSchema.array().parse(result.mailboxes);
}

export async function searchMail(client: LegalworkServerClient, workspaceId: string, input: MailSearchInput) {
  return MailSearchResultSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/mail/search", {
    method: "POST", body: MailSearchInputSchema.parse(input),
  }));
}

export async function readMail(client: LegalworkServerClient, workspaceId: string, ref: MailMessageRef) {
  return MailMessageViewSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/mail/read", {
    method: "POST", body: { ref: MailMessageRefSchema.parse(ref) },
  }));
}

export async function importMail(client: LegalworkServerClient, workspaceId: string, ref: MailMessageRef) {
  return CorrespondenceImportResultSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/mail/import", {
    method: "POST", body: { ref: MailMessageRefSchema.parse(ref) },
  }));
}

export async function importEml(client: LegalworkServerClient, workspaceId: string, input: MailImportInput) {
  return CorrespondenceImportResultSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/mail/eml", {
    method: "POST", body: MailImportInputSchema.parse(input),
  }));
}

/** Files the mail an intake task came from into the task's project, like a mail imported from a mailbox. */
export async function importTaskMail(client: LegalworkServerClient, workspaceId: string, taskId: string) {
  return CorrespondenceImportResultSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/mail/task-import", {
    method: "POST", body: { taskId },
  }));
}

export async function listSavedMail(client: LegalworkServerClient, workspaceId: string, cursor: string | null = null) {
  return MailImportHistorySchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/mail/imports"
    + (cursor ? "?cursor=" + encodeURIComponent(cursor) : "")));
}

export async function reextractMail(client: LegalworkServerClient, workspaceId: string, importId: string) {
  return CorrespondenceImportResultSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/mail/reextract", {
    method: "POST", body: { importId: CorrespondenceImportIdSchema.parse(importId) },
  }));
}

export async function saveMailDraft(client: LegalworkServerClient, workspaceId: string, input: MailComposeInput) {
  const body = MailComposeInputSchema.parse(input);
  try {
    return MailDraftResultSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/mail/draft", { method: "POST", body }));
  } catch (error) {
    throw writeOutcomeError(error, "保存草稿");
  }
}

export async function sendMail(client: LegalworkServerClient, workspaceId: string, input: MailComposeInput) {
  const body = MailComposeInputSchema.parse(input);
  try {
    return MailSendResultSchema.parse(await client.lexorder(correspondencePath(workspaceId) + "/mail/send", { method: "POST", body }));
  } catch (error) {
    throw writeOutcomeError(error, "发送邮件");
  }
}

function writeOutcomeError(error: unknown, operation: "保存草稿" | "发送邮件"): Error {
  if (error instanceof LegalworkServerError && error.status < 500) return error;
  return new Error(`${operation}的结果尚不能确定。请先核对邮箱中的草稿或发信记录，再决定是否再次提交。${error instanceof Error ? "（" + error.message + "）" : ""}`, { cause: error });
}
