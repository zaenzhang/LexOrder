/** @jsxImportSource react */
// Development-only composition against scripts/lexorder/accept-practice.mjs --serve.
// Native components and real synthetic server outputs; no installed profile or Office host.
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import type { TrialPracticeReference } from "@legalwork/types/lexorder-trial-practice";
import { createLegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { CaseToolCards } from "@/lexorder/case-tool-cards";
import { CaseToolsController, CaseToolReturnBar, OPEN_TRIAL_PRACTICE_EVENT } from "@/lexorder/case-tools-controller";
import { requestCaseTool, useCaseTools } from "@/lexorder/case-tools";
import { TrialPractice } from "@/lexorder/practice/trial-practice";
import { getTrialPractice } from "@/lexorder/practice/client";
import { ArtifactDocxEditor } from "@/react-app/domains/session/artifacts/artifact-docx-editor";
import { PdfPreview } from "@/react-app/domains/session/artifacts/preview";
import { setLocale } from "@/i18n";
import "./app/index.css";

if (!import.meta.env.DEV) throw new Error("This acceptance composition is development-only.");
const parameters = new URLSearchParams(location.search);
const baseUrl = parameters.get("base") ?? "";
if (new URL(baseUrl).hostname !== "127.0.0.1") throw new Error("Use only the isolated loopback acceptance server.");
const workspaceId = parameters.get("workspace") ?? "";
const client = createLegalworkServerClient({ baseUrl, token: "synthetic-client", hostToken: "synthetic-host" });
const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
setLocale("zh");
document.documentElement.dataset.theme = parameters.get("theme") === "dark" ? "dark" : "light";

function Acceptance() {
  const workspaces = useQuery({ queryKey: ["acceptance-workspaces"], queryFn: () => client.listWorkspaces() });
  const progress = useQuery({ queryKey: ["acceptance-progress"], queryFn: () => getTrialPractice(client, workspaceId) });
  const [practice, setPractice] = useState(false);
  const [viewer, setViewer] = useState<{ path: string; data: ArrayBuffer; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const file = useCaseTools(state => state.file);
  const context = { projectId: workspaceId, workspaceId, serverUrl: client.baseUrl, credentialScope: client.credentialScope };
  useEffect(() => {
    const reopen = () => setPractice(true);
    window.addEventListener(OPEN_TRIAL_PRACTICE_EVENT, reopen);
    return () => window.removeEventListener(OPEN_TRIAL_PRACTICE_EVENT, reopen);
  }, []);
  useEffect(() => {
    if (!file) return;
    let active = true;
    void client.downloadWorkspaceFile(workspaceId, file.entry.path).then(result => {
      if (active) {
        setViewer({ path: file.entry.path, data: result.data, url: URL.createObjectURL(new Blob([result.data], { type: result.contentType ?? "application/octet-stream" })) });
        useCaseTools.setState({ file: null });
      }
    }).catch(failure => { if (active) { setError(failure instanceof Error ? failure.message : "未能打开结果"); useCaseTools.setState({ file: null }); } });
    return () => { active = false; };
  }, [file]);
  useEffect(() => () => { if (viewer) URL.revokeObjectURL(viewer.url); }, [viewer]);
  const openResult = (reference: TrialPracticeReference) => {
    const origin = { href: "/practice-acceptance.html" + location.search, practice: true };
    if (reference.kind === "file") requestCaseTool(reference.exportId ? "evidence" : "draft", { ...context, document: { path: reference.path }, openDocument: true }, origin);
    else if (reference.kind === "cite-report") requestCaseTool("cite", { ...context, sessionId: reference.sessionId, reportId: reference.reportId,
      ...(reference.documentPath ? { document: { path: reference.documentPath, expectedSha256: reference.inputSha256 } } : {}) }, origin);
    else requestCaseTool("sms", { ...context, smsId: reference.smsId, candidateId: reference.candidateId }, origin);
  };
  return <main className="lw-page-content space-y-5">
    <h1 className="text-xl font-semibold">隔离合成案件 · 实际出件验收</h1>
    <p className="text-sm text-muted-foreground">真实组件连接临时服务端和实际文件。模型、已安装桌面包与 Word/WPS 宿主未在此运行。</p>
    <Button id="practice-trigger" onClick={() => setPractice(true)}>打开五步演练</Button>
    <CaseToolCards context={context} />
    <CaseToolCards context={context} directory />
    <CaseToolReturnBar />
    {error && <p role="alert">{error}</p>}
    {viewer && <section aria-label="实际文件预览" className="h-[900px] min-h-0 overflow-hidden rounded-lg border border-border">
      <p className="border-b border-border p-3 text-sm">{viewer.path.split("/").at(-1)}</p>
      {viewer.path.endsWith(".docx") ? <ArtifactDocxEditor key={viewer.path} name={viewer.path.split("/").at(-1) ?? "合成文书.docx"} content={viewer.data} readOnly />
        : viewer.path.endsWith(".pdf") ? <PdfPreview url={viewer.url} title="实际证据合订本" /> : <p className="p-3">已读取 {viewer.data.byteLength} 字节实际文件。</p>}
    </section>}
    <CaseToolsController baseUrl={baseUrl} token="synthetic-client" hostToken="synthetic-host"
      workspaces={(workspaces.data?.items ?? []).filter(workspace => workspace.id === workspaceId).map(workspace => ({ ...workspace, displayNameResolved: "合成演练案件" }))}
      onCreateSession={async () => { throw new Error("此验收服务器仅提供已有合成核引会话。"); }} onAskSmsAssistant={() => setError("本验收未配置模型，请使用本案资料核对。 ")} />
    <TrialPractice client={client} workspaceId={workspaceId} open={practice} onOpenChange={setPractice}
      onStartStep={step => requestCaseTool(step.id === "deadline" ? "sms" : step.id, { ...context, ...(step.smsText ? { smsText: step.smsText } : {}) }, { href: "/practice-acceptance.html" + location.search, practice: true })}
      onOpenResult={openResult} />
    {progress.isError && <p role="alert">实际进度读取失败</p>}
    <Toaster />
  </main>;
}
const root = document.getElementById("root");
if (!root) throw new Error("Acceptance root missing");
const application = createRoot(root);
application.render(<MemoryRouter><QueryClientProvider client={cache}><TooltipProvider><Acceptance /></TooltipProvider></QueryClientProvider></MemoryRouter>);
if (import.meta.hot) import.meta.hot.dispose(() => application.unmount());
