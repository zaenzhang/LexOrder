import { zoneName } from "../zone-time";
import { t } from "@/i18n";
import { useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  NotifyChannelPatch,
  NotifyChannelView,
  NotifyDeliveryView,
  NotifyPlatform,
  NotifySettingsView,
  NotifyTopics,
} from "@legalwork/types/lexorder-notify";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ServiceBrandIcon } from "@/react-app/design-system/service-brand-icon";
import {
  LayoutSection,
  LayoutSectionDescription,
  LayoutSectionHeader,
  LayoutSectionItem,
  LayoutSectionItemDescription,
  LayoutSectionItemHeader,
  LayoutSectionItemTitle,
  LayoutSectionTitle,
} from "@/react-app/domains/settings/settings-layout";
import {
  getNotifySettings,
  isNotifySettingsConflict,
  notifyRequestError,
  notifySettingsKey,
  notifyTestRequestError,
  putNotifySettings,
  sendNotifyTest,
} from "../notify-client";

const platformNames: Record<NotifyPlatform, string> = {
  feishu: "飞书",
  dingtalk: "钉钉",
  wecom: "企业微信",
};

const topicOptions: { key: keyof NotifyTopics; label: string }[] = [
  { key: "deadlines", label: "期限临近" },
  { key: "hearings", label: "开庭提醒" },
  { key: "matterUpdates", label: "案件动态摘要" },
];

type ChannelEdits = Omit<NotifyChannelPatch, "platform">;

// Shown in this computer's own time.
const deliveryTime = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });

function webhookHost(value: string): string | null {
  try { return new URL(value).host; } catch { return null; }
}

function DeliveryStatus({ delivery }: { delivery: NotifyDeliveryView }) {
  const date = new Date(delivery.attemptedAt);
  const labels: Record<NotifyDeliveryView["status"], string> = {
    sent: "发送成功", failed: "发送失败", pending: "发送结果待核对", skipped: "本次未发送",
  };
  return <div role={delivery.status === "failed" ? "alert" : "status"}
    className="space-y-1 text-sm text-[var(--lw-text-secondary)]">
    <p>{delivery.kind === "test" ? "测试消息" : "每日推送"}：{labels[delivery.status]}
      {Number.isNaN(date.getTime()) ? "" : ` · ${deliveryTime.format(date)}`}</p>
    <p>{delivery.message}</p>
  </div>;
}

function NotifyChannelForm({ client, channel, revision, settingsReady, onSaved, onRefresh }: {
  client: LegalworkServerClient;
  channel: NotifyChannelView;
  revision: number;
  settingsReady: boolean;
  onSaved: (view: NotifySettingsView) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const id = useId();
  const [draft, setDraft] = useState<{ revision: number; values: ChannelEdits } | null>(null);
  const [saveConflict, setSaveConflict] = useState(false);
  const [operation, setOperation] = useState<"save" | "test" | null>(null);
  const running = useRef(false);
  const [error, setError] = useState("");
  // The wire receipt has no attempt ID: a later GET cannot confirm an unknown POST.
  const [unknownTestMessage, setUnknownTestMessage] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [testDelivery, setTestDelivery] = useState<NotifyDeliveryView | null>(null);
  const edits = draft?.values ?? {};
  const name = platformNames[channel.platform];
  const enabled = edits.enabled ?? channel.enabled;
  const topics = edits.topics ?? channel.topics;
  const includeMatterName = edits.includeMatterName ?? channel.includeMatterName;
  const removingWebhook = edits.webhookUrl === "";
  const removingSecret = edits.signingSecret === "";
  const hasChanges = Object.values(edits).some(value => value !== undefined);
  const hasWebhook = edits.webhookUrl === undefined ? channel.webhookConfigured : edits.webhookUrl.trim().length > 0;
  const destination = edits.webhookUrl === undefined ? channel.webhookHost : webhookHost(edits.webhookUrl);
  const repeatsTestReceipt = testDelivery !== null && channel.lastDelivery !== null
    && testDelivery.kind === channel.lastDelivery.kind
    && testDelivery.attemptedAt === channel.lastDelivery.attemptedAt
    && testDelivery.status === channel.lastDelivery.status
    && testDelivery.message === channel.lastDelivery.message;
  const busy = operation !== null;
  const conflict = hasChanges && (saveConflict || draft?.revision !== revision);

  const change = (patch: ChannelEdits) => {
    if (running.current) return;
    if (!hasChanges) setSaveConflict(false);
    setDraft(previous => {
      const values = { ...previous?.values, ...patch };
      return Object.values(values).some(value => value !== undefined)
        ? { revision: previous?.revision ?? revision, values } : null;
    });
    setError("");
    setSavedMessage("");
    setTestDelivery(null);
  };

  const submit = async (action: "save" | "test") => {
    if (running.current || conflict) return;
    running.current = true;
    setOperation(action);
    setError("");
    setSavedMessage("");
    setTestDelivery(null);
    let testStarted = false;
    let testRevision = revision;
    try {
      if (hasChanges && draft) {
        const view = await putNotifySettings(client, {
          expectedRevision: draft.revision, channel: { platform: channel.platform, ...edits },
        });
        await onSaved(view);
        testRevision = view.revision;
        setDraft(null);
        setSaveConflict(false);
        setSavedMessage("设置已保存。");
      }
      if (action === "test") {
        testStarted = true;
        const delivery = await sendNotifyTest(client, channel.platform, testRevision);
        setTestDelivery(delivery);
        await onRefresh();
      }
    } catch (caught) {
      if (isNotifySettingsConflict(caught)) {
        if (!testStarted) setSaveConflict(true);
        await onRefresh();
      }
      if (testStarted && !(caught instanceof LegalworkServerError && caught.status < 500)) {
        setUnknownTestMessage(notifyTestRequestError(caught));
      } else {
        setError(testStarted ? notifyTestRequestError(caught) : notifyRequestError(caught));
      }
    } finally {
      running.current = false;
      setOperation(null);
    }
  };

  return <LayoutSection>
    <LayoutSectionItem className="min-w-0 wrap-anywhere">
      <LayoutSectionItemHeader>
        <LayoutSectionItemTitle className="flex items-center gap-2"><ServiceBrandIcon service={channel.platform} />{name}群机器人</LayoutSectionItemTitle>
        <LayoutSectionItemDescription>
          {channel.webhookConfigured ? "已保存 Webhook 地址。" : "尚未配置 Webhook 地址。"}
          {destination && <> {edits.webhookUrl === undefined ? "数据去向" : "保存后数据去向"}：<span className="break-all">{destination}</span> 对应的群聊。</>}
        </LayoutSectionItemDescription>
      </LayoutSectionItemHeader>
      <form aria-busy={busy} className="space-y-4" autoComplete="off" onSubmit={event => {
        event.preventDefault();
        void submit("save");
      }}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div className="flex items-center gap-3">
            <Switch id={`${id}-enabled`} checked={enabled} disabled={busy}
              onCheckedChange={value => change({ enabled: value })} />
            <Label htmlFor={`${id}-enabled`}>启用{name}每日推送</Label>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-webhook`}>Webhook 地址</Label>
            <Input id={`${id}-webhook`} type="password" autoComplete="new-password" spellCheck={false} disabled={busy}
              value={edits.webhookUrl ?? ""} maxLength={4096}
              placeholder={channel.webhookConfigured ? "已保存，留空保留现有地址" : "粘贴群机器人的 HTTPS Webhook 地址"}
              onChange={event => change({ webhookUrl: event.currentTarget.value || undefined })} />
            {channel.webhookConfigured && <Button type="button" size="sm" variant="ghost" disabled={busy}
              onClick={() => change(removingWebhook
                ? { webhookUrl: undefined, enabled: undefined }
                : { webhookUrl: "", enabled: false })}>
              {removingWebhook ? "撤销清除地址" : "清除已保存的地址"}
            </Button>}
            {removingWebhook && <p className="text-sm text-[var(--lw-text-secondary)]">保存后将清除地址并停用此通道。</p>}
          </div>
          {channel.platform !== "wecom" ? <div className="space-y-2">
            <Label htmlFor={`${id}-secret`}>签名密钥（机器人启用签名校验时填写）</Label>
            <Input id={`${id}-secret`} type="password" autoComplete="new-password" spellCheck={false} disabled={busy}
              value={edits.signingSecret ?? ""} maxLength={512}
              placeholder={channel.signingSecretConfigured ? "已保存，留空保留现有密钥" : "粘贴机器人设置中的签名密钥"}
              onChange={event => change({ signingSecret: event.currentTarget.value || undefined })} />
            {channel.signingSecretConfigured && <Button type="button" size="sm" variant="ghost" disabled={busy}
              onClick={() => change({ signingSecret: removingSecret ? undefined : "" })}>
              {removingSecret ? "撤销清除密钥" : "清除已保存的签名密钥"}
            </Button>}
            {removingSecret && <p className="text-sm text-[var(--lw-text-secondary)]">保存后将清除签名密钥。请与平台机器人的签名设置保持一致。</p>}
          </div> : <p className="text-sm text-[var(--lw-text-secondary)]">
            企业微信群机器人使用 Webhook 地址中的密钥（key），不另填签名密钥。
          </p>}
          <fieldset className="min-w-0 space-y-2">
            <legend className="mb-2 text-sm font-medium">推送内容</legend>
            {topicOptions.map(topic => <div className="flex items-center gap-3" key={topic.key}>
              <Checkbox id={`${id}-${topic.key}`} checked={topics[topic.key]} disabled={busy}
                onCheckedChange={checked => change({ topics: { ...topics, [topic.key]: checked } })} />
              <Label htmlFor={`${id}-${topic.key}`}>{topic.label}</Label>
            </div>)}
          </fieldset>
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <Checkbox id={`${id}-matter-name`} checked={includeMatterName} disabled={busy}
                onCheckedChange={checked => change({ includeMatterName: checked })} />
              <Label htmlFor={`${id}-matter-name`}>包含案件名称</Label>
            </div>
            <p className="text-sm text-[var(--lw-text-secondary)]">
              {includeMatterName
                ? "将发送案件名称、事项标题或动态摘要；不发送材料正文和附件。群内成员均可阅读。"
                : "仅发送日期、类别和数量；不发送案件名称、事项标题、案号、地点或详情。"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || conflict || !hasChanges}>
              {operation === "save" ? "正在保存…" : "保存设置"}
            </Button>
            <Button type="button" variant="outline" disabled={busy || conflict || !hasWebhook}
              onClick={() => void submit("test")}>
              {operation === "test" ? "正在发送…" : hasChanges ? "保存并发送测试消息" : "发送测试消息"}
            </Button>
            {hasChanges && <Button type="button" variant="ghost" disabled={busy}
              onClick={() => { setDraft(null); setSaveConflict(false); setError(""); setSavedMessage(""); }}>
              放弃本次修改
            </Button>}
          </div>
        </fieldset>
        {conflict && <div role="alert" className="space-y-2 text-sm text-[var(--lw-text-secondary)]">
          <p>服务器设置已有变更，本页修改仍保留。请核对以下已保存设置，再选择继续编辑或放弃本次修改。</p>
          <p>已保存：{channel.enabled ? "已启用" : "已停用"}；
            推送内容：{topicOptions.filter(topic => channel.topics[topic.key]).map(topic => topic.label).join("、") || "未选择"}；
            {channel.includeMatterName ? "包含案件名称" : "不包含案件名称"}；
            Webhook：{channel.webhookConfigured ? channel.webhookHost ?? "已配置" : "未配置"}。
            {channel.platform !== "wecom" && `签名密钥：${channel.signingSecretConfigured ? "已配置" : "未配置"}。`}
          </p>
          <p>继续编辑会把本页已修改的字段应用到以上版本；凭据内容不会回显。</p>
          <Button type="button" variant="outline" disabled={busy || !settingsReady} onClick={() => {
            setDraft(previous => previous ? { ...previous, revision } : null);
            setSaveConflict(false);
            setError("");
          }}>保留本页修改并继续编辑</Button>
          {!settingsReady && <p>正在读取或未能读取最新设置，请先重新加载。</p>}
        </div>}
        <p className="text-xs text-[var(--lw-text-secondary)]">测试消息使用固定示例，不包含案件资料；停用每日推送时也可以测试连接。</p>
        {error && <p role="alert" className="wrap-anywhere text-sm text-destructive">{error}</p>}
        {savedMessage && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{savedMessage}</p>}
        {unknownTestMessage && <div role="alert" className="space-y-1 text-sm text-[var(--lw-text-secondary)]">
          <p>{unknownTestMessage}</p>
          <p>刷新会读取服务器保存的最近一条发送记录；它不一定对应上次未取得结果的测试，请结合发送时间与目标群核对。</p>
        </div>}
        {testDelivery && !repeatsTestReceipt && <div className="space-y-1">
          <p className="text-sm text-[var(--lw-text-secondary)]">最近一次取得回执的测试</p>
          <DeliveryStatus delivery={testDelivery} />
        </div>}
        {channel.lastDelivery && <div className="space-y-1">
          <p className="text-sm text-[var(--lw-text-secondary)]">服务器保存的最近一条发送记录</p>
          <DeliveryStatus delivery={channel.lastDelivery} />
        </div>}
      </form>
    </LayoutSectionItem>
  </LayoutSection>;
}

function NotifySettings({ client, platform }: { client: LegalworkServerClient; platform?: NotifyPlatform }) {
  const cache = useQueryClient();
  const queryKey = notifySettingsKey(client);
  const query = useQuery({ queryKey, queryFn: ({ signal }) => getNotifySettings(client, signal) });
  const saved = async (view: NotifySettingsView) => {
    await cache.cancelQueries({ queryKey });
    cache.setQueryData(queryKey, view);
  };
  const refresh = async () => { await query.refetch(); };

  return <LayoutSection>
    <LayoutSectionHeader>
      <LayoutSectionTitle>{t("lexorder.notify.title")}</LayoutSectionTitle>
      <LayoutSectionDescription>将期限临近、开庭提醒和案件动态发送到你设置的群聊。每个平台可以单独选择内容和启用状态。</LayoutSectionDescription>
      <LayoutSectionDescription>
        {query.data
          ? `每天${zoneName(query.data.timeZone)} ${query.data.dailyTime} 起检查今天及未来 ${query.data.upcomingDays} 天的提醒。`
          : "每日提醒按常用办案地区的时间安排。"}
        律迹服务器需保持运行；桌面退出或服务器离线期间不会即时推送。
      </LayoutSectionDescription>
    </LayoutSectionHeader>
    <LayoutSectionItem className="min-w-0 space-y-2 wrap-anywhere">
      <Button type="button" variant="outline" className="w-fit" disabled={query.isFetching}
        onClick={() => void refresh()}>
        {query.isFetching ? "正在读取发送记录…" : "刷新发送记录"}
      </Button>
      <p className="text-xs text-[var(--lw-text-secondary)]">只重新读取已保存的设置和发送记录，不会发送测试消息。</p>
      {(query.isPending || query.isFetching) && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">
        正在读取群机器人设置和发送记录…
      </p>}
    </LayoutSectionItem>
    {query.isError && <LayoutSectionItem className="min-w-0 wrap-anywhere">
      <p role="alert" className="wrap-anywhere text-sm text-destructive">读取群机器人设置和发送记录失败。{notifyRequestError(query.error)}可使用“刷新发送记录”重新读取。</p>
    </LayoutSectionItem>}
    {query.data && query.data.channels.filter(channel => !platform || channel.platform === platform).map(channel => <NotifyChannelForm key={channel.platform}
      client={client} channel={channel} revision={query.data.revision}
      settingsReady={!query.isError && !query.isFetching} onSaved={saved} onRefresh={refresh} />)}
  </LayoutSection>;
}

export function NotifySection({ client, platform }: { client: LegalworkServerClient; platform?: NotifyPlatform }) {
  return <NotifySettings key={`${client.baseUrl}:${client.credentialScope}:${platform}`} client={client} platform={platform} />;
}
