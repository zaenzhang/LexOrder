import { useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient, LegalworkWorkspaceInfo } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import type { DocumentDraftResult } from "@/lexorder/drafting/drafting-client";
import { useWordServerClient } from "@/word-addin/use-word-server-client";
import { documentRelativePath, workspaceDocumentPath } from "./document-path";
import { CiteCheckPanel } from "./panels/cite-check-panel";
import { ChoiceField } from "./panels/panel-shared";
import { StylePanel } from "./panels/style-panel";
import { TemplatePanel } from "./panels/template-panel";
import { getDocumentUrl, isSnapshotCurrent, isWpsDocumentHost, locateCitation, openDocument, readDocumentSnapshot, saveCurrentDocument } from "./wps";

type Panel = "templates" | "styles" | "citations";
const panels: Array<{ id: Panel; label: string }> = [
  { id: "templates", label: "选模板" }, { id: "styles", label: "套版式" }, { id: "citations", label: "核对引文" },
];

function CitationWorkspace({ client, workspace }: { client: LegalworkServerClient; workspace: LegalworkWorkspaceInfo }) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const sessions = useQuery({
    queryKey: ["lexorder-wps-sessions", client.baseUrl, client.credentialScope, workspace.id],
    queryFn: () => client.listSessions(workspace.id, { roots: true, limit: 100 }),
    refetchOnWindowFocus: false,
  });
  const selected = sessions.data?.items.find(session => session.id === sessionId);
  return <section className="grid min-w-0 gap-4">
    <p className="text-sm text-muted-foreground">核对结果保存在所选案件的对话中；在律迹中也可查看。</p>
    {sessions.isPending ? <p role="status">正在读取对话…</p> : sessions.isError ? <p role="alert" className="text-sm text-destructive">无法读取案件对话，请重新加载。</p>
      : sessions.data.items.length === 0 ? <p role="status" className="text-sm">该案件还没有对话。请在律迹中为该案件新建对话，然后点击「刷新对话」。</p>
      : <ChoiceField label="保存核对结果的对话" value={selected?.id ?? null} placeholder="请选择对话"
          options={sessions.data.items.map(session => ({ value: session.id, label: session.title || "未命名对话" }))}
          onChange={setSessionId} />}
    <Button type="button" variant="outline" disabled={sessions.isFetching} onClick={() => void sessions.refetch()}>{sessions.isFetching ? "正在刷新对话…" : "刷新对话"}</Button>
    {selected && <CiteCheckPanel client={client} workspaceId={workspace.id} sessionId={selected.id}
      onReadSnapshot={readDocumentSnapshot} onIsSnapshotCurrent={isSnapshotCurrent} onLocateCitation={locateCitation} />}
  </section>;
}

function WorkspaceTools({ client, workspace }: { client: LegalworkServerClient; workspace: LegalworkWorkspaceInfo }) {
  const panelId = useId();
  const [panel, setPanel] = useState<Panel>("templates");
  const activePanel = useRef<Panel>("templates");
  const openResult = async (owner: "templates" | "styles", relativePath: string) => {
    // A background completion keeps its result without stealing the active WPS document.
    if (activePanel.current !== owner) return;
    await openDocument(workspaceDocumentPath(workspace, relativePath));
  };
  const restyle = async (styleId: string, resourceVersion?: string, styleVersion?: string): Promise<DocumentDraftResult> => {
    const fileName = getDocumentUrl();
    if (!fileName) throw new Error("请先把当前文档另存为所选案件目录内的 DOCX，然后重试。");
    const sourcePath = documentRelativePath(workspace, fileName);
    if (!/\.docx$/i.test(sourcePath)) throw new Error("请先在 WPS 中将当前文档另存为 .docx，再套版式。");
    await saveCurrentDocument(fileName);
    return client.lexorder<DocumentDraftResult>(`/workspaces/${encodeURIComponent(workspace.id)}/document-restyle`, {
      method: "POST", body: { sourcePath, styleId, resourceVersion, styleVersion },
    });
  };
  return <div className="grid min-w-0 gap-4">
    <nav aria-label="文档工具" className="flex flex-wrap gap-1 border-b pb-3">
      {panels.map(item => <Button key={item.id} type="button" variant="choice" size="sm"
        aria-pressed={panel === item.id} aria-controls={`${panelId}-${item.id}`}
        onClick={() => { activePanel.current = item.id; setPanel(item.id); }}>{item.label}</Button>)}
    </nav>
    {/* Keep mounted panels so a tab change preserves drafts and in-flight result state. */}
    <div id={`${panelId}-templates`} hidden={panel !== "templates"}><TemplatePanel client={client} workspaceId={workspace.id}
      onOpenDocument={relativePath => openResult("templates", relativePath)} /></div>
    <div id={`${panelId}-styles`} hidden={panel !== "styles"}><StylePanel client={client} workspaceId={workspace.id} onRestyle={restyle}
      onOpenDocument={relativePath => openResult("styles", relativePath)} /></div>
    <div id={`${panelId}-citations`} hidden={panel !== "citations"}><CitationWorkspace client={client} workspace={workspace} /></div>
  </div>;
}

export function WpsAddinRoot({ onReconnect }: { onReconnect: () => void }) {
  const client = useWordServerClient();
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [hostAvailable, setHostAvailable] = useState(isWpsDocumentHost);
  const workspaces = useQuery({
    queryKey: ["lexorder-wps-workspaces", client.baseUrl, client.credentialScope],
    queryFn: () => client.listWorkspaces(),
    refetchOnWindowFocus: false,
  });
  const items = (workspaces.data?.items ?? []).filter(workspace => workspace.preset !== "wiki" && workspace.preset !== "main-assistant");
  const selected = items.find(workspace => workspace.id === workspaceId);
  return <main lang="zh-CN" className="min-h-dvh min-w-0 space-y-4 bg-background p-4 text-foreground [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-lg font-semibold">律迹 · WPS 文字</h1>
      <Button type="button" size="sm" variant="ghost" onClick={onReconnect}>重新连接</Button>
    </header>
    <p className="break-all text-xs text-muted-foreground">已连接：{client.baseUrl}</p>
    {!hostAvailable && <div className="grid gap-2 rounded-[var(--lw-radius-lg)] border p-3">
      <p role="status" className="text-sm">请在 WPS 文字中打开文档，再从「律迹」功能区进入侧边栏。浏览器中无法读取或定位 WPS 正文。</p>
      <Button type="button" size="sm" variant="outline" onClick={() => setHostAvailable(isWpsDocumentHost())}>重新检测文档</Button>
    </div>}
    {workspaces.isPending ? <p role="status">正在读取案件…</p> : workspaces.isError ? <p role="alert" className="text-sm text-destructive">案件读取失败，请确认律迹正在运行并刷新。</p>
      : items.length === 0 ? <p role="status" className="text-sm">暂无可用案件，请先在律迹中创建或打开案件。</p>
      : <ChoiceField label="当前案件" value={selected?.id ?? null} placeholder="请选择案件"
          options={items.map(workspace => ({ value: workspace.id, label: workspace.name || workspace.id }))} onChange={setWorkspaceId} />}
    <Button type="button" variant="outline" size="sm" disabled={workspaces.isFetching} onClick={() => void workspaces.refetch()}>{workspaces.isFetching ? "正在刷新案件…" : "刷新案件"}</Button>
    {selected && <WorkspaceTools key={JSON.stringify([selected.id, selected.contentPath, selected.path])} client={client} workspace={selected} />}
    <footer className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">
      <p>数据去向：模板字段、排版请求和核对的当前正文发送至上方显示的本机律迹服务。此侧边栏不调用在线 AI。</p>
      <p>引文核对范围为正文；法律适用和引用对论点的支持仍需律师判断。</p>
    </footer>
  </main>;
}
