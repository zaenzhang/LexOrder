import { t } from "@/i18n";
import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  OaAuthKindSchema,
  OaMatterFieldSchema,
  type OaAuthKind,
  type OaBindInput,
  type OaConflict,
  type OaMappingInfo,
  type OaMatterField,
  type OaResolveInput,
  type OaSettingsInput,
  type OaSettingsView,
  type OaSyncRecord,
  type OaSyncResult,
  type OaUnmatched,
} from "../../../../../packages/types/src/lexorder-oa";
import type { MatterLedgerRow } from "../../../../../packages/types/src/lexorder-matter-ledger";
import { getLedger } from "../ledger/client";
import {
  bindOaMatter, getOaConflicts, getOaHistory, getOaSettings, getOaUnmatched,
  listOaMappings, oaQueryKey, pullOaMatters, pushOaMatter, resolveOaConflict, saveOaSettings,
} from "./client";
import { oaFieldValueText } from "./field-display-fixui3a";

const panelClass = "min-w-0 space-y-4 rounded-[var(--lw-radius-xl)] border border-[var(--lw-border)] bg-[var(--lw-surface)] p-4";
const mutedClass = "wrap-anywhere text-sm text-[var(--lw-text-secondary)]";
const fieldLabels: Record<OaMatterField, string> = {
  caseNumber: "案号", court: "法院／机构", cause: "案由", instance: "审级", judge: "承办人员",
  lawyer: "律师", parties: "当事人", procedureType: "程序类型", receivedDate: "收案日期",
  stage: "案件阶段", assignee: "经办人", internalNumber: "内部编号", archiveNumber: "归档编号",
};
const authLabels: Record<OaAuthKind, string> = {
  none: "无需鉴权", bearer: "令牌（Bearer）", basic: "用户名与密码（Basic）",
  header: "自定义请求头", signature: "简单签名（HMAC-SHA256）",
};
const statusLabels: Record<OaSyncRecord["status"], string> = {
  success: "已完成", partial: "部分完成", failed: "失败", retrying: "等待重试", skipped: "已跳过",
};
const triggerLabels: Record<OaSyncRecord["trigger"], string> = {
  manual: "手动", scheduled: "定时", change: "案件变更", retry: "重试",
};

function ErrorNote({ error }: { error: unknown }) {
  return error ? <p role="alert" className="break-words text-sm text-[var(--lw-danger)]">
    操作未完成。{error instanceof Error ? error.message : "请检查连接和填写内容后重试。"}
  </p> : null;
}

function dateText(value: string) {
  return new Date(value).toLocaleString("zh-CN");
}

function settingsDraft(value: OaSettingsView): OaSettingsInput {
  return {
    expectedRevision: value.revision,
    enabled: value.enabled, baseUrl: value.baseUrl, pushPath: value.pushPath, pullPath: value.pullPath,
    pushMethod: value.pushMethod, pushEnabled: value.pushEnabled, pullEnabled: value.pullEnabled,
    intervalMinutes: value.intervalMinutes, mappingId: value.mappingId,
    timeoutSeconds: value.timeoutSeconds, maxAttempts: value.maxAttempts,
    auth: {
      kind: value.auth.kind, username: value.auth.username, headerName: value.auth.headerName,
      keyId: value.auth.keyId, signatureHeader: value.auth.signatureHeader,
      timestampHeader: value.auth.timestampHeader, secret: "",
    },
  };
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  const id = useId();
  return <div className="flex items-center justify-between gap-4">
    <Label htmlFor={id}>{label}</Label><Switch id={id} checked={checked} onCheckedChange={onChange} />
  </div>;
}

function SettingsEditor({ client, initial, mappings, busy, onDirtyChange, onSaved }: {
  client: LegalworkServerClient; initial: OaSettingsView; mappings: OaMappingInfo[]; busy: boolean;
  onDirtyChange: (value: boolean) => void; onSaved: (value: OaSettingsView) => void;
}) {
  const [draft, setDraft] = useState(() => settingsDraft(initial));
  const authId = useId();
  const mappingId = useId();
  const methodId = useId();
  const dirty = JSON.stringify(draft) !== JSON.stringify(settingsDraft(initial));
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const save = useMutation({
    retry: false, gcTime: 0,
    mutationFn: () => saveOaSettings(client, draft),
    onSuccess: value => {
      setDraft(settingsDraft(value));
      onDirtyChange(false);
      onSaved(value);
    },
  });
  function update<Key extends keyof OaSettingsInput>(key: Key, value: OaSettingsInput[Key]) {
    save.reset();
    setDraft(current => ({ ...current, [key]: value }));
  }
  function updateAuth<Key extends keyof OaSettingsInput["auth"]>(key: Key, value: OaSettingsInput["auth"][Key]) {
    save.reset();
    setDraft(current => ({ ...current, auth: { ...current.auth, [key]: value } }));
  }
  const secretRequired = draft.auth.kind !== "none" && (draft.auth.kind !== initial.auth.kind || !initial.auth.configured);
  const secretLabel = draft.auth.kind === "bearer" ? "访问令牌" : draft.auth.kind === "basic" ? "密码"
    : draft.auth.kind === "header" ? "请求头值" : "签名密钥";
  const selectedMapping = mappings.find(item => item.id === draft.mappingId);
  return <form className={panelClass} aria-busy={save.isPending} onSubmit={event => {
    event.preventDefault();
    if (!save.isPending && !busy) save.mutate();
  }}>
    <h3 className="font-medium">连接与同步设置</h3>
    <fieldset disabled={save.isPending || busy} className="min-w-0 space-y-4">
      <Toggle label="启用 OA 连接" checked={draft.enabled} onChange={value => update("enabled", value)} />
      <label className="grid min-w-0 gap-1 text-sm">OA 服务地址<Input type="url" maxLength={2048} required={draft.enabled}
        value={draft.baseUrl} placeholder="https://oa.example.com/" onChange={event => update("baseUrl", event.currentTarget.value)} /></label>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">推送接口路径<Input maxLength={2048} value={draft.pushPath}
          required={draft.enabled} placeholder="/api/cases" onChange={event => update("pushPath", event.currentTarget.value)} /></label>
        <label className="grid min-w-0 gap-1 text-sm">拉取接口路径<Input maxLength={2048} value={draft.pullPath}
          required={draft.enabled} placeholder="/api/cases" onChange={event => update("pullPath", event.currentTarget.value)} /></label>
        <div className="grid min-w-0 gap-1 text-sm"><Label htmlFor={methodId}>推送方式</Label>
          <Select value={draft.pushMethod} onValueChange={value => {
            if (value === "POST" || value === "PUT" || value === "PATCH") update("pushMethod", value);
          }}><SelectTrigger id={methodId} className="w-full"><SelectValue /></SelectTrigger><SelectContent>
            <SelectItem value="POST">新增或同步（POST）</SelectItem><SelectItem value="PUT">完整更新（PUT）</SelectItem><SelectItem value="PATCH">部分更新（PATCH）</SelectItem>
          </SelectContent></Select>
        </div>
        <div className="grid min-w-0 gap-1 text-sm"><Label htmlFor={mappingId}>字段映射</Label>
          <Select value={draft.mappingId} onValueChange={value => {
            if (typeof value === "string" && mappings.some(item => item.id === value)) update("mappingId", value);
          }}><SelectTrigger id={mappingId} className="w-full"><SelectValue>{selectedMapping?.name ?? draft.mappingId}</SelectValue></SelectTrigger>
            <SelectContent>{mappings.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      {selectedMapping && <p className={mutedClass}>{selectedMapping.description}</p>}
      {mappings.length === 0 && <p className={mutedClass}>尚无可选字段映射，请刷新设置后重试。</p>}
      <div className="grid min-w-0 gap-1 text-sm"><Label htmlFor={authId}>鉴权方式</Label>
        <Select value={draft.auth.kind} onValueChange={value => {
          const parsed = OaAuthKindSchema.safeParse(value);
          if (parsed.success) update("auth", { ...draft.auth, kind: parsed.data, secret: "" });
        }}><SelectTrigger id={authId} className="w-full"><SelectValue>{authLabels[draft.auth.kind]}</SelectValue></SelectTrigger>
          <SelectContent>{OaAuthKindSchema.options.map(kind => <SelectItem key={kind} value={kind}>{authLabels[kind]}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {draft.auth.kind === "basic" && <label className="grid min-w-0 gap-1 text-sm">用户名<Input value={draft.auth.username}
        maxLength={500} required autoComplete="username" onChange={event => updateAuth("username", event.currentTarget.value)} /></label>}
      {draft.auth.kind === "header" && <label className="grid min-w-0 gap-1 text-sm">请求头名称<Input value={draft.auth.headerName}
        maxLength={100} required placeholder="X-API-Key" onChange={event => updateAuth("headerName", event.currentTarget.value)} /></label>}
      {draft.auth.kind === "signature" && <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <label className="grid min-w-0 gap-1 text-sm">密钥标识<Input value={draft.auth.keyId} maxLength={500}
          onChange={event => updateAuth("keyId", event.currentTarget.value)} /></label>
        <label className="grid min-w-0 gap-1 text-sm">签名请求头<Input value={draft.auth.signatureHeader} maxLength={100} required
          onChange={event => updateAuth("signatureHeader", event.currentTarget.value)} /></label>
        <label className="grid min-w-0 gap-1 text-sm">时间戳请求头<Input value={draft.auth.timestampHeader} maxLength={100} required
          onChange={event => updateAuth("timestampHeader", event.currentTarget.value)} /></label>
      </div>}
      {draft.auth.kind !== "none" && <label className="grid min-w-0 gap-1 text-sm">{secretLabel}<Input type="password" autoComplete="new-password"
        required={secretRequired} value={draft.auth.secret ?? ""} maxLength={8192}
        placeholder={secretRequired ? "请输入" + secretLabel : "已保存，留空保留现值"}
        onChange={event => updateAuth("secret", event.currentTarget.value)} />
        <span className={mutedClass}>密钥保存在当前律迹服务端的加密保管库中，读取设置时不回显。</span>
      </label>}
      <Toggle label="案件变更时自动推送，并允许手动推送" checked={draft.pushEnabled} onChange={value => update("pushEnabled", value)} />
      <Toggle label="定时拉取 OA 案件清单" checked={draft.pullEnabled} onChange={value => update("pullEnabled", value)} />
      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <label className="grid min-w-0 gap-1 text-sm">拉取间隔（分钟）<Input type="number" min={1} max={1440} step={1} required value={Number.isFinite(draft.intervalMinutes) ? draft.intervalMinutes : ""}
          onChange={event => update("intervalMinutes", event.currentTarget.valueAsNumber)} /></label>
        <label className="grid min-w-0 gap-1 text-sm">单次接口请求超时（秒）<Input type="number" min={5} max={120} step={1} required value={Number.isFinite(draft.timeoutSeconds) ? draft.timeoutSeconds : ""}
          onChange={event => update("timeoutSeconds", event.currentTarget.valueAsNumber)} /></label>
        <label className="grid min-w-0 gap-1 text-sm">最多尝试次数<Input type="number" min={1} max={8} step={1} required value={Number.isFinite(draft.maxAttempts) ? draft.maxAttempts : ""}
          onChange={event => update("maxAttempts", event.currentTarget.valueAsNumber)} /></label>
      </div>
      <p className={mutedClass}>停用定时拉取后仍可手动拉取；推送前也会拉取清单核对冲突。定时同步需要律迹服务持续运行。关闭连接后停止新的同步，已有记录和冲突保留。</p>
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!dirty}>{save.isPending ? "正在保存…" : "保存 OA 设置"}</Button>
        <Button type="button" variant="ghost" disabled={!dirty} onClick={() => {
          save.reset(); setDraft(settingsDraft(initial)); onDirtyChange(false);
        }}>撤销未保存修改</Button></div>
    </fieldset>
    <ErrorNote error={save.error} />
  </form>;
}

function WorkspaceSelect({ rows, value, onChange, disabled, label }: {
  rows: MatterLedgerRow[]; value: string; onChange: (value: string) => void; disabled: boolean; label: string;
}) {
  const id = useId();
  const selected = rows.find(row => row.workspaceId === value);
  return <div className="min-w-0 flex-1 basis-56 space-y-1 text-sm"><Label htmlFor={id}>{label}</Label>
    <Select disabled={disabled} value={selected ? selected.workspaceId : null} onValueChange={next => {
      if (typeof next === "string" && rows.some(row => row.workspaceId === next)) onChange(next);
    }}><SelectTrigger id={id} className="w-full"><SelectValue placeholder="选择案件">{selected ? selected.name + (selected.caseNumber ? " · " + selected.caseNumber : "") : undefined}</SelectValue></SelectTrigger>
      <SelectContent>{rows.map(row => <SelectItem key={row.workspaceId} value={row.workspaceId}>{row.name}{row.caseNumber ? " · " + row.caseNumber : ""}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}

function ConflictItem({ conflict, name, busy, actionRef, onResolve }: {
  conflict: OaConflict; name: string; busy: boolean;
  actionRef?: (element: HTMLButtonElement | null) => void;
  onResolve: (conflict: OaConflict, choice: OaResolveInput["choice"], trigger: HTMLButtonElement) => void;
}) {
  return <li className="space-y-3 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3">
    <div><h4 className="break-words text-sm font-medium">{name} · {fieldLabels[conflict.field]}</h4>
      <p className={mutedClass}>OA 编号：{conflict.remoteId} · {dateText(conflict.updatedAt)}</p></div>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2"><div><p className="text-sm font-medium">{conflict.state === "open" ? "律迹当前值" : "处理前的律迹值"}</p><pre aria-label={`${name}的律迹字段值`} tabIndex={0} className="max-w-full max-h-40 overflow-auto whitespace-pre-wrap break-words text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">{oaFieldValueText(conflict.field, conflict.local)}</pre></div>
      <div><p className="text-sm font-medium">拉取时的 OA 值</p><pre aria-label={`${name}的 OA 字段值`} tabIndex={0} className="max-w-full max-h-40 overflow-auto whitespace-pre-wrap break-words text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">{oaFieldValueText(conflict.field, conflict.remote)}</pre></div></div>
    <details className={mutedClass}><summary className="cursor-pointer">上次一致值</summary><pre aria-label={`${name}的上次一致值`} tabIndex={0} className="max-w-full max-h-40 overflow-auto whitespace-pre-wrap break-words outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">{oaFieldValueText(conflict.field, conflict.base)}</pre></details>
    {conflict.state === "open" ? <div className="flex flex-wrap gap-2"><Button ref={actionRef} type="button" size="sm" variant="outline" disabled={busy}
      aria-label={`${name} · ${fieldLabels[conflict.field]}：保留律迹值`} onClick={event => onResolve(conflict, "local", event.currentTarget)}>保留律迹值</Button><Button type="button" size="sm" variant="outline" disabled={busy}
      aria-label={`${name} · ${fieldLabels[conflict.field]}：采用 OA 值`} onClick={event => onResolve(conflict, "remote", event.currentTarget)}>采用 OA 值</Button></div>
      : <p className={mutedClass}>已处理：{conflict.resolution === "local" ? "保留律迹值" : conflict.resolution === "remote" ? "采用 OA 值" : "后续拉取时双方值已一致"}；这里保留处理前的冲突快照。</p>}
  </li>;
}

function UnmatchedItem({ record, rows, busy, onBind }: {
  record: OaUnmatched; rows: MatterLedgerRow[]; busy: boolean; onBind: (input: OaBindInput) => void;
}) {
  const [workspaceId, setWorkspaceId] = useState("");
  return <li className="space-y-3 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3">
    <p className="break-words text-sm font-medium">OA 编号：{record.remoteId}</p><p className={mutedClass}>{record.reason}</p>
    <p className={mutedClass}>最近读取：{dateText(record.updatedAt)}</p>
    <dl className="grid min-w-0 gap-2 text-sm sm:grid-cols-2">{OaMatterFieldSchema.options.filter(field => record.facts[field] !== undefined).map(field => <div key={field}>
      <dt className="text-[var(--lw-text-secondary)]">{fieldLabels[field]}</dt><dd className="whitespace-pre-wrap break-words">{oaFieldValueText(field, record.facts[field])}</dd>
    </div>)}</dl>
    <div className="flex flex-wrap items-end gap-3"><WorkspaceSelect rows={rows} value={workspaceId} onChange={setWorkspaceId} disabled={busy} label="关联到律迹案件" />
      <Button type="button" size="sm" variant="outline" disabled={busy || !rows.some(row => row.workspaceId === workspaceId)}
        onClick={() => onBind({ remoteId: record.remoteId, workspaceId })}>关联并合并</Button></div>
  </li>;
}

function History({ records, rows }: { records: OaSyncRecord[]; rows: MatterLedgerRow[] }) {
  if (!records.length) return <p className={mutedClass}>还没有同步记录。</p>;
  return <div role="region" aria-label="OA 同步记录" tabIndex={0} className="min-w-0 overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">
    <Table containerClassName="overflow-visible"><TableHeader><TableRow><TableHead scope="col">时间</TableHead><TableHead scope="col">操作</TableHead><TableHead scope="col">状态</TableHead><TableHead scope="col">结果</TableHead></TableRow></TableHeader>
    <TableBody>{records.map(record => <TableRow key={record.id}>
      <TableCell className="align-top">{dateText(record.at)}</TableCell>
      <TableCell className="align-top">{record.direction === "push" ? "推送" : "拉取"}<p className="text-xs text-[var(--lw-text-secondary)]">{triggerLabels[record.trigger]}{record.attempt > 0 ? " · 第 " + record.attempt + " 次" : ""}</p></TableCell>
      <TableCell className="align-top">{statusLabels[record.status]}{record.httpStatus !== undefined && <p className="text-xs">响应码 {record.httpStatus}</p>}</TableCell>
      <TableCell className="min-w-56 whitespace-normal align-top"><p className="break-words">{record.message}</p>
        {record.workspaceId && <p className="break-words text-xs text-[var(--lw-text-secondary)]">案件：{rows.find(row => row.workspaceId === record.workspaceId)?.name ?? record.workspaceId}</p>}
        {record.changedFields.length > 0 && <p className="text-xs text-[var(--lw-text-secondary)]">涉及字段：{record.changedFields.map(field => fieldLabels[field]).join("、")}</p>}
        {record.conflictCount > 0 && <p className="text-xs">冲突：{record.conflictCount} 项</p>}
        {record.nextRetryAt && <p className="text-xs">下次重试：{dateText(record.nextRetryAt)}</p>}
      </TableCell>
    </TableRow>)}</TableBody></Table></div>;
}

type ConflictFocusIntent = {
  conflictId: string;
  trigger: HTMLButtonElement;
  followingIds: string[];
  ready: boolean;
};

export type OaPresentation = "connection" | "operations";

function Settings({ client, presentation }: { client: LegalworkServerClient; presentation: OaPresentation }) {
  const operations = presentation === "operations";
  const titleId = useId();
  const queries = useQueryClient();
  const key = oaQueryKey(client);
  const [workspaceId, setWorkspaceId] = useState("");
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [notice, setNotice] = useState("");
  const conflictHeading = useRef<HTMLHeadingElement>(null);
  const conflictActions = useRef(new Map<string, HTMLButtonElement>());
  const conflictFocus = useRef<ConflictFocusIntent | null>(null);
  useEffect(() => {
    // A user who moved elsewhere while waiting owns that focus; never pull it back.
    const onFocus = (event: FocusEvent) => {
      const intent = conflictFocus.current;
      if (intent && event.target !== intent.trigger && event.target !== document.body) conflictFocus.current = null;
    };
    const onPointer = (event: PointerEvent) => {
      const intent = conflictFocus.current;
      if (intent && event.target instanceof Node && !intent.trigger.contains(event.target)) conflictFocus.current = null;
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);
  const activeRequest = useRef<AbortController | null>(null);
  const [requestRunning, setRequestRunning] = useState(false);
  const [cancelRequested, setCancelRequested] = useState(false);
  useEffect(() => () => activeRequest.current?.abort(), []);
  async function runSync<T>(action: (signal: AbortSignal) => Promise<T>): Promise<T> {
    if (activeRequest.current) throw new Error("已有 OA 操作正在处理，请等待结果或取消本次等待。");
    const controller = new AbortController();
    activeRequest.current = controller;
    setRequestRunning(true);
    setCancelRequested(false);
    try { return await action(controller.signal); }
    catch (error) {
      if (controller.signal.aborted) {
        throw new Error("已停止等待本次 OA 操作。已到达 OA 的写入可能已生效，请查看同步记录和 OA；未收到结果不表示已回滚。");
      }
      throw error;
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setRequestRunning(false);
      }
    }
  }
  const settings = useQuery({ queryKey: [...key, "settings"], queryFn: ({ signal }) => getOaSettings(client, signal), refetchOnWindowFocus: false });
  const mappings = useQuery({ queryKey: [...key, "mappings"], queryFn: ({ signal }) => listOaMappings(client, signal), refetchOnWindowFocus: false, enabled: !operations });
  const history = useQuery({ queryKey: [...key, "history"], queryFn: ({ signal }) => getOaHistory(client, signal), refetchOnWindowFocus: false, enabled: operations });
  const conflicts = useQuery({ queryKey: [...key, "conflicts"], queryFn: ({ signal }) => getOaConflicts(client, signal), refetchOnWindowFocus: false, enabled: operations });
  const unmatched = useQuery({ queryKey: [...key, "unmatched"], queryFn: ({ signal }) => getOaUnmatched(client, signal), refetchOnWindowFocus: false, enabled: operations });
  const ledger = useQuery({ queryKey: [...key, "matters"], queryFn: ({ signal }) => getLedger(client, { stage: "", assignee: "", query: "" }, signal), refetchOnWindowFocus: false, enabled: operations });
  async function refreshSync() {
    await Promise.all(["history", "conflicts", "unmatched", "matters"].map(part => queries.invalidateQueries({ queryKey: [...key, part] })));
  }
  async function afterSync(result: OaSyncResult) {
    setNotice(result.record.message);
    await refreshSync();
  }
  const push = useMutation({ retry: false, mutationFn: (id: string) => runSync(signal => pushOaMatter(client, id, signal)), onSuccess: afterSync, onError: refreshSync });
  const pull = useMutation({ retry: false, mutationFn: () => runSync(signal => pullOaMatters(client, signal)), onSuccess: afterSync, onError: refreshSync });
  const bind = useMutation({ retry: false, mutationFn: (input: OaBindInput) => runSync(signal => bindOaMatter(client, input, signal)), onSuccess: afterSync, onError: refreshSync });
  const resolve = useMutation({
    retry: false,
    mutationFn: (input: { conflict: OaConflict; choice: OaResolveInput["choice"]; name: string }) => runSync(signal => resolveOaConflict(client, input.conflict.id, {
      expectedRevision: input.conflict.revision, choice: input.choice,
    }, signal)),
    onSuccess: async (_result, input) => {
      setNotice(`${input.name} · ${fieldLabels[input.conflict.field]}：已${input.choice === "local" ? "保留律迹值" : "采用 OA 值"}，处理结果已保存。`);
      await refreshSync();
      if (conflictFocus.current?.conflictId === input.conflict.id) conflictFocus.current.ready = true;
    },
    onError: async () => { conflictFocus.current = null; await refreshSync(); },
  });
  const clearFeedback = () => {
    conflictFocus.current = null;
    setNotice("");
    push.reset(); pull.reset(); bind.reset(); resolve.reset();
  };
  const busy = push.isPending || pull.isPending || bind.isPending || resolve.isPending;
  const rows = ledger.data?.rows ?? [];
  const currentSettings = settings.data;
  const openConflicts = conflicts.data?.conflicts.filter(item => item.state === "open") ?? [];
  const resolvedConflicts = conflicts.data?.conflicts.filter(item => item.state === "resolved") ?? [];
  useEffect(() => {
    const intent = conflictFocus.current;
    if (!intent?.ready || busy || conflicts.isFetching) return;
    // Consume this intent once, even if the refresh failed; later background reads cannot focus.
    conflictFocus.current = null;
    if (!document.hasFocus() || (document.activeElement !== intent.trigger && document.activeElement !== document.body)) return;
    const remaining = conflicts.data?.conflicts.filter(item => item.state === "open" && item.id !== intent.conflictId) ?? [];
    const nextId = intent.followingIds.find(id => remaining.some(item => item.id === id)) ?? remaining[0]?.id;
    const nextAction = !conflicts.isError && !settingsDirty && nextId ? conflictActions.current.get(nextId) : undefined;
    if (nextAction && !nextAction.disabled) nextAction.focus();
    else conflictHeading.current?.focus();
  }, [busy, conflicts.data, conflicts.isFetching, conflicts.isError, settingsDirty]);
  function resolveConflict(conflict: OaConflict, choice: OaResolveInput["choice"], trigger: HTMLButtonElement) {
    clearFeedback();
    const index = openConflicts.findIndex(item => item.id === conflict.id);
    const following = [...openConflicts.slice(index + 1), ...openConflicts.slice(0, index)];
    conflictFocus.current = { conflictId: conflict.id, trigger, followingIds: following.map(item => item.id), ready: false };
    resolve.mutate({ conflict, choice, name: rows.find(row => row.workspaceId === conflict.workspaceId)?.name ?? conflict.workspaceId });
  }
  return <section aria-labelledby={titleId} className="min-w-0 space-y-5 wrap-anywhere text-[var(--lw-text-primary)]">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id={titleId} className="font-medium">{t("lexorder.oa.title")}</h2>
      <p className={mutedClass}>{t("lexorder.oa.description")}</p></div>
      <Button type="button" size="sm" variant="outline" disabled={busy || settings.isFetching || mappings.isFetching || settingsDirty} onClick={() => {
        clearFeedback();
        void queries.invalidateQueries({ queryKey: key });
      }}>刷新</Button>
    </div>
    {requestRunning && <div role="status" className="flex flex-wrap items-center gap-3">
      <p className={mutedClass}>正在处理 OA 操作；排队和分页可能需要较长时间。取消会停止等待，已到达 OA 的写入仍可能生效。</p>
      <Button type="button" size="sm" variant="outline" disabled={cancelRequested} onClick={() => {
        setCancelRequested(true);
        activeRequest.current?.abort();
      }}>{cancelRequested ? "正在取消…" : "取消本次等待"}</Button>
    </div>}
    {notice && <p role="status" className={mutedClass}>{notice}</p>}
    {(settings.isPending || !operations && mappings.isPending) && <p role="status">正在读取 OA 设置…</p>}
    <ErrorNote error={settings.error || (!operations && mappings.error)} />
    {!operations && currentSettings && mappings.data && <SettingsEditor key={currentSettings.revision} client={client} initial={currentSettings}
      mappings={mappings.data.mappings} busy={busy} onDirtyChange={setSettingsDirty} onSaved={value => {
        queries.setQueryData([...key, "settings"], value);
        clearFeedback();
        setNotice("OA 设置已保存。");
        void refreshSync();
      }} />}
    {operations && <>
    {currentSettings && <div className={panelClass}>
      <h3 className="font-medium">手动同步</h3>
      <p className={mutedClass}>数据去向：{currentSettings.baseUrl || "尚未填写 OA 服务地址"}。推送只发送所选映射中的案件字段，并先拉取清单核对冲突；拉取从此 OA 地址读取案件清单。</p>
      <p className={mutedClass}>超时设置适用于每次接口请求；一批同步最多读取 50 页。取消或连接中断后会刷新同步记录，不会自动重新提交手动操作。已有待重试推送仍按原任务继续，请以同步记录为准。</p>
      {settingsDirty && <p role="status" className={mutedClass}>设置有修改，请先保存，再按新设置同步。</p>}
      {!currentSettings.enabled && <p className={mutedClass}>连接已停用。在上方启用并保存后可执行同步。</p>}
      <div className="flex flex-wrap items-end gap-3"><WorkspaceSelect rows={rows} value={workspaceId} onChange={setWorkspaceId}
        disabled={busy || settingsDirty || ledger.isPending} label="选择要推送的案件" />
        <Button type="button" variant="outline" disabled={busy || settingsDirty || !currentSettings.enabled || !currentSettings.pushEnabled || !rows.some(row => row.workspaceId === workspaceId)}
          onClick={() => { clearFeedback(); push.mutate(workspaceId); }}>{push.isPending ? "正在推送…" : "推送一次"}</Button>
        <Button type="button" variant="outline" disabled={busy || settingsDirty || !currentSettings.enabled}
          onClick={() => { clearFeedback(); pull.mutate(); }}>{pull.isPending ? "正在拉取…" : "拉取一次"}</Button>
      </div>
      {!currentSettings.pushEnabled && <p className={mutedClass}>推送已关闭。可在上方启用案件变更推送；拉取独立可用。</p>}
      {ledger.isPending && <p role="status" className={mutedClass}>正在读取案件清单…</p>}
      {ledger.isSuccess && !rows.length && <p className={mutedClass}>当前没有可关联的案件。请先创建案件，再刷新本页。</p>}
      {!!ledger.data?.issues.length && <p className={mutedClass}>有 {ledger.data.issues.length} 个案件读取异常，请检查案件台账后刷新。</p>}
      <ErrorNote error={ledger.error || push.error || pull.error} />
    </div>}
    <div className={panelClass}><h3 ref={conflictHeading} tabIndex={-1} className="font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/40">字段冲突</h3>
      <p className={mutedClass}>选择“采用 OA 值”会更新律迹案件字段；选择“保留律迹值”保留本地内容。双方值仍保存在冲突记录中。</p>
      {conflicts.isPending && <p role="status">正在读取冲突…</p>}
      <ErrorNote error={conflicts.error || resolve.error} />
      {conflicts.isSuccess && !openConflicts.length && <p className={mutedClass}>没有待处理的字段冲突。</p>}
      <ul className="space-y-3">{openConflicts.map(conflict => <ConflictItem key={conflict.id} conflict={conflict}
        name={rows.find(row => row.workspaceId === conflict.workspaceId)?.name ?? conflict.workspaceId} busy={busy || settingsDirty}
        actionRef={element => {
          if (element) conflictActions.current.set(conflict.id, element);
          else conflictActions.current.delete(conflict.id);
        }} onResolve={resolveConflict} />)}</ul>
      {resolvedConflicts.length > 0 && <details className="space-y-3"><summary className="cursor-pointer text-sm">已处理冲突（{resolvedConflicts.length}）</summary>
        <ul className="space-y-3">{resolvedConflicts.map(conflict => <ConflictItem key={conflict.id} conflict={conflict}
          name={rows.find(row => row.workspaceId === conflict.workspaceId)?.name ?? conflict.workspaceId} busy={busy}
          onResolve={resolveConflict} />)}</ul>
      </details>}
    </div>
    <div className={panelClass}><h3 className="font-medium">待关联案件</h3>
      <p className={mutedClass}>无法唯一匹配的 OA 记录保留在这里。选择已有律迹案件后合并，字段冲突继续保留供处理。</p>
      {unmatched.isPending && <p role="status">正在读取待关联案件…</p>}
      <ErrorNote error={unmatched.error || bind.error} />
      {unmatched.isSuccess && !unmatched.data.records.length && <p className={mutedClass}>没有待关联的 OA 记录。</p>}
      <ul className="space-y-3">{unmatched.data?.records.map(record => <UnmatchedItem key={record.remoteId + "/" + record.updatedAt}
        record={record} rows={rows} busy={busy || settingsDirty} onBind={input => { clearFeedback(); bind.mutate(input); }} />)}</ul>
    </div>
    <div className={panelClass}><h3 className="font-medium">最近 20 条同步记录</h3>
      {history.isPending && <p role="status">正在读取同步记录…</p>}<ErrorNote error={history.error} />
      {history.data && <History records={history.data.records} rows={rows} />}
    </div>
    </>}
  </section>;
}

export function OaSettings({ client, presentation = "connection" }: { client: LegalworkServerClient; presentation?: OaPresentation }) {
  return <Settings key={client.baseUrl + "/" + client.credentialScope + "/" + presentation} client={client} presentation={presentation} />;
}
