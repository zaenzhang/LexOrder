import { basename, extname } from "node:path";
import { mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { TaskRunArtifactInputSchema, TaskRunCreateSchema, TaskRunUpdateSchema, taskRunMessageId, type TaskRun } from "../task-run-schema.js";
import { ApiError, findApiError } from "../errors.js";
import { createEngineClient, getWorkspaceEngineSession, listEngineSessions, workspaceEngineLocation } from "../engine-client.js";
import { resolveWorkspaceFile } from "../project-storage-paths.js";
import { taskStore, type TaskActor, type TaskRunWorkflowSnapshot } from "../task-store.js";
import { readStoredCiteCheck } from "../lexorder/cite-check/store.js";
import { readCiteWorkbench } from "../lexorder/cite-check/workbench-service.js";
import { registeredMessageQueue } from "../session-message-queue.js";
import { dispatchQueueAction } from "../session-dispatch.js";
import { keepWorkspaceSnapshot, workingCopy } from "../file-storage/working-copy.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../types.js";
import { addRoute, type RequestContext, type Route } from "./registry.js";

type Options = {
  routes: Route[]; config: ServerConfig;
  jsonResponse: (value: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, max: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, required: TokenScope) => void;
  resolveWorkspace: (config: ServerConfig, id: string) => Promise<WorkspaceInfo>;
  authorizeWorkspaceRead: (ctx: RequestContext, workspaceId: string) => Promise<void>;
  connection: () => Promise<{ actor: TaskActor; orgId: string | null }>;
  cacheAttachment: (taskId: string, attachmentId: string) => Promise<void>;
  readWorkflow: (workspaceId: string, workflowName: string) => Promise<TaskRunWorkflowSnapshot>;
};

const mimes: Record<string, string> = { ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".pdf": "application/pdf", ".json": "application/json", ".md": "text/markdown", ".txt": "text/plain", ".csv": "text/csv", ".ics": "text/calendar" };

export function registerTaskRunRoutes(options: Options) {
  const { config, routes, jsonResponse, resolveWorkspace, connection, readJsonBodyLimited } = options;
  const write = (ctx: RequestContext) => { options.ensureWritable(config); options.requireClientScope(ctx, "collaborator"); };
  const readWorkspace = async (ctx: RequestContext, workspaceId: string) => {
    options.requireClientScope(ctx, "viewer");
    await options.authorizeWorkspaceRead(ctx, workspaceId);
    return resolveWorkspace(config, workspaceId);
  };
  const checkTask = async (taskId: string) => {
    const store = await taskStore(config), task = store.getTask(taskId), { orgId } = await connection();
    if (!task || task.origin === "intake" && task.sync.orgId && task.sync.orgId !== orgId) throw new ApiError(404, "task_not_found", "That task is not available in the current account.");
    return { store, task, orgId };
  };
  const checkRun = async (ctx: RequestContext, id: string): Promise<TaskRun> => {
    await readWorkspace(ctx, ctx.params.id);
    const store = await taskStore(config), run = store.getRun(id);
    if (!run || run.workspaceId !== ctx.params.id) throw new ApiError(404, "task_run_not_found", "That run does not belong to this project.");
    const { task, orgId } = await checkTask(run.taskId);
    if (task.origin === "intake" && run.orgId !== orgId) throw new ApiError(403, "task_run_account", "Reconnect the account authorized to read this run.");
    return run;
  };
  const sessionRun = async (ctx: RequestContext) => {
    await readWorkspace(ctx, ctx.params.id);
    const run = (await taskStore(config)).runForSession(ctx.params.id, ctx.params.sessionId);
    return run ? checkRun(ctx, run.id) : null;
  };

  addRoute(routes, "POST", "/workspace/:id/tasks/:taskId/runs", "client", async ctx => {
    write(ctx);
    await readWorkspace(ctx, ctx.params.id);
    const parsed = TaskRunCreateSchema.safeParse(await readJsonBodyLimited(ctx.request, 64 * 1024));
    if (!parsed.success) throw new ApiError(400, "invalid_task_run", "Choose a valid run ID, project, workflow and model.", { issues: parsed.error.issues });
    const input = parsed.data;
    await readWorkspace(ctx, input.workspaceId);
    const { store, task, orgId } = await checkTask(ctx.params.taskId);
    if (!store.getRun(input.id)) for (const attachment of task.attachments) await options.cacheAttachment(task.id, attachment.id);
    const workflow = input.workflowName && !store.getRun(input.id) ? await options.readWorkflow(input.workspaceId, input.workflowName) : undefined;
    const { actor } = await connection();
    return jsonResponse({ run: await store.createRun(task.id, input, actor, orgId, undefined, workflow) }, 201);
  });
  addRoute(routes, "GET", "/workspace/:id/tasks/:taskId/runs", "client", async ctx => {
    await readWorkspace(ctx, ctx.params.id);
    const { store, orgId, task } = await checkTask(ctx.params.taskId);
    const runs = store.listRuns(task.id).filter(run => run.workspaceId === ctx.params.id && (task.origin !== "intake" || run.orgId === orgId));
    if (task.projectId !== ctx.params.id && !runs.length) throw new ApiError(404, "task_run_project", "This task has no run associated with this project.");
    return jsonResponse({ runs });
  });
  // The upstream global Tasks page reads the machine's authorized task service.
  // It names no arbitrary relay project and does not widen project-detail reads.
  addRoute(routes, "GET", "/tasks/:taskId/runs", "client", async ctx => {
    options.requireClientScope(ctx, "viewer");
    if (ctx.agentAccess) throw new ApiError(403, "task_run_global_scope", "Read a task run through its authorized project session.");
    const { store, task, orgId } = await checkTask(ctx.params.taskId), runs: TaskRun[] = [];
    for (const run of store.listRuns(task.id)) {
      if (task.origin === "intake" && run.orgId !== orgId) continue;
      if (run.sessionId && !task.sessions.some(link => link.sessionId === run.sessionId && link.workspaceId === run.workspaceId)) continue;
      if (run.task.projectId && run.task.projectId !== run.workspaceId) continue;
      try { await readWorkspace(ctx, run.workspaceId); }
      catch (error) { if ([403, 404].includes(findApiError(error)?.status ?? 0)) continue; throw error; }
      runs.push(run);
    }
    return jsonResponse({ runs });
  });
  addRoute(routes, "GET", "/workspace/:id/task-runs/sessions/:sessionId", "client", async ctx => jsonResponse({ run: await sessionRun(ctx) }));
  addRoute(routes, "GET", "/workspace/:id/task-runs/:runId", "client", async ctx => jsonResponse({ run: await checkRun(ctx, ctx.params.runId) }));
  addRoute(routes, "PATCH", "/workspace/:id/task-runs/:runId", "client", async ctx => {
    write(ctx);
    const run = await checkRun(ctx, ctx.params.runId);
    const parsed = TaskRunUpdateSchema.safeParse(await readJsonBodyLimited(ctx.request, 16 * 1024));
    if (!parsed.success) throw new ApiError(400, "invalid_task_run_update", "Choose a valid session and run stage.", { issues: parsed.error.issues });
    const update = parsed.data;
    if (update.dispatchStatus === "sent" && run.dispatchStatus !== "sent") throw new ApiError(409, "task_run_dispatch_unconfirmed", "The first task message must be admitted by the session dispatcher before it can be marked submitted.");
    if (update.sessionId) {
      const workspace = await resolveWorkspace(config, run.workspaceId);
      await getWorkspaceEngineSession(createEngineClient(config, workspace), workspace, update.sessionId);
    }
    return jsonResponse({ run: (await taskStore(config)).updateRun(run.id, update) });
  });
  addRoute(routes, "POST", "/workspace/:id/task-runs/:runId/materialize", "client", async ctx => {
    write(ctx);
    const run = await checkRun(ctx, ctx.params.runId), workspace = await resolveWorkspace(config, run.workspaceId);
    const store = await taskStore(config);
    for (const file of run.inputs) {
      if (!file.path) throw new ApiError(409, "task_run_input_path", "This input has no recorded working copy.");
      const target = resolveWorkspaceFile(workspace, file.path);
      await mkdir(dirname(target.path), { recursive: true });
      try {
        const { bytes } = await store.readRunFile(run, file.id);
        await writeFile(target.path, bytes, { flag: "wx" });
      } catch (error) {
        if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
        const existing = await readFile(target.path);
        if (createHash("sha256").update(existing).digest("hex") !== file.sha256) throw new ApiError(409, "task_run_working_copy_changed", "This run's input copy has changed. Open the saved original before continuing.");
      }
    }
    return jsonResponse({ run });
  });
  addRoute(routes, "POST", "/workspace/:id/task-runs/:runId/recover-session", "client", async ctx => {
    write(ctx);
    const run = await checkRun(ctx, ctx.params.runId);
    if (run.sessionId) return jsonResponse({ run });
    const workspace = await resolveWorkspace(config, run.workspaceId), client = createEngineClient(config, workspace);
    const sessions = await listEngineSessions(client, { directory: workspaceEngineLocation(workspace).directory });
    const matches = sessions.filter(session => session.metadata?.legalworkTaskRunId === run.id);
    if (matches.length > 1) throw new ApiError(409, "task_run_session_ambiguous", "Multiple sessions claim this run. Select the actual session before continuing.");
    return jsonResponse({ run: matches[0] ? (await taskStore(config)).updateRun(run.id, { sessionId: matches[0].id, sessionStatus: "created", error: null }) : run });
  });
  // Inspect native admission/history before offering a dispatch retry. A failed
  // inspection keeps the state unknown and never authorizes another send.
  addRoute(routes, "POST", "/workspace/:id/task-runs/:runId/reconcile", "client", async ctx => {
    write(ctx);
    const run = await checkRun(ctx, ctx.params.runId);
    if (!run.sessionId || run.dispatchStatus === "sent" || !run.workflowName) return jsonResponse({ run });
    const workspace = await resolveWorkspace(config, run.workspaceId), client = createEngineClient(config, workspace);
    await getWorkspaceEngineSession(client, workspace, run.sessionId);
    const messageID = taskRunMessageId(run.id);
    const queue = await registeredMessageQueue(config)?.read(run.workspaceId, run.sessionId);
    if (queue?.completedIds.includes(dispatchQueueAction({ kind: "prompt", id: messageID, text: "" }).id)
      || queue?.entries.some(entry => entry.execution.kind === "prompt" && entry.execution.id === messageID)) {
      return jsonResponse({ run: (await taskStore(config)).updateRun(run.id, { dispatchStatus: "sent", error: null }) });
    }
    const inbox = await client.session.inbox.list({ sessionID: run.sessionId });
    let accepted = inbox.some(item => item.id === messageID);
    if (!accepted) {
      try { accepted = (await client.session.message.get({ sessionID: run.sessionId, messageID })).id === messageID; }
      catch (error) { if (findApiError(error)?.status !== 404) throw error; }
    }
    return jsonResponse({ run: (await taskStore(config)).updateRun(run.id, { dispatchStatus: accepted ? "sent" : "failed", error: accepted ? null : "The first task message was not admitted. It can be sent to this existing session." }) });
  });
  addRoute(routes, "GET", "/workspace/:id/task-runs/:runId/files/:fileId", "client", async ctx => {
    const run = await checkRun(ctx, ctx.params.runId);
    const { file, bytes } = await (await taskStore(config)).readRunFile(run, ctx.params.fileId);
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": file.contentType, "Content-Length": String(bytes.byteLength), "Content-Disposition": `attachment; filename="${file.filename.replace(/[^A-Za-z0-9._-]/g, "_")}"`, "X-Content-SHA256": file.sha256 } });
  });
  addRoute(routes, "POST", "/workspace/:id/task-runs/:runId/files/:fileId/copy", "client", async ctx => {
    write(ctx);
    const run = await checkRun(ctx, ctx.params.runId), workspace = await resolveWorkspace(config, run.workspaceId);
    const body = await readJsonBodyLimited(ctx.request, 8192);
    if (typeof body.path !== "string") throw new ApiError(400, "invalid_task_run_copy", "Choose a new project file path.");
    const destination = resolveWorkspaceFile(workspace, body.path);
    const { bytes } = await (await taskStore(config)).readRunFile(run, ctx.params.fileId);
    const staged = await workingCopy(workspace.path, "task-run-copy");
    try {
      await writeFile(staged.path, bytes);
      const saved = await keepWorkspaceSnapshot(destination.root, staged.path, destination.relativePath);
      return jsonResponse({ ok: true, ...saved, path: destination.reference, source: { workspaceId: workspace.id, workspaceRoot: workspace.path, projectName: workspace.name } });
    } finally { await staged.remove(); }
  });
  addRoute(routes, "POST", "/workspace/:id/task-runs/sessions/:sessionId/artifacts", "client", async ctx => {
    write(ctx);
    const run = await sessionRun(ctx);
    if (!run) return jsonResponse({ run: null });
    const workspace = await resolveWorkspace(config, run.workspaceId);
    const parsed = TaskRunArtifactInputSchema.safeParse(await readJsonBodyLimited(ctx.request, 16 * 1024));
    if (!parsed.success) throw new ApiError(400, "invalid_task_run_artifact", "Choose an existing project file or saved report.", { issues: parsed.error.issues });
    const input = parsed.data;
    let bytes: Uint8Array, filename: string, contentType: string, path: string | null = null;
    if (input.path) {
      const source = resolveWorkspaceFile(workspace, input.path);
      const info = await stat(source.path);
      if (!info.isFile() || info.size > 25 * 1024 * 1024) throw new ApiError(413, "task_run_artifact_size", "Choose a file of at most 25 MiB.");
      bytes = await readFile(source.path); path = resolveWorkspaceFile(workspace, await realpath(source.path)).reference;
      filename = basename(source.path); contentType = mimes[extname(filename).toLowerCase()] ?? "application/octet-stream";
    } else {
      let report: unknown;
      try {
        const workbench = await readCiteWorkbench(workspace, ctx.params.sessionId, input.reportId);
        report = workbench.result?.report.id === input.reportId ? workbench : await readStoredCiteCheck(workspace, ctx.params.sessionId, input.reportId);
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== "lexorder_cite_workbench_report") throw error;
        report = await readStoredCiteCheck(workspace, ctx.params.sessionId, input.reportId);
      }
      bytes = new TextEncoder().encode(JSON.stringify(report, null, 2));
      filename = `cite-check-${input.reportId}.json`; contentType = "application/json";
    }
    const result = await (await taskStore(config)).addRunArtifact(run.id, { ...input, path, filename, contentType, bytes });
    return jsonResponse({ run: result });
  });
}
