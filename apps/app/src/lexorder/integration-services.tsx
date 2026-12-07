import { lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { HubTabs } from "@/react-app/domains/settings/segmented-tabs";
import type { ConnectorCategory } from "@/react-app/domains/settings/pages/connector-categories";
import { getMailAccountState, mailAccountStateKey } from "./mail/client";
import { getNotifySettings, notifySettingsKey } from "./notify-client";
import { getNotifyAppsSettings, notifyAppsSettingsKey } from "./notify/apps-client";
import { getOaSettings, oaQueryKey } from "./oa/client";
import { lexorderSettingsCopy } from "./settings-copy";

const MailSettings = lazy(() => import("./mail/mail-settings").then(module => ({ default: module.MailSettings })));
const NotifySection = lazy(() => import("./notify/notify-section-fixui3a").then(module => ({ default: module.NotifySection })));
const NotifyAppsSection = lazy(() => import("./notify/apps-section").then(module => ({ default: module.NotifyAppsSection })));
const OaSettings = lazy(() => import("./oa/oa-settings-fixui3a").then(module => ({ default: module.OaSettings })));
const MatterWatchSettings = lazy(() => import("./watch/watch-settings").then(module => ({ default: module.MatterWatchSettings })));

export type LexorderIntegrationService = "mail" | "feishu" | "dingtalk" | "wecom" | "oa" | "kdniao" | "kuaidi100" | "yuandian";
export type LexorderIntegrationItem = {
  id: LexorderIntegrationService; name: string; description: string; category: ConnectorCategory; installed: boolean;
  state?: "pending" | "failed";
};

function observedState(query: { isPending: boolean; isError: boolean }): LexorderIntegrationItem["state"] {
  return query.isError ? "failed" : query.isPending ? "pending" : undefined;
}

/** Use the settings forms' own queries; there is no second installed-state store. */
export function useLexorderIntegrationItems(client: LegalworkServerClient | null): LexorderIntegrationItem[] {
  const enabled = Boolean(client?.canApprove);
  const scope = [client?.baseUrl, client?.credentialScope];
  const watch = useQuery({
    queryKey: ["lexorder-p6-settings", ...scope], enabled,
    queryFn: ({ signal }) => {
      if (!client) throw new Error("请先连接案件服务器。");
      return client.lexorder<{ kdniao: boolean; kuaidi100: boolean; yuandian: boolean }>("/watch/settings", { signal });
    },
  });
  const bots = useQuery({ queryKey: client ? notifySettingsKey(client) : ["lexorder-notify-settings", ...scope], enabled,
    queryFn: ({ signal }) => { if (!client) throw new Error("请先连接案件服务器。"); return getNotifySettings(client, signal); } });
  const apps = useQuery({ queryKey: client ? notifyAppsSettingsKey(client) : ["lexorder-notify-apps-settings", ...scope], enabled,
    queryFn: ({ signal }) => { if (!client) throw new Error("请先连接案件服务器。"); return getNotifyAppsSettings(client, signal); } });
  const oa = useQuery({ queryKey: client ? [...oaQueryKey(client), "settings"] : ["lexorder-oa", ...scope, "settings"], enabled,
    queryFn: ({ signal }) => { if (!client) throw new Error("请先连接案件服务器。"); return getOaSettings(client, signal); } });
  const mail = useQuery({ queryKey: client ? mailAccountStateKey(client) : ["lexorder-mail-state", ...scope], enabled,
    queryFn: ({ signal }) => { if (!client) throw new Error("请先连接案件服务器。"); return getMailAccountState(client, signal); } });
  const copy = lexorderSettingsCopy();
  const items: LexorderIntegrationItem[] = [
    { id: "mail", name: copy.mail, description: "163、126、QQ、阿里企业、腾讯企业及自定义 IMAP/SMTP。账号配置供案件内导入、草稿和发信使用。", category: "communication", installed: Boolean(mail.data?.accounts.length) },
    ...(["feishu", "dingtalk", "wecom"] satisfies LexorderIntegrationService[]).map(id => ({
      id, name: id === "feishu" ? "飞书" : id === "dingtalk" ? "钉钉" : "企业微信",
      description: "分别配置群机器人提醒和企业自建应用；具体案件事项仍需在原案选择并确认。", category: "communication",
      installed: Boolean(bots.data?.channels.some(channel => channel.platform === id && channel.webhookConfigured)
        || apps.data?.channels.some(channel => channel.platform === id && channel.configured)),
    } satisfies LexorderIntegrationItem)),
    { id: "oa", name: "律所 OA", description: "配置地址、凭据、字段映射和调度。案件关联、字段冲突及同步记录从后台办理。", category: "case-sync", installed: Boolean(oa.data?.baseUrl) },
    { id: "kdniao", name: "快递鸟", description: "用于所选送达记录的物流查询。自动查询范围按案授权。", category: "shipping", installed: watch.data?.kdniao === true },
    { id: "kuaidi100", name: "快递 100", description: "用于所选送达记录的手动物流查询。", category: "shipping", installed: watch.data?.kuaidi100 === true },
    { id: "yuandian", name: "元典开放平台", description: "案件涉诉线索监测。网站登录和 API 凭据、按案查询授权分别管理。", category: "litigation", installed: watch.data?.yuandian === true },
  ];
  const platformState = observedState({ isError: apps.isError || bots.isError, isPending: apps.isPending || bots.isPending });
  return items.map(item => ({ ...item, state: item.id === "mail" ? observedState(mail) : item.id === "oa" ? observedState(oa)
    : item.id === "feishu" || item.id === "dingtalk" || item.id === "wecom" ? platformState : observedState(watch) }));
}

function PlatformSettings({ client, platform }: { client: LegalworkServerClient; platform: "feishu" | "dingtalk" | "wecom" }) {
  const [params, setParams] = useSearchParams();
  const section = params.get("platformTab") === "application" ? "application" : "group";
  const copy = lexorderSettingsCopy();
  return <div className="space-y-6">
    <HubTabs<"group" | "application"> label="连接用途" value={section} onChange={value => setParams(previous => {
      const next = new URLSearchParams(previous);
      if (value === "application") next.set("platformTab", value); else next.delete("platformTab");
      return next;
    })} items={[{ id: "group", label: copy.group }, { id: "application", label: copy.application }]} />
    {section === "group" ? <NotifySection client={client} platform={platform} /> : <NotifyAppsSection client={client} platform={platform} />}
  </div>;
}

export function LexorderIntegrationSettings({ client, service }: { client: LegalworkServerClient; service: LexorderIntegrationService }) {
  return <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">正在打开设置…</p>}>
    <IntegrationSettingsPanel client={client} service={service} />
  </Suspense>;
}

function IntegrationSettingsPanel({ client, service }: { client: LegalworkServerClient; service: LexorderIntegrationService }) {
  const location = useLocation();
  if (service === "mail") return <MailSettings client={client} />;
  if (service === "feishu" || service === "dingtalk" || service === "wecom") return <PlatformSettings key={service} client={client} platform={service} />;
  if (service === "oa") return <div className="space-y-6">
    <OaSettings client={client} presentation="connection" />
    <Button variant="outline" nativeButton={false} render={<Link to={"/back-office?lexorder=oa&returnTo=" + encodeURIComponent(location.pathname + location.search)} />}>在后台处理案件关联与同步记录</Button>
  </div>;
  return <MatterWatchSettings client={client} service={service} />;
}
