import { useState } from "react";
import { create } from "zustand";
import { useNavigate } from "react-router-dom";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { saveTaskSessionAssociation } from "./task-session-association";
import { requestOpenTask } from "./task-reference";

type EndpointIdentity = { serverUrl: string; credentialScope: string; workspaceId: string };
export type TaskSessionReturn = {
  taskId: string; taskTitle: string; sessionId: string; projectId: string; workflowName: string | null;
  relay: EndpointIdentity; target: EndpointIdentity;
  href: string; paneScope: string; linked: boolean; linkError?: string;
  panelWorkspaceId?: string;
};
type State = { runs: Record<string, TaskSessionReturn>; selection: { paneScope: string; taskId: string; taskTitle: string; credentialScope: string; panelWorkspaceId?: string; at: number } | null };
export const useTaskSessionReturn = create<State>(() => ({ runs: {}, selection: null }));
const relayClients = new Map<string, LegalworkServerClient>();
const endpointKey = (endpoint: EndpointIdentity) => JSON.stringify([endpoint.serverUrl, endpoint.credentialScope, endpoint.workspaceId]);
export const taskSessionReturnKey = (endpoint: EndpointIdentity, sessionId: string) => JSON.stringify([endpointKey(endpoint), sessionId]);

export function rememberTaskSessionReturn(run: TaskSessionReturn, relayClient: LegalworkServerClient) {
  relayClients.set(endpointKey(run.relay), relayClient);
  useTaskSessionReturn.setState(state => ({ runs: { ...state.runs, [taskSessionReturnKey(run.target, run.sessionId)]: run } }));
}
export function TaskSessionReturnBar({ client, workspaceId, sessionId, relayClient }: {
  client: LegalworkServerClient | null; workspaceId: string | null; sessionId: string | null; relayClient?: LegalworkServerClient | null;
}) {
  const navigate = useNavigate();
  const key = client && workspaceId && sessionId ? taskSessionReturnKey({ serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId }, sessionId) : "";
  const run = useTaskSessionReturn(state => state.runs[key]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!run) return null;
  const relay = relayClients.get(endpointKey(run.relay)) ?? (relayClient?.baseUrl === run.relay.serverUrl && relayClient.credentialScope === run.relay.credentialScope ? relayClient : null);
  return <div className="flex flex-wrap items-center gap-2 border-b border-border bg-background px-4 py-2 text-sm">
    <Button variant="ghost" size="sm" onClick={() => {
      useTaskSessionReturn.setState({ selection: { paneScope: run.paneScope, taskId: run.taskId, taskTitle: run.taskTitle, credentialScope: run.relay.credentialScope, panelWorkspaceId: run.panelWorkspaceId, at: Date.now() } });
      navigate(run.href);
      if (run.panelWorkspaceId) requestAnimationFrame(() => requestOpenTask(run.taskId, run.taskTitle, run.panelWorkspaceId));
    }}>返回原任务：{run.taskTitle}</Button>
    {!run.linked && <>
      <span role="status" className="text-xs text-muted-foreground">本次会话已创建，任务运行记录尚未保存。</span>
      <Button variant="outline" size="sm" disabled={busy || !relay} onClick={async () => {
        if (!relay) return;
        setBusy(true); setError(null);
        try {
          await saveTaskSessionAssociation(relay, run);
          useTaskSessionReturn.setState(state => ({ runs: { ...state.runs, [key]: { ...run, linked: true, linkError: undefined } } }));
        } catch (failure) { setError(failure instanceof Error ? failure.message : "记录仍未保存，请稍后重试。"); }
        finally { setBusy(false); }
      }}>{busy ? "正在保存关联…" : "重试保存任务关联"}</Button>
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </>}
  </div>;
}
