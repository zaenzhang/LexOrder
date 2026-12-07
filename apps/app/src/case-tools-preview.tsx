/** @jsxImportSource react */
// Development-only real component scene. Every API response and file result is synthetic.
import { useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BrowserRouter, Link, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createLegalworkServerClient } from "@/app/lib/legalwork-server";
import type { RouteWorkspace } from "@/react-app/shell/route-workspaces";
import { TaskSuggestionCards } from "@/components/chat/task-suggestions";
import { CaseToolCards } from "@/lexorder/case-tool-cards";
import { CaseToolsController, CaseToolReturnBar } from "@/lexorder/case-tools-controller";
import { sameCaseToolScope, useCaseTools } from "@/lexorder/case-tools";
import { CaseToolsNativeTaskScene } from "../tests/fixtures/case-tools-native-task";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { PlatformProvider, createDefaultPlatform } from "@/react-app/kernel/platform";
import { setLocale } from "@/i18n";
import { defaultBackOfficeModel } from "@legalwork/types/back-office";
import "./app/index.css";

if (!import.meta.env.DEV) throw new Error("This scene is available only in development.");
declare global { interface Window { lexorderC1Root?: Root; lexorderC1Inspect?: () => { triggerId?: string; href?: string; activeId?: number } } }
window.lexorderC1Inspect = () => { const active = useCaseTools.getState().active; return { triggerId: active?.origin.triggerId, href: active?.origin.href, activeId: active?.id }; };
setLocale("zh");
const baseUrl = "https://case-tools.synthetic.invalid";
const client = createLegalworkServerClient({ baseUrl, token: "synthetic" });
const workspaces: RouteWorkspace[] = ["a", "b"].map(id => ({ id: `case-${id}`, name: `合成案件 ${id.toUpperCase()}`, displayNameResolved: `合成案件 ${id.toUpperCase()}`, path: `/synthetic/${id}`, preset: "starter", workspaceType: "local" }));
const originalFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const request = new Request(input, init), url = new URL(request.url);
  if (url.origin !== baseUrl) return originalFetch(input, init);
  const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
  if (url.pathname.endsWith("/document-templates")) return json({ templates: [{ id: "synthetic-draft", title: "合成文书模板", description: "仅演示原有模板选择器。", fields: [] }], styles: [{ id: "court-common", name: "法院文书通行版式" }] });
  if (url.pathname.endsWith("/document-draft")) {
    const project = url.pathname.includes("case-b") ? "B" : "A";
    return json({ relativePath: `文书/合成-${project}.docx`, sha256: project.toLowerCase().repeat(64), contentId: null, labelStatus: "written", warnings: [], message: "合成响应：未生成磁盘文件", fonts: { source: "unverified", title: "合成", body: "合成", heading1: "合成", heading2: "合成", pageNumber: "合成", unverified: [] } });
  }
  if (url.pathname === "/lexorder/personal-preferences") return json({ forum: "cn-mainland", hasOwnForum: true, source: "personal", revision: 1, writable: true, reason: null });
  if (url.pathname.endsWith("/legal-context")) return json({ context: { version: 1, forum: "cn-mainland", governingLaw: [], comparative: [], asOf: null, history: [] }, calculationsNeedingReview: [] });
  if (url.pathname === "/lexorder/resource-catalog") return json({ selection: { jurisdictions: ["cn-mainland"], all: false }, versions: { mainlandSources: "synthetic", researchProvidersCheckedAt: "2026-12-07" }, sources: [], statutes: [], templates: [{ id: "synthetic-draft", title: "合成文书模板", kind: "document", jurisdiction: "cn-mainland" }], styles: [{ id: "court-common", name: "法院文书通行版式", jurisdiction: "cn-mainland" }], citations: [], gaps: ["本预览不提供真实法规或全文。"] });
  if (url.pathname.endsWith("/skills")) return json({ items: [{ name: "cn-factual-chronology", kind: "workflow", description: "合成工作流原件；预览不运行模型。" }] });
  if (url.pathname.endsWith("/sessions")) return json({ items: [] });
  if (url.pathname === "/back-office") return json({ scope: "local", model: defaultBackOfficeModel(), records: [], views: [], permissions: { userId: "synthetic", model: true, edit: true, finance: true }, sync: { enabled: false, cursor: 0, pending: 0, error: null } });
  return json({ message: "此合成场景未提供该业务响应，请使用真实服务验证。" }, 404);
};

function Scene() {
  const location = useLocation();
  const [projectId, setProjectId] = useState<string | undefined>("case-a");
  const [opened, setOpened] = useState<{ projectId: string; path: string } | null>(null);
  const [prompt, setPrompt] = useState("");
  const file = useCaseTools(state => state.file);
  const routed = /^\/workspace\/([^/]+)/.exec(location.pathname)?.[1];
  const current = routed ?? projectId;
  useEffect(() => {
    if (!current || !file || !sameCaseToolScope(file.scope, { projectId: current, workspaceId: current, client })) return;
    setOpened({ projectId: current, path: file.entry.path });
    useCaseTools.setState({ file: null });
  }, [current, file]);
  const context = current ? { projectId: current, workspaceId: current, serverUrl: client.baseUrl, credentialScope: client.credentialScope } : {};
  const nativeTask = location.pathname === "/native-task" || location.pathname.includes("/session/synthetic-run-");
  return <div className="h-dvh overflow-y-auto bg-background text-foreground">
    <header className="flex flex-wrap items-center gap-2 border-b border-border p-3">
      <span className="text-xs text-muted-foreground">真实组件＋合成响应；不执行模型、不生成磁盘文件，不是 Word/WPS 验收。</span>
      <Link to="/case-tools-preview.html">首页卡片</Link><Link to="/workspace/case-a/tools">A 办案工具</Link><Link to="/workspace/case-b/tools">B 办案工具</Link><Link to="/native-task">原生任务</Link>
      <Button size="sm" variant="outline" onClick={() => document.documentElement.classList.toggle("dark")}>浅色 / 深色</Button>
    </header>
    <CaseToolReturnBar />
    {nativeTask ? <CaseToolsNativeTaskScene client={client} /> : <main className="mx-auto min-w-0 max-w-5xl space-y-5 p-5">
      {location.pathname.endsWith("/tools") ? <><h1 className="text-2xl font-semibold">办案工具 · {current}</h1><CaseToolCards context={context} directory /></> : <>
        <h1 className="text-2xl font-semibold">从这里开始</h1>
        <label className="block">项目<select aria-label="合成项目" className="ml-2 rounded border border-border bg-background p-2" value={projectId ?? ""} onChange={event => setProjectId(event.target.value || undefined)}><option value="">未选择案件</option>{workspaces.map(workspace => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>
        <TaskSuggestionCards caseContext={context} providerConnectedCount={1} onConnect={() => {}} onSelect={setPrompt} />
        {prompt && <output className="block whitespace-pre-wrap rounded-lg border border-border p-3">{prompt}</output>}
      </>}
      {opened && <section role="region" aria-label="目标案件文件请求" className="space-y-2 rounded-lg border border-border p-4">
        <h2 className="font-medium">文件请求：{opened.projectId}</h2><p>{opened.path}</p><p className="text-xs text-muted-foreground">仅记录真实组件发出的文件请求；此预览不提供文件阅读宿主。</p>
      </section>}
    </main>}
    <CaseToolsController workspaces={workspaces} baseUrl={baseUrl} token="synthetic" onCreateSession={async () => "synthetic-new-session"} onAskSmsAssistant={() => {}} />
    <Toaster />
  </div>;
}
const host = document.getElementById("root");
if (!host) throw new Error("Missing synthetic preview root");
const root = window.lexorderC1Root ?? createRoot(host);
window.lexorderC1Root = root;
root.render(<BrowserRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PlatformProvider value={createDefaultPlatform()}><TooltipProvider><Scene /></TooltipProvider></PlatformProvider></QueryClientProvider></BrowserRouter>);
if (import.meta.hot) import.meta.hot.dispose(() => { window.fetch = originalFetch; });
