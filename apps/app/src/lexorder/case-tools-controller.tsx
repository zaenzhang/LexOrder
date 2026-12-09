import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { getDisplaySessionTitle } from "@/app/lib/session-title";
import { resolveWorkspaceEndpoint } from "@/app/lib/workspace-endpoint";
import type { RouteWorkspace } from "@/react-app/shell/route-workspaces";
import { workspaceViewRoute } from "@/react-app/shell/workspace-routes";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { caseToolRoute, caseToolRouteInput, caseToolTitle, isBoundCaseToolContext, isCaseToolWorkspace, openCaseTool, readCaseToolDocument, requestCaseTool, requestCaseToolFile, restoreCaseToolFocus, resumableCaseTool, sameCaseToolTarget, setActiveCaseTool, updateCaseToolEntry, useCaseTools, type CaseToolContext, type CaseToolRequest, type CaseToolScope } from "./case-tools";

export const OPEN_TRIAL_PRACTICE_EVENT = "lexorder:open-trial-practice";
type Props = {
  workspaces: RouteWorkspace[]; baseUrl: string; token: string; hostToken?: string;
  onCreateSession: (projectId: string) => Promise<string | void>;
  onAskSmsAssistant: (input: { sourceId: string; rawText: string; workspaceId: string }) => void;
};
export function resolveCaseToolWorkspace(context: CaseToolContext, props: Pick<Props, "workspaces" | "baseUrl" | "token" | "hostToken">) {
  return props.workspaces.find(workspace => {
    if (context.projectId && workspace.id !== context.projectId) return false;
    if (!context.projectId && (!context.workspaceId || !context.serverUrl || !context.credentialScope)) return false;
    const endpoint = resolveWorkspaceEndpoint(workspace, props);
    return Boolean(endpoint && (!context.workspaceId || endpoint.workspaceId === context.workspaceId)
      && (!context.serverUrl || endpoint.client.baseUrl === context.serverUrl)
      && (!context.credentialScope || endpoint.client.credentialScope === context.credentialScope));
  });
}
export function finishCaseTool(navigate: ReturnType<typeof useNavigate>) {
  const active = useCaseTools.getState().active;
  setActiveCaseTool(active?.origin.returnAction ?? null, { request: null, file: null });
  if (!active) return;
  navigate(active.origin.href);
  if (active.origin.practice && !active.origin.returnAction) window.dispatchEvent(new CustomEvent(OPEN_TRIAL_PRACTICE_EVENT, { detail: { projectId: active.scope.projectId } }));
  else restoreCaseToolFocus(active.origin);
}
function Preparation({ request, ...props }: Props & { request: CaseToolRequest }) {
  const navigate = useNavigate();
  const initial = resolveCaseToolWorkspace(request.context, props);
  const bound = isBoundCaseToolContext(request.context);
  const mismatched = bound && !initial;
  const reportBound = Boolean(request.context.reportId);
  const [projectId, setProjectId] = useState(initial?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const preparing = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const workspace = props.workspaces.find(value => value.id === projectId);
  const endpoint = useMemo(() => workspace ? resolveWorkspaceEndpoint(workspace, props) : null, [workspace, props.baseUrl, props.token, props.hostToken]);
  const resumed = endpoint && initial ? resumableCaseTool(request, { ...request.context, projectId: initial.id, workspaceId: endpoint.workspaceId, client: endpoint.client }) : undefined;
  const autoSession = request.context.sessionId ?? resumed?.scope.sessionId;
  const [sessionId, setSessionId] = useState(autoSession ?? "");
  const sessions = useQuery({
    queryKey: ["case-tool-sessions", endpoint?.client.baseUrl, endpoint?.client.credentialScope, endpoint?.workspaceId],
    queryFn: () => { if (!endpoint) throw new Error("请先选择可连接的案件。"); return endpoint.client.listSessions(endpoint.workspaceId); },
    enabled: !mismatched && request.tool === "cite" && Boolean(endpoint), retry: false,
  });
  const ready = async (chosenSession?: string) => {
    if (!endpoint || !projectId || mismatched || (bound && initial?.id !== projectId) || (reportBound && request.context.sessionId !== chosenSession)) return;
    if (preparing.current) return;
    preparing.current = true;
    try {
      let document = request.context.document;
      if (request.tool === "cite" && document && !document.expectedSha256) {
        setReading(true); setError(null);
        document = await readCaseToolDocument(endpoint.client, endpoint.workspaceId, document.path);
      }
      const scope: CaseToolScope = { ...request.context, document, projectId, workspaceId: endpoint.workspaceId, client: endpoint.client,
        serverUrl: endpoint.client.baseUrl, credentialScope: endpoint.client.credentialScope, sessionId: chosenSession };
      if (!openCaseTool(request, scope)) return;
      const opened = useCaseTools.getState().active;
      if (!opened) return;
      if (request.context.openDocument && opened.scope.document) {
        const document = opened.scope.document;
        requestCaseToolFile(opened.scope, { kind: "file", path: document.path, name: document.path.split("/").at(-1) ?? document.path }, opened.id);
      }
      if (request.context.calendar) {
        setActiveCaseTool({ ...opened, open: false });
        navigate(`${workspaceViewRoute(projectId, "calendar")}?item=${encodeURIComponent(request.context.calendar.itemId)}&day=${encodeURIComponent(request.context.calendar.day)}`);
      } else navigate(caseToolRoute(opened.tool, opened.scope), { state: { caseToolEntryId: opened.id } });
    } catch (failure) { setError(failure instanceof Error ? failure.message : "未能读取本案保存稿，请重试。"); }
    finally { preparing.current = false; setReading(false); }
  };
  useEffect(() => {
    if (!initial || !endpoint) return;
    if (request.tool !== "cite") void ready(request.context.sessionId);
    else if (autoSession && sessions.data?.items.some(session => session.id === autoSession)) void ready(autoSession);
  }, [request.id, endpoint, sessions.data, autoSession]);
  const close = () => { if (useCaseTools.getState().request?.id !== request.id) return; useCaseTools.setState({ request: null }); navigate(request.origin.href); restoreCaseToolFocus(request.origin); };
  const needsSelection = !initial || !endpoint || mismatched || error !== null || (request.tool === "cite" &&
    (!autoSession || sessions.isError || (sessions.isSuccess && !sessions.data.items.some(session => session.id === autoSession))));
  // Automatic handoffs still pass through ready; they do not need a modal's focus and portal lifecycle.
  if (!needsSelection) return reading ? <p role="status" className="text-sm text-muted-foreground">正在读取本案保存版本…</p> : null;
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent finalFocus={false} className="sm:max-w-lg">
      <DialogHeader><DialogTitle>{request.tool === "cite" ? "选择本案核引会话" : "选择办理案件"}</DialogTitle>
        <DialogDescription>结果保存在所选案件。核引报告还需要一个真实的本案会话。</DialogDescription></DialogHeader>
      <Label htmlFor="case-tool-project">案件</Label>
      <Select value={projectId} items={props.workspaces.map(value => ({ value: value.id, label: value.displayNameResolved }))}
        onValueChange={value => { if (!bound) { setProjectId(value ?? ""); setSessionId(""); setError(null); } }} disabled={busy || bound}>
        <SelectTrigger id="case-tool-project"><SelectValue placeholder="选择目标案件" /></SelectTrigger>
        <SelectContent>{props.workspaces.map(value => <SelectItem key={value.id} value={value.id}>{value.displayNameResolved}</SelectItem>)}</SelectContent>
      </Select>
      {mismatched && <p role="alert" className="text-sm text-destructive">原案件或连接已变化。文件、报告和事项仍属于原案，请返回原位置重新发起。</p>}
      {request.tool === "cite" && endpoint && !mismatched && <>
        <Label htmlFor="case-tool-session">本案会话</Label>
        <Select value={sessionId} items={(sessions.data?.items ?? []).map(session => ({ value: session.id, label: getDisplaySessionTitle(session.title) }))} onValueChange={value => setSessionId(value ?? "")} disabled={busy || sessions.isFetching || reportBound}>
          <SelectTrigger id="case-tool-session"><SelectValue placeholder="选择保存报告的会话" /></SelectTrigger>
          <SelectContent>{sessions.data?.items.map(session => <SelectItem key={session.id} value={session.id}>{getDisplaySessionTitle(session.title)}</SelectItem>)}</SelectContent>
        </Select>
        {sessions.isError && <p role="alert" className="text-sm text-destructive">无法读取本案会话。<Button variant="link" onClick={() => void sessions.refetch()}>重试</Button></p>}
        {reportBound && sessions.isSuccess && !sessions.data.items.some(session => session.id === request.context.sessionId) && <p role="alert" className="text-sm text-destructive">原报告所属会话当前不可用，请返回原记录核对。</p>}
        {!reportBound && <Button type="button" variant="outline" disabled={busy} onClick={async () => {
          setBusy(true); setError(null);
          try { const id = await props.onCreateSession(projectId); if (id) await ready(id); else setError("会话尚未建立，请稍后重试。"); }
          catch (failure) { setError(failure instanceof Error ? failure.message : "未能创建本案会话。"); }
          finally { setBusy(false); }
        }}>{busy ? "正在创建…" : "新建本案会话"}</Button>}
      </>}
      {!props.workspaces.length && <p role="status">请先创建并连接一个案件，再打开办案工具。</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {reading && <p role="status" className="text-sm text-muted-foreground">正在读取本案保存版本…</p>}
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={close}>返回</Button>
        <Button disabled={mismatched || !endpoint || busy || reading || (request.tool === "cite" && !sessions.data?.items.some(session => session.id === sessionId))} onClick={() => void ready(request.tool === "cite" ? sessionId : request.context.sessionId)}>继续</Button></div>
    </DialogContent>
  </Dialog>;
}
export function CaseToolsController(props: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const request = useCaseTools(state => state.request);
  const active = useCaseTools(state => state.active);
  const entries = useCaseTools(state => state.entries);
  useLayoutEffect(() => {
    for (const entry of entries) {
      if (!entry.blocked && !resolveCaseToolWorkspace(entry.scope, props))
        updateCaseToolEntry(entry.id, current => ({ ...current, open: false, blocked: true }));
    }
    if (active && !isCaseToolWorkspace(active.tool) && !active.blocked && !resolveCaseToolWorkspace(active.scope, props))
      setActiveCaseTool({ ...active, open: false, blocked: true });
  }, [entries, active, props.workspaces, props.baseUrl, props.token, props.hostToken]);
  useEffect(() => {
    if (!active || (!isCaseToolWorkspace(active.tool) && active.tool !== "review")) return;
    const href = location.pathname + location.search;
    if (location.pathname === caseToolRoute(active.tool, active.scope).split("?")[0]
      && (!isCaseToolWorkspace(active.tool) || sameCaseToolTarget(active.scope, caseToolRouteInput(location.search)))) {
      if (!active.entered) setActiveCaseTool({ ...active, entered: true });
    } else if (isCaseToolWorkspace(active.tool) && active.entered && href === active.origin.href) {
      setActiveCaseTool(active.origin.returnAction ?? null, { file: null });
      restoreCaseToolFocus(active.origin);
    }
  }, [active, location.pathname, location.search]);
  return request ? <Preparation key={request.id} request={request} {...props} /> : null;
}
export function CaseToolReturnBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const active = useCaseTools(state => state.active);
  if (!active) return null;
  const workspace = isCaseToolWorkspace(active.tool);
  const atTool = location.pathname === caseToolRoute(active.tool, active.scope).split("?")[0];
  // The store publishes the opened action before the router commits its page.
  // Keep the origin's layout intact until that first navigation has completed.
  if (!active.blocked && !active.entered && !atTool) return null;
  if (!active.blocked && (workspace ? atTool : active.tool !== "review" && active.open)) return null;
  return <div className="flex flex-wrap items-center gap-2 border-b border-border bg-background px-4 py-2 text-sm">
    {active.blocked && <span role="alert" className="text-xs text-destructive">原案件或连接已变化，请返回原位置重新发起。</span>}
    {!active.blocked && (!atTool || (!workspace && active.tool !== "review")) && <Button variant="ghost" size="sm" onClick={() => {
      navigate(caseToolRoute(active.tool, active.scope));
      setActiveCaseTool({ ...active, open: true });
    }}><ArrowLeft />返回{caseToolTitle(active.tool)}</Button>}
    {!active.blocked && active.tool === "draft" && active.scope.document && <Button id={`case-tool-check-draft-${active.id}`} variant="outline" size="sm" onClick={() => requestCaseTool("cite", active.scope, {
      href: location.pathname + location.search, triggerId: `case-tool-check-draft-${active.id}`, practice: active.origin.practice, returnAction: active,
    })}>核对此份草稿</Button>}
    <Button variant="ghost" size="sm" onClick={() => finishCaseTool(navigate)}>{active.origin.returnAction ? "返回起草结果" : active.origin.practice ? "返回五步演练" : "返回原位置"}</Button>
  </div>;
}
