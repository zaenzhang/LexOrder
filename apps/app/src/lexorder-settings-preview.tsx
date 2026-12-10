/** @jsxImportSource react */
// Development-only real component composition. All API responses and writes are synthetic.
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Link, useLocation, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { z } from "zod";
import { legalResearchProviders } from "@legalwork/types/legal-research";
import { WatchAuthorizationUpdateSchema, WatchAuthorizationViewSchema } from "@legalwork/types/lexorder-watch";
import { createLegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { PlatformProvider, createDefaultPlatform } from "@/react-app/kernel/platform";
import { McpView } from "@/react-app/domains/settings/pages/mcp-view";
import { ExtensionsView, type ExtensionsViewProps } from "@/react-app/domains/settings/pages/extensions-view";
import { LegalResourcesDialog } from "@/lexorder/legal-resources-dialog";
import { OaOperationsPage } from "@/lexorder/oa/oa-operations-page";
import { setLocale } from "@/i18n";
import { officialLegalResearchMcpEntries } from "@/app/legal-research-mcp";
import { WpsAddinSettings } from "@/lexorder/wps-addin-settings";
import mainland from "../../server/resources/lexorder/law-data/cn-mainland/research-sources/cn-sources.json";
import genericOa from "../../server/src/lexorder/oa/mappings/generic-rest.json";
import "./app/index.css";

if (!import.meta.env.DEV) throw new Error("This fixture is available only in development.");
setLocale("zh");
const origin = "http://synthetic-settings.invalid";
const requests: { method: string; path: string; body: Record<string, unknown> }[] = [];
declare global { interface Window { lexorderA3Fixture: { requests: typeof requests }; lexorderA3Root?: Root } }
window.lexorderA3Fixture = { requests };
const configured = { kdniao: true, kuaidi100: true, yuandian: true };
let authorization = WatchAuthorizationViewSchema.parse({ revision: 1, grants: { kdniao: [], kuaidi100: [], yuandian: [] }, writable: true,
  workspaces: [{ id: "synthetic-a", name: "合成甲案" }, { id: "synthetic-b", name: "合成乙案" }] });
const capability = (supported: boolean) => ({ supported, detail: supported ? "合成适配器支持此操作" : "此平台尚不支持此操作", documentationUrl: "https://example.invalid/synthetic" });
const platforms: ("feishu" | "dingtalk" | "wecom")[] = ["feishu", "dingtalk", "wecom"];
const bots = { revision: 1, timeZone: "Asia/Shanghai", dailyTime: "09:00", upcomingDays: 7, channels: platforms.map(platform => ({
  platform, enabled: false, topics: { deadlines: true, hearings: true, matterUpdates: false }, includeMatterName: false,
  webhookConfigured: false, webhookHost: null, signingSecretConfigured: false, lastDelivery: null,
})) };
const apps = { revision: 1, vaultNotice: "合成设置；不保存真实凭据。", channels: platforms.map(platform => ({
  platform, enabled: false, appId: "synthetic-app", corpId: "synthetic-corp", agentId: "1", configured: true, secretConfigured: true,
  content: { deadlines: true, hearings: true, todos: false, events: true }, calendarId: "", operatorId: "", assigneeIds: [], groupId: "", detailUrl: "",
  capabilities: { sendTodo: capability(platform !== "wecom"), syncEvent: capability(true), readGroupMessages: capability(platform === "feishu") },
})) };
const passwords = { items: [{ id: "synthetic-pkulaw-login", label: "法宝合成登录", origin: "https://www.pkulaw.com", username: "synthetic", updatedAt: 1,
  websites: [{ providerId: "pkulaw", url: "https://www.pkulaw.com/", name: "北大法宝" }] }] };
const originalFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const request = new Request(input, init), url = new URL(request.url);
  if (url.origin !== origin) return originalFetch(input, init);
  const raw: unknown = request.method === "GET" ? {} : await request.json();
  const body = z.record(z.string(), z.unknown()).parse(raw);
  requests.push({ method: request.method, path: url.pathname, body });
  const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
  if (url.pathname === "/lexorder/watch/settings") {
    if (request.method === "PUT") {
      if ("kdniaoApiKey" in body) configured.kdniao = body.kdniaoApiKey !== "";
      if ("kuaidi100Key" in body) configured.kuaidi100 = body.kuaidi100Key !== "";
      if ("yuandianApiKey" in body) configured.yuandian = body.yuandianApiKey !== "";
    }
    return json(configured);
  }
  if (url.pathname === "/lexorder/watch/authorization") {
    if (request.method === "PUT") {
      const update = WatchAuthorizationUpdateSchema.parse(body);
      if (update.expectedRevision !== authorization.revision) return json({ code: "lexorder_watch_revision", message: "合成并发修改" }, 409);
      authorization = { ...authorization, revision: authorization.revision + 1, grants: { ...authorization.grants, [update.service]: update.workspaceIds } };
    }
    return json(authorization);
  }
  if (url.pathname === "/lexorder/personal-preferences") return json({ forum: "cn-mainland", hasOwnForum: true, source: "personal", revision: 1, writable: true, reason: null });
  if (url.pathname === "/lexorder/resource-catalog") {
    const jurisdictions = url.searchParams.get("jurisdictions")?.split(",").filter(Boolean) ?? [];
    const all = url.searchParams.get("all") === "1", cn = all || jurisdictions.includes("cn-mainland");
    return json({ selection: { jurisdictions, all }, versions: { mainlandSources: mainland.version, researchProvidersCheckedAt: "2026-10-28" },
      sources: [...(cn ? mainland.sources.map(source => ({ ...source, jurisdictions: ["cn-mainland"], providerId: legalResearchProviders.some(provider => provider.id === source.id) ? source.id : undefined })) : []),
        ...legalResearchProviders.filter(provider => !provider.countries.includes("CN") && (all || provider.countries.some(country => jurisdictions.includes(country))))
          .map(provider => ({ id: provider.id, providerId: provider.id, name: provider.name, jurisdictions: provider.countries, category: "commercial", url: provider.researchUrl,
            requiresLogin: true, verifiedOn: "2026-10-28", capabilities: { open: "documented", search: "login-required", fullText: "login-required" }, notes: "既有目录的合成响应；没有连接真实数据库。" }))],
      statutes: [], templates: [], styles: [], citations: jurisdictions.map(jurisdiction => ({ jurisdiction, level: jurisdiction === "cn-mainland" ? "original-text" : "format-only", profileId: jurisdiction, version: "synthetic", ruleCount: 0 })), gaps: ["本预览不模拟实际法规、模板和出件；只验证设置组件与导航。"] });
  }
  if (url.pathname === "/lexorder/notify/settings") return json(bots);
  if (url.pathname === "/lexorder/notify/apps/settings") return json(apps);
  if (url.pathname === "/lexorder/mail/accounts") return json({ accounts: [], mcp: { available: false, reason: "本预览没有真实邮箱服务。" } });
  if (url.pathname === "/lexorder/oa/settings") return json({ revision: 1, enabled: false, baseUrl: "", pushPath: "/cases", pullPath: "/cases", pushMethod: "POST", pushEnabled: false, pullEnabled: false,
    intervalMinutes: 60, mappingId: "generic-rest", timeoutSeconds: 30, maxAttempts: 3,
    auth: { kind: "none", username: "", headerName: "X-API-Key", keyId: "", signatureHeader: "X-OA-Signature", timestampHeader: "X-OA-Timestamp", configured: false } });
  if (url.pathname === "/lexorder/oa/mappings") return json({ mappings: [genericOa] });
  if (url.pathname === "/lexorder/oa/conflicts") return json({ conflicts: [] });
  if (url.pathname === "/lexorder/oa/unmatched" || url.pathname === "/lexorder/oa/history") return json({ records: [] });
  if (url.pathname === "/lexorder/ledger") return json({ rows: [], issues: [] });
  if (url.pathname === "/browser-passwords") return json(passwords);
  if (url.pathname.endsWith("/legal-context")) return json({ context: { version: 1, forum: "cn-mainland", governingLaw: ["cn-mainland"], comparative: [], asOf: null, history: [] }, calculationsNeedingReview: [] });
  return json({ configured: true, requiresSignIn: false, connectors: [], connections: [], providers: [], items: [] });
};
const client = createLegalworkServerClient({ baseUrl: origin, hostToken: "synthetic-owner" });
const noop = () => {};
const props: ExtensionsViewProps = {
  client, storageWorkspaceId: "synthetic-a", workspaceKey: "synthetic-a", libraryConnection: client,
  busy: false, developerMode: false, selectedWorkspaceRoot: "/synthetic", isRemoteWorkspace: false,
  canEditPlugins: true, canUseGlobalScope: true, suggestedPlugins: [], onRefresh: noop,
  extensions: { pluginScope: "global", setPluginScope: noop, refreshPlugins: noop, pluginConfigPath: () => null, pluginConfig: () => null, pluginList: () => [], pluginInput: () => "", setPluginInput: noop, pluginStatus: () => null, addPlugin: noop, removePlugin: noop, isPluginInstalledByName: () => false, activePluginGuide: () => null, setActivePluginGuide: noop },
  skillTools: { importedPackages: async () => [], removeImportedPackage: async () => {}, revealSkillsFolder: noop },
  mcpView: <McpView busy={false} selectedWorkspaceRoot="/synthetic" isRemoteWorkspace={false} mcpServers={[]} mcpStatus={null} mcpStatuses={{}} mcpConnectingName={null} selectedMcp={null} setSelectedMcp={noop} quickConnect={officialLegalResearchMcpEntries} connectMcp={entry => { requests.push({ method: "MCP_SETUP", path: entry.url ?? "", body: { name: entry.serverName ?? entry.name, oauth: entry.oauth ?? null, hasCredential: Boolean(entry.headers?.Authorization) } }); return Promise.resolve(false); }} authorizeMcp={noop} logoutMcpAuth={noop} removeMcp={noop} />,
};
function Preview() {
  const location = useLocation(), navigate = useNavigate(), params = new URLSearchParams(location.search);
  const resources = params.get("view") === "resources", operations = location.pathname === "/back-office" && params.get("lexorder") === "oa";
  return <div className="flex h-screen flex-col bg-background">
    <header className="flex flex-wrap items-center gap-3 border-b p-3 text-xs">
      <strong>合成设置验收 · 真实组件／模拟 API · 不连接外部平台</strong>
      <Button size="sm" variant="outline" nativeButton={false} render={<Link to="/lexorder-settings-preview.html" />}>集成</Button>
      <Button size="sm" variant="outline" nativeButton={false} render={<Link to="/lexorder-settings-preview.html?view=resources" />}>研究</Button>
      <Button size="sm" variant="outline" nativeButton={false} render={<Link to="/lexorder-settings-preview.html?view=office" />}>WPS 状态</Button>
    </header>
    <main className="min-h-0 flex-1 overflow-y-auto">{params.get("view") === "office" ? <div className="mx-auto max-w-3xl p-6"><WpsAddinSettings desktop readStatus={async () => ({ platform: "win32", paneBundlePresent: true, listenerRunning: false, taskpaneUrl: null, installation: "unverified", documentConnection: "unverified" })} /></div> : resources ? <div className="p-6"><LegalResourcesDialog client={client} entry="a3" /></div>
      : operations ? <OaOperationsPage client={client} onBack={() => navigate(params.get("returnTo") ?? "/lexorder-settings-preview.html")} />
      : <ExtensionsView {...props} />}</main>
    <Toaster />
  </div>;
}
const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const root = window.lexorderA3Root ?? createRoot(document.getElementById("root")!);
window.lexorderA3Root = root;
root.render(<MemoryRouter initialEntries={[window.location.pathname + window.location.search]}><QueryClientProvider client={cache}><PlatformProvider value={{ ...createDefaultPlatform(), openLink: noop }}><TooltipProvider><Preview /></TooltipProvider></PlatformProvider></QueryClientProvider></MemoryRouter>);
