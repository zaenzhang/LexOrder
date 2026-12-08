import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { LegalworkServerClient, LegalworkTask, LegalworkTaskSessionLink } from "../../src/app/lib/legalwork-server";
import { TaskDetail } from "../../src/react-app/domains/tasks/task-detail";
import { StartWorkflowDialog, type StartTaskMode } from "../../src/react-app/domains/tasks/start-workflow-dialog";
import { TaskSessionReturnBar, rememberTaskSessionReturn, useTaskSessionReturn } from "../../src/react-app/domains/tasks/task-session-return";

const task: LegalworkTask = {
  id: "synthetic-task", projectId: "case-a", origin: "desktop", title: "合成任务：整理事实时间线", description: "仅使用合成材料，核对出处后由律师决定是否完成。",
  status: "open", priority: 2, tags: [], dueDate: null, assigneeUserId: null, assigneeName: null, createdByUserId: null,
  endpointId: null, endpointName: null, submissionId: null, assignmentNote: null, workflowHubItemId: null, workflowVersion: null,
  cloudRunId: null, lastLocalRunAt: null, attachments: [], createdAt: "2026-12-07T08:00:00Z", updatedAt: "2026-12-07T08:00:00Z", deletedAt: null,
  sync: { orgId: null, syncedAt: null, pending: false, error: null }, createdSession: null,
  sessions: [2, 1].map(number => ({ sessionId: `synthetic-run-${number}`, workspaceId: "case-a", kind: "workflow", workflowName: "cn-factual-chronology", startedAt: `2026-12-07T08:0${number}:00Z` })),
};
export { task as nativeTaskFixture };
const workspace = { id: "case-a", name: "合成案件 A", path: "/synthetic/a", preset: "starter", workspaceType: "local", displayNameResolved: "合成案件 A" } satisfies import("../../src/react-app/shell/route-workspaces").RouteWorkspace;

/** Native components with explicit synthetic records; no model is invoked. */
export function CaseToolsNativeTaskScene({ client }: { client: LegalworkServerClient }) {
  const navigate = useNavigate(), location = useLocation();
  const [mode, setMode] = useState<StartTaskMode | null>(null);
  const selection = useTaskSessionReturn(state => state.selection);
  const sessionId = location.pathname.startsWith("/workspace/case-a/session/") ? location.pathname.split("/").at(-1) : undefined;
  const open = (link: LegalworkTaskSessionLink) => {
    rememberTaskSessionReturn({ taskId: task.id, taskTitle: task.title, projectId: "case-a", sessionId: link.sessionId, workflowName: link.workflowName,
      relay: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId: "case-a" },
      target: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId: "case-a" },
      href: "/native-task", paneScope: "fixture-native-tasks", linked: true }, client);
    navigate(`/workspace/case-a/session/${link.sessionId}`);
  };
  if (sessionId) return <div className="space-y-4">
    <TaskSessionReturnBar client={client} workspaceId="case-a" sessionId={sessionId} />
    <p className="px-4" role="status">合成运行会话：{sessionId}。此预览不执行模型。</p>
  </div>;
  return <div className="@container/tasks flex min-h-0 flex-1 flex-col">
    <TaskDetail client={client} task={task} submission={null} submissionPending={false} notes={[]} members={[]} tagSuggestions={[]} busy={false} accountUserId={null}
      focusRequest={selection?.taskId === task.id ? selection.at : undefined}
      onBack={() => navigate("/case-tools-preview.html")} onPatch={async () => {}} onDelete={() => {}} onRestore={() => {}}
      onStartWorkflow={() => setMode("workflow")} onStartSession={() => setMode("session")} onOpenSession={open}
      onDownloadAttachment={async () => {}} onOpenAttachment={async () => {}} onUploadAttachments={async () => {}}
      onUploadStorageAttachment={async () => {}} onRemoveAttachment={async () => {}} />
    <StartWorkflowDialog mode={mode} taskTitle={task.title} onClose={() => setMode(null)} workspaces={[workspace]} defaultWorkspaceId="case-a"
      baseUrl={client.baseUrl} token="synthetic" busy={false} onStart={() => setMode(null)} />
  </div>;
}
