import { t } from "@/i18n";
import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type {
  MailAccountSummary, MailMessageView, MailSearchInput, MailSearchResult,
} from "../../../../../packages/lexorder-mail-mcp/src/schemas";
import { checkImportFiles, fileBase64 } from "../correspondence/client";
import { CorrespondenceImportResultView, ImportError, type CorrespondenceCaseProps } from "../correspondence/import-result";
import { importEml, importMail, listMailAccounts, listMailboxes, listSavedMail, mailAccountsKey, readMail, reextractMail, searchMail } from "./client";
import { ComposePanelUi3b, useMailViewUi3b } from "./compose-panel-ui3b";
import { MailboxErrorsUi3b } from "./mailbox-errors-ui3b";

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

function MailboxPanel({ client, workspaceId, onOpenFile, onOpenChronology, account }: AccountCaseProps) {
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
    <MailboxErrorsUi3b folderError={mailboxes.error} searchError={search.error} />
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
    {save.data && <CorrespondenceImportResultView key={save.data.importId} client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} onOpenChronology={onOpenChronology} result={save.data} />}
  </section>;
}

function SavedMailPanel({ client, workspaceId, onOpenFile, onOpenChronology }: CorrespondenceCaseProps) {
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
    {extract.data && <CorrespondenceImportResultView key={extract.data.importId} client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} onOpenChronology={onOpenChronology} result={extract.data} />}
  </section>;
}

function EmlPanel({ client, workspaceId, onOpenFile, onOpenChronology }: CorrespondenceCaseProps) {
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
    {save.data && <CorrespondenceImportResultView key={save.data.importId} client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} onOpenChronology={onOpenChronology} result={save.data} />}
    <SavedMailPanel client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} onOpenChronology={onOpenChronology} />
  </section>;
}

export function MailImportPanel(props: CorrespondenceCaseProps) {
  const accountSelectId = useId();
  const { mode, setMode, accountId, setAccountId } = useMailViewUi3b(props);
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
      <div hidden={mode !== "compose"}>
        <ComposePanelUi3b {...props} account={account} onInspectMailbox={() => setMode("mailbox")} />
      </div>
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
      {open && <MailImportPanel key={props.client.baseUrl + "/" + props.client.credentialScope + "/" + props.workspaceId} {...props}
        onOpenFile={entry => { props.onOpenFile(entry); setOpen(false); }} />}
    </DialogContent>
  </Dialog>;
}
