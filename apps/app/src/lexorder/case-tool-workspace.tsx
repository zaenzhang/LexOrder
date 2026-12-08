import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, FileText } from "lucide-react";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SectionHeading } from "@/react-app/design-system/surface";
import { workspaceViewRoute, type CaseToolWorkspace } from "@/react-app/shell/workspace-routes";
import { finishCaseTool } from "./case-tools-controller";
import { caseToolCardsId, caseToolRoute, caseToolTitle, readCaseToolDocument, requestCaseTool, requestCaseToolFile, sameCaseToolScope, useCaseTools, type ActiveCaseTool, type CaseToolContext } from "./case-tools";
import { useTaskArtifactLink } from "./task-artifact-link";

const ChronologyPanel = lazy(() => import("./chronology/chronology-panel").then(module => ({ default: module.ChronologyPanel })));
const CiteCheckPanel = lazy(() => import("./cite-check/cite-check-panel").then(module => ({ default: module.CiteCheckPanel })));
const CiteCheckWorkbench = lazy(() => import("./cite-check/workbench").then(module => ({ default: module.CiteCheckWorkbench })));
const FilePicker = lazy(() => import("./chronology/chronology-file-picker").then(module => ({ default: module.ChronologyFilePicker })));

function routeInput(search: string): CaseToolContext {
  const query = new URLSearchParams(search);
  const path = query.get("file");
  return {
    sessionId: query.get("session") || undefined,
    reportId: query.get("report") || undefined,
    document: path ? { path, expectedSha256: query.get("sha256") || undefined } : undefined,
  };
}

function CitationWorkspace({ action, onOpenFile }: { action: ActiveCaseTool; onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void }) {
  const navigate = useNavigate();
  const initialMode = action.scope.reportId || action.scope.document ? "reports" : "workbench";
  const [mode, setMode] = useState(initialMode);
  const [visited, setVisited] = useState<string[]>([initialMode]);
  const [picker, setPicker] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string>();
  const { client, workspaceId, sessionId } = action.scope;
  const artifacts = useTaskArtifactLink(action.scope);
  if (!sessionId) return null;
  const selectMode = (value: string) => {
    setMode(value);
    setVisited(current => current.includes(value) ? current : [...current, value]);
  };
  const updateContext = (update: Partial<CaseToolContext>) => {
    const current = useCaseTools.getState().active;
    if (current?.id !== action.id || current.blocked) return;
    const scope = { ...current.scope, ...update };
    useCaseTools.setState({ active: { ...current, scope } });
    navigate(caseToolRoute("cite", scope), { replace: true });
  };
  const openSource = (path: string, focusTargetId?: string) => onOpenFile({ kind: "file", path, name: path.split("/").at(-1) ?? path }, focusTargetId);
  return <Tabs value={mode} onValueChange={value => { if (typeof value === "string") selectMode(value); }} className="min-w-0 gap-4">
    <TabsList className="max-w-full flex-wrap group-data-horizontal/tabs:h-auto" aria-label="核引方式">
      <TabsTrigger value="workbench">逐条核引工作台</TabsTrigger>
      <TabsTrigger value="reports">保存稿与历史报告</TabsTrigger>
    </TabsList>
    <TabsContent value="workbench" keepMounted>
      {visited.includes("workbench") && <CiteCheckWorkbench client={client} workspaceId={workspaceId} sessionId={sessionId} active={mode === "workbench"}
        onReportSaved={reportId => artifacts.recordArtifact({ kind: "report", reportId })} />}
    </TabsContent>
    <TabsContent value="reports" keepMounted className="space-y-4">
      {visited.includes("reports") && <>
        <div className="space-y-2">
          <Button type="button" variant="outline" size="sm" disabled={reading} onClick={() => setPicker(true)}><FileText />{reading ? "正在读取保存版本…" : "选择本案保存稿"}</Button>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <CiteCheckPanel client={client} workspaceId={workspaceId} sessionId={sessionId} initialDocument={action.scope.document} reportId={action.scope.reportId}
          onOpenSource={openSource} onOpenWorkbench={() => selectMode("workbench")} onReportSelect={reportId => updateContext({ reportId })}
          onReportSaved={reportId => artifacts.recordArtifact({ kind: "report", reportId })} />
      </>}
    </TabsContent>
    {artifacts.status}
    {picker && <FilePicker client={client} workspaceId={workspaceId} selectedPaths={[]} maxSelection={1} extensions={/\.(docx|txt|md|markdown)$/iu}
      title="选择本案保存稿" description="选择一份本案已保存的 DOCX、TXT 或 Markdown。核对时会验证本次选择的保存版本。"
      close={() => setPicker(false)} onSelect={paths => {
        const path = paths[0];
        if (!path) return;
        setReading(true); setError(undefined);
        void readCaseToolDocument(client, workspaceId, path).then(document => {
          updateContext({ document, reportId: undefined });
        }).catch(failure => setError(failure instanceof Error ? failure.message : "未能读取保存稿，请重试。"))
          .finally(() => setReading(false));
      }} />}
  </Tabs>;
}

/** A routed project pane; opening a source uses the existing file viewer beside it. */
export function CaseToolWorkspacePage({ tool, client, workspaceId, projectId, active = true }: {
  tool: CaseToolWorkspace; client: LegalworkServerClient; workspaceId: string; projectId: string; active?: boolean;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const action = useCaseTools(state => state.active);
  const request = useCaseTools(state => state.request);
  const initialized = useRef(false);
  const ownsAction = action?.tool === tool && action.scope.projectId === projectId;
  const connected = ownsAction && !action.blocked && sameCaseToolScope(action.scope, { projectId, workspaceId, client });
  useEffect(() => {
    if (ownsAction) initialized.current = true;
    if (!active || initialized.current || request) return;
    initialized.current = true;
    requestCaseTool(tool, { projectId, workspaceId, serverUrl: client.baseUrl, credentialScope: client.credentialScope, ...routeInput(location.search) }, {
      href: workspaceViewRoute(projectId, "tools"), triggerId: `${caseToolCardsId({ projectId }, true)}-${tool}`,
    });
  }, [active, ownsAction, request, tool, projectId, workspaceId, client.baseUrl, client.credentialScope, location.search]);
  if (!connected) return <div className="lw-project-page-content lw-project-page-top space-y-3">
    <p role={ownsAction ? "alert" : "status"} className="text-sm text-muted-foreground">{ownsAction ? "原案件或连接已变化，请返回原位置重新发起。" : "正在打开本案工具…"}</p>
    <Button variant="outline" onClick={() => ownsAction ? finishCaseTool(navigate) : navigate(workspaceViewRoute(projectId, "tools"))}>返回办案工具</Button>
  </div>;
  return <ConnectedToolWorkspace key={action.id} action={action} tool={tool} active={active} client={client} workspaceId={workspaceId} />;
}

function ConnectedToolWorkspace({ action, tool, active, client, workspaceId }: { action: ActiveCaseTool; tool: CaseToolWorkspace; active: boolean; client: LegalworkServerClient; workspaceId: string }) {
  const navigate = useNavigate();
  const artifacts = useTaskArtifactLink(action.scope);
  const openFile = (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => { requestCaseToolFile(action.scope, entry, action.id, focusTargetId); };
  return <main className="lw-project-page-content lw-project-page-top @container min-w-0 space-y-5 pb-8" aria-label={caseToolTitle(tool)}>
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <SectionHeading size="page" title={caseToolTitle(tool) ?? "办案工具"} />
      <Button type="button" variant="ghost" size="sm" onClick={() => finishCaseTool(navigate)}><ArrowLeft />{action.origin.returnAction ? "返回起草结果" : action.origin.practice ? "返回五步演练" : "返回原位置"}</Button>
    </div>
    <p className="text-sm text-muted-foreground">{tool === "chronology" ? "对照出处逐条采用或排除，再导出大事记。打开材料后可在右侧查看，关闭文件后继续本条事件。" : "工作台按本案会话保存当前结果；普通报告按报告版本回看。打开保存稿后可在右侧对照。"}</p>
    <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">正在载入工具…</p>}>
      {tool === "chronology" ? <ChronologyPanel client={client} workspaceId={workspaceId} onOpenFile={openFile} active={active}
        onExported={result => artifacts.recordArtifact({ kind: "export", path: result.relativePath, revision: String(result.revision) })} /> : <CitationWorkspace key={action.id} action={action} onOpenFile={openFile} />}
    </Suspense>
    {artifacts.status}
  </main>;
}
