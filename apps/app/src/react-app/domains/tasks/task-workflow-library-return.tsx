import { create } from "zustand";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { currentLocale } from "@/i18n";
import { requestOpenTask } from "./task-reference";
import { useTaskSessionReturn } from "./task-session-return";
import type { StartWorkflowPickerState } from "./start-workflow-dialog";

type WorkflowLibraryReturn = {
  relay: { serverUrl: string; credentialScope: string; workspaceId: string };
  taskId: string; taskTitle: string; href: string; paneScope: string; panelWorkspaceId?: string;
  picker: StartWorkflowPickerState;
};
const useWorkflowLibraryReturn = create<{ pending: WorkflowLibraryReturn | null }>(() => ({ pending: null }));

export function rememberTaskWorkflowLibraryReturn(pending: WorkflowLibraryReturn) {
  useWorkflowLibraryReturn.setState({ pending });
}

export function TaskWorkflowLibraryReturnBar({ client }: { client: LegalworkServerClient | null | undefined }) {
  const pending = useWorkflowLibraryReturn(state => state.pending);
  if (!pending || client?.baseUrl !== pending.relay.serverUrl || client.credentialScope !== pending.relay.credentialScope) return null;
  return <ActiveReturnBar pending={pending} />;
}

function ActiveReturnBar({ pending }: { pending: WorkflowLibraryReturn }) {
  const navigate = useNavigate();
  const label = { zh: "返回原任务", en: "Return to task", de: "Zur Aufgabe zurück" }[currentLocale()];
  return <div className="shrink-0 border-b border-border px-4 py-2"><Button variant="ghost" size="sm" onClick={() => {
    useTaskSessionReturn.setState({ selection: { paneScope: pending.paneScope, taskId: pending.taskId, taskTitle: pending.taskTitle, credentialScope: pending.relay.credentialScope, panelWorkspaceId: pending.panelWorkspaceId, workflowPicker: pending.picker, at: Date.now() } });
    useWorkflowLibraryReturn.setState({ pending: null });
    navigate(pending.href);
    if (pending.panelWorkspaceId) requestAnimationFrame(() => requestOpenTask(pending.taskId, pending.taskTitle, pending.panelWorkspaceId));
  }}>{label}：{pending.taskTitle}</Button></div>;
}
