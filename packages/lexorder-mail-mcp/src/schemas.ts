import { z } from "zod";

export const MAX_MAIL_BYTES = 24 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const line = (max: number) => z.string().max(max).refine(value => !/[\r\n\0]/.test(value), "字段不能包含换行或空字符。");
const mailbox = line(500).min(1);
export const MailProviderSchema = z.enum(["163", "126", "qq", "aliyun", "tencent", "custom"]);
export const MailEndpointSchema = z.strictObject({
  host: z.string().min(1).max(253).regex(/^(?=.{1,253}$)[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?$/, "请输入邮箱服务器域名。"),
  port: z.number().int().min(1).max(65535),
  security: z.enum(["tls", "starttls"]).default("tls"),
});
export const MailAccountInputSchema = z.strictObject({
  id: z.uuid().optional(), label: line(120).min(1), email: z.email().max(254),
  provider: MailProviderSchema, username: line(254).min(1).optional(),
  authorizationCode: z.string().min(1).max(4096),
  imap: MailEndpointSchema.optional(), smtp: MailEndpointSchema.optional(),
  draftsMailbox: mailbox.optional(),
});
export const MailAccountSecretSchema = z.strictObject({
  id: z.uuid(), label: line(120).min(1), email: z.email().max(254), provider: MailProviderSchema,
  username: line(254).min(1), authorizationCode: z.string().min(1).max(4096),
  imap: MailEndpointSchema, smtp: MailEndpointSchema, draftsMailbox: mailbox.optional(),
  createdAt: z.iso.datetime(),
});
export const MailAccountSummarySchema = MailAccountSecretSchema.omit({ authorizationCode: true });
export const MailMessageRefSchema = z.strictObject({
  accountId: z.uuid(), mailbox, uidValidity: z.string().regex(/^[1-9]\d{0,19}$/),
  uid: z.number().int().min(1).max(4294967295),
});
export const MailSearchInputSchema = z.strictObject({
  accountId: z.uuid(), mailbox: mailbox.default("INBOX"), text: line(1000).optional(),
  from: line(254).optional(), subject: line(1000).optional(),
  since: z.iso.date().optional(), before: z.iso.date().optional(), unseen: z.boolean().optional(),
  limit: z.number().int().min(1).max(100).default(30), beforeUid: z.number().int().min(1).max(4294967295).optional(),
}).refine(value => !value.since || !value.before || value.since < value.before, "开始日期应早于截止日期（截止日不含）。");
const address = z.strictObject({ name: z.string().max(1000).optional(), address: z.string().max(1000) });
export const MailMessageViewSchema = z.strictObject({
  ref: MailMessageRefSchema, messageId: z.string().max(2000).optional(), subject: z.string().max(10000),
  from: z.array(address), to: z.array(address), cc: z.array(address),
  date: z.string().max(1000).optional(), receivedAt: z.string().max(1000).optional(),
  dateText: z.string().max(2000).optional(),
  dateStatus: z.enum(["parsed", "timezone_unknown", "unparsed", "missing"]).optional(),
  text: z.string(), html: z.string().optional(), size: z.number().int().nonnegative(),
  attachments: z.array(z.strictObject({ id: z.string(), name: z.string(), mimeType: z.string(), size: z.number().int().nonnegative(),
    byteStatus: z.enum(["original", "converted"]).optional(), sha256: z.string().regex(/^[a-f0-9]{64}$/).optional() })),
});
const outboundAttachment = z.strictObject({
  name: line(255).min(1), mimeType: line(200).min(1),
  contentBase64: z.string().max(Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4).regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/),
});
export const MailComposeInputSchema = z.strictObject({
  accountId: z.uuid(), to: z.array(z.email().max(254)).max(100).default([]),
  cc: z.array(z.email().max(254)).max(100).default([]), bcc: z.array(z.email().max(254)).max(100).default([]),
  subject: line(1000), text: z.string().max(2_000_000), html: z.string().max(2_000_000).optional(),
  attachments: z.array(outboundAttachment).max(50).default([]),
  inReplyTo: line(2000).optional(), references: z.array(line(2000)).max(100).optional(),
  draftsMailbox: mailbox.optional(),
}).refine(value => value.to.length + value.cc.length + value.bcc.length <= 100, "每封邮件最多 100 个收件地址。");
export const MailOperationSchema = z.enum(["accounts", "mailboxes", "search", "read", "import", "draft", "send"]);
export const MailSearchResultSchema = z.strictObject({
  messages: z.array(MailMessageViewSchema), totalMatches: z.number().int().nonnegative(),
  nextBeforeUid: z.number().int().positive().optional(),
});
export const MailMailboxSchema = z.strictObject({ path: z.string(), name: z.string(), specialUse: z.string().optional() });
export const MailDraftResultSchema = z.strictObject({
  status: z.literal("draft_saved"), mailbox: z.string(), messageId: z.string(),
  uid: z.number().int().positive().optional(), uidValidity: z.string().optional(),
});
export const MailSendResultSchema = z.strictObject({
  status: z.enum(["sent", "partially_sent"]), messageId: z.string(),
  accepted: z.array(z.string()), rejected: z.array(z.string()),
});
export const MailConnectionResultSchema = z.strictObject({ ok: z.literal(true), imap: z.literal(true), smtp: z.literal(true) });
export const MailImportHistorySchema = z.strictObject({
  imports: z.array(z.strictObject({ importId: z.string().regex(/^mail-[a-f0-9]{64}$/), title: z.string(),
    createdAt: z.iso.datetime(), legacy: z.boolean() })),
  nextCursor: z.string().regex(/^mail-[a-f0-9]{64}$/).nullable(),
});

export type MailProvider = z.infer<typeof MailProviderSchema>;
export type MailAccountInput = z.input<typeof MailAccountInputSchema>;
export type MailAccountSecret = z.infer<typeof MailAccountSecretSchema>;
export type MailAccountSummary = z.infer<typeof MailAccountSummarySchema>;
export type MailMessageRef = z.infer<typeof MailMessageRefSchema>;
export type MailMessageView = z.infer<typeof MailMessageViewSchema>;
export type MailSearchInput = z.input<typeof MailSearchInputSchema>;
export type MailComposeInput = z.input<typeof MailComposeInputSchema>;
export type MailOperation = z.infer<typeof MailOperationSchema>;
export type MailSearchResult = z.infer<typeof MailSearchResultSchema>;
export type MailMailbox = z.infer<typeof MailMailboxSchema>;
export type MailDraftResult = z.infer<typeof MailDraftResultSchema>;
export type MailSendResult = z.infer<typeof MailSendResultSchema>;
export type MailConnectionResult = z.infer<typeof MailConnectionResultSchema>;

export class MailError extends Error {
  constructor(readonly code: string, message: string, readonly uncertain = false) { super(message); this.name = "MailError"; }
}
