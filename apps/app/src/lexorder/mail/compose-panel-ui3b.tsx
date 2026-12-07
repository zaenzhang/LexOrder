import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_ATTACHMENT_BYTES, type MailAccountSummary, type MailComposeInput,
} from "../../../../../packages/lexorder-mail-mcp/src/schemas";
import { CORRESPONDENCE_MAX_TEXT_LENGTH } from "../../../../../packages/types/src/lexorder-correspondence";
import { correspondenceQueryKey, fileBase64 } from "../correspondence/client";
import { ImportError, type CorrespondenceCaseProps } from "../correspondence/import-result";
import { useRetainedCorrespondenceState } from "../correspondence/use-retained-correspondence-state";
import { saveMailDraft, sendMail } from "./client";

type Attachment = { id: string; file: File };
type Fields = { to: string; cc: string; bcc: string; subject: string; text: string; attachments: Attachment[] };
type Operation = {
  id: string;
  kind: "draft" | "send";
  status: "pending" | "success" | "error";
  fingerprint: string;
  startedAt: string;
  error: Error | null;
};
type Receipt<T> = { fingerprint: string; result: T };
type ComposeState = {
  fields: Fields;
  operation: Operation | null;
  draft: Receipt<Awaited<ReturnType<typeof saveMailDraft>>> | null;
  sent: Receipt<Awaited<ReturnType<typeof sendMail>>> | null;
};
type MailViewState = { mode: "mailbox" | "eml" | "compose"; accountId: string };

function emptyCompose(): ComposeState {
  return { fields: { to: "", cc: "", bcc: "", subject: "", text: "", attachments: [] }, operation: null, draft: null, sent: null };
}

export function useMailViewUi3b({ client, workspaceId }: Pick<CorrespondenceCaseProps, "client" | "workspaceId">) {
  const { state, update } = useRetainedCorrespondenceState<MailViewState>(
    correspondenceQueryKey(client, "mail-view-ui3b", workspaceId),
    () => ({ mode: "mailbox", accountId: "" }),
  );
  return {
    ...state,
    setMode: (mode: MailViewState["mode"]) => update(current => ({ ...current, mode })),
    setAccountId: (accountId: string) => update(current => ({ ...current, accountId })),
  };
}

function splitAddresses(text: string): string[] {
  return text.split(/[\s,;，；]+/).map(value => value.trim()).filter(Boolean);
}

function fingerprint(fields: Fields): string {
  return JSON.stringify([fields.to, fields.cc, fields.bcc, fields.subject, fields.text, fields.attachments.map(item => item.id)]);
}

function checkAttachments(files: readonly File[]) {
  if (files.length > 50) throw new Error("每封邮件最多 50 个附件。");
  if (files.some(file => file.size > MAX_ATTACHMENT_BYTES)) throw new Error("单个发信附件不能超过 20 MiB。");
  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_ATTACHMENT_BYTES) throw new Error("附件合计不能超过 20 MiB，请减少附件。");
}

async function composeInput(accountId: string, fields: Fields): Promise<MailComposeInput> {
  checkAttachments(fields.attachments.map(item => item.file));
  const attachments = [];
  for (const { file } of fields.attachments) attachments.push({
    name: file.name, mimeType: file.type || "application/octet-stream", contentBase64: await fileBase64(file),
  });
  return { accountId, to: splitAddresses(fields.to), cc: splitAddresses(fields.cc), bcc: splitAddresses(fields.bcc),
    subject: fields.subject, text: fields.text, attachments };
}

export function ComposePanelUi3b({ client, workspaceId, account, onInspectMailbox }: CorrespondenceCaseProps & {
  account: MailAccountSummary;
  onInspectMailbox: () => void;
}) {
  const { state, read, update } = useRetainedCorrespondenceState<ComposeState>(
    correspondenceQueryKey(client, "mail-compose-ui3b", workspaceId, account.id), emptyCompose,
  );
  const { setAccountId: rememberAccount } = useMailViewUi3b({ client, workspaceId });
  const [fileError, setFileError] = useState<Error | null>(null);
  const recipientInput = useRef<HTMLInputElement | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const nextFocus = useRef<{ kind: "recipient" } | { kind: "attachment"; id: string | null } | null>(null);
  const { fields, operation, draft, sent } = state;
  const busy = operation?.status === "pending";
  const currentFingerprint = fingerprint(fields);
  const recipients = [...splitAddresses(fields.to), ...splitAddresses(fields.cc), ...splitAddresses(fields.bcc)];
  useLayoutEffect(() => {
    const focus = nextFocus.current;
    if (!focus) return;
    nextFocus.current = null;
    const target = focus.kind === "recipient" ? recipientInput.current
      : focus.id ? removeButtons.current.get(focus.id) ?? fileInput.current : fileInput.current;
    target?.focus();
  });

  const edit = (change: Partial<Fields>) => update(current => current.operation?.status === "pending" || current.sent
    ? current : { ...current, fields: { ...current.fields, ...change } });
  const submit = async (kind: Operation["kind"]) => {
    const snapshot = read();
    if (snapshot.operation?.status === "pending" || snapshot.sent || fileError) return;
    rememberAccount(account.id);
    const request: Operation = { id: crypto.randomUUID(), kind, status: "pending",
      fingerprint: fingerprint(snapshot.fields), startedAt: new Date().toISOString(), error: null };
    update(current => ({ ...current, operation: request }));
    try {
      const input = await composeInput(account.id, snapshot.fields);
      // File encoding may outlive a cleared connection cache; do not begin an obsolete write.
      if (read().operation?.id !== request.id) return;
      if (kind === "send" && !input.to?.length && !input.cc?.length && !input.bcc?.length) throw new Error("请填写至少一个收件邮箱地址。");
      if (kind === "draft") {
        const result = await saveMailDraft(client, workspaceId, input);
        update(current => current.operation?.id !== request.id ? current : {
          ...current, operation: { ...request, status: "success" }, draft: { fingerprint: request.fingerprint, result },
        });
      } else {
        const result = await sendMail(client, workspaceId, input);
        update(current => current.operation?.id !== request.id ? current : {
          ...current, operation: { ...request, status: "success" }, sent: { fingerprint: request.fingerprint, result },
        });
      }
    } catch (error) {
      const failure = error instanceof Error ? error : new Error("邮件操作未完成，请先核对邮箱记录。");
      update(current => current.operation?.id !== request.id ? current : { ...current, operation: { ...request, status: "error", error: failure } });
    }
  };

  return <section className="min-w-0 space-y-4 wrap-anywhere" aria-label="写邮件">
    <p className="text-sm text-[var(--lw-text-secondary)]">发件人：{account.email}。收件地址用逗号、分号或换行分隔。</p>
    <fieldset aria-busy={busy} disabled={busy || Boolean(sent)} className="min-w-0 space-y-3">
      <label className="grid min-w-0 gap-1 text-sm">收件人<Input ref={recipientInput} value={fields.to} maxLength={26000} onChange={event => edit({ to: event.currentTarget.value })} /></label>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2"><label className="grid min-w-0 gap-1 text-sm">抄送<Input value={fields.cc} maxLength={26000} onChange={event => edit({ cc: event.currentTarget.value })} /></label>
        <label className="grid min-w-0 gap-1 text-sm">密送<Input value={fields.bcc} maxLength={26000} onChange={event => edit({ bcc: event.currentTarget.value })} /></label></div>
      <label className="grid min-w-0 gap-1 text-sm">主题<Input maxLength={1000} value={fields.subject} onChange={event => edit({ subject: event.currentTarget.value })} /></label>
      <label className="grid min-w-0 gap-1 text-sm">正文<Textarea rows={8} maxLength={CORRESPONDENCE_MAX_TEXT_LENGTH} value={fields.text} onChange={event => edit({ text: event.currentTarget.value })} /></label>
      <label className="grid min-w-0 gap-1 text-sm">附件<Input ref={fileInput} type="file" multiple onChange={event => {
        const selected = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";
        setFileError(null);
        try { checkAttachments(selected); edit({ attachments: selected.map(file => ({ id: crypto.randomUUID(), file })) }); }
        catch (error) { setFileError(error instanceof Error ? error : new Error("所选附件无法读取。")); }
      }} /></label>
      {fields.attachments.length > 0 && <ul className="space-y-1 text-sm">{fields.attachments.map((item, index) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 flex-1 break-all">{item.file.name}（{(item.file.size / 1024).toFixed(1)} KiB）</span>
        <Button ref={element => { if (element) removeButtons.current.set(item.id, element); else removeButtons.current.delete(item.id); }}
          type="button" variant="ghost" size="xs" aria-label={`移除附件 ${item.file.name}`} onClick={() => {
            nextFocus.current = { kind: "attachment", id: fields.attachments[index + 1]?.id ?? fields.attachments[index - 1]?.id ?? null };
            edit({ attachments: fields.attachments.filter(attachment => attachment.id !== item.id) }); setFileError(null);
          }}>移除</Button>
      </li>)}</ul>}
      {(fileError || fields.attachments.length > 0) && <Button type="button" variant="ghost" size="sm" onClick={() => {
        nextFocus.current = { kind: "attachment", id: null };
        edit({ attachments: [] }); setFileError(null);
      }}>清空附件</Button>}
      <p className="break-words text-sm text-[var(--lw-text-secondary)]">数据去向：保存草稿 → {account.imap.host}:{account.imap.port}；发送邮件 → {account.smtp.host}:{account.smtp.port}，收件地址：{recipients.join("；") || "尚未填写"}。正文与所选附件随对应操作发往邮箱服务器。每次保存会新增一封草稿。</p>
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={Boolean(fileError)} onClick={() => void submit("draft")}>{busy && operation.kind === "draft" ? "正在保存…" : draft ? "另存一份新草稿" : "保存到邮箱草稿箱"}</Button>
        <Button type="button" disabled={Boolean(fileError)} onClick={() => void submit("send")}>{busy && operation.kind === "send" ? "正在发送…" : "发送邮件"}</Button></div>
    </fieldset>
    <ImportError error={fileError} />
    {operation && <div className="space-y-2 text-sm" aria-label="本邮箱上次操作">
      {busy && <p role="status">{operation.kind === "draft" ? "正在保存草稿" : "正在发送邮件"}。关闭窗口或切换邮箱不会取消这次操作；返回本邮箱可查看回执。</p>}
      <p className="text-[var(--lw-text-secondary)]">本次{operation.kind === "draft" ? "草稿保存" : "发信"}请求时间：<time dateTime={operation.startedAt}>{new Date(operation.startedAt).toLocaleString()}</time>。</p>
      <ImportError error={operation.error} />
      {operation.status === "error" && <p className="text-[var(--lw-text-secondary)]">可在“查找邮件”中读取文件夹并搜索草稿或发信记录，再决定是否再次提交。</p>}
      <Button type="button" variant="outline" size="sm" onClick={onInspectMailbox}>查找邮箱中的记录</Button>
    </div>}
    {draft && <p role="status" className="text-sm">
      上次草稿已保存到邮箱文件夹：{draft.result.mailbox}。
      {draft.fingerprint !== currentFingerprint ? "当前修改尚未保存。" : "该回执对应当前填写内容。"}
    </p>}
    {sent && <div role="status" className="space-y-2 text-sm">
      <p>{sent.result.status === "sent" ? "发信服务器已接收邮件。" : "邮件已向部分地址提交。"} 这不代表收件人已收妥或已读。</p>
      <p className="break-words">已接收地址：{sent.result.accepted.join("；") || "无"}</p>
      {sent.result.rejected.length > 0 && <p className="break-words">未接收地址：{sent.result.rejected.join("；")}。请核对退信与地址后另写邮件。</p>}
      <p className="break-all text-xs text-[var(--lw-text-secondary)]">邮件编号：{sent.result.messageId}</p>
      <Button type="button" variant="outline" size="sm" onClick={() => {
        nextFocus.current = { kind: "recipient" };
        setFileError(null); update(emptyCompose);
      }}>新写一封</Button>
    </div>}
  </section>;
}
