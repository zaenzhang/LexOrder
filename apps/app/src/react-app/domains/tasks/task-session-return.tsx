import { useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { saveTaskSessionAssociation } from "./task-session-association";
import { requestOpenTask } from "./task-reference";
import type { StartWorkflowPickerState } from "./start-workflow-dialog";
import { resumeTaskRun } from "./start-workflow";
import { TaskRunFiles } from "./task-run-history";
import { useRequestPanelTab } from "../session/panel/panel-tab-destination";
import { taskRunFileTab } from "./task-run-file-tab";
import { taskDraftScope } from "./task-draft-cache";
import { workspaceTasksRoute } from "@/react-app/shell/workspace-routes";
import { t } from "@/i18n";

type EndpointIdentity = { serverUrl: string; credentialScope: string; workspaceId: string };
export type TaskSessionReturn = {
  taskId: string; taskTitle: string; sessionId: string; projectId: string; workflowName: string | null;
  relay: EndpointIdentity; target: EndpointIdentity;
  href: string; paneScope: string; linked: boolean; linkError?: string;
  panelWorkspaceId?: string;
  runId?: string;
};
type State = { runs: Record<string, TaskSessionReturn>; selection: { paneScope: string; taskId: string; taskTitle: string; credentialScope: string; panelWorkspaceId?: string; workflowPicker?: StartWorkflowPickerState; at: number } | null };
export const useTaskSessionReturn = create<State>()(persist((): State => ({ runs: {}, selection: null }), { name: "legalwork.taskSessionReturns", storage: createJSONStorage(() => localStorage), partialize: state => ({ runs: state.runs }) }));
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
  const openTab = useRequestPanelTab();
  const queries = useQueryClient();
  const key = client && workspaceId && sessionId ? taskSessionReturnKey({ serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId }, sessionId) : "";
  const remembered = useTaskSessionReturn(state => state.runs[key] ?? Object.values(state.runs).find(value => value.target.serverUrl === client?.baseUrl && value.target.workspaceId === workspaceId && value.sessionId === sessionId));
  const query = useQuery({ queryKey: ["task-run-session", client?.baseUrl, client?.credentialScope, workspaceId, sessionId, remembered?.runId],
    enabled: Boolean(client && workspaceId && sessionId),
    queryFn: async () => {
      if (!client || !workspaceId || !sessionId) return { run: null };
      const result = remembered?.runId ? await client.getTaskRun(workspaceId, remembered.runId) : await client.getTaskRunForSession(workspaceId, sessionId);
      if (result.run?.sessionId && result.run.sessionId !== sessionId) throw new Error(t("tasks.run_session_mismatch"));
      if (result.run && remembered && result.run.taskId !== remembered.taskId) throw new Error(t("tasks.run_session_mismatch"));
      if (!result.run && remembered) await client.getTask(remembered.relay.workspaceId, remembered.taskId);
      return result;
    }, refetchOnWindowFocus: true });
  const saved = query.data?.run;
  const restored = remembered && client ? { ...remembered, relay: { ...remembered.relay, credentialScope: client.credentialScope }, target: { ...remembered.target, credentialScope: client.credentialScope },
    paneScope: remembered.paneScope.startsWith(remembered.relay.credentialScope) ? client.credentialScope + remembered.paneScope.slice(remembered.relay.credentialScope.length) : remembered.paneScope } : remembered;
  // A restored server run has no original panel. Its project overview receives
  // this selection after routing, even when the project loads later.
  const run: TaskSessionReturn | undefined = query.isSuccess ? restored ?? (saved && client && workspaceId && sessionId ? {
    taskId: saved.taskId, taskTitle: saved.task.title, sessionId, projectId: workspaceId, workflowName: saved.workflowName,
    relay: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId }, target: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId },
    href: workspaceTasksRoute(workspaceId), paneScope: `${client.credentialScope}/${taskDraftScope(client.baseUrl, workspaceId, workspaceId, false)}`, linked: true, runId: saved.id,
  } : undefined) : undefined;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!run) return null;
  const relay = relayClients.get(endpointKey(run.relay)) ?? (relayClient?.baseUrl === run.relay.serverUrl && relayClient.credentialScope === run.relay.credentialScope ? relayClient : client?.baseUrl === run.relay.serverUrl && client.credentialScope === run.relay.credentialScope ? client : null);
  return <div data-task-session-return={sessionId} className="flex max-h-[45vh] min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2 overflow-y-auto border-b border-border bg-background px-4 py-2 text-sm">
    <Button variant="ghost" size="sm" onClick={() => {
      useTaskSessionReturn.setState({ selection: { paneScope: run.paneScope, taskId: run.taskId, taskTitle: run.taskTitle, credentialScope: run.relay.credentialScope, panelWorkspaceId: run.panelWorkspaceId, at: Date.now() } });
      navigate(run.href);
      if (run.panelWorkspaceId) requestAnimationFrame(() => requestOpenTask(run.taskId, run.taskTitle, run.panelWorkspaceId));
    }}>{t("tasks.run_return")}：{run.taskTitle}</Button>
    {(!run.linked || saved?.workflowName && saved.dispatchStatus !== "sent") && <>
      <span role="status" className="text-xs text-muted-foreground">{t(!run.linked ? "tasks.run_link_pending" : "tasks.run_dispatch_pending")}</span>
      <Button variant="outline" size="sm" disabled={busy || !client || !workspaceId || !relay && !saved} onClick={async () => {
        if (!client || !workspaceId) return;
        setBusy(true); setError(null);
        try {
          if (saved) {
            await client.updateTaskRun(workspaceId, saved.id, { sessionId: run.sessionId, sessionStatus: "created", error: null });
            await resumeTaskRun(client, saved.id, workspaceId);
          } else if (relay) await saveTaskSessionAssociation(relay, run);
          useTaskSessionReturn.setState(state => ({ runs: { ...state.runs, [key]: { ...run, linked: true, linkError: undefined } } }));
          await queries.invalidateQueries({ queryKey: ["task-runs"] });
          await query.refetch();
        } catch (failure) { setError(failure instanceof Error ? failure.message : t("tasks.run_failed")); }
        finally { setBusy(false); }
      }}>{busy ? t("tasks.syncing") : t("tasks.run_recover")}</Button>
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </>}
    {saved && client && <details className="min-w-0 basis-full text-xs"><summary className="cursor-pointer text-muted-foreground">{t("tasks.run_inputs")} · {saved.inputs.filter(file => file.attachmentId !== null).length} / {t("tasks.run_outputs")} · {saved.outputs.length}</summary><div className="max-h-64 overflow-y-auto space-y-3 py-2">{saved.task.description && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{saved.task.description}</p>}<TaskRunFiles run={saved} onOpen={async (current, file) => {
      openTab(taskRunFileTab(client, current, file), { besideChat: true });
    }} /></div></details>}
  </div>;
}
