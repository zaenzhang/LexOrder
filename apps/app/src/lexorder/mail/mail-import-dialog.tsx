import { t } from "@/i18n";
import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_ATTACHMENT_BYTES, type MailAccountSummary, type MailComposeInput,
  type MailMessageView, type MailSearchInput, type MailSearchResult,
} from "../../../../../packages/lexorder-mail-mcp/src/schemas";
import { CORRESPONDENCE_MAX_TEXT_LENGTH } from "../../../../../packages/types/src/lexorder-correspondence";
import { checkImportFiles, fileBase64 } from "../correspondence/client";
import { CorrespondenceImportResultView, ImportError, type CorrespondenceCaseProps } from "../correspondence/import-result";
import { importEml, importMail, listMailAccounts, listMailboxes, listSavedMail, mailAccountsKey, readMail, reextractMail, saveMailDraft, searchMail, sendMail } from "./client";

type AccountCaseProps = CorrespondenceCaseProps & { account: MailAccountSummary };

function addressText(addresses: MailMessageView["from"]): string {
  return addresses.map(value => value.name ? `${value.name} <${value.address}>` : value.address).join("；");
}

function mailTimeLabel(message: MailMessageView): string {
  const raw = message.dateText || "原邮件未提供时间";
  if (message.dateStatus === "parsed") return raw;
  if (message.dateStatus === "timezone_unknown") return `${raw}（时区未知）`;
  return `${raw}（时间待核）`;
}

function useFilesChanged(workspaceId: string) {
  const queries = useQueryClient();
  return () => {
    void queries.invalidateQueries({ queryKey: ["project-files", workspaceId] });
    void queries.invalidateQueries({ queryKey: ["workspace-files", workspaceId] });
  };
}

function MailboxPanel({ client, workspaceId, onOpenFile, account }: AccountCaseProps) {
  const mailboxList = useId();
  const [mailbox, setMailbox] = useState("INBOX");
  const [text, setText] = useState("");
  const [from, setFrom] = useState("");
  const [subject, setSubject] = useState("");
  const [since, setSince] = useState("");
  const [before, setBefore] = useState("");
  const [result, setResult] = useState<MailSearchResult | null>(null);
  const [lastQuery, setLastQuery] = useState<MailSearchInput | null>(null);
  const filesChanged = useFilesChanged(workspaceId);
  const mailboxes = useMutation({ retry: false, mutationFn: () => listMailboxes(client, workspaceId, account.id) });
  const search = useMutation({
    retry: false,
    mutationFn: (input: MailSearchInput) => searchMail(client, workspaceId, input),
    onSuccess: (value, input) => setResult(previous => input.beforeUid && previous
      ? { ...value, totalMatches: previous.totalMatches, messages: [...previous.messages, ...value.messages.filter(message => !previous.messages.some(old => old.ref.uid === message.ref.uid && old.ref.uidValidity === message.ref.uidValidity))] }
      : value),
  });
  const read = useMutation({ retry: false, mutationFn: (message: MailMessageView) => readMail(client, workspaceId, message.ref) });
  const save = useMutation({ retry: false, mutationFn: (message: MailMessageView) => importMail(client, workspaceId, message.ref), onSuccess: filesChanged });
  const busy = mailboxes.isPending || search.isPending || read.isPending || save.isPending;
  const clearResults = () => { setResult(null); setLastQuery(null); search.reset(); read.reset(); save.reset(); };
  const message = read.data;
  return <section className="min-w-0 space-y-4 wrap-anywhere" aria-label="查找与导入邮件">
    <p className="text-sm text-[var(--lw-text-secondary)]">数据去向：搜索条件发往 {account.imap.host}:{account.imap.port}。选中邮件后按需读取；导入时把原信和全部附件保存到当前案件。</p>
    <form aria-busy={busy} className="space-y-3" onSubmit={event => {
      event.preventDefault();
      if (busy) return;
      const input: MailSearchInput = { accountId: account.id, mailbox: mailbox.trim(), limit: 30,
        ...(text.trim() ? { text: text.trim() } : {}), ...(from.trim() ? { from: from.trim() } : {}),
        ...(subject.trim() ? { subject: subject.trim() } : {}), ...(since ? { since } : {}), ...(before ? { before } : {}) };
      read.reset(); save.reset(); setResult(null); setLastQuery(input); search.mutate(input);
    }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">邮件文件夹<Input required maxLength={500} list={mailboxList} value={mailbox} onChange={event => { setMailbox(event.currentTarget.value); clearResults(); }} /></label>
        <div className="self-end"><Button type="button" variant="outline" onClick={() => mailboxes.mutate()}>{mailboxes.isPending ? "正在读取…" : "读取邮箱文件夹"}</Button></div>
        <datalist id={mailboxList}>{mailboxes.data?.map(item => <option key={item.path} value={item.path}>{item.name}</option>)}</datalist>
        <label className="grid min-w-0 gap-1 text-sm">全文关键词<Input maxLength={1000} value={text} onChange={event => { setText(event.currentTarget.value); clearResults(); }} /></label>
        <label className="grid min-w-0 gap-1 text-sm">发件人<Input maxLength={254} value={from} onChange={event => { setFrom(event.currentTarget.value); clearResults(); }} /></label>
        <label className="grid min-w-0 gap-1 text-sm sm:col-span-2">主题关键词<Input maxLength={1000} value={subject} onChange={event => { setSubject(event.currentTarget.value); clearResults(); }} /></label>
        <label className="grid min-w-0 gap-1 text-sm">起始日期（含）<Input type="date" value={since} onChange={event => { setSince(event.currentTarget.value); clearResults(); }} /></label>
        <label className="grid min-w-0 gap-1 text-sm">截止日期（不含）<Input type="date" value={before} onChange={event => { setBefore(event.currentTarget.value); clearResults(); }} /></label>
        <div className="sm:col-span-2"><Button type="submit">{search.isPending ? "正在搜索…" : "搜索邮件"}</Button></div>
      </fieldset>
    </form>
    <ImportError error={mailboxes.error || search.error} />
    {mailboxes.isSuccess && mailboxes.data.length === 0 && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">邮箱没有返回可选文件夹。可在上方填写文件夹名称后搜索。</p>}
    {result && <div className="space-y-2">
      <p role="status" className="text-sm text-[var(--lw-text-secondary)]">共匹配 {result.totalMatches} 封，已显示 {result.messages.length} 封。</p>
      {result.messages.length === 0 && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">没有符合条件的邮件，请调整关键词或日期范围后重新搜索。</p>}
      <ul className="space-y-2">{result.messages.map(item => <li key={`${item.ref.uidValidity}/${item.ref.uid}`}>
        <Button type="button" variant="outline" disabled={busy} className="h-auto w-full justify-start whitespace-normal py-3 text-left" onClick={() => { read.reset(); save.reset(); read.mutate(item); }}>
          <span className="grid min-w-0 gap-1"><span className="break-words font-medium">{item.subject || "（无主题）"}</span>
            <span className="break-words text-xs font-normal text-[var(--lw-text-secondary)]">{addressText(item.from) || "发件人待核"} · {mailTimeLabel(item)}</span></span>
        </Button>
      </li>)}</ul>
      {result.nextBeforeUid && lastQuery && <Button type="button" size="sm" variant="outline" disabled={busy}
        onClick={() => search.mutate({ ...lastQuery, beforeUid: result.nextBeforeUid })}>再读取 30 封</Button>}
    </div>}
    {read.isPending && <p role="status" className="text-sm">正在读取邮件…</p>}
    <ImportError error={read.error || save.error} />
    {message && <article className="min-w-0 space-y-3 rounded-[var(--lw-radius-xl)] border border-[var(--lw-border)] p-4">
      <h3 className="break-words font-medium">{message.subject || "（无主题）"}</h3>
      <dl className="space-y-1 break-words text-sm text-[var(--lw-text-secondary)]">
        <div><dt className="inline">发件人：</dt><dd className="inline">{addressText(message.from) || "待核"}</dd></div>
        <div><dt className="inline">收件人：</dt><dd className="inline">{addressText(message.to) || "未提供"}</dd></div>
        {message.cc.length > 0 && <div><dt className="inline">抄送：</dt><dd className="inline">{addressText(message.cc)}</dd></div>}
        <div><dt className="inline">邮件头原文时间：</dt><dd className="inline whitespace-pre-wrap">{mailTimeLabel(message)}</dd></div>
        {message.dateStatus === "parsed" && message.date && <div><dt className="inline">解析时间：</dt><dd className="inline">{message.date}</dd></div>}
        {message.receivedAt && <div><dt className="inline">邮箱记录的收信时间：</dt><dd className="inline">{message.receivedAt}</dd></div>}
      </dl>
      <p className="whitespace-pre-wrap break-words text-sm">{message.text || "此邮件没有可显示的纯文本正文。导入后可查看原始邮件。"}</p>
      {message.attachments.length > 0 && <ul className="list-disc space-y-1 ps-5 text-sm">{message.attachments.map(item => <li key={item.id}>
        {item.name}（{(item.size / 1024).toFixed(1)} KiB）{item.byteStatus === "converted" ? " · 已转换，须对照原始 EML" : ""}
        {item.sha256 && <span className="block break-all text-xs text-[var(--lw-text-secondary)]">SHA-256：{item.sha256}</span>}
      </li>)}</ul>}
      <Button type="button" className="h-auto min-h-9 max-w-full whitespace-normal" disabled={busy || save.isSuccess} onClick={() => save.mutate(message)}>
        {save.isPending ? "正在保存原信与附件…" : save.isSuccess ? "已存入案件" : "原信与全部附件存入案件"}
      </Button>
    </article>}
    {save.data && <CorrespondenceImportResultView key={save.data.importId} client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} result={save.data} />}
  </section>;
}

function SavedMailPanel({ client, workspaceId, onOpenFile }: CorrespondenceCaseProps) {
  const savedMailId = useId();
  const [history, setHistory] = useState<Awaited<ReturnType<typeof listSavedMail>> | null>(null);
  const [selected, setSelected] = useState("");
  const selectedMail = history?.imports.find(item => item.importId === selected);
  const filesChanged = useFilesChanged(workspaceId);
  const load = useMutation({ retry: false, mutationFn: (cursor: string | null) => listSavedMail(client, workspaceId, cursor),
    onSuccess: (value, cursor) => setHistory(previous => cursor && previous
      ? { ...value, imports: [...previous.imports, ...value.imports.filter(item => !previous.imports.some(old => old.importId === item.importId))] }
      : value) });
  const extract = useMutation({ retry: false, mutationFn: () => reextractMail(client, workspaceId, selected), onSuccess: filesChanged });
  return <section className="min-w-0 space-y-3 border-t border-[var(--lw-border)] pt-4 wrap-anywhere" aria-label="重新提取已保存的邮件">
    <h3 className="text-sm font-medium">重新提取已保存的邮件</h3>
    <p className="text-sm text-[var(--lw-text-secondary)]">从本案保存的完整 EML 重新提取正文和附件。旧材料、人工修改与已登记证据会保留；同一原件已按当前版本提取时直接打开已有结果。</p>
    <Button type="button" size="sm" variant="outline" disabled={load.isPending || extract.isPending}
      onClick={() => { setSelected(""); extract.reset(); load.mutate(null); }}>{load.isPending ? "正在读取…" : "读取已保存的邮件"}</Button>
    {load.isPending && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">正在读取已保存的邮件…</p>}
    {extract.isPending && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">正在从原始 EML 重新提取…</p>}
    {history && !load.isPending && !load.isError && history.imports.length === 0 && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">本案暂无已导入邮件。可先在上方导入 .eml 文件。</p>}
    {history && <>
      <div className="grid min-w-0 gap-1 text-sm"><Label htmlFor={savedMailId}>选择邮件</Label>
        <Select value={selected} disabled={extract.isPending} onValueChange={value => {
          if (typeof value !== "string") return;
          setSelected(value); extract.reset();
        }}><SelectTrigger id={savedMailId} className="w-full"><SelectValue>
          {selectedMail ? <>{selectedMail.title} · {selectedMail.createdAt.slice(0, 10)}{selectedMail.legacy ? " · 旧版解析" : ""}</>
            : history.imports.length ? "请选择已保存的邮件" : "本案暂无已导入邮件"}
        </SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="">{history.imports.length ? "请选择已保存的邮件" : "本案暂无已导入邮件"}</SelectItem>
            {history.imports.map(item => <SelectItem key={item.importId} value={item.importId}>
              {item.title} · {item.createdAt.slice(0, 10)}{item.legacy ? " · 旧版解析" : ""}
            </SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {history.nextCursor && <Button type="button" size="sm" variant="outline" disabled={load.isPending || extract.isPending}
        onClick={() => load.mutate(history.nextCursor)}>再读取 50 条</Button>}
      <Button type="button" className="h-auto min-h-9 max-w-full whitespace-normal" disabled={!selected || load.isPending || extract.isPending || extract.isSuccess} onClick={() => extract.mutate()}>
        {extract.isPending ? "正在重新提取…" : extract.isSuccess ? "已提取" : "从原始 EML 重新提取"}
      </Button>
    </>}
    <ImportError error={load.error || extract.error} />
    {extract.data && <CorrespondenceImportResultView key={extract.data.importId} client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} result={extract.data} />}
  </section>;
}

function EmlPanel({ client, workspaceId, onOpenFile }: CorrespondenceCaseProps) {
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<Error | null>(null);
  const filesChanged = useFilesChanged(workspaceId);
  const save = useMutation({ retry: false, mutationFn: async () => {
    if (!file) throw new Error("请选择 .eml 邮件文件。");
    checkImportFiles([file]);
    return importEml(client, workspaceId, { originalName: file.name, rawBase64: await fileBase64(file) });
  }, onSuccess: filesChanged });
  return <section className="min-w-0 space-y-4 wrap-anywhere" aria-label="导入邮件文件">
    <p className="text-sm text-[var(--lw-text-secondary)]">选择已保存的 .eml 邮件文件，正文、发件人、时间和附件一并存入当前案件。单个文件最多 24 MiB。</p>
    <label className="grid min-w-0 gap-2 text-sm">邮件文件<Input type="file" accept=".eml,message/rfc822" disabled={save.isPending} onChange={event => {
      const chosen = event.currentTarget.files?.[0];
      save.reset(); setFile(null); setFileError(null);
      if (!chosen) return;
      try { checkImportFiles([chosen]); if (!/\.eml$/i.test(chosen.name)) throw new Error("请选择 .eml 格式的原始邮件。"); setFile(chosen); }
      catch (error) { setFileError(error instanceof Error ? error : new Error("文件读取失败。")); }
    }} /></label>
    <Button type="button" disabled={!file || save.isPending || save.isSuccess} onClick={() => save.mutate()}>{save.isPending ? "正在导入…" : save.isSuccess ? "已存入案件" : "导入邮件文件"}</Button>
    <ImportError error={fileError || save.error} />
    {save.data && <CorrespondenceImportResultView key={save.data.importId} client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} result={save.data} />}
    <SavedMailPanel client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} />
  </section>;
}

function splitAddresses(text: string): string[] {
  return text.split(/[\s,;，；]+/).map(value => value.trim()).filter(Boolean);
}

function ComposePanel({ client, workspaceId, account }: AccountCaseProps) {
  const [to, setTo] = useState("");
  const [cc, setCc] = useState("");
  const [bcc, setBcc] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<Error | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const input = async (): Promise<MailComposeInput> => {
    if (files.some(file => file.size > MAX_ATTACHMENT_BYTES)) throw new Error("单个发信附件不能超过 20 MiB。");
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_ATTACHMENT_BYTES) throw new Error("附件合计不能超过 20 MiB，请减少附件。");
    const attachments = [];
    for (const file of files) attachments.push({ name: file.name, mimeType: file.type || "application/octet-stream", contentBase64: await fileBase64(file) });
    return { accountId: account.id, to: splitAddresses(to), cc: splitAddresses(cc), bcc: splitAddresses(bcc), subject, text, attachments };
  };
  const draft = useMutation({ retry: false, mutationFn: async () => saveMailDraft(client, workspaceId, await input()) });
  const send = useMutation({ retry: false, mutationFn: async () => {
    const body = await input();
    if (!body.to?.length && !body.cc?.length && !body.bcc?.length) throw new Error("请填写至少一个收件邮箱地址。");
    return sendMail(client, workspaceId, body);
  } });
  const busy = draft.isPending || send.isPending;
  const recipients = [...splitAddresses(to), ...splitAddresses(cc), ...splitAddresses(bcc)];
  return <section className="min-w-0 space-y-4 wrap-anywhere" aria-label="写邮件">
    <p className="text-sm text-[var(--lw-text-secondary)]">发件人：{account.email}。收件地址用逗号、分号或换行分隔。</p>
    <fieldset aria-busy={busy} disabled={busy || send.isSuccess} className="min-w-0 space-y-3">
      <label className="grid min-w-0 gap-1 text-sm">收件人<Input value={to} maxLength={26000} onChange={event => setTo(event.currentTarget.value)} /></label>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2"><label className="grid min-w-0 gap-1 text-sm">抄送<Input value={cc} maxLength={26000} onChange={event => setCc(event.currentTarget.value)} /></label>
        <label className="grid min-w-0 gap-1 text-sm">密送<Input value={bcc} maxLength={26000} onChange={event => setBcc(event.currentTarget.value)} /></label></div>
      <label className="grid min-w-0 gap-1 text-sm">主题<Input maxLength={1000} value={subject} onChange={event => setSubject(event.currentTarget.value)} /></label>
      <label className="grid min-w-0 gap-1 text-sm">正文<Textarea rows={8} maxLength={CORRESPONDENCE_MAX_TEXT_LENGTH} value={text} onChange={event => setText(event.currentTarget.value)} /></label>
      <label className="grid min-w-0 gap-1 text-sm">附件<Input key={fileInputKey} type="file" multiple onChange={event => {
        const selected = Array.from(event.currentTarget.files ?? []); setFileError(null); setFiles([]);
        if (selected.length > 50) return setFileError(new Error("每封邮件最多 50 个附件。"));
        if (selected.some(file => file.size > MAX_ATTACHMENT_BYTES)) return setFileError(new Error("单个发信附件不能超过 20 MiB。"));
        if (selected.reduce((sum, file) => sum + file.size, 0) > MAX_ATTACHMENT_BYTES) return setFileError(new Error("附件合计不能超过 20 MiB，请减少附件。"));
        setFiles(selected);
      }} /></label>
      {files.length > 0 && <ul className="space-y-1 text-sm">{files.map((file, index) => <li key={`${index}/${file.name}`} className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 flex-1 break-all">{file.name}（{(file.size / 1024).toFixed(1)} KiB）</span><Button type="button" variant="ghost" size="xs" aria-label={`移除附件 ${file.name}`} onClick={() => { setFiles(current => current.filter((_, position) => position !== index)); setFileInputKey(value => value + 1); }}>移除</Button>
      </li>)}</ul>}
      {(fileError || files.length > 0) && <Button type="button" variant="ghost" size="sm" onClick={() => { setFiles([]); setFileError(null); setFileInputKey(value => value + 1); }}>清空附件</Button>}
      <p className="break-words text-sm text-[var(--lw-text-secondary)]">数据去向：保存草稿 → {account.imap.host}:{account.imap.port}；发送邮件 → {account.smtp.host}:{account.smtp.port}，收件地址：{recipients.join("；") || "尚未填写"}。正文与所选附件随对应操作发往邮箱服务器。每次保存会新增一封草稿。</p>
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={Boolean(fileError)} onClick={() => { send.reset(); draft.mutate(); }}>{draft.isPending ? "正在保存…" : draft.isSuccess ? "另存一份新草稿" : "保存到邮箱草稿箱"}</Button>
        <Button type="button" disabled={Boolean(fileError)} onClick={() => { draft.reset(); send.mutate(); }}>{send.isPending ? "正在发送…" : "发送邮件"}</Button></div>
    </fieldset>
    <ImportError error={fileError || draft.error || send.error} />
    {draft.data && <p role="status" className="text-sm">已保存到邮箱草稿文件夹：{draft.data.mailbox}。</p>}
    {send.data && <div role="status" className="space-y-2 text-sm">
      <p>{send.data.status === "sent" ? "发信服务器已接收邮件。" : "邮件已向部分地址提交。"} 这不代表收件人已收妥或已读。</p>
      <p className="break-words">已接收地址：{send.data.accepted.join("；") || "无"}</p>
      {send.data.rejected.length > 0 && <p className="break-words">未接收地址：{send.data.rejected.join("；")}。请核对退信与地址后另写邮件。</p>}
      <p className="break-all text-xs text-[var(--lw-text-secondary)]">邮件编号：{send.data.messageId}</p>
      <Button type="button" variant="outline" size="sm" onClick={() => {
        setTo(""); setCc(""); setBcc(""); setSubject(""); setText(""); setFiles([]); setFileError(null); setFileInputKey(value => value + 1); draft.reset(); send.reset();
      }}>新写一封</Button>
    </div>}
  </section>;
}

function MailPanel(props: CorrespondenceCaseProps) {
  const accountSelectId = useId();
  const [mode, setMode] = useState<"mailbox" | "eml" | "compose">("mailbox");
  const [accountId, setAccountId] = useState("");
  const accounts = useQuery({ queryKey: mailAccountsKey(props.client), queryFn: ({ signal }) => listMailAccounts(props.client, signal), refetchOnWindowFocus: false });
  const account = accounts.data?.find(item => item.id === accountId) ?? (!accountId ? accounts.data?.[0] : undefined);
  return <div className="min-w-0 space-y-4 wrap-anywhere">
    <div className="flex flex-wrap gap-2" role="group" aria-label="邮件操作">
      <Button type="button" size="sm" variant="choice" aria-pressed={mode === "mailbox"} onClick={() => setMode("mailbox")}>查找邮件</Button>
      <Button type="button" size="sm" variant="choice" aria-pressed={mode === "eml"} onClick={() => setMode("eml")}>导入 .eml 文件</Button>
      <Button type="button" size="sm" variant="choice" aria-pressed={mode === "compose"} onClick={() => setMode("compose")}>写邮件</Button>
    </div>
    {mode !== "eml" && <div className="space-y-2">
      {accounts.isPending && <p role="status" className="text-sm">正在读取邮箱账号…</p>}
      <ImportError error={accounts.error} />
      {accounts.isError && <Button type="button" size="sm" variant="outline" onClick={() => void accounts.refetch()}>重新读取账号</Button>}
      {accounts.data && <div className="grid min-w-0 gap-1 text-sm"><Label htmlFor={accountSelectId}>使用邮箱</Label>
        <Select value={account?.id ?? null} onValueChange={value => { if (typeof value === "string") setAccountId(value); }}>
          <SelectTrigger id={accountSelectId} className="w-full"><SelectValue placeholder="请选择邮箱账号">{account ? `${account.label} · ${account.email}` : undefined}</SelectValue></SelectTrigger>
          <SelectContent>{accounts.data.map(item => <SelectItem key={item.id} value={item.id}>{item.label} · {item.email}</SelectItem>)}</SelectContent>
        </Select>
      </div>}
      {accounts.isSuccess && !account && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">请在“设置 → 自定义 → 邮箱账号”添加账号。已保存的邮件可通过“导入 .eml 文件”直接放进案件。</p>}
    </div>}
    {account && <div key={account.id} className="space-y-4">
      <div hidden={mode !== "mailbox"}><MailboxPanel {...props} account={account} /></div>
      <div hidden={mode !== "compose"}><ComposePanel {...props} account={account} /></div>
    </div>}
    <div hidden={mode !== "eml"}><EmlPanel {...props} /></div>
  </div>;
}

export function MailImportDialog(props: CorrespondenceCaseProps) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" size="sm" variant="ghost">{t("lexorder.mail.open")}</Button>} />
    <DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-3xl">
      <DialogHeader className="pr-8"><DialogTitle>{t("lexorder.mail.title")}</DialogTitle><DialogDescription>查找邮件、保存原信与附件，或编写邮件草稿。</DialogDescription></DialogHeader>
      {open && <MailPanel key={props.client.baseUrl + "/" + props.client.credentialScope + "/" + props.workspaceId} {...props}
        onOpenFile={entry => { props.onOpenFile(entry); setOpen(false); }} />}
    </DialogContent>
  </Dialog>;
}
