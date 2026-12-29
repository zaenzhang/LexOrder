import { cn } from "@/lib/utils";
import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, type NavigateFunction, type NavigateOptions, type To } from "react-router-dom";
import { ArrowLeft, FileText, Loader2 } from "lucide-react";
import { desktopBridge } from "@/app/lib/desktop";
import { PanelHeader } from "@/react-app/design-system/panel-chrome";
import type { LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { workspaceViewRoute, type CaseToolWorkspace } from "@/react-app/shell/workspace-routes";
import { finishCaseTool } from "./case-tools-controller";
import { caseToolRoute, caseToolTitle, readCaseToolDocument, requestCaseTool, requestCaseToolFile, setActiveCaseTool, updateCaseToolEntry, useCaseTools, type ActiveCaseTool, type CaseToolContext } from "./case-tools";
import { useJurisdictionProfile } from "./jurisdiction-profile-client";
import { useTaskArtifactLink } from "./task-artifact-link";
import { useWorkbenchLanguage } from "./tauri-workbench/workbench-language";
import { getCiteWorkbenchHistory } from "./cite-check/workbench-client";
import { CaseToolWorkspaceMotion } from "./case-tool-workspace-motion";
import { calculateDeadlineRequest, draftDocumentRequest, draftProofPurposeRequest, tidyChronologyRequest } from "./assistant-requests";

const ChronologyPanel = lazy(() => import("./chronology/chronology-panel").then(module => ({ default: module.ChronologyPanel })));
const ChronologyManager = lazy(() => import("./chronology/chronology-manager").then(module => ({ default: module.ChronologyManager })));
const CitationDocumentEntry = lazy(() => import("./cite-check/document-entry").then(module => ({ default: module.CiteCheckDocumentEntry })));
const CiteCheckPanel = lazy(() => import("./cite-check/cite-check-panel").then(module => ({ default: module.CiteCheckPanel })));
const CiteCheckWorkbench = lazy(() => import("./cite-check/workbench").then(module => ({ default: module.CiteCheckWorkbench })));
const FilePicker = lazy(() => import("./chronology/chronology-file-picker").then(module => ({ default: module.ChronologyFilePicker })));
const EvidenceWorkspaceContent = lazy(() => import("./evidence/evidence-panel").then(module => ({ default: module.EvidenceWorkspaceContent })));
const RedactionWorkspaceContent = lazy(() => import("./redaction/redaction-preview").then(module => ({ default: module.RedactionWorkspaceContent })));
const DraftingPanel = lazy(() => import("./drafting/template-picker").then(module => ({ default: module.DraftingPanel })));
const SmsWorkspaceContent = lazy(() => import("./sms/sms-inbox").then(module => ({ default: module.SmsWorkspaceContent })));
const DeadlineCandidatesPanel = lazy(() => import("./deadlines/deadline-candidates-panel").then(module => ({ default: module.DeadlineCandidatesPanel })));

function CitationWorkspace({ action, active, onOpenFile, navigate }: { action: ActiveCaseTool; active: boolean; onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void; navigate: NavigateFunction }) {
  const { t } = useWorkbenchLanguage();
  const initialMode = action.scope.reportId || action.scope.document ? "reports" : "workbench";
  const [mode, setMode] = useState(initialMode);
  const [visited, setVisited] = useState<string[]>([initialMode]);
  const reportsVisited = useRef(Boolean(action.scope.document));
  const visible = useRef(active);
  useLayoutEffect(() => { visible.current = active; return () => { visible.current = false; }; }, [active]);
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
  if (!sessionId) return <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">{t("Loading tool…", "正在载入工具…", "Werkzeug wird geladen…")}</p>}>
    <CitationDocumentEntry action={action} active={active} onReady={result => {
      updateCaseToolEntry(action.id, current => ({ ...current, scope: { ...current.scope, sessionId: result.sessionId, reportId: result.reportId, document: undefined } }));
      const current = useCaseTools.getState().entries.find(entry => entry.id === action.id);
      if (current && !current.blocked && useCaseTools.getState().active?.id === action.id && visible.current) navigate(caseToolRoute("cite", current.scope), { replace: true });
    }} />
  </Suspense>;
  const selectMode = (value: string) => {
    if (value === "reports") reportsVisited.current = true;
    setMode(value);
    setVisited(current => current.includes(value) ? current : [...current, value]);
  };
  const updateContext = (update: Partial<CaseToolContext>) => {
    const current = useCaseTools.getState().active;
    if (current?.id !== action.id || current.blocked) return;
    const scope = { ...current.scope, ...update };
    setActiveCaseTool({ ...current, scope });
    navigate(caseToolRoute("cite", scope), { replace: true });
  };
  const openSource = (path: string, focusTargetId?: string) => onOpenFile({ kind: "file", path, name: path.split("/").at(-1) ?? path }, focusTargetId);
  const loading = <p role="status" className="text-sm text-muted-foreground">{t("Loading tool…", "正在载入工具…", "Werkzeug wird geladen…")}</p>;
  return <Tabs value={mode} onValueChange={value => { if (typeof value === "string") selectMode(value); }} className="min-w-0 gap-4">
    <TabsList className="max-w-full flex-wrap group-data-horizontal/tabs:h-auto" aria-label={t("Citation checking modes", "核引方式", "Arten der Zitierprüfung")}>
      <TabsTrigger value="workbench">{t("Citation workbench", "逐条核引工作台", "Zitierprüfplatz")}</TabsTrigger>
      <TabsTrigger value="reports">{t("Saved drafts and reports", "保存稿与历史报告", "Gespeicherte Entwürfe und Berichte")}</TabsTrigger>
    </TabsList>
    <TabsContent value="workbench" keepMounted>
      <Suspense fallback={loading}>
      {visited.includes("workbench") && <CiteCheckWorkbench client={client} workspaceId={workspaceId} sessionId={sessionId} active={active && mode === "workbench"}
        initialReportId={workbenchReport} onOpenSource={onOpenFile}
        onReportSelect={reportId => updateContext({ reportId, document: undefined })}
        onReportSaved={reportId => artifacts.recordArtifact({ kind: "report", reportId })} />}
      </Suspense>
    </TabsContent>
    <TabsContent value="reports" keepMounted className="space-y-4">
      {visited.includes("reports") && <>
        <div className="space-y-2">
          <Button type="button" variant="outline" size="sm" disabled={reading || picker} aria-busy={reading || picker} onClick={() => setPicker(true)}>{picker ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <FileText />}{reading ? t("Reading saved version…", "正在读取保存版本…", "Gespeicherte Version wird gelesen…") : t("Choose a saved matter draft", "选择本案保存稿", "Gespeicherten Aktenentwurf wählen")}</Button>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <Suspense fallback={loading}>{(!action.scope.reportId || resolvedReport?.id === action.scope.reportId) && <CiteCheckPanel client={client} workspaceId={workspaceId} sessionId={sessionId} initialDocument={action.scope.document} reportId={resolvedReport?.workbench ? undefined : action.scope.reportId}
          onOpenSource={openSource} onOpenWorkbench={() => selectMode("workbench")} onReportSelect={reportId => updateContext({ reportId })}
          onReportSaved={reportId => artifacts.recordArtifact({ kind: "report", reportId })} />}</Suspense>
      </>}
    </TabsContent>
    {artifacts.status}
    <Suspense fallback={null}>{picker && <FilePicker active={active && mode === "reports"} client={client} workspaceId={workspaceId} selectedPaths={[]} maxSelection={1} extensions={/\.(docx|txt|md|markdown)$/iu}
      title={t("Choose a saved matter draft", "选择本案保存稿", "Gespeicherten Aktenentwurf wählen")} description={t("Choose a saved DOCX, TXT, or Markdown from this matter; checking verifies that selected version.", "选择一份本案已保存的 DOCX、TXT 或 Markdown。核对时会验证本次选择的保存版本。", "Gespeichertes DOCX, TXT oder Markdown dieser Akte wählen. Die Prüfung kontrolliert die gewählte Version.")}
      close={() => setPicker(false)} onSelect={paths => {
        const path = paths[0];
        if (!path) return;
        setReading(true); setError(undefined);
        void readCaseToolDocument(client, workspaceId, path).then(document => {
          updateContext({ document, reportId: undefined });
        }).catch(failure => setError(failure instanceof Error ? failure.message : t("Could not read the saved draft. Try again.", "未能读取保存稿，请重试。", "Der gespeicherte Entwurf konnte nicht gelesen werden. Erneut versuchen.")))
          .finally(() => setReading(false));
      }} />}</Suspense>
  </Tabs>;
}

type WorkspaceProps = {
  action: ActiveCaseTool; tool: CaseToolWorkspace; active: boolean;
  caseTitle?: string;
  onAskSmsAssistant?: (input: { sourceId: string; rawText: string; workspaceId?: string; prompt?: string }) => void;
};

/** Router updates reach this small boundary, rather than every retained tool. */
export function CaseToolWorkspacePage(props: WorkspaceProps) {
  const navigate = useNavigate();
  const latest = useRef({ navigate, ask: props.onAskSmsAssistant });
  useLayoutEffect(() => { latest.current = { navigate, ask: props.onAskSmsAssistant }; });
  const go = useCallback((to: To | number, options?: NavigateOptions) => typeof to === "number"
    ? latest.current.navigate(to) : latest.current.navigate(to, options), []);
  const ask = useCallback((input: Parameters<NonNullable<WorkspaceProps["onAskSmsAssistant"]>>[0]) => latest.current.ask?.(input), []);
  return <CaseToolWorkspaceContent {...props} navigate={go} onAskSmsAssistant={props.onAskSmsAssistant ? ask : undefined} />;
}

/** Keep drafts mounted while unrelated tool navigation skips their render trees. */
const CaseToolWorkspaceContent = memo(function CaseToolWorkspaceContent({ action, tool, active, caseTitle, onAskSmsAssistant, navigate }: WorkspaceProps & { navigate: NavigateFunction }) {
  const { t } = useWorkbenchLanguage();
  const { client, workspaceId } = action.scope;
  const manager = tool === "chronology" && !action.scope.chronologyViewId;
  // Court SMS exists only where the matter's region lists it; elsewhere this workspace is the matter's deadlines.
  const profile = useJurisdictionProfile(client, { workspaceId });
  // Hidden until the profile is read; a profile that cannot be read keeps the tool reachable.
  const showSms = profile.data ? Boolean(profile.data.practice.projectEntries?.includes("sms")) : !profile.isPending;
  const visible = useRef(active); visible.current = active;
  const artifacts = useTaskArtifactLink(action.scope);
  const openFile = (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => {
    if (visible.current) requestCaseToolFile(action.scope, entry, action.id, focusTargetId);
  };
  const currentAction = () => { const current = useCaseTools.getState().active; return visible.current && current?.id === action.id && !current.blocked ? current : null; };
  // A request for the assistant leaves the tool and opens a new case chat with the text in its input box, unsent.
  const askAssistant = onAskSmsAssistant && ((prompt: string) => {
    const current = currentAction(); if (!current) return;
    setActiveCaseTool({ ...current, open: false }); onAskSmsAssistant({ sourceId: "", rawText: "", workspaceId, prompt });
  });
  const openSms = (input: { workspaceId: string; smsId: string }) => {
    const current = currentAction();
    if (!current || input.workspaceId !== workspaceId) return;
    requestCaseTool("sms", { ...current.scope, smsId: input.smsId, candidateId: undefined, calendar: undefined }, current.origin);
  };
  return <main className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden" data-case-tool-workspace={tool} aria-label={caseToolTitle(tool)}>
    <PanelHeader title={caseToolTitle(tool)} wrapActions>
      {tool === "draft" && action.scope.document && <Button variant="outline" size="sm" onClick={() => requestCaseTool("cite", { ...action.scope, reportId: undefined, openDocument: false }, {
        href: caseToolRoute(tool, action.scope), triggerId: `case-tool-check-draft-${action.id}`, returnAction: action,
      })} id={`case-tool-check-draft-${action.id}`}>{t("Check this draft", "核对此份草稿", "Diesen Entwurf prüfen")}</Button>}
      <Button type="button" variant="ghost" size="sm" onClick={() => finishCaseTool(navigate)}><ArrowLeft />{action.origin.returnAction?.tool === "chronology" ? t("Return to chronology manager", "返回时间线管理", "Zur Chronologieverwaltung zurück") : action.origin.returnAction ? t("Return to draft result", "返回起草结果", "Zum Entwurfsergebnis zurück") : action.origin.practice ? t("Return to five-step practice", "返回五步演练", "Zur Fünf-Schritte-Übung zurück") : t("Return to origin", "返回原位置", "Zum Ausgangspunkt zurück")}</Button>
    </PanelHeader>
    <div data-case-tool-scroll className={manager ? "min-h-0 flex-1 overflow-hidden" : "min-h-0 flex-1 overflow-auto"}>
    <div className={manager ? "h-full min-h-0 min-w-0" : "lw-project-page-content lw-project-page-top @container min-w-0 space-y-5 pb-8"}>
    <Suspense fallback={<p role="status" className={cn("text-sm text-muted-foreground", manager && "p-6")}>{t("Loading tool…", "正在载入工具…", "Werkzeug wird geladen…")}</p>}>
      <CaseToolWorkspaceMotion active={active} fill={manager}>
      {manager && <ChronologyManager scope={action.scope} caseTitle={caseTitle} active={active} onOpenFile={openFile} onAskAssistant={askAssistant && (() => askAssistant(tidyChronologyRequest))} onOpen={(target, triggerId) => {
        const current = currentAction(); if (!current || target.chronologyId !== workspaceId) return;
        requestCaseTool("chronology", { ...current.scope, chronologyViewId: target.viewId ?? "all", chronologyShow: target.show, chronologyEventId: target.eventId }, {
          href: caseToolRoute("chronology", current.scope), triggerId, returnAction: current,
        });
      }} />}
      {tool === "chronology" && !manager && <ChronologyPanel client={client} workspaceId={workspaceId} onOpenFile={openFile} active={active}
        viewId={action.scope.chronologyViewId === "all" ? undefined : action.scope.chronologyViewId} landing={action.scope.chronologyShow} initialEventId={action.scope.chronologyEventId}
        onExported={result => artifacts.recordArtifact({ kind: "export", path: result.relativePath, revision: String(result.revision) })} />}
      {tool === "cite" && <CitationWorkspace action={action} active={active} onOpenFile={openFile} navigate={navigate} />}
      {tool === "evidence" && <EvidenceWorkspaceContent client={client} workspaceId={workspaceId} active={active} onOpenFile={openFile} onAskAssistant={askAssistant && (() => askAssistant(draftProofPurposeRequest))}
        convertOffice={window.__LEGALWORK_ELECTRON__?.invokeDesktop ? desktopBridge.lexorderOfficeToPdf : undefined} />}
      {tool === "redaction" && <RedactionWorkspaceContent client={client} workspaceId={workspaceId} sessionId={action.scope.sessionId} active={active} onOpenFile={openFile} />}
      {tool === "draft" && <DraftingPanel client={client} workspaceId={workspaceId} active={active} onOpenFile={openFile} onAskAssistant={askAssistant && (() => askAssistant(draftDocumentRequest))}
        onGenerated={result => {
          updateCaseToolEntry(action.id, current => ({ ...current, scope: { ...current.scope, document: { path: result.relativePath, expectedSha256: result.sha256 } } }));
          const current = currentAction();
          if (current) navigate(caseToolRoute("draft", current.scope), { replace: true, state: { caseToolEntryId: current.id } });
        }} />}
      {tool === "sms" && <SmsWorkspaceContent client={client} workspaceId={workspaceId} active={active} initialSmsId={action.scope.smsId} initialCandidateId={action.scope.candidateId}
        initialText={action.scope.smsText} showServiceRecords={showSms} showSms={showSms} onAskAssistant={onAskSmsAssistant ? input => {
          const current = currentAction(); if (!current) return;
          setActiveCaseTool({ ...current, open: false }); onAskSmsAssistant(input);
        } : undefined}
        onOpenCalendar={input => {
          const current = currentAction(); if (!current || input.workspaceId !== workspaceId) return;
          setActiveCaseTool({ ...current, open: false, scope: { ...current.scope, smsId: input.smsId, candidateId: input.candidateId, calendar: { itemId: input.itemId, day: input.day } } });
          navigate(`${workspaceViewRoute(current.scope.projectId, "calendar")}?item=${encodeURIComponent(input.itemId)}&day=${encodeURIComponent(input.day)}`);
        }}>{(tabActive, manualRequest) => <DeadlineCandidatesPanel client={client} workspaceId={workspaceId} active={tabActive} onOpenSms={openSms} manualRequest={manualRequest}
          onAskAssistant={askAssistant && (() => askAssistant(calculateDeadlineRequest))} />}</SmsWorkspaceContent>}
      </CaseToolWorkspaceMotion>
    </Suspense>
    {artifacts.status}
    </div></div>
  </main>;
});
