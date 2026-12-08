import { taskRunMessageId, taskRunPrompt, type TaskRun } from "@legalwork/types/task-runs";
import { sendSessionPrompt } from "@/app/lib/system-reminder";
import { createSessionView } from "@/app/lib/opencode-read";
import { createClient, unwrap } from "@/app/lib/opencode";
import type { LegalworkTask, LegalworkServerClient } from "@/app/lib/legalwork-server";
import { toSessionTransportDirectory } from "@/app/lib/session-scope";
import { resolveWorkspaceEndpoint } from "@/app/lib/workspace-endpoint";
import type { ModelRef } from "@/app/types";
import type { RouteWorkspace } from "@/react-app/shell/route-workspaces";
import { t } from "@/i18n";
import { useComposerStateStore } from "@/react-app/domains/session/surface/composer-state-store";
import { createTaskComposerMention, encodeComposerMentionValue } from "@/react-app/domains/session/surface/composer/mention-encoding";

export type StartWorkflowInput = {
  relay: { client: LegalworkServerClient; workspaceId: string };
  task: LegalworkTask;
  workspace: RouteWorkspace;
  baseUrl: string; token: string; hostToken?: string;
  workflowName: string | null; model: ModelRef | null;
  /** Reuse only to recover an already prepared launch, never for a new run. */
  runId?: string;
};
export type StartWorkflowResult = {
  workspaceId: string; sessionId: string; runId: string;
  attachmentPaths: string[]; linked: boolean; linkError?: string;
  dispatchStatus: TaskRun["dispatchStatus"];
};

function prefillTaskSession(sessionId: string, taskId: string): void {
  const reference = createTaskComposerMention(taskId), composer = useComposerStateStore.getState();
  composer.setMentions(sessionId, { [reference]: "task" });
  composer.setDraft(sessionId, `@${encodeComposerMentionValue(reference)} ${t("tasks.session_draft_message")}`);
}

/** Resume the saved session only after actual server/queue state has been read. */
export async function resumeTaskRun(client: LegalworkServerClient, runId: string, workspaceId: string): Promise<TaskRun> {
  let { run } = await client.getTaskRun(workspaceId, runId);
  if (!run.sessionId) throw new Error(t("tasks.run_session_missing"));
  if (!run.workflowName || run.dispatchStatus === "sent") return run;
  run = (await client.reconcileTaskRun(workspaceId, run.id)).run;
  if (run.dispatchStatus === "sent") return run;
  if (run.dispatchStatus !== "failed") throw new Error(t("tasks.run_dispatch_unknown"));
  await client.materializeTaskRun(workspaceId, run.id);
  if (!run.sessionId) throw new Error(t("tasks.run_session_missing"));
  const text = taskRunPrompt(run);
  try {
    await client.dispatchSession(workspaceId, run.sessionId, { kind: "prompt", id: taskRunMessageId(run.id), text, resume: true,
      model: run.model ? { providerID: run.model.providerID, id: run.model.modelID } : undefined,
      metadata: { legalworkPrompt: { visibleText: text, reminders: [] } } });
  } catch (error) {
    await client.updateTaskRun(workspaceId, run.id, { dispatchStatus: "unknown", error: error instanceof Error ? error.message : String(error) }).catch(() => undefined);
    throw error;
  }
  return (await client.updateTaskRun(workspaceId, run.id, { dispatchStatus: "sent", error: null })).run;
}

/** Freeze inputs before creation; persist the session before dispatching once. */
export async function startTaskWorkflow(input: StartWorkflowInput): Promise<StartWorkflowResult> {
  const endpoint = resolveWorkspaceEndpoint(input.workspace, input);
  if (!endpoint || endpoint.client.baseUrl !== input.relay.client.baseUrl || endpoint.client.credentialScope !== input.relay.client.credentialScope) throw new Error(t("tasks.run_workspace_unreachable"));
  const client = endpoint.client;
  let { run } = await input.relay.client.createTaskRun(input.relay.workspaceId, input.task.id, {
    id: input.runId ?? crypto.randomUUID(), workspaceId: endpoint.workspaceId, workflowName: input.workflowName, model: input.model,
  });
  await client.materializeTaskRun(endpoint.workspaceId, run.id);
  const workspaceRoot = input.workspace.path?.trim() || "";
  const opencode = createClient(endpoint.opencodeBaseUrl, workspaceRoot || undefined, { token: endpoint.token, hostToken: endpoint.hostToken, mode: "legalwork" });
  const directory = toSessionTransportDirectory(workspaceRoot) || undefined;
  let sessionId = run.sessionId;
  if (!sessionId && input.runId) {
    run = (await client.recoverTaskRunSession(endpoint.workspaceId, run.id)).run;
    sessionId = run.sessionId;
  }
  if (!sessionId) {
    try { sessionId = unwrap(await createSessionView(opencode, { directory, title: run.task.title, metadata: { legalworkTaskRunId: run.id } })).id; }
    catch (error) {
      await client.updateTaskRun(endpoint.workspaceId, run.id, { sessionStatus: "failed", error: error instanceof Error ? error.message : String(error) }).catch(() => undefined);
      throw error;
    }
  }
  let linked = true, linkError: string | undefined;
  try { run = (await client.updateTaskRun(endpoint.workspaceId, run.id, { sessionId, sessionStatus: "created", error: null })).run; }
  catch (error) { linked = false; linkError = error instanceof Error ? error.message : String(error); }
  if (linked && run.workflowName && run.dispatchStatus !== "sent") {
    try {
      if (input.runId) run = await resumeTaskRun(client, run.id, endpoint.workspaceId);
      else {
        await sendSessionPrompt(opencode, { sessionID: sessionId, directory, model: run.model ?? undefined, messageID: taskRunMessageId(run.id),
          parts: [{ type: "text", text: taskRunPrompt(run) }] });
        run = (await client.updateTaskRun(endpoint.workspaceId, run.id, { dispatchStatus: "sent", error: null })).run;
      }
    } catch (error) {
      linkError = error instanceof Error ? error.message : String(error);
      run = (await client.updateTaskRun(endpoint.workspaceId, run.id, { dispatchStatus: "unknown", error: linkError }).catch(() => ({ run: { ...run, dispatchStatus: "unknown" } satisfies TaskRun }))).run;
    }
  } else if (!run.workflowName) prefillTaskSession(sessionId, run.taskId);
  await input.relay.client.patchTask(input.relay.workspaceId, input.task.id, { lastLocalRunAt: new Date().toISOString() }).catch(() => undefined);
  return { workspaceId: input.workspace.id, sessionId, runId: run.id, attachmentPaths: run.inputs.flatMap(file => file.path ? [file.path] : []),
    linked, linkError, dispatchStatus: run.dispatchStatus };
}
