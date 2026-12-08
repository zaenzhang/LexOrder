import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { NotifyPlatform } from "@legalwork/types/lexorder-notify";
import type { AppChannelView, AppSyncItemResult, AppItemSyncInput } from "@legalwork/types/lexorder-im-apps";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { ServiceBrandIcon } from "@/react-app/design-system/service-brand-icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  LayoutSection, LayoutSectionDescription, LayoutSectionHeader, LayoutSectionItem,
  LayoutSectionItemDescription, LayoutSectionItemHeader, LayoutSectionItemTitle, LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";
import {
  getNotifyAppsSettings, importNotifyAppMessages, isNotifyAppsSettingsConflict, notifyAppsRequestError,
  notifyAppsSettingsKey, notifyAppsText, previewNotifyAppMessages, resolveNotifyAppSync, syncNotifyAppItem,
} from "./apps-client";
import { appMessageDisplayText, appMessageTypeName, useMatterAppState, type MatterAppState } from "./apps-state-fixui3a";
import { SingleMatterSyncDialog } from "./single-sync-dialog";
import { calendarSyncCopy } from "./calendar-sync-copy";

// The existing settings form has no affected lifecycle; reuse it unchanged.
export { NotifyAppsSection } from "./apps-section";

const platforms: NotifyPlatform[] = ["feishu", "dingtalk", "wecom"];
const platformNames: Record<NotifyPlatform, string> = { feishu: "飞书", dingtalk: "钉钉", wecom: "企业微信" };
const destinations: Record<NotifyPlatform, string> = {
  feishu: "accounts.feishu.cn（应用凭证换取令牌）、open.feishu.cn（任务、日历和群消息）",
  dingtalk: "api.dingtalk.com（应用凭证换取令牌、待办和日历）",
  wecom: "qyapi.weixin.qq.com（应用凭证换取令牌和日程）",
};
const statusNames: Record<AppSyncItemResult["status"], string> = {
  created: "已创建", updated: "已更新", unchanged: "已保留原记录", unsupported: "平台不支持",
  failed: "未完成", uncertain: "结果待核对",
};
function operationName(name: string | undefined): string {
  switch (name) {
    case "sync": return "案件同步";
    case "resolve": return "关联平台记录";
    case "preview": return "读取群消息";
    case "import": return "存入案件材料";
    default: return "操作";
  }
}
const displayTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short",
});

function formattedTime(value: string | null): string {
  if (!value) return "时间未提供";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? `${displayTime.format(date)}（北京时间）` : "时间未提供";
}

export function SyncResultRow({ item, busy, onResolve }: {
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

type MatterAppsProps = {
  client: LegalworkServerClient;
  workspaceId: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry) => void;
  mode?: "messages";
};

function MatterAppChannel({ client, workspaceId, channel, revision, onRefresh, onOpenFile, mode }: MatterAppsProps & {
  channel: AppChannelView; revision: number; onRefresh: () => Promise<void>;
}) {
  const id = useId();
  const { state, read, update } = useMatterAppState(client, workspaceId, channel.platform, channel.groupId);
  const [syncOpen, setSyncOpen] = useState(false);
  const { groupId, startTime, endTime, error, message } = state;
  const request = { busy: state.operation !== null, operation: state.operation?.name ?? null };
  const syncResult = state.syncResult?.value ?? null;
  const previewRecord = state.preview?.revision === revision ? state.preview : null;
  const preview = previewRecord?.value ?? null;
  const imported = state.imported?.value ?? null;
  const pageNumber = previewRecord?.pageNumber ?? 0;
  const pageImported = preview?.status === "ok" && state.imported?.snapshotId === preview.value.snapshotId;
  const stalePreview = state.preview !== null && state.preview.revision !== revision;
  const operationInput = { platform: channel.platform, expectedRevision: revision };
  const setError = (error: string) => update(current => ({ ...current, error }));
  const changeQuery = (patch: Partial<Pick<MatterAppState, "groupId" | "startTime" | "endTime">>) => {
    update(current => ({ ...current, ...patch, preview: null, error: "", message: "" }));
  };

  // Each operation finishes into the cache entry of its originating connection/case/platform.
  // Hiding or leaving a panel does not cancel a write, lose its receipt, or trigger a retry.
  const perform = async (name: string, write: boolean, work: () => Promise<void>, requestRevision = revision) => {
    if (read().operation) return;
    const operationId = crypto.randomUUID();
    update(current => ({ ...current, operation: { id: operationId, name, revision: requestRevision },
      feedback: { name, revision: requestRevision }, error: "", message: "" }));
    try { await work(); }
    catch (caught) {
      setError(notifyAppsRequestError(caught, write));
      if (isNotifyAppsSettingsConflict(caught)) await onRefresh();
    } finally {
      update(current => current.operation?.id === operationId ? { ...current, operation: null } : current);
    }
  };
  const sync = async (input: AppItemSyncInput) => {
    let confirmed = false;
    await perform("sync", true, async () => {
      const result = await syncNotifyAppItem(client, workspaceId, input);
      update(current => ({ ...current, syncResult: { revision, value: result } }));
      confirmed = true;
    });
    return confirmed;
  };
  const resolve = (item: AppSyncItemResult, remoteId: string | null) => perform("resolve", false, async () => {
    const receiptRevision = state.syncResult?.revision ?? revision;
    const result = await resolveNotifyAppSync(client, workspaceId, { ...operationInput,
      expectedRevision: receiptRevision, sourceId: item.sourceId, operation: item.operation, remoteId });
    const notice = remoteId !== null && item.operation === "event"
      ? `${result.message}请再次同步，以当前案件内容更新该日程。` : result.message;
    update(current => ({ ...current, message: notice,
      syncResult: current.syncResult ? { ...current.syncResult, value: { ...current.syncResult.value,
        items: current.syncResult.value.items.map<AppSyncItemResult>(row => {
          if (row.sourceId !== item.sourceId || row.operation !== item.operation) return row;
          return { sourceId: row.sourceId, title: row.title, operation: row.operation,
            status: remoteId === null ? "failed" : "unchanged", message: notice,
            ...(remoteId === null ? {} : { remoteId }) };
        }),
      } } : null,
    }));
  }, state.syncResult?.revision ?? revision);
  const readMessages = (nextPage: boolean) => {
    const invalidQuery = (error: string) => update(current => ({ ...current, error, message: "", feedback: { name: "preview", revision } }));
    let startAt: string | undefined;
    let endAt: string | undefined;
    try {
      startAt = beijingInstant(startTime); endAt = beijingInstant(endTime);
      if (startAt && endAt && startAt >= endAt) { invalidQuery("查询结束时间须晚于开始时间。"); return; }
    } catch { invalidQuery("查询时间无效，请重新选择北京时间的开始和结束时间。"); return; }
    const pageToken = nextPage && preview?.status === "ok" ? preview.value.nextPageToken : null;
    if (nextPage && !pageToken) return;
    return perform("preview", false, async () => {
      if (!nextPage) update(current => ({ ...current, preview: null }));
      const result = await previewNotifyAppMessages(client, workspaceId, { ...operationInput,
        groupId: groupId.trim(), pageSize: 50, ...(startAt ? { startAt } : {}), ...(endAt ? { endAt } : {}),
        ...(pageToken ? { pageToken } : {}),
      });
      update(current => ({ ...current, preview: { revision, pageNumber: nextPage ? pageNumber + 1 : 1, value: result } }));
    });
  };
  const importPage = () => {
    if (preview?.status !== "ok" || pageImported) return;
    const snapshotId = preview.value.snapshotId;
    return perform("import", false, async () => {
      const result = await importNotifyAppMessages(client, workspaceId, { ...operationInput, snapshotId });
      update(current => ({ ...current, imported: { revision, snapshotId, groupId: groupId.trim(), pageNumber, value: result } }));
    });
  };
  const openFile = (path: string) => onOpenFile({ kind: "file", name: path.split("/").at(-1) ?? path, path });

  return <LayoutSection>
    {mode !== "messages" && <LayoutSectionItem className="min-w-0 wrap-anywhere">
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle>{notifyAppsText("lexorder.im_apps.matter_sync_title", { platform: platformNames[channel.platform] })}</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>同步今天至未来 30 天内已登记的期限和开庭。仅有日期的期限按原记录时区当天零时至次日零时建立日程，未提供时区时使用北京时间；不会重新计算法律期限。</LayoutSectionItemDescription>
      </LayoutSectionItemHeader>
      <p className="text-sm text-[var(--lw-text-secondary)]">待办保留发送时的快照；后续变更会在结果中提示。日程再次同步时更新原记录。同步范围由设置中的选项决定。</p>
      <p className="break-all text-xs text-[var(--lw-text-secondary)]">数据去向：{destinations[channel.platform]}。将发送本案名称、事项标题、日期和指定人员编号。</p>
      {!channel.configured && <p className="text-sm text-[var(--lw-text-secondary)]">请先到设置的“企业自建应用”保存应用凭证。</p>}
      {channel.configured && !channel.enabled && <p className="text-sm text-[var(--lw-text-secondary)]">此平台尚未启用手动同步，请先在设置中启用。</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={request.busy || !channel.configured || !channel.enabled} onClick={() => setSyncOpen(true)}>
          {request.operation === "sync" ? notifyAppsText("lexorder.im_apps.working") : "选择事项同步"}
        </Button>
        <SingleMatterSyncDialog client={client} workspaceId={workspaceId} input={operationInput} open={syncOpen}
          busy={request.busy} error={error} onOpenChange={setSyncOpen} onConfirm={sync} />
        <Button type="button" variant="outline" disabled={request.busy} onClick={() => void onRefresh()}>{notifyAppsText("lexorder.im_apps.refresh")}</Button>
      </div>
      {request.busy && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">
        {platformNames[channel.platform]}正在处理，切换平台或暂时离开后仍可返回查看结果。
        {state.operation?.revision !== revision && "应用设置已更新，本次仍按发起时的设置处理，请核对完成回执。"}
      </p>}
      {syncResult && <div aria-live="polite" className="space-y-2">
        <p className="text-sm text-[var(--lw-text-secondary)]">上次同步回执 · {platformNames[channel.platform]}。
          {state.syncResult?.revision !== revision && "这是设置更新前发起的同步结果；请核对平台记录，当前设置尚未据此重新同步。"}
        </p>
        <p className="text-sm">本次范围：{syncResult.from} 至 {syncResult.through}。</p>
        {syncResult.items.length === 0 && <p className="text-sm text-[var(--lw-text-secondary)]">此范围没有符合已选设置的登记事项。</p>}
        {syncResult.items.map(item => <SyncResultRow key={`${item.sourceId}:${item.operation}`} item={item} busy={request.busy} onResolve={resolve} />)}
        {syncResult.notes.map((note, index) => <p key={index} className="text-sm text-[var(--lw-text-secondary)]">{note}</p>)}
      </div>}
    </LayoutSectionItem>}
    {channel.capabilities.readGroupMessages.supported && <LayoutSectionItem className="min-w-0 wrap-anywhere">
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle>{notifyAppsText("lexorder.im_apps.read_title")}</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>{channel.capabilities.readGroupMessages.detail}</LayoutSectionItemDescription>
      </LayoutSectionItemHeader>
      <fieldset disabled={request.busy} className="min-w-0 space-y-3">
        <div className="space-y-2"><Label htmlFor={`${id}-group`}>群 ID</Label>
          <Input id={`${id}-group`} value={groupId} maxLength={512} spellCheck={false}
            onChange={event => changeQuery({ groupId: event.currentTarget.value })} /></div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor={`${id}-start`}>开始时间（北京时间，可留空）</Label>
            <Input id={`${id}-start`} type="datetime-local" value={startTime}
              onChange={event => changeQuery({ startTime: event.currentTarget.value })} /></div>
          <div className="space-y-2"><Label htmlFor={`${id}-end`}>结束时间（北京时间，可留空）</Label>
            <Input id={`${id}-end`} type="datetime-local" value={endTime}
              onChange={event => changeQuery({ endTime: event.currentTarget.value })} /></div>
        </div>
        <Button type="button" variant="outline" disabled={request.busy || !channel.configured || !groupId.trim() || !channel.capabilities.readGroupMessages.supported}
          onClick={() => void readMessages(false)}>{notifyAppsText(request.operation === "preview" ? "lexorder.im_apps.working" : "lexorder.im_apps.read")}</Button>
      </fieldset>
      {stalePreview && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">
        应用设置已更新，旧预览已失效。查询条件和已有同步、导入回执已保留，请重新读取群消息后继续。
      </p>}
      {preview?.status === "unsupported" && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{preview.message}</p>}
      {preview?.status === "ok" && <div className="space-y-3">
        <p role="status" className="text-sm">第 {pageNumber} 页 · {preview.value.messages.length} 条消息。</p>
        {preview.value.messages.length === 0 && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">本页没有可读取的群消息。可调整查询时间，或在有后续页时继续读取。</p>}
        <p className="text-sm text-[var(--lw-text-secondary)]">{preview.value.notice}</p>
        <div role="region" aria-label="群消息预览" tabIndex={0} className="max-h-96 space-y-3 overflow-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">
          {preview.value.messages.map(item => <article key={item.id} className="space-y-1 border-b border-[var(--lw-border)] pb-3 last:border-b-0">
            <p className="break-all text-xs text-[var(--lw-text-secondary)]">{formattedTime(item.sentAt)} · 发送人：{item.senderId ?? "平台未提供"} · {appMessageTypeName(item.messageType)}</p>
            <p className="whitespace-pre-wrap break-words text-sm">{appMessageDisplayText(channel.platform, item)}</p>
            {item.rawContent && <details><summary className="cursor-pointer text-xs text-[var(--lw-text-secondary)]">查看原始消息内容</summary>
              <pre aria-label="原始群消息内容" tabIndex={0} className="max-h-48 overflow-auto whitespace-pre-wrap break-all text-xs text-[var(--lw-text-secondary)] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">{item.rawContent}</pre></details>}
          </article>)}
        </div>
        <p className="text-xs text-[var(--lw-text-secondary)]">当前页预览有效至 {formattedTime(preview.value.expiresAt)}。保存会将本页文字及来源记录写入当前案件材料；换页不会自动保存上一页。</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={request.busy || preview.value.messages.length === 0 || pageImported} onClick={() => void importPage()}>
            {notifyAppsText(request.operation === "import" ? "lexorder.im_apps.working"
              : pageImported ? "lexorder.im_apps.imported" : "lexorder.im_apps.import")}
          </Button>
          <Button type="button" variant="outline" disabled={request.busy || !preview.value.hasMore || !preview.value.nextPageToken}
            onClick={() => void readMessages(true)}>{notifyAppsText("lexorder.im_apps.next_page")}</Button>
        </div>
      </div>}
      {imported && <div className="space-y-2 text-sm text-[var(--lw-text-secondary)]" aria-label="上次群消息导入结果">
        <p role="status" className="break-all">上次导入 · {platformNames[channel.platform]} · 群 {state.imported?.groupId} · 第 {state.imported?.pageNumber} 页。
          {state.imported?.revision !== revision && "应用设置已更新，以下仍为原导入结果。"}
        </p>
        <p>{imported.reused ? "该次导入的材料已存在，已复用原记录。" : `已存入 ${imported.messageCount} 条消息，标为待核对材料草稿。`}</p>
        <p className="break-all">文字记录：{imported.transcriptPath}</p>
        <p className="break-all">来源文件：{imported.sourcePath}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => openFile(imported.transcriptPath)}>打开文字记录</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => openFile(imported.sourcePath)}>打开来源文件</Button>
        </div>
      </div>}
    </LayoutSectionItem>}
    {error && <p role="alert" className="wrap-anywhere text-sm text-destructive">{platformNames[channel.platform]} · {operationName(state.feedback?.name)}：{error}
      {state.feedback && state.feedback.revision !== revision && "这是设置更新前发起的操作反馈。"}
    </p>}
    {message && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{platformNames[channel.platform]} · {operationName(state.feedback?.name)}：{message}
      {state.feedback && state.feedback.revision !== revision && "这是设置更新前发起的操作反馈。"}
    </p>}
  </LayoutSection>;
}

function MatterApps({ client, workspaceId, onOpenFile, mode }: MatterAppsProps) {
  const copy = calendarSyncCopy();
  const id = useId();
  const [platform, setPlatform] = useState<NotifyPlatform>("feishu");
  const query = useQuery({ queryKey: notifyAppsSettingsKey(client), queryFn: ({ signal }) => getNotifyAppsSettings(client, signal) });
  const view = query.data;
  const channels = view?.channels.filter(channel => mode !== "messages" || channel.configured && channel.capabilities.readGroupMessages.supported) ?? [];
  const selectedPlatform = channels.some(channel => channel.platform === platform) ? platform : channels[0]?.platform;
  return <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{mode === "messages" ? copy.messagesTitle : notifyAppsText("lexorder.im_apps.matter_title")}</LayoutSectionTitle>
      <LayoutSectionDescription>{mode === "messages" ? copy.messagesDescription : "选择已配置的平台，在本案中手动同步或将可读取的群消息存入材料。"}</LayoutSectionDescription></LayoutSectionHeader>
    <div className="flex flex-wrap gap-2" role="group" aria-label="选择自建应用平台">
      {platforms.filter(item => mode !== "messages" || channels.some(channel => channel.platform === item)).map(item => <Button key={item} type="button" variant="choice" aria-pressed={selectedPlatform === item}
        aria-controls={`${id}-${item}`} onClick={() => setPlatform(item)}><ServiceBrandIcon service={item} className="size-4" />{platformNames[item]}</Button>)}
    </div>
    {query.isPending && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">正在读取应用设置…</p>}
    {query.isError && <div className="space-y-2"><p role="alert" className="wrap-anywhere text-sm text-destructive">{notifyAppsRequestError(query.error)}</p>
      <Button type="button" variant="outline" onClick={() => void query.refetch()}>{notifyAppsText("lexorder.im_apps.reload")}</Button></div>}
    {view && !channels.length && <p role="status" className="text-sm text-muted-foreground">{copy.noMessageSources}</p>}
    {view && channels.map(channel => <div key={channel.platform} id={`${id}-${channel.platform}`} hidden={selectedPlatform !== channel.platform}>
      <MatterAppChannel client={client} workspaceId={workspaceId} onOpenFile={onOpenFile} channel={channel} mode={mode}
        revision={view.revision} onRefresh={async () => { await query.refetch(); }} />
    </div>)}
  </LayoutSection>;
}

export function NotifyAppsMatterPanel(props: MatterAppsProps) {
  return <MatterApps key={JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId])} {...props} />;
}
