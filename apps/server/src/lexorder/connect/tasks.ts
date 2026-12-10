import { randomUUID } from "node:crypto";
import type { ConnectSettings } from "@legalwork/types/lexorder-connect";
import { announceSyncChange } from "../../app-sync-events.js";
import { readDelegationResult } from "../../assistant-delegation-result.js";
import { createAssistantEngineClient } from "../../assistant-engine.js";
import { createEngineClient, workspaceEngineLocation } from "../../engine-client.js";
import { ApiError } from "../../errors.js";
import { dispatchQueueAction } from "../../session-dispatch.js";
import { withSessionDispatch } from "../../session-execution-gate.js";
import { registeredMessageQueue } from "../../session-message-queue.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { grantWikiAgentSession } from "../../wiki/agent-access.js";
import { CONNECT_TASK_AGENT, hasConnectTaskBoundary } from "./access.js";
import type { ConnectResult } from "./tools.js";

const PER_CASE = 1;
const TOTAL = 3;
const KEPT = 200;

type Task = {
  workspaceId: string;
  sessionId: string;
  messageId: string;
  title: string;
  startedAt: string;
  /** Set once the built-in assistant has stopped; a finished task is never read again. */
  finished?: { status: "done" | "failed" | "interrupted" | "needs-attention"; text: string };
};

const refuse = (code: string, message: string): ConnectResult => ({ ok: false, referenceData: { code, message } });

/**
 * Work an outside assistant hands to the built-in one. Each task is an ordinary chat in the
 * case, so the lawyer sees it in the case's chat list. The record lives in memory: after a
 * restart the chats remain, and their task ids are no longer answered.
 */
export function createConnectTasks(config: ServerConfig) {
  const tasks = new Map<string, Task>();

  async function refresh(task: Task, workspace: WorkspaceInfo): Promise<Task> {
    if (task.finished) return task;
    const result = await readDelegationResult(createAssistantEngineClient(config, workspace), task.sessionId, task.messageId);
    if (!result) return task;
    task.finished = result.outcome === "reply" ? { status: "done", text: result.text }
      : result.outcome === "input-required"
        ? { status: "needs-attention", text: "内置助手在等待确认，请在律迹中打开这个对话处理。" }
        : { status: result.outcome, text: result.text };
    return task;
  }

  return {
    async start(
      workspace: WorkspaceInfo, input: { prompt: string; title?: string }, settings: ConnectSettings,
      visible: (workspaceId: string) => WorkspaceInfo | undefined,
    ): Promise<ConnectResult> {
      if (config.readOnly || config.projectStorageMigrating || config.managedEngineStarting)
        return refuse("lexorder_connect_not_ready", "律迹正在启动或处于只读状态，请稍后再试。");
      const queue = registeredMessageQueue(config);
      if (!queue) return refuse("lexorder_connect_not_ready", "律迹正在启动，请稍后再试。");

      // Count only tasks whose case is still in scope; the others can no longer be checked.
      let running = 0, inCase = 0;
      for (const task of tasks.values()) {
        const owner = visible(task.workspaceId);
        if (task.finished || !owner) continue;
        if (!(await refresh(task, owner).catch(() => task)).finished) {
          running += 1;
          if (task.workspaceId === workspace.id) inCase += 1;
        }
      }
      if (inCase >= PER_CASE) return refuse("lexorder_connect_task_busy", "这个案件已有一项交办工作在执行，请等它完成。");
      if (running >= TOTAL) return refuse("lexorder_connect_task_busy", "同时执行的交办工作已达上限，请等其中一项完成。");

      const client = createEngineClient(config, workspace);
      const location = workspaceEngineLocation(workspace);
      const agents = (await client.agent.list({ location }, { signal: AbortSignal.timeout(10_000) })).data;
      if (!hasConnectTaskBoundary(agents.find(agent => agent.id === CONNECT_TASK_AGENT)))
        return refuse("lexorder_connect_task_unavailable", "内置助手需要重新加载后才能接受交办，请重启律迹。");

      const title = "外部助手：" + (input.title ?? input.prompt.replace(/\s+/g, " ").slice(0, 30));
      const session = await client.session.create({ location, title }, { signal: AbortSignal.timeout(10_000) });
      await withSessionDispatch(config, session.id, () => grantWikiAgentSession(config, {
        sessionId: session.id, workspaceId: workspace.id, directory: session.location.directory,
        scope: "collaborator", scheduledProjects: [workspace.id],
      }));
      const taskId = randomUUID();
      const action = dispatchQueueAction({
        kind: "prompt", id: "msg_connect_" + taskId.replaceAll("-", ""), agent: CONNECT_TASK_AGENT,
        ...(settings.taskModel ? { model: { providerID: settings.taskModel.providerID, id: settings.taskModel.modelID } } : {}),
        text: "[外部助手交办]\n\n" + input.prompt,
        metadata: { lexorderConnectTask: { taskId, workspaceId: workspace.id } },
      });
      const state = await queue.act(workspace.id, session.id, { ...action, resumeStopped: false });
      announceSyncChange(config, "sessions");
      const entry = state.entries.find(item => item.id === action.id);
      if (entry?.status === "failed" || entry?.status === "uncertain")
        return refuse("lexorder_connect_task_send", entry.error ?? "交办没有送达内置助手，请在律迹中查看这个对话。");
      if (action.execution.kind !== "prompt" || !action.execution.id) throw new ApiError(500, "lexorder_connect_task", "Task prompt has no identity.");

      tasks.set(taskId, { workspaceId: workspace.id, sessionId: session.id, messageId: action.execution.id, title, startedAt: new Date().toISOString() });
      for (const id of tasks.keys()) { if (tasks.size <= KEPT) break; tasks.delete(id); }
      return { ok: true, referenceData: { taskId, status: "running", chatTitle: title, caseId: workspace.id } };
    },

    /** Answers only for tasks this gateway started, and only while their case stays in scope. */
    async status(taskId: string, visible: (workspaceId: string) => WorkspaceInfo | undefined): Promise<ConnectResult> {
      const task = tasks.get(taskId);
      const workspace = task && visible(task.workspaceId);
      if (!task || !workspace) return refuse("lexorder_connect_task_unknown", "没有这项交办工作的记录。律迹重启后，结果请在案件对话中查看。");
      const { finished } = await refresh(task, workspace);
      return { ok: true, referenceData: {
        taskId, caseId: task.workspaceId, chatTitle: task.title, startedAt: task.startedAt,
        status: finished?.status ?? "running", ...(finished ? { reply: finished.text } : {}),
      } };
    },
  };
}

export type ConnectTasks = ReturnType<typeof createConnectTasks>;
