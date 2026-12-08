/** @jsxImportSource react */
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import type { TaskRun } from "@legalwork/types/task-runs";
import { ListTodo, Loader2 } from "lucide-react";

import type { LegalworkTaskAttachment, LegalworkServerClient } from "@/app/lib/legalwork-server";
import { storageFileDragToFile } from "@/app/lib/storage-file-drag";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { resolveWorkspaceEndpoint, workspaceServerId } from "@/app/lib/workspace-endpoint";
import { useWorkspace } from "@/react-app/shell/workspace-provider";
import { resumeTaskRun, startTaskWorkflow } from "./start-workflow";
import { StartWorkflowDialog, type StartTaskMode, type StartWorkflowPickerState, type StartWorkflowSelection } from "./start-workflow-dialog";
import { rememberTaskWorkflowLibraryReturn } from "./task-workflow-library-return";
import { useLocal } from "@/react-app/kernel/local-provider";
import { taskRunFileTab } from "./task-run-file-tab";
import { rememberTaskSessionReturn, useTaskSessionReturn } from "./task-session-return";
import { PanelEmptyState } from "@/react-app/design-system/panel-chrome";
import { importViewerFile } from "@/react-app/domains/session/panel/import-viewer-file";
import { type ArtifactPanelTab, type TaskPanelTab, usePanelTabStore } from "@/react-app/domains/session/panel/panel-tab-store";
import { artifactDocumentKey } from "../session/artifacts/docx-document-state";
import { TaskDetail } from "./task-detail";
import {
  useDeleteTask,
  useDeleteTaskAttachment,
  useRestoreTask,
  useTask,
  useTaskAccess,
  useTaskMembers,
  useTaskTags,
  useResolveTaskConflict,
  useUpdateTask,
  useUploadTaskAttachments,
} from "./tasks-queries";

type TaskPanelProps = {
  projects?: { id: string; name: string }[];
  sessionId: string;
  tab: TaskPanelTab;
  client: LegalworkServerClient | null;
  workspaceId: string | null;
  onClose: () => void;
};

export function TaskPanel(props: TaskPanelProps) {
  const onDirtyChange = useCallback((dirty: boolean) => { if (dirty) usePanelTabStore.getState().keepTab(props.sessionId, props.tab.id); }, [props.sessionId, props.tab.id]);
  const onTitleChange = useCallback((title: string) => {
    if (title !== props.tab.label) usePanelTabStore.getState().updateTabLabel(props.sessionId, props.tab.id, title);
  }, [props.sessionId, props.tab]);
  return <TaskContent {...props} onDirtyChange={onDirtyChange} draftKey={artifactDocumentKey(props.workspaceId ?? "", props.sessionId, props.tab.id)} taskId={props.tab.taskId} onTitleChange={onTitleChange}
    onOpenAttachment={tab => usePanelTabStore.getState().openTab(props.sessionId, tab)} />;
}

type TaskContentProps = Omit<TaskPanelProps, "sessionId" | "tab"> & {
  taskId: string;
  draftKey?: string;
  onDirtyChange?: (dirty: boolean) => void;
  inDialog?: boolean;
  onTitleChange?: (title: string) => void;
  onOpenAttachment: (tab: ArtifactPanelTab) => void;
};

/** Shared task editor for the side panel and calendar dialog. */
export function TaskContent(props: TaskContentProps) {
  const navigate = useNavigate(), location = useLocation(), queries = useQueryClient(), local = useLocal();
  const sessionContext = useWorkspace();
  const [chooserMode, setChooserMode] = useState<StartTaskMode | null>(null);
  const [pickerSelection, setPickerSelection] = useState<StartWorkflowPickerState | undefined>();
  const consumedReturn = useRef(0);
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  const workspaceId = props.workspaceId ?? "";
  const context = { client: props.client, workspaceId };
  const detailQuery = useTask(context, props.taskId);
  const membersQuery = useTaskMembers(context);
  const tagsQuery = useTaskTags(context);
  const access = useTaskAccess(context);
  const updateTask = useUpdateTask(context);
  const resolveConflict = useResolveTaskConflict(context);
  const deleteTask = useDeleteTask(context);
  const restoreTask = useRestoreTask(context);
  const uploadAttachments = useUploadTaskAttachments(context);
  const deleteAttachment = useDeleteTaskAttachment(context);
  const task = detailQuery.data?.task ?? null;
  const title = task?.title;
  const returnSelection = useTaskSessionReturn(state => state.selection);

  useEffect(() => {
    if (title !== undefined) props.onTitleChange?.(title);
  }, [props.onTitleChange, title]);
  useEffect(() => {
    if (!returnSelection?.workflowPicker || consumedReturn.current === returnSelection.at || returnSelection.credentialScope !== props.client?.credentialScope || returnSelection.taskId !== props.taskId || returnSelection.panelWorkspaceId !== workspaceId) return;
    consumedReturn.current = returnSelection.at;
    setPickerSelection(returnSelection.workflowPicker); setChooserMode("workflow");
  }, [returnSelection, props.client?.credentialScope, props.taskId, workspaceId]);

  if (!props.client || !workspaceId) {
    return <PanelEmptyState icon={<ListTodo />} title={t("tasks.load_failed")} description={t("side_panel.wait_for_workspace")} />;
  }

  if (detailQuery.isLoading) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center" aria-busy>
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!task || detailQuery.isError) {
    return (
      <PanelEmptyState
        icon={<ListTodo />}
        title={t("tasks.load_failed")}
        description={detailQuery.error instanceof Error ? detailQuery.error.message : undefined}
      >
        <Button size="sm" variant="outline" onClick={() => void detailQuery.refetch()}>
          {t("tasks.retry")}
        </Button>
      </PanelEmptyState>
    );
  }

  const client = props.client;
  const paneScope = `${client.credentialScope}/task-content:${props.draftKey ?? task.id}`;
  const sessionProjects = sessionContext.workspaces.filter(workspace =>
    resolveWorkspaceEndpoint(workspace, sessionContext)?.baseUrl === client.baseUrl);
  const rememberReturn = (run: { workspaceId: string; sessionId: string; workflowName: string | null; linked: boolean; linkError?: string; runId?: string }) => {
    const workspace = sessionProjects.find(project => project.id === run.workspaceId);
    const target = workspace ? resolveWorkspaceEndpoint(workspace, sessionContext) : null;
    if (!target) return;
    rememberTaskSessionReturn({ taskId: task.id, taskTitle: task.title, projectId: run.workspaceId, sessionId: run.sessionId,
      workflowName: run.workflowName, linked: run.linked, linkError: run.linkError, paneScope, panelWorkspaceId: workspaceId,
      runId: run.runId,
      href: location.pathname + location.search + location.hash,
      relay: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId },
      target: { serverUrl: target.client.baseUrl, credentialScope: target.client.credentialScope, workspaceId: target.workspaceId },
    }, client);
  };
  const startSession = async (selection: StartWorkflowSelection, existing?: TaskRun) => {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    try {
      // Read again after inline edits have saved, including newly added files.
      const current = await client.getTask(workspaceId, task.id);
      const result = await startTaskWorkflow({
        relay: { client, workspaceId }, task: current.task, workspace: selection.workspace,
        baseUrl: sessionContext.baseUrl, token: sessionContext.token, hostToken: sessionContext.hostToken, workflowName: selection.workflowName,
        model: existing ? existing.model : local.prefs.defaultModel, runId: existing?.id,
      });
      rememberReturn({ ...result, workflowName: selection.workflowName });
      setChooserMode(null);
      void queries.invalidateQueries({ queryKey: ["task-runs"] });
      sessionContext.onOpenSession(result.workspaceId, result.sessionId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("tasks.session_failed"));
    } finally { startingRef.current = false; setStarting(false); }
  };
  const requestSession = () => {
    if (!task.projectId) { setChooserMode("session"); return; }
    const workspace = sessionProjects.find(project => workspaceServerId(project) === task.projectId);
    if (!workspace) { toast.error(t("tasks.linked_project_unavailable")); return; }
    void startSession({ workspace, workflowName: null });
  };

  const downloadAttachment = async (attachment: LegalworkTaskAttachment) => {
    const file = await client.downloadTaskAttachment(workspaceId, task.id, attachment.id);
    const url = URL.createObjectURL(new Blob([file.data], { type: attachment.contentType }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = attachment.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const openAttachment = async (attachment: LegalworkTaskAttachment) => {
    const file = await client.downloadTaskAttachment(workspaceId, task.id, attachment.id);
    const copy = new File([file.data], attachment.filename, { type: attachment.contentType });
    const tab = await importViewerFile(client, workspaceId, copy);
    props.onOpenAttachment(tab);
  };

  const busy = deleteTask.isPending || restoreTask.isPending || starting;

  return (
    <><TaskDetail
      client={client}
      runWorkspaceId={workspaceId}
      onOpenRunFile={async (run, file) => {
        props.onOpenAttachment(taskRunFileTab(client, run, file));
      }}
      onRecoverRun={async run => {
        if (run.sessionId) {
          await resumeTaskRun(client, run.id, run.workspaceId);
          rememberReturn({ workspaceId: run.workspaceId, sessionId: run.sessionId, workflowName: run.workflowName, linked: true, runId: run.id });
          sessionContext.onOpenSession(run.workspaceId, run.sessionId);
        } else {
          const workspace = sessionProjects.find(project => project.id === run.workspaceId);
          if (!workspace) throw new Error(t("tasks.run_workspace_unreachable"));
          await startSession({ workspace, workflowName: run.workflowName }, run);
        }
      }}
      draftKey={props.draftKey}
      onDirtyChange={props.onDirtyChange}
      inPanel
      inDialog={props.inDialog}
      saving={updateTask.isPending || resolveConflict.isPending}
      projects={props.projects}
      task={task}
      focusRequest={returnSelection?.credentialScope === client.credentialScope && returnSelection.panelWorkspaceId === workspaceId && returnSelection.taskId === task.id ? returnSelection.at : undefined}
      submission={detailQuery.data?.submission}
      notes={detailQuery.data?.notes ?? []}
      submissionPending={detailQuery.isLoading}
      members={membersQuery.data ?? []}
      tagSuggestions={tagsQuery.data ?? []}
      busy={busy}
      accountUserId={access.accountUserId}
      onBack={props.onClose}
      onStartSession={requestSession}
      onStartWorkflow={() => setChooserMode("workflow")}
      onOpenSession={link => { rememberReturn({ ...link, linked: true }); sessionContext.onOpenSession(link.workspaceId, link.sessionId); }}
      onPatch={(patch) => updateTask.mutateAsync({ taskId: task.id, patch })}
      conflicts={detailQuery.data?.conflicts}
      onResolveConflict={(choice) => resolveConflict.mutateAsync({ taskId: task.id, choice })}
      onDelete={() => {
        deleteTask.mutate(task.id, {
          onSuccess: () => {
            toast.success(t("tasks.deleted_toast"));
            props.onClose();
          },
          onError: () => toast.error(t("tasks.delete_failed")),
        });
      }}
      onRestore={() =>
        restoreTask.mutate(task.id, {
          onError: () => toast.error(t("tasks.restore_failed")),
        })
      }
      onDownloadAttachment={downloadAttachment}
      onOpenAttachment={openAttachment}
      onUploadAttachments={(files) => uploadAttachments.mutateAsync({ taskId: task.id, files })}
      onUploadStorageAttachment={async (storageFile) => {
        const file = await storageFileDragToFile(client, workspaceId, storageFile);
        return uploadAttachments.mutateAsync({ taskId: task.id, files: [file] });
      }}
      onRemoveAttachment={(attachment) => deleteAttachment.mutateAsync({ taskId: task.id, attachmentId: attachment.id })}
    />
    <StartWorkflowDialog mode={chooserMode} taskTitle={task.title}
      onClose={() => { if (!starting) setChooserMode(null); }} workspaces={sessionProjects}
      defaultWorkspaceId={task.projectId ?? workspaceId} linkedProjectId={task.projectId ?? undefined} baseUrl={sessionContext.baseUrl} token={sessionContext.token} hostToken={sessionContext.hostToken}
      initialSelection={pickerSelection} onManageWorkflows={picker => {
        rememberTaskWorkflowLibraryReturn({ relay: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId }, taskId: task.id, taskTitle: task.title, href: location.pathname + location.search + location.hash, paneScope, panelWorkspaceId: workspaceId, picker });
        setPickerSelection(picker); setChooserMode(null); navigate("/workflows");
      }}
      busy={starting} onStart={selection => void startSession(selection)} />
    </>
  );
}
