import { t } from "@/i18n";
import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MailProviderSchema, type MailAccountSummary, type MailProvider } from "../../../../../packages/lexorder-mail-mcp/src/schemas";
import type { MailProviderPreset } from "../../../../../packages/lexorder-mail-mcp/src/providers";
import { ImportError } from "../correspondence/import-result";
import { checkMailAccount, getMailAccountState, listMailProviders, mailAccountsKey, mailAccountStateKey, mailProvidersKey, removeMailAccount, saveMailAccount } from "./client";

type EndpointDraft = { host: string; port: string; security: "tls" | "starttls" };

function EndpointFields({ name, value, onChange, disabled }: { name: string; value: EndpointDraft; onChange: (value: EndpointDraft) => void; disabled: boolean }) {
  const securityId = useId();
  return <div className="grid min-w-0 gap-3 sm:grid-cols-3">
    <label className="grid min-w-0 gap-1 text-sm">{name} 服务器<Input required maxLength={253} value={value.host}
      onChange={event => onChange({ ...value, host: event.currentTarget.value })} /></label>
    <label className="grid min-w-0 gap-1 text-sm">{name} 端口<Input required type="number" min={1} max={65535} value={value.port}
      onChange={event => onChange({ ...value, port: event.currentTarget.value })} /></label>
    <div className="grid min-w-0 gap-1 text-sm"><Label htmlFor={securityId}>{name} 加密方式</Label>
      <Select disabled={disabled} value={value.security} onValueChange={security => {
        if (security === "tls" || security === "starttls") onChange({ ...value, security });
      }}><SelectTrigger id={securityId} className="w-full"><SelectValue>{value.security === "tls" ? "SSL/TLS" : "STARTTLS"}</SelectValue></SelectTrigger>
        <SelectContent><SelectItem value="tls">SSL/TLS</SelectItem><SelectItem value="starttls">STARTTLS</SelectItem></SelectContent>
      </Select>
    </div>
  </div>;
}

function AccountEditor({ client, providers, initial, onDone }: {
  client: LegalworkServerClient; providers: MailProviderPreset[]; initial?: MailAccountSummary; onDone: (notice?: string) => void;
}) {
  const queries = useQueryClient();
  const providerId = useId();
  const [provider, setProvider] = useState<MailProvider>(initial?.provider ?? "163");
  const [label, setLabel] = useState(initial?.label ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [username, setUsername] = useState(initial && initial.username !== initial.email ? initial.username : "");
  const [authorizationCode, setAuthorizationCode] = useState("");
  const [draftsMailbox, setDraftsMailbox] = useState(initial?.draftsMailbox ?? "");
  const [imap, setImap] = useState<EndpointDraft>({ host: initial?.imap.host ?? "", port: String(initial?.imap.port ?? 993), security: initial?.imap.security ?? "tls" });
  const [smtp, setSmtp] = useState<EndpointDraft>({ host: initial?.smtp.host ?? "", port: String(initial?.smtp.port ?? 465), security: initial?.smtp.security ?? "tls" });
  const selectedPreset = providers.find(item => item.id === provider);
  const save = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: () => saveMailAccount(client, {
      ...(initial ? { id: initial.id } : {}), label: label.trim() || email.trim(), email: email.trim(), provider,
      authorizationCode, ...(username.trim() ? { username: username.trim() } : {}),
      ...(draftsMailbox.trim() ? { draftsMailbox: draftsMailbox.trim() } : {}),
      ...(provider === "custom" ? {
        imap: { host: imap.host.trim(), port: Number(imap.port), security: imap.security },
        smtp: { host: smtp.host.trim(), port: Number(smtp.port), security: smtp.security },
      } : {}),
    }),
    onSuccess: async result => {
      setAuthorizationCode("");
      await queries.invalidateQueries({ queryKey: mailAccountsKey(client) });
      onDone(result.note || "邮箱账号已保存。");
    },
  });
  return <form aria-busy={save.isPending} className="min-w-0 space-y-4 rounded-[var(--lw-radius-xl)] border border-[var(--lw-border)] p-4"
    onSubmit={event => { event.preventDefault(); if (!save.isPending) save.mutate(); }}>
    <h3 className="font-medium">{initial ? "更新邮箱账号" : "添加邮箱账号"}</h3>
    <fieldset disabled={save.isPending} className="min-w-0 space-y-3">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1 text-sm"><Label htmlFor={providerId}>邮箱服务商</Label><Select disabled={save.isPending} value={provider} onValueChange={value => {
          const parsed = MailProviderSchema.safeParse(value);
          if (!parsed.success) return;
          if (parsed.data === "custom" && selectedPreset) {
            setImap({ ...selectedPreset.imap, port: String(selectedPreset.imap.port) });
            setSmtp({ ...selectedPreset.smtp, port: String(selectedPreset.smtp.port) });
          }
          setProvider(parsed.data);
        }}><SelectTrigger id={providerId} className="w-full"><SelectValue>{provider === "custom" ? "其他邮箱（自定义服务器）" : selectedPreset?.label ?? provider}</SelectValue></SelectTrigger>
          <SelectContent>{providers.map(item => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}
            <SelectItem value="custom">其他邮箱（自定义服务器）</SelectItem>
          </SelectContent>
        </Select></div>
        <label className="grid min-w-0 gap-1 text-sm">邮箱名称<Input autoFocus maxLength={120} value={label} placeholder="例如：工作邮箱" onChange={event => setLabel(event.currentTarget.value)} /></label>
        <label className="grid min-w-0 gap-1 text-sm">完整邮箱地址<Input required type="email" autoComplete="username" maxLength={254} value={email} onChange={event => setEmail(event.currentTarget.value)} /></label>
        <label className="grid min-w-0 gap-1 text-sm">授权码或客户端专用密码<Input required type="password" autoComplete="new-password" maxLength={4096}
          value={authorizationCode} onChange={event => setAuthorizationCode(event.currentTarget.value)} /></label>
      </div>
      {provider === "custom" ? <><EndpointFields name="IMAP" value={imap} onChange={setImap} disabled={save.isPending} /><EndpointFields name="SMTP" value={smtp} onChange={setSmtp} disabled={save.isPending} /></>
        : selectedPreset && <div className="space-y-2 text-sm text-[var(--lw-text-secondary)]">
          <p>收信服务器：{selectedPreset.imap.host}:{selectedPreset.imap.port}；发信服务器：{selectedPreset.smtp.host}:{selectedPreset.smtp.port}（SSL/TLS）。</p>
          <p>{selectedPreset.notes}</p>
          <div className="flex flex-wrap gap-3">{selectedPreset.helpUrls.map((url, index) => <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">官方设置说明 {index + 1}</a>)}</div>
        </div>}
      <details className="space-y-3 text-sm"><summary className="cursor-pointer">其他设置（可选）</summary>
        <label className="grid min-w-0 gap-1">登录用户名<Input maxLength={254} value={username} placeholder="留空时使用完整邮箱地址" onChange={event => setUsername(event.currentTarget.value)} /></label>
        <label className="grid min-w-0 gap-1">草稿文件夹<Input maxLength={500} value={draftsMailbox} placeholder="留空时由邮箱识别草稿箱" onChange={event => setDraftsMailbox(event.currentTarget.value)} /></label>
      </details>
      <p className="text-sm text-[var(--lw-text-secondary)]">账号保存在当前律迹服务端，授权码仅用于连接指定邮箱服务器。仅在执行邮件操作或检查连接时访问邮箱服务器。</p>
      <div className="flex flex-wrap gap-2"><Button type="submit">{save.isPending ? "正在保存…" : "保存账号"}</Button>
        <Button type="button" variant="ghost" onClick={() => { setAuthorizationCode(""); onDone(); }}>取消</Button></div>
    </fieldset>
    <ImportError error={save.error} />
  </form>;
}

function AccountRow({ client, account, editorOpen, onEdit, onNotice, editRef }: {
  client: LegalworkServerClient; account: MailAccountSummary; editorOpen: boolean; onEdit: () => void; onNotice: (notice: string) => void;
  editRef: (element: HTMLButtonElement | null) => void;
}) {
  const queries = useQueryClient();
  const check = useMutation({ retry: false, mutationFn: () => checkMailAccount(client, account.id) });
  const remove = useMutation({ retry: false, mutationFn: () => removeMailAccount(client, account.id),
    onSuccess: result => {
      onNotice(result.note || "邮箱账号已移除。");
      void queries.invalidateQueries({ queryKey: mailAccountsKey(client) });
    } });
  const busy = check.isPending || remove.isPending;
  return <li className="space-y-2 rounded-[var(--lw-radius-xl)] border border-[var(--lw-border)] p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0"><p className="wrap-anywhere font-medium">{account.label}</p><p className="break-all text-sm">{account.email}</p></div>
      <div className="flex flex-wrap gap-1"><Button type="button" size="sm" variant="outline" aria-label={`检查 ${account.label} 的邮箱连接`} disabled={busy} onClick={() => check.mutate()}>{check.isPending ? "正在检查…" : "检查连接"}</Button>
        <Button ref={editRef} type="button" size="sm" variant="ghost" aria-label={`更新 ${account.label} 的邮箱设置`} disabled={busy || editorOpen} onClick={onEdit}>更新设置</Button>
        <Button type="button" size="sm" variant="ghost" aria-label={`移除 ${account.label} 邮箱账号`} disabled={busy || editorOpen} onClick={() => remove.mutate()}>{remove.isPending ? "正在移除…" : "移除账号"}</Button></div>
    </div>
    <p className="break-all text-xs text-[var(--lw-text-secondary)]">数据去向：收信和草稿 → {account.imap.host}:{account.imap.port}；发信 → {account.smtp.host}:{account.smtp.port}。</p>
    {check.isSuccess && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">收信与发信连接均可用。</p>}
    <ImportError error={check.error || remove.error} />
  </li>;
}

function Settings({ client }: { client: LegalworkServerClient }) {
  const titleId = useId();
  const addButton = useRef<HTMLButtonElement | null>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const [editing, setEditing] = useState<MailAccountSummary | "new" | null>(null);
  const previousEditing = useRef(editing);
  useEffect(() => {
    const previous = previousEditing.current;
    previousEditing.current = editing;
    if (editing === null && previous !== null) {
      const target = previous === "new" ? addButton.current : editButtons.current.get(previous.id) ?? addButton.current;
      target?.focus();
    }
  }, [editing]);
  const [notice, setNotice] = useState("");
  const accounts = useQuery({ queryKey: mailAccountStateKey(client), queryFn: ({ signal }) => getMailAccountState(client, signal), refetchOnWindowFocus: false });
  const providers = useQuery({ queryKey: mailProvidersKey(client), queryFn: ({ signal }) => listMailProviders(client, signal), refetchOnWindowFocus: false });
  return <section aria-labelledby={titleId} className="min-w-0 space-y-4 wrap-anywhere">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id={titleId} className="font-medium">{t("lexorder.mail.settings")}</h2>
      <Button ref={addButton} type="button" variant="outline" size="sm" disabled={editing !== null || !providers.data} onClick={() => { setNotice(""); setEditing("new"); }}>添加邮箱账号</Button></div>
    <p className="text-sm text-[var(--lw-text-secondary)]">用于查找邮件、把原信和附件放进案件、保存邮件草稿及发信。移除账号只移除连接设置，已导入的案件材料保留。</p>
    <p className="text-sm text-[var(--lw-text-secondary)]">添加或移除后，重新进入案件会话可刷新邮箱工具。</p>
    {notice && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{notice}</p>}
    {accounts.data?.mcp?.available === false && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">会话中的邮箱工具暂不可用。{accounts.data.mcp.reason}</p>}
    {(accounts.isPending || providers.isPending) && <p role="status" className="text-sm">正在读取邮箱设置…</p>}
    <ImportError error={accounts.error || providers.error} />
    {(accounts.isError || providers.isError) && <Button type="button" size="sm" variant="outline" onClick={() => { void accounts.refetch(); void providers.refetch(); }}>重新读取</Button>}
    {editing && providers.data && <AccountEditor key={editing === "new" ? "new" : editing.id} client={client} providers={providers.data}
      initial={editing === "new" ? undefined : editing} onDone={message => { setEditing(null); if (message) setNotice(message); }} />}
    {accounts.data && <ul className="space-y-3">{accounts.data.accounts.map(account => <AccountRow key={account.id + "/" + accounts.dataUpdatedAt} client={client} account={account}
      editRef={element => { if (element) editButtons.current.set(account.id, element); else editButtons.current.delete(account.id); }}
      editorOpen={editing !== null} onEdit={() => { setNotice(""); setEditing(account); }} onNotice={message => { setNotice(message); addButton.current?.focus(); }} />)}</ul>}
    {accounts.isSuccess && !accounts.data.accounts.length && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">还没有邮箱账号。也可以在案件的“邮件”中直接导入已保存的 .eml 文件。</p>}
  </section>;
}

export function MailSettings({ client }: { client: LegalworkServerClient }) {
  return <Settings key={client.baseUrl + "/" + client.credentialScope} client={client} />;
}
