import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, FileText } from "lucide-react";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { workspaceViewRoute, type CaseToolWorkspace } from "@/react-app/shell/workspace-routes";
import { finishCaseTool } from "./case-tools-controller";
import { caseToolCardsId, caseToolRoute, caseToolTitle, readCaseToolDocument, requestCaseTool, requestCaseToolFile, sameCaseToolScope, useCaseTools, type ActiveCaseTool, type CaseToolContext } from "./case-tools";
import { useTaskArtifactLink } from "./task-artifact-link";
import { useWorkbenchLanguage } from "./tauri-workbench/workbench-language";
import { getCiteWorkbenchHistory } from "./cite-check/workbench-client";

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

function CitationWorkspace({ action, onOpenFile, onLeaveGuard }: { action: ActiveCaseTool; onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void; onLeaveGuard: (guard: ((action: () => void) => void) | null) => void }) {
  const navigate = useNavigate();
  const { t } = useWorkbenchLanguage();
  const initialMode = action.scope.reportId || action.scope.document ? "reports" : "workbench";
  const [mode, setMode] = useState(initialMode);
  const [visited, setVisited] = useState<string[]>([initialMode]);
  const reportsVisited = useRef(Boolean(action.scope.document));
  const [picker, setPicker] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string>();
  const [workbenchReport, setWorkbenchReport] = useState<string>();
  const [resolvedReport, setResolvedReport] = useState<{ id: string; workbench: boolean }>();
  const { client, workspaceId, sessionId } = action.scope;
  const artifacts = useTaskArtifactLink(action.scope);
  useEffect(() => {
    const reportId = action.scope.reportId;
    if (!sessionId || !reportId) return;
    const abort = new AbortController();
    void getCiteWorkbenchHistory({ client, workspaceId, sessionId }, abort.signal).then(history => {
      if (abort.signal.aborted) return;
      const workbench = history.items.some(item => item.reportId === reportId);
      setResolvedReport({ id: reportId, workbench });
      if (workbench) {
        setWorkbenchReport(reportId); setMode("workbench");
        setVisited(current => reportsVisited.current ? current.includes("workbench") ? current : [...current, "workbench"] : ["workbench"]);
      } else reportsVisited.current = true;
    }).catch(failure => { if (!abort.signal.aborted) setError(failure instanceof Error ? failure.message : t("Could not read workbench history.", "未能读取工作台历史。", "Der Prüfplatzverlauf konnte nicht gelesen werden.")); });
    return () => abort.abort();
  }, [client.baseUrl, client.credentialScope, workspaceId, sessionId, action.scope.reportId]);
  if (!sessionId) return null;
  const selectMode = (value: string) => {
    if (value === "reports") reportsVisited.current = true;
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
    <TabsList className="max-w-full flex-wrap group-data-horizontal/tabs:h-auto" aria-label={t("Citation checking modes", "核引方式", "Arten der Zitierprüfung")}>
      <TabsTrigger value="workbench">{t("Citation workbench", "逐条核引工作台", "Zitierprüfplatz")}</TabsTrigger>
      <TabsTrigger value="reports">{t("Saved drafts and reports", "保存稿与历史报告", "Gespeicherte Entwürfe und Berichte")}</TabsTrigger>
    </TabsList>
    <TabsContent value="workbench" keepMounted>
      {visited.includes("workbench") && <CiteCheckWorkbench client={client} workspaceId={workspaceId} sessionId={sessionId} active={mode === "workbench"}
        initialReportId={workbenchReport} onOpenSource={onOpenFile} onLeaveGuard={onLeaveGuard}
        onReportSelect={reportId => updateContext({ reportId, document: undefined })}
        onReportSaved={reportId => artifacts.recordArtifact({ kind: "report", reportId })} />}
    </TabsContent>
    <TabsContent value="reports" keepMounted className="space-y-4">
      {visited.includes("reports") && <>
        <div className="space-y-2">
          <Button type="button" variant="outline" size="sm" disabled={reading} onClick={() => setPicker(true)}><FileText />{reading ? t("Reading saved version…", "正在读取保存版本…", "Gespeicherte Version wird gelesen…") : t("Choose a saved matter draft", "选择本案保存稿", "Gespeicherten Aktenentwurf wählen")}</Button>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        {(!action.scope.reportId || resolvedReport?.id === action.scope.reportId) && <CiteCheckPanel client={client} workspaceId={workspaceId} sessionId={sessionId} initialDocument={action.scope.document} reportId={resolvedReport?.workbench ? undefined : action.scope.reportId}
          onOpenSource={openSource} onOpenWorkbench={() => selectMode("workbench")} onReportSelect={reportId => updateContext({ reportId })}
          onReportSaved={reportId => artifacts.recordArtifact({ kind: "report", reportId })} />}
      </>}
    </TabsContent>
    {artifacts.status}
    {picker && <FilePicker client={client} workspaceId={workspaceId} selectedPaths={[]} maxSelection={1} extensions={/\.(docx|txt|md|markdown)$/iu}
      title={t("Choose a saved matter draft", "选择本案保存稿", "Gespeicherten Aktenentwurf wählen")} description={t("Choose a saved DOCX, TXT, or Markdown from this matter; checking verifies that selected version.", "选择一份本案已保存的 DOCX、TXT 或 Markdown。核对时会验证本次选择的保存版本。", "Gespeichertes DOCX, TXT oder Markdown dieser Akte wählen. Die Prüfung kontrolliert die gewählte Version.")}
      close={() => setPicker(false)} onSelect={paths => {
        const path = paths[0];
        if (!path) return;
        setReading(true); setError(undefined);
        void readCaseToolDocument(client, workspaceId, path).then(document => {
          updateContext({ document, reportId: undefined });
        }).catch(failure => setError(failure instanceof Error ? failure.message : t("Could not read the saved draft. Try again.", "未能读取保存稿，请重试。", "Der gespeicherte Entwurf konnte nicht gelesen werden. Erneut versuchen.")))
          .finally(() => setReading(false));
      }} />}
  </Tabs>;
}

/** A routed project pane; opening a source uses the existing file viewer beside it. */
export function CaseToolWorkspacePage({ tool, client, workspaceId, projectId, active = true }: {
  tool: CaseToolWorkspace; client: LegalworkServerClient; workspaceId: string; projectId: string; active?: boolean;
}) {
  const location = useLocation();
  const { t } = useWorkbenchLanguage();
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
    <p role={ownsAction ? "alert" : "status"} className="text-sm text-muted-foreground">{ownsAction ? t("The original matter or connection changed. Return and start again.", "原案件或连接已变化，请返回原位置重新发起。", "Die ursprüngliche Akte oder Verbindung wurde geändert. Zurückkehren und erneut starten.") : t("Opening this matter tool…", "正在打开本案工具…", "Aktenwerkzeug wird geöffnet…")}</p>
    <Button variant="outline" onClick={() => ownsAction ? finishCaseTool(navigate) : navigate(workspaceViewRoute(projectId, "tools"))}>{t("Back to case tools", "返回办案工具", "Zurück zu den Aktenwerkzeugen")}</Button>
  </div>;
  return <ConnectedToolWorkspace key={action.id} action={action} tool={tool} active={active} client={client} workspaceId={workspaceId} />;
}

function ConnectedToolWorkspace({ action, tool, active, client, workspaceId }: { action: ActiveCaseTool; tool: CaseToolWorkspace; active: boolean; client: LegalworkServerClient; workspaceId: string }) {
  const navigate = useNavigate();
  const { t } = useWorkbenchLanguage();
  const leave = useRef<((action: () => void) => void) | null>(null);
  const artifacts = useTaskArtifactLink(action.scope);
  const openFile = (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => { requestCaseToolFile(action.scope, entry, action.id, focusTargetId); };
  return <main className="lw-project-page-content lw-project-page-top @container min-w-0 space-y-5 pb-8" aria-label={caseToolTitle(tool)}>
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <Button type="button" variant="ghost" size="sm" onClick={() => { const finish = () => finishCaseTool(navigate); if (leave.current) leave.current(finish); else finish(); }}><ArrowLeft />{action.origin.returnAction ? t("Return to draft result", "返回起草结果", "Zum Entwurfsergebnis zurück") : action.origin.practice ? t("Return to five-step practice", "返回五步演练", "Zur Fünf-Schritte-Übung zurück") : t("Return to origin", "返回原位置", "Zum Ausgangspunkt zurück")}</Button>
    </div>
    <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">{t("Loading tool…", "正在载入工具…", "Werkzeug wird geladen…")}</p>}>
      {tool === "chronology" ? <ChronologyPanel client={client} workspaceId={workspaceId} onOpenFile={openFile} active={active}
        onExported={result => artifacts.recordArtifact({ kind: "export", path: result.relativePath, revision: String(result.revision) })} /> : <CitationWorkspace key={action.id} action={action} onOpenFile={openFile} onLeaveGuard={guard => { leave.current = guard; }} />}
    </Suspense>
    {artifacts.status}
  </main>;
}
