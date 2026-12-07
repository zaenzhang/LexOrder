import { useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { NotifyPlatform } from "@legalwork/types/lexorder-notify";
import type {
  AppChannelView, AppMatterSyncResult, AppMessagesImportResult, AppMessagesPreview,
  AppSettingsPatch, AppSettingsView, AppSyncContent, AppSyncItemResult,
} from "@legalwork/types/lexorder-im-apps";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  LayoutSection, LayoutSectionDescription, LayoutSectionHeader, LayoutSectionItem,
  LayoutSectionItemDescription, LayoutSectionItemHeader, LayoutSectionItemTitle, LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";
import {
  getNotifyAppsSettings, importNotifyAppMessages, isNotifyAppsSettingsConflict, notifyAppsRequestError,
  notifyAppsSettingsKey, notifyAppsText, previewNotifyAppMessages, putNotifyAppsSettings, resolveNotifyAppSync,
  syncNotifyAppMatter, testNotifyApp,
} from "./apps-client";

const platforms: NotifyPlatform[] = ["feishu", "dingtalk", "wecom"];
const platformNames: Record<NotifyPlatform, string> = { feishu: "飞书", dingtalk: "钉钉", wecom: "企业微信" };
const destinations: Record<NotifyPlatform, string> = {
  feishu: "accounts.feishu.cn（应用凭证换取令牌）、open.feishu.cn（任务、日历和群消息）",
  dingtalk: "api.dingtalk.com（应用凭证换取令牌、待办和日历）",
  wecom: "qyapi.weixin.qq.com（应用凭证换取令牌和日程）",
};
const contentOptions: { key: keyof AppSyncContent; label: string }[] = [
  { key: "deadlines", label: "已登记期限" }, { key: "hearings", label: "已登记开庭" },
  { key: "todos", label: "创建待办" }, { key: "events", label: "同步日历日程" },
];
const statusNames: Record<AppSyncItemResult["status"], string> = {
  created: "已创建", updated: "已更新", unchanged: "已保留原记录", unsupported: "平台不支持",
  failed: "未完成", uncertain: "结果待核对",
};
const displayTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short",
});

function formattedTime(value: string | null): string {
  if (!value) return "时间未提供";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? `${displayTime.format(date)}（北京时间）` : "时间未提供";
}

/** Abort on account/workspace unmount; the service keeps uncertain external writes for reconciliation. */
function useOperation() {
  const controller = useRef<AbortController | null>(null);
  const [operation, setOperation] = useState<string | null>(null);
  useEffect(() => () => { controller.current?.abort(); }, []);
  const begin = (name: string) => {
    if (controller.current) return null;
    const request = new AbortController();
    controller.current = request;
    setOperation(name);
    return request;
  };
  const finish = (request: AbortController) => {
    if (controller.current === request) controller.current = null;
    if (!request.signal.aborted) setOperation(null);
  };
  return { operation, busy: operation !== null, begin, finish };
}

type ChannelEdits = Omit<AppSettingsPatch["channel"], "platform">;

function AppChannelForm({ client, channel, revision, onSaved, onRefresh }: {
  client: LegalworkServerClient; channel: AppChannelView; revision: number;
  onSaved: (view: AppSettingsView) => Promise<void>; onRefresh: () => Promise<void>;
}) {
  const id = useId();
  const [draft, setDraft] = useState<{ revision: number; values: ChannelEdits } | null>(null);
  const [assigneeText, setAssigneeText] = useState<string | null>(null);
  const [saveConflict, setSaveConflict] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const request = useOperation();
  const edits = draft?.values ?? {};
  const values = { ...channel, ...edits, enabled: edits.enabled ?? channel.enabled };
  const content = edits.content ?? channel.content;
  const hasChanges = Object.values(edits).some(value => value !== undefined);
  const conflict = hasChanges && (saveConflict || draft?.revision !== revision);
  const clearingSecret = edits.appSecret === "";
  const name = platformNames[channel.platform];
  const secretAvailable = edits.appSecret === undefined ? channel.secretConfigured : Boolean(edits.appSecret);

  const change = (patch: ChannelEdits) => {
    if (request.busy) return;
    setDraft(previous => {
      const next = { ...previous?.values, ...patch };
      return Object.values(next).some(value => value !== undefined)
        ? { revision: previous?.revision ?? revision, values: next } : null;
    });
    setError(""); setMessage("");
  };
  const discard = () => {
    setDraft(null); setAssigneeText(null); setSaveConflict(false); setError(""); setMessage("");
  };
  const submit = async (action: "save" | "test") => {
    if (conflict) return;
    const active = request.begin(action);
    if (!active) return;
    setError(""); setMessage("");
    let activeRevision = revision;
    try {
      if (hasChanges && draft) {
        const view = await putNotifyAppsSettings(client, {
          expectedRevision: draft.revision, channel: { platform: channel.platform, ...edits },
        }, active.signal);
        if (active.signal.aborted) return;
        activeRevision = view.revision;
        setDraft(null); setAssigneeText(null); setSaveConflict(false);
        await onSaved(view);
        setMessage("设置已保存。");
      }
      if (action === "test") {
        const result = await testNotifyApp(client, { platform: channel.platform, expectedRevision: activeRevision }, active.signal);
        if (!active.signal.aborted) setMessage(result.message);
      }
    } catch (caught) {
      if (active.signal.aborted) return;
      if (isNotifyAppsSettingsConflict(caught)) {
        if (hasChanges) setSaveConflict(true);
        await onRefresh();
      }
      setError(notifyAppsRequestError(caught));
    } finally { request.finish(active); }
  };

  return <LayoutSection>
    <LayoutSectionItem className="min-w-0 wrap-anywhere">
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle>{name}自建应用</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>{channel.configured ? "应用凭证已保存。" : "请先在平台创建自建应用并填入凭证。"}</LayoutSectionItemDescription>
      </LayoutSectionItemHeader>
      <form aria-busy={request.busy} className="space-y-4" autoComplete="off" onSubmit={event => { event.preventDefault(); void submit("save"); }}>
        <fieldset disabled={request.busy} className="min-w-0 space-y-4">
          <div className="flex items-center gap-3">
            <Switch id={`${id}-enabled`} checked={values.enabled} disabled={request.busy}
              onCheckedChange={enabled => change({ enabled })} />
            <Label htmlFor={`${id}-enabled`}>启用{name}手动同步</Label>
          </div>
          {channel.platform === "wecom" ? <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor={`${id}-corp`}>CorpID（企业 ID）</Label>
              <Input id={`${id}-corp`} value={values.corpId} maxLength={256} spellCheck={false}
                onChange={event => change({ corpId: event.currentTarget.value })} /></div>
            <div className="space-y-2"><Label htmlFor={`${id}-agent`}>AgentID（应用 ID）</Label>
              <Input id={`${id}-agent`} value={values.agentId} maxLength={64} inputMode="numeric" spellCheck={false}
                onChange={event => change({ agentId: event.currentTarget.value })} /></div>
          </div> : <div className="space-y-2">
            <Label htmlFor={`${id}-app`}>{channel.platform === "feishu" ? "应用 ID（App ID）" : "应用标识（AppKey / Client ID）"}</Label>
            <Input id={`${id}-app`} value={values.appId} maxLength={256} spellCheck={false}
              onChange={event => change({ appId: event.currentTarget.value })} />
          </div>}
          <div className="space-y-2">
            <Label htmlFor={`${id}-secret`}>应用密钥（{channel.platform === "wecom" ? "Secret" : "App Secret"}）</Label>
            <Input id={`${id}-secret`} type="password" autoComplete="new-password" spellCheck={false}
              value={edits.appSecret ?? ""} maxLength={4096}
              placeholder={channel.secretConfigured ? "已保存，留空保留现有密钥" : "填入自建应用密钥"}
              onChange={event => change({ appSecret: event.currentTarget.value || undefined })} />
            {channel.secretConfigured && <Button type="button" size="sm" variant="ghost" onClick={() => change(
              clearingSecret ? { appSecret: undefined, enabled: undefined } : { appSecret: "", enabled: false },
            )}>{clearingSecret ? "撤销清除密钥" : "清除已保存的密钥"}</Button>}
            {clearingSecret && <p className="text-sm text-[var(--lw-text-secondary)]">保存后将清除密钥并停用此平台同步。</p>}
          </div>
          <fieldset className="min-w-0 space-y-2">
            <legend className="mb-2 text-sm font-medium">同步内容</legend>
            {contentOptions.filter(option => option.key !== "todos" || channel.capabilities.sendTodo.supported)
              .filter(option => option.key !== "events" || channel.capabilities.syncEvent.supported).map(option => <div key={option.key} className="flex items-center gap-3">
              <Checkbox id={`${id}-${option.key}`} checked={content[option.key]} disabled={request.busy}
                onCheckedChange={checked => change({ content: { ...content, [option.key]: checked } })} />
              <Label htmlFor={`${id}-${option.key}`}>{option.label}</Label>
            </div>)}
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor={`${id}-calendar`}>目标日历 ID</Label>
            <Input id={`${id}-calendar`} value={values.calendarId} maxLength={512} spellCheck={false}
              onChange={event => change({ calendarId: event.currentTarget.value })} />
            <p className="text-xs text-[var(--lw-text-secondary)]">飞书须填写应用可写的日历；钉钉可填 primary。企业微信日历可留空，但须填写日程管理员 UserID，以便成员查看。</p>
          </div>
          {channel.platform !== "feishu" && <div className="space-y-2">
            <Label htmlFor={`${id}-operator`}>{channel.platform === "dingtalk" ? "操作人 unionId" : "日程管理员 UserID"}</Label>
            <Input id={`${id}-operator`} value={values.operatorId} maxLength={256} spellCheck={false}
              onChange={event => change({ operatorId: event.currentTarget.value })} />
          </div>}
          <div className="space-y-2">
            <Label htmlFor={`${id}-assignees`}>{channel.platform === "feishu" ? "待办负责人 open_id" : channel.platform === "dingtalk" ? "待办负责人 unionId" : "日程参与人 UserID"}</Label>
            <Input id={`${id}-assignees`} value={assigneeText ?? values.assigneeIds.join("，")} maxLength={6000} spellCheck={false}
              placeholder="多个人员编号用逗号分隔" onChange={event => {
                const text = event.currentTarget.value;
                setAssigneeText(text);
                change({ assigneeIds: text.split(/[,，\s]+/u).filter(Boolean) });
              }} />
            {channel.platform === "wecom" && <p className="text-xs text-[var(--lw-text-secondary)]">明确填写时才同步管理参与人；留空时不改变平台已有参与人。</p>}
          </div>
          {channel.platform === "dingtalk" && <div className="space-y-2">
            <Label htmlFor={`${id}-detail`}>待办详情页 HTTP(S) 地址</Label>
            <Input id={`${id}-detail`} type="url" value={values.detailUrl} maxLength={2048} spellCheck={false}
              placeholder="填写实际可访问的业务详情页" onChange={event => change({ detailUrl: event.currentTarget.value })} />
          </div>}
          {channel.capabilities.readGroupMessages.supported && <div className="space-y-2">
            <Label htmlFor={`${id}-group`}>默认读取群 ID</Label>
            <Input id={`${id}-group`} value={values.groupId} maxLength={512} spellCheck={false}
              onChange={event => change({ groupId: event.currentTarget.value })} />
          </div>}
          <div className="space-y-1 text-sm text-[var(--lw-text-secondary)]">
            <p>待办：{channel.capabilities.sendTodo.detail}</p>
            <p>日历：{channel.capabilities.syncEvent.detail}</p>
            <p>群消息：{channel.capabilities.readGroupMessages.detail}</p>
          </div>
          <p className="break-all text-xs text-[var(--lw-text-secondary)]">数据去向：{destinations[channel.platform]}。</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={request.busy || conflict || !hasChanges}>
              {notifyAppsText(request.operation === "save" ? "lexorder.im_apps.working" : "lexorder.im_apps.save")}</Button>
            <Button type="button" variant="outline" disabled={request.busy || conflict || !secretAvailable}
              onClick={() => void submit("test")}>{notifyAppsText(request.operation === "test" ? "lexorder.im_apps.working"
                : hasChanges ? "lexorder.im_apps.save_test" : "lexorder.im_apps.test")}</Button>
            {hasChanges && <Button type="button" variant="ghost" disabled={request.busy} onClick={discard}>{notifyAppsText("lexorder.im_apps.discard")}</Button>}
          </div>
        </fieldset>
        {conflict && <div role="alert" className="space-y-2 text-sm text-[var(--lw-text-secondary)]">
          <p>服务器设置已有变更，本页编辑仍保留，尚未覆盖新版本。请刷新并核对；放弃本页修改后可基于最新设置重新编辑。</p>
          <p>已保存：{channel.enabled ? "已启用" : "已停用"}；日历：{channel.calendarId || "未填写"}；密钥：{channel.secretConfigured ? "已配置" : "未配置"}。</p>
          <Button type="button" variant="outline" disabled={request.busy} onClick={() => void onRefresh()}>{notifyAppsText("lexorder.im_apps.refresh")}</Button>
        </div>}
        <p className="text-xs text-[var(--lw-text-secondary)]">测试连接只验证应用访问凭证，不发送消息、不创建待办或日程；具体能力还需平台权限及可见范围。</p>
        {error && <p role="alert" className="wrap-anywhere text-sm text-destructive">{error}</p>}
        {message && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{message}</p>}
      </form>
    </LayoutSectionItem>
  </LayoutSection>;
}

function AppsSettings({ client, platform }: { client: LegalworkServerClient; platform?: NotifyPlatform }) {
  const cache = useQueryClient();
  const queryKey = notifyAppsSettingsKey(client);
  const query = useQuery({ queryKey, queryFn: ({ signal }) => getNotifyAppsSettings(client, signal) });
  const view = query.data;
  const saved = async (view: AppSettingsView) => { await cache.cancelQueries({ queryKey }); cache.setQueryData(queryKey, view); };
  const refresh = async () => { await query.refetch(); };
  return <LayoutSection>
    <LayoutSectionHeader>
      <LayoutSectionTitle>{notifyAppsText("lexorder.im_apps.title")}</LayoutSectionTitle>
      <LayoutSectionDescription>在飞书、钉钉或企业微信创建应用后，可从案件首页手动同步待办、期限和开庭日程，并读取平台允许的群消息。</LayoutSectionDescription>
      <LayoutSectionDescription>同步时会发送案件名称、事项标题、时间及指定人员编号；不上传案件文件。此处设置不会启动定时同步。</LayoutSectionDescription>
      {query.data && <LayoutSectionDescription>{query.data.vaultNotice}</LayoutSectionDescription>}
    </LayoutSectionHeader>
    {query.isPending && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">正在读取自建应用设置…</p>}
    {query.isError && <LayoutSectionItem className="min-w-0 wrap-anywhere"><p role="alert" className="wrap-anywhere text-sm text-destructive">{notifyAppsRequestError(query.error)}</p>
      <Button type="button" variant="outline" onClick={() => void query.refetch()}>{notifyAppsText("lexorder.im_apps.reload")}</Button></LayoutSectionItem>}
    {view ? view.channels.filter(channel => !platform || channel.platform === platform).map(channel => <AppChannelForm key={channel.platform} client={client} channel={channel}
      revision={view.revision} onSaved={saved} onRefresh={refresh} />) : null}
  </LayoutSection>;
}

export function NotifyAppsSection({ client, platform }: { client: LegalworkServerClient; platform?: NotifyPlatform }) {
  return <AppsSettings key={`${client.baseUrl}:${client.credentialScope}:${platform}`} client={client} platform={platform} />;
}

function SyncResultRow({ item, busy, onResolve }: {
  item: AppSyncItemResult; busy: boolean; onResolve: (item: AppSyncItemResult, remoteId: string | null) => Promise<void>;
}) {
  const id = useId();
  const [remoteId, setRemoteId] = useState("");
  const failedExistingEvent = item.status === "failed" && item.operation === "event" && Boolean(item.remoteId);
  const canResolve = item.status === "uncertain" || failedExistingEvent;
  return <div className="space-y-2 border-b border-[var(--lw-border)] py-3 last:border-b-0">
    <p className="text-sm font-medium">{item.title} · {item.operation === "todo" ? "待办" : "日历"} · {statusNames[item.status]}</p>
    <p className="text-sm text-[var(--lw-text-secondary)]">{item.message}</p>
    {item.remoteId && <p className="break-all text-xs text-[var(--lw-text-secondary)]">平台记录 ID：{item.remoteId}</p>}
    {canResolve && <div className="space-y-2">
      {failedExistingEvent && <p className="text-sm text-[var(--lw-text-secondary)]">请核对平台原日程。若仍存在，可填入原 ID 或正确 ID 重新关联；若已删除，选择“平台无此记录，下次重试”后再次同步即可重建。</p>}
      <Label htmlFor={id}>已在平台找到的记录 ID</Label>
      <Input id={id} value={remoteId} onChange={event => setRemoteId(event.currentTarget.value)} disabled={busy} maxLength={512} spellCheck={false} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={busy || !remoteId.trim()}
          onClick={() => void onResolve(item, remoteId.trim())}>关联平台记录</Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy}
          onClick={() => void onResolve(item, null)}>平台无此记录，下次重试</Button>
      </div>
    </div>}
  </div>;
}

function beijingInstant(value: string): string | undefined {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(value)) throw new Error("请填写完整的查询时间。");
  const date = new Date(`${value}:00+08:00`);
  if (!Number.isFinite(date.getTime())) throw new Error("查询时间无效，请重新选择。");
  return date.toISOString();
}

function MatterAppChannel({ client, workspaceId, channel, revision, onRefresh }: {
  client: LegalworkServerClient; workspaceId: string; channel: AppChannelView; revision: number; onRefresh: () => Promise<void>;
}) {
  const id = useId();
  const request = useOperation();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [syncResult, setSyncResult] = useState<AppMatterSyncResult | null>(null);
  const [groupId, setGroupId] = useState(channel.groupId);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [preview, setPreview] = useState<AppMessagesPreview | null>(null);
  const [imported, setImported] = useState<AppMessagesImportResult | null>(null);
  const [pageNumber, setPageNumber] = useState(0);
  const operationInput = { platform: channel.platform, expectedRevision: revision };
  const clearPreview = () => { setPreview(null); setImported(null); setPageNumber(0); setError(""); setMessage(""); };

  const perform = async (name: string, write: boolean, work: (signal: AbortSignal) => Promise<void>) => {
    const active = request.begin(name);
    if (!active) return;
    setError(""); setMessage("");
    try { await work(active.signal); }
    catch (caught) {
      if (!active.signal.aborted) {
        setError(notifyAppsRequestError(caught, write));
        if (isNotifyAppsSettingsConflict(caught)) await onRefresh();
      }
    } finally { request.finish(active); }
  };
  const sync = () => perform("sync", true, async signal => {
    setSyncResult(null);
    const result = await syncNotifyAppMatter(client, workspaceId, operationInput, signal);
    if (!signal.aborted) setSyncResult(result);
  });
  const resolve = (item: AppSyncItemResult, remoteId: string | null) => perform("resolve", false, async signal => {
    const result = await resolveNotifyAppSync(client, workspaceId, { ...operationInput,
      sourceId: item.sourceId, operation: item.operation, remoteId }, signal);
    if (!signal.aborted) {
      const notice = remoteId !== null && item.operation === "event"
        ? `${result.message}请再次同步，以当前案件内容更新该日程。` : result.message;
      setMessage(notice);
      setSyncResult(current => current ? { ...current, items: current.items.map<AppSyncItemResult>(row => {
        if (row.sourceId !== item.sourceId || row.operation !== item.operation) return row;
        return { sourceId: row.sourceId, title: row.title, operation: row.operation,
          status: remoteId === null ? "failed" : "unchanged", message: notice,
          ...(remoteId === null ? {} : { remoteId }) };
      }) } : null);
    }
  });
  const readMessages = (nextPage: boolean) => {
    let startAt: string | undefined;
    let endAt: string | undefined;
    try {
      startAt = beijingInstant(startTime); endAt = beijingInstant(endTime);
      if (startAt && endAt && startAt >= endAt) { setError("查询结束时间须晚于开始时间。"); return; }
    } catch { setError("查询时间无效，请重新选择北京时间的开始和结束时间。"); return; }
    const pageToken = nextPage && preview?.status === "ok" ? preview.value.nextPageToken : null;
    if (nextPage && !pageToken) return;
    return perform("preview", false, async signal => {
      if (!nextPage) { setPreview(null); setImported(null); setPageNumber(0); }
      const result = await previewNotifyAppMessages(client, workspaceId, { ...operationInput,
        groupId: groupId.trim(), pageSize: 50, ...(startAt ? { startAt } : {}), ...(endAt ? { endAt } : {}),
        ...(pageToken ? { pageToken } : {}),
      }, signal);
      if (!signal.aborted) { setPreview(result); setImported(null); setPageNumber(current => nextPage ? current + 1 : 1); }
    });
  };
  const importPage = () => {
    if (preview?.status !== "ok") return;
    const snapshotId = preview.value.snapshotId;
    return perform("import", false, async signal => {
      const result = await importNotifyAppMessages(client, workspaceId, { ...operationInput, snapshotId }, signal);
      if (!signal.aborted) setImported(result);
    });
  };

  return <LayoutSection>
    <LayoutSectionItem className="min-w-0 wrap-anywhere">
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle>{notifyAppsText("lexorder.im_apps.matter_sync_title", { platform: platformNames[channel.platform] })}</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>同步今天至未来 30 天内已登记的期限和开庭。仅有日期的期限按原记录时区当天零时至次日零时建立日程，未提供时区时使用北京时间；不会重新计算法律期限。</LayoutSectionItemDescription>
      </LayoutSectionItemHeader>
      <p className="text-sm text-[var(--lw-text-secondary)]">待办保留发送时的快照；后续变更会在结果中提示。日程再次同步时更新原记录。同步范围由设置中的选项决定。</p>
      <p className="break-all text-xs text-[var(--lw-text-secondary)]">数据去向：{destinations[channel.platform]}。将发送本案名称、事项标题、日期和指定人员编号。</p>
      {!channel.configured && <p className="text-sm text-[var(--lw-text-secondary)]">请先到设置的“企业自建应用”保存应用凭证。</p>}
      {channel.configured && !channel.enabled && <p className="text-sm text-[var(--lw-text-secondary)]">此平台尚未启用手动同步，请先在设置中启用。</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={request.busy || !channel.configured || !channel.enabled} onClick={() => void sync()}>
          {notifyAppsText(request.operation === "sync" ? "lexorder.im_apps.working" : "lexorder.im_apps.sync")}
        </Button>
        <Button type="button" variant="outline" disabled={request.busy} onClick={() => void onRefresh()}>{notifyAppsText("lexorder.im_apps.refresh")}</Button>
      </div>
      {syncResult && <div aria-live="polite" className="space-y-2">
        <p className="text-sm">本次范围：{syncResult.from} 至 {syncResult.through}。</p>
        {syncResult.items.length === 0 && <p className="text-sm text-[var(--lw-text-secondary)]">此范围没有符合已选设置的登记事项。</p>}
        {syncResult.items.map(item => <SyncResultRow key={`${item.sourceId}:${item.operation}`} item={item} busy={request.busy} onResolve={resolve} />)}
        {syncResult.notes.map((note, index) => <p key={index} className="text-sm text-[var(--lw-text-secondary)]">{note}</p>)}
      </div>}
    </LayoutSectionItem>
    <LayoutSectionItem className="min-w-0 wrap-anywhere">
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle>{notifyAppsText("lexorder.im_apps.read_title")}</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>{channel.capabilities.readGroupMessages.detail}</LayoutSectionItemDescription>
      </LayoutSectionItemHeader>
      <fieldset disabled={request.busy} className="min-w-0 space-y-3">
        <div className="space-y-2"><Label htmlFor={`${id}-group`}>群 ID</Label>
          <Input id={`${id}-group`} value={groupId} maxLength={512} spellCheck={false}
            onChange={event => { setGroupId(event.currentTarget.value); clearPreview(); }} /></div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor={`${id}-start`}>开始时间（北京时间，可留空）</Label>
            <Input id={`${id}-start`} type="datetime-local" value={startTime}
              onChange={event => { setStartTime(event.currentTarget.value); clearPreview(); }} /></div>
          <div className="space-y-2"><Label htmlFor={`${id}-end`}>结束时间（北京时间，可留空）</Label>
            <Input id={`${id}-end`} type="datetime-local" value={endTime}
              onChange={event => { setEndTime(event.currentTarget.value); clearPreview(); }} /></div>
        </div>
        <Button type="button" variant="outline" disabled={request.busy || !channel.configured || !groupId.trim() || !channel.capabilities.readGroupMessages.supported}
          onClick={() => void readMessages(false)}>{notifyAppsText(request.operation === "preview" ? "lexorder.im_apps.working" : "lexorder.im_apps.read")}</Button>
      </fieldset>
      {preview?.status === "unsupported" && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{preview.message}</p>}
      {preview?.status === "ok" && <div className="space-y-3">
        <p role="status" className="text-sm">第 {pageNumber} 页 · {preview.value.messages.length} 条消息。</p>
        {preview.value.messages.length === 0 && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">本页没有可读取的群消息。可调整查询时间，或在有后续页时继续读取。</p>}
        <p className="text-sm text-[var(--lw-text-secondary)]">{preview.value.notice}</p>
        <div role="region" aria-label="群消息预览" tabIndex={0} className="max-h-96 space-y-3 overflow-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">
          {preview.value.messages.map(item => <article key={item.id} className="space-y-1 border-b border-[var(--lw-border)] pb-3 last:border-b-0">
            <p className="break-all text-xs text-[var(--lw-text-secondary)]">{formattedTime(item.sentAt)} · 发送人：{item.senderId ?? "平台未提供"} · {item.messageType}</p>
            <p className="whitespace-pre-wrap break-words text-sm">{item.text}</p>
            {item.rawContent && <details><summary className="cursor-pointer text-xs text-[var(--lw-text-secondary)]">查看原始消息内容</summary>
              <pre aria-label="原始群消息内容" tabIndex={0} className="max-h-48 overflow-auto whitespace-pre-wrap break-all text-xs text-[var(--lw-text-secondary)] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">{item.rawContent}</pre></details>}
          </article>)}
        </div>
        <p className="text-xs text-[var(--lw-text-secondary)]">当前页预览有效至 {formattedTime(preview.value.expiresAt)}。保存会将本页文字及来源记录写入当前案件材料；换页不会自动保存上一页。</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={request.busy || preview.value.messages.length === 0 || imported !== null} onClick={() => void importPage()}>
            {notifyAppsText(request.operation === "import" ? "lexorder.im_apps.working"
              : imported ? "lexorder.im_apps.imported" : "lexorder.im_apps.import")}
          </Button>
          <Button type="button" variant="outline" disabled={request.busy || !preview.value.hasMore || !preview.value.nextPageToken}
            onClick={() => void readMessages(true)}>{notifyAppsText("lexorder.im_apps.next_page")}</Button>
        </div>
      </div>}
      {imported && <div role="status" className="space-y-1 text-sm text-[var(--lw-text-secondary)]">
        <p>{imported.reused ? "本页材料已存在，已复用原记录。" : `已存入 ${imported.messageCount} 条消息，标为待核对材料草稿。`}</p>
        <p className="break-all">文字记录：{imported.transcriptPath}</p>
        <p className="break-all">来源文件：{imported.sourcePath}</p>
      </div>}
    </LayoutSectionItem>
    {error && <p role="alert" className="wrap-anywhere text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{message}</p>}
  </LayoutSection>;
}

function MatterApps({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  const [platform, setPlatform] = useState<NotifyPlatform>("feishu");
  const query = useQuery({ queryKey: notifyAppsSettingsKey(client), queryFn: ({ signal }) => getNotifyAppsSettings(client, signal) });
  const channel = query.data?.channels.find(item => item.platform === platform);
  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{notifyAppsText("lexorder.im_apps.matter_title")}</LayoutSectionTitle>
      <LayoutSectionDescription>选择已配置的平台，在本案中手动同步或将可读取的群消息存入材料。</LayoutSectionDescription></LayoutSectionHeader>
    <div className="flex flex-wrap gap-2" role="group" aria-label="选择自建应用平台">
      {platforms.map(item => <Button key={item} type="button" variant="choice" aria-pressed={platform === item}
        onClick={() => setPlatform(item)}>{platformNames[item]}</Button>)}
    </div>
    {query.isPending && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">正在读取应用设置…</p>}
    {query.isError && <div className="space-y-2"><p role="alert" className="wrap-anywhere text-sm text-destructive">{notifyAppsRequestError(query.error)}</p>
      <Button type="button" variant="outline" onClick={() => void query.refetch()}>{notifyAppsText("lexorder.im_apps.reload")}</Button></div>}
    {channel && query.data && <MatterAppChannel key={`${platform}:${query.data.revision}`} client={client} workspaceId={workspaceId}
      channel={channel} revision={query.data.revision} onRefresh={async () => { await query.refetch(); }} />}
  </LayoutSection>;
}

export function NotifyAppsMatterPanel({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  return <MatterApps key={`${client.baseUrl}:${client.credentialScope}:${workspaceId}`} client={client} workspaceId={workspaceId} />;
}
