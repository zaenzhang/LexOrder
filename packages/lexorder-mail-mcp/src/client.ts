import { createHash } from "node:crypto";
import { ImapFlow, type MessageAddressObject, type SearchObject } from "imapflow";
import { createTransport } from "nodemailer";
import PostalMime, { type Address, type Attachment } from "postal-mime";
import { plainMailHtml } from "./plain-html.js";
import {
  MAX_ATTACHMENT_BYTES, MAX_MAIL_BYTES, MailAccountSecretSchema, MailComposeInputSchema,
  MailMessageRefSchema, MailSearchInputSchema, MailError,
  type MailAccountSecret, type MailComposeInput, type MailConnectionResult, type MailDraftResult,
  type MailMessageRef, type MailMessageView, type MailSearchInput, type MailSearchResult, type MailSendResult,
} from "./schemas.js";

export type MailAttachmentBytes = { id: string; name: string; mimeType: string; content: Buffer };
export type MailExport = { message: MailMessageView; raw: Buffer; attachments: MailAttachmentBytes[] };
export type MailAccountResolver = (id: string) => Promise<MailAccountSecret>;

function imapConnection(account: MailAccountSecret) {
  const client = new ImapFlow({
    host: account.imap.host, port: account.imap.port, secure: account.imap.security === "tls",
    doSTARTTLS: account.imap.security === "starttls" ? true : undefined,
    auth: { user: account.username, pass: account.authorizationCode },
    clientInfo: { name: "Lexorder", version: "0.1.0" },
    logger: false, logRaw: false, disableAutoIdle: true, disableCompression: true,
    connectionTimeout: 20_000, greetingTimeout: 20_000, socketTimeout: 60_000,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
  // Connection failures also reject the active command; never log auth or server bodies.
  client.on("error", () => undefined);
  return client;
}

async function withImap<T>(account: MailAccountSecret, action: (client: ImapFlow) => Promise<T>): Promise<T> {
  const client = imapConnection(account);
  // An operation has a total lifetime as well as an inactivity timeout.
  const timer = setTimeout(() => client.close(), 120_000);
  timer.unref();
  try { await client.connect(); return await action(client); }
  catch (error) {
    if (error instanceof MailError) throw error;
    throw new MailError("mail_imap_failed", "邮箱读取失败。请检查 IMAP 服务、授权码、服务器设置与网络后重试。");
  } finally {
    clearTimeout(timer);
    // Close immediately: no IDLE/polling process is left connected after a request.
    client.close();
  }
}

function smtpConnection(account: MailAccountSecret) {
  return createTransport({
    host: account.smtp.host, port: account.smtp.port, secure: account.smtp.security === "tls",
    requireTLS: account.smtp.security === "starttls",
    auth: { user: account.username, pass: account.authorizationCode }, pool: false,
    logger: false, debug: false, connectionTimeout: 20_000, greetingTimeout: 20_000, socketTimeout: 60_000,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
    disableFileAccess: true, disableUrlAccess: true,
  });
}

export async function checkConnection(input: MailAccountSecret): Promise<MailConnectionResult> {
  const account = MailAccountSecretSchema.parse(input);
  await withImap(account, async client => { await client.list(); });
  const transport = smtpConnection(account);
  try { await transport.verify(); }
  catch { throw new MailError("mail_smtp_failed", "SMTP 登录验证失败。请检查 SMTP 服务、客户端授权码和服务器设置。"); }
  finally { transport.close(); }
  return { ok: true, imap: true, smtp: true };
}

function dateText(value: Date | string | undefined) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  return value;
}

function envelopeAddresses(values: MessageAddressObject[] | undefined) {
  return (values ?? []).flatMap(item => item.address === undefined ? [] : [{ name: item.name, address: item.address }]);
}

function parsedAddresses(values: Address[]) {
  return values.flatMap(item => item.group ?? [{ name: item.name, address: item.address }]);
}

function attachmentBuffer(attachment: Attachment) {
  if (typeof attachment.content === "string") return Buffer.from(attachment.content, attachment.encoding === "base64" ? "base64" : "utf8");
  if (attachment.content instanceof ArrayBuffer) return Buffer.from(attachment.content);
  return Buffer.from(attachment.content);
}

async function openReference(client: ImapFlow, ref: MailMessageRef) {
  const opened = await client.mailboxOpen(ref.mailbox, { readOnly: true });
  if (opened.uidValidity.toString() !== ref.uidValidity) {
    throw new MailError("mail_reference_stale", "邮箱文件夹的邮件编号已变化。请重新搜索，再选择需要的邮件。");
  }
}

async function exportFromImap(client: ImapFlow, ref: MailMessageRef): Promise<MailExport> {
  await openReference(client, ref);
  const metadata = await client.fetchOne(ref.uid, { size: true, internalDate: true }, { uid: true });
  if (!metadata) throw new MailError("mail_not_found", "这封邮件已不存在。请重新搜索。");
  if (metadata.size !== undefined && metadata.size > MAX_MAIL_BYTES) {
    throw new MailError("mail_too_large", "单封邮件超过 24 MiB，请先从邮箱客户端导出所需材料。");
  }
  const download = await client.download(ref.uid, undefined, { uid: true, maxBytes: MAX_MAIL_BYTES + 1 });
  if (!download.content) throw new MailError("mail_not_found", "邮件原文未能下载。请重新搜索后重试。");
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of download.content) {
    if (!Buffer.isBuffer(chunk) && !(chunk instanceof Uint8Array)) throw new MailError("mail_content_invalid", "邮件返回了无法读取的内容。");
    const bytes = Buffer.from(chunk);
    length += bytes.length;
    if (length > MAX_MAIL_BYTES) {
      download.content.destroy();
      throw new MailError("mail_too_large", "单封邮件超过 24 MiB，请先从邮箱客户端导出所需材料。");
    }
    chunks.push(bytes);
  }
  const raw = Buffer.concat(chunks);
  if ((raw.toString("latin1").match(/(?:^|\r?\n)Content-Type:/gi)?.length ?? 0) > 1000) {
    throw new MailError("mail_parts_limit", "这封邮件的 MIME 部件过多，请在邮箱客户端拆分导出。");
  }
  const parsed = await PostalMime.parse(raw, { attachmentEncoding: "arraybuffer", maxNestingDepth: 32,
    maxHeadersSize: 512 * 1024, forceRfc822Attachments: true, maxRfc822NestingDepth: 0 });
  if (parsed.attachments.length > 200) throw new MailError("mail_attachments_limit", "这封邮件包含超过 200 个附件，请在邮箱客户端拆分导出。");
  const attachments = parsed.attachments.map((item, index) => {
    const content = attachmentBuffer(item);
    return { id: `${index + 1}-${createHash("sha256").update(content).digest("hex").slice(0,16)}`,
      name: item.filename || `附件-${index + 1}`, mimeType: item.mimeType, content };
  });
  const message: MailMessageView = {
    ref, messageId: parsed.messageId, subject: parsed.subject ?? "（无主题）",
    from: parsedAddresses(parsed.from ? [parsed.from] : []), to: parsedAddresses(parsed.to ?? []), cc: parsedAddresses(parsed.cc ?? []),
    date: parsed.date, receivedAt: dateText(metadata.internalDate), text: parsed.text ?? (parsed.html ? plainMailHtml(parsed.html) : ""), html: parsed.html, size: raw.length,
    attachments: attachments.map(({ id, name, mimeType, content }) => ({ id, name, mimeType, size: content.length })),
  };
  return { message, raw, attachments };
}

function composeMessage(account: MailAccountSecret, input: MailComposeInput) {
  const parsed = MailComposeInputSchema.parse(input);
  if (parsed.accountId !== account.id) throw new MailError("account_mismatch", "发信账号不一致。");
  const attachments = parsed.attachments.map(item => ({ filename: item.name, contentType: item.mimeType,
    content: Buffer.from(item.contentBase64, "base64") }));
  if (attachments.reduce((total,item) => total + item.content.length, 0) > MAX_ATTACHMENT_BYTES) {
    throw new MailError("mail_attachments_too_large", "附件总大小超过 20 MiB，请缩小附件后重试。");
  }
  return { parsed, message: {
    from: { name: account.label, address: account.email }, to: parsed.to, cc: parsed.cc, bcc: parsed.bcc,
    subject: parsed.subject, text: parsed.text, html: parsed.html, attachments,
    inReplyTo: parsed.inReplyTo, references: parsed.references, disableFileAccess: true, disableUrlAccess: true,
  } };
}

export function createMailClient(resolveAccount: MailAccountResolver) {
  const account = async (id: string) => {
    const value = MailAccountSecretSchema.parse(await resolveAccount(id));
    if (value.id !== id) throw new MailError("account_mismatch", "邮箱账号不存在或已被更换。");
    return value;
  };
  return {
    async listMailboxes(accountId: string) {
      return withImap(await account(accountId), async client => (await client.list())
        .filter(item => !item.flags.has("\\Noselect"))
        .map(item => ({ path: item.path, name: item.name, specialUse: item.specialUse })));
    },
    async search(input: MailSearchInput): Promise<MailSearchResult> {
      const parsed = MailSearchInputSchema.parse(input);
      return withImap(await account(parsed.accountId), async client => {
        const opened = await client.mailboxOpen(parsed.mailbox, { readOnly: true });
        if (opened.exists === 0 || parsed.beforeUid === 1) return { messages: [], totalMatches: 0 };
        const query: SearchObject = { all: true };
        if (parsed.text) query.text = parsed.text;
        if (parsed.from) query.from = parsed.from;
        if (parsed.subject) query.subject = parsed.subject;
        if (parsed.since) query.since = new Date(`${parsed.since}T00:00:00.000Z`);
        if (parsed.before) query.before = new Date(`${parsed.before}T00:00:00.000Z`);
        if (parsed.unseen !== undefined) query.seen = !parsed.unseen;
        if (parsed.beforeUid) query.uid = `1:${parsed.beforeUid - 1}`;
        const matches = await client.search(query, { uid: true });
        if (!Array.isArray(matches)) throw new MailError("mail_search_failed", "邮箱未接受这次搜索，请缩短关键词或调整日期范围。");
        const selected = matches.sort((a,b) => b - a).slice(0, parsed.limit);
        if (!selected.length) return { messages: [], totalMatches: 0 };
        const messages: MailMessageView[] = [];
        for await (const item of client.fetch(selected, { envelope: true, internalDate: true, size: true }, { uid: true })) {
          messages.push({ ref: { accountId: parsed.accountId, mailbox: parsed.mailbox, uidValidity: opened.uidValidity.toString(), uid: item.uid },
            messageId: item.envelope?.messageId, subject: item.envelope?.subject ?? "（无主题）",
            from: envelopeAddresses(item.envelope?.from), to: envelopeAddresses(item.envelope?.to), cc: envelopeAddresses(item.envelope?.cc),
            date: dateText(item.envelope?.date), receivedAt: dateText(item.internalDate),
            text: "", attachments: [], size: item.size ?? 0 });
        }
        messages.sort((a,b) => b.ref.uid - a.ref.uid);
        return { messages, totalMatches: matches.length,
          nextBeforeUid: matches.length > selected.length ? selected.at(-1) : undefined };
      });
    },
    async read(input: MailMessageRef): Promise<MailMessageView> {
      const ref = MailMessageRefSchema.parse(input);
      return withImap(await account(ref.accountId), async client => (await exportFromImap(client, ref)).message);
    },
    async exportMessage(input: MailMessageRef, attachmentIds?: string[]): Promise<MailExport> {
      const ref = MailMessageRefSchema.parse(input);
      return withImap(await account(ref.accountId), async client => {
        const result = await exportFromImap(client, ref);
        if (attachmentIds === undefined) return result;
        if (attachmentIds.some(id => !result.attachments.some(item => item.id === id))) {
          throw new MailError("mail_attachment_missing", "选中的附件已变化，请重新打开邮件后再选择。");
        }
        return { ...result, attachments: result.attachments.filter(item => attachmentIds.includes(item.id)) };
      });
    },
    async saveDraft(input: MailComposeInput): Promise<MailDraftResult> {
      const saved = await account(input.accountId);
      const { parsed, message } = composeMessage(saved, input);
      const composer = createTransport({ streamTransport: true, buffer: true, newline: "windows", disableFileAccess: true, disableUrlAccess: true });
      const compiled = await composer.sendMail(message);
      composer.close();
      if (!Buffer.isBuffer(compiled.message)) throw new MailError("mail_draft_failed", "草稿内容生成失败。");
      if (compiled.message.length > MAX_MAIL_BYTES) throw new MailError("mail_too_large", "草稿总大小超过 24 MiB，请缩小正文或附件。");
      const source = compiled.message;
      return withImap(saved, async client => {
        const folders = await client.list();
        const mailbox = parsed.draftsMailbox ?? saved.draftsMailbox ?? folders.find(item => item.specialUse === "\\Drafts")?.path;
        if (!mailbox || !folders.some(item => item.path === mailbox && !item.flags.has("\\Noselect"))) {
          throw new MailError("mail_drafts_missing", "未找到草稿箱。请在邮箱设置指定草稿文件夹的实际名称。");
        }
        try {
          const result = await client.append(mailbox, source, ["\\Draft"]);
          if (!result) throw new Error("APPEND rejected");
          return { status: "draft_saved", mailbox, messageId: compiled.messageId,
            uid: result.uid, uidValidity: result.uidValidity?.toString() };
        } catch { throw new MailError("mail_draft_uncertain", "未能确认草稿保存结果。请先查看邮箱草稿箱，避免重复保存。", true); }
      });
    },
    async send(input: MailComposeInput): Promise<MailSendResult> {
      const saved = await account(input.accountId);
      const { parsed, message } = composeMessage(saved, input);
      if (!parsed.to.length && !parsed.cc.length && !parsed.bcc.length) throw new MailError("mail_recipient_required", "请至少填写一个收件地址。");
      const transport = smtpConnection(saved);
      try {
        const sent = await transport.sendMail(message);
        const accepted = sent.accepted;
        const rejected = sent.rejected;
        if (!accepted.length) throw new MailError("mail_recipients_rejected", "邮箱服务器未接受任何收件地址，请检查地址后重新发起发送。");
        return { status: rejected.length ? "partially_sent" : "sent", messageId: sent.messageId, accepted, rejected };
      } catch (error) {
        if (error instanceof MailError) throw error;
        const definitelyNotSent = error instanceof Error && "code" in error && ["EAUTH", "EENVELOPE", "EMESSAGE"].includes(String(error.code));
        if (definitelyNotSent) throw new MailError("mail_send_rejected", "邮箱服务器拒绝了发送，请检查授权码、收件地址和正文。");
        throw new MailError("mail_send_uncertain", "未能确认发送结果。请先在邮箱客户端核对，勿自动重发，以免重复发送。", true);
      } finally { transport.close(); }
    },
  };
}
