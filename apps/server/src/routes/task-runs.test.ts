import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { ApprovalService } from "../approvals.js";
import { ReloadEventStore } from "../events.js";
import { TokenService } from "../tokens.js";
import { ApiError } from "../errors.js";
import { closeTaskStore, taskStore } from "../task-store.js";
import { TaskRunSchema, taskRunMessageId } from "../task-run-schema.js";
import type { Actor, ServerConfig } from "../types.js";
import { matchRoute, type RequestContext, type Route } from "./registry.js";
import { registerTaskRunRoutes } from "./task-runs.js";
import { assertWikiWorkspaceAccess } from "../wiki/access.js";
import { runCiteWorkbench } from "../lexorder/cite-check/workbench-service.js";

const actor = { userId: "synthetic-lawyer", name: null, email: null };
const responseRun = z.object({ run: TaskRunSchema });

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "legalwork-task-runs-"));
  const previous = process.env.LEGALWORK_RUNTIME_DB;
  process.env.LEGALWORK_RUNTIME_DB = join(root, "runtime.sqlite");
  const firstPath = join(root, "first"), secondPath = join(root, "second");
  await mkdir(firstPath); await mkdir(secondPath);
  let inbox: Array<{ id: string; type: string }> = [], history = false, lookupFails = false;
  let orgId: string | null = null;
  const engine = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(request) {
    const url = new URL(request.url), sessionId = url.pathname.split("/")[3];
    if (url.pathname.endsWith("/inbox")) return lookupFails ? new Response("Offline", { status: 503 }) : Response.json({ data: inbox });
    if (url.pathname.includes("/message/")) return history ? Response.json({ data: { id: url.pathname.split("/").at(-1) } }) : Response.json({ message: "Missing message" }, { status: 404 });
    if (/^\/api\/session\/[^/]+$/.test(url.pathname)) return Response.json({ data: { id: sessionId, location: { directory: sessionId === "wrong-project" ? secondPath : firstPath }, metadata: {}, time: { created: 1, updated: 1 } } });
    return Response.json({ message: "Unexpected native request", path: url.pathname }, { status: 404 });
  } });
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", configPath: join(root, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: ["*"], readOnly: false, startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "pretty", logRequests: false,
    authorizedRoots: [root], opencodeBaseUrl: `http://127.0.0.1:${engine.port}`,
    workspaces: [{ id: "first", name: "Synthetic first case", path: firstPath, preset: "default", workspaceType: "local" }, { id: "second", name: "Synthetic second case", path: secondPath, preset: "default", workspaceType: "local" }] };
  const privateWikis = new Set<string>(), unreadableSharedWikis = new Set<string>();
  const routes: Route[] = [], approvals = new ApprovalService(config.approval), reloadEvents = new ReloadEventStore(), tokens = new TokenService(config);
  registerTaskRunRoutes({ config, routes, jsonResponse: (value, status = 200) => Response.json(value, { status }),
    authorizeWorkspaceRead: async (ctx, workspaceId) => {
      if (privateWikis.has(workspaceId)) assertWikiWorkspaceAccess(ctx.actor, { id: "private-wiki", name: "Private knowledge", root: firstPath, workspaceId, allowInProjects: false, sync: null });
      if (unreadableSharedWikis.has(workspaceId)) throw new ApiError(403, "wiki_unavailable", "This shared knowledge is not readable by the current account.");
    },
    readWorkflow: async () => ({ hash: "a".repeat(64), contents: [{ path: "SKILL.md", bytes: new TextEncoder().encode("# Synthetic workflow\nRead the receipt.") }] }),
    connection: async () => ({ actor, orgId }), cacheAttachment: async () => {},
    readJsonBodyLimited: async request => z.record(z.string(), z.unknown()).parse(await request.json()),
    ensureWritable: current => { if (current.readOnly) throw new ApiError(403, "read_only", "Read only"); },
    requireClientScope: (ctx, required) => { if (!ctx.actor?.scope || required === "collaborator" && ctx.actor.scope === "viewer") throw new ApiError(403, "forbidden", "Insufficient scope"); },
    resolveWorkspace: async (current, id) => { const workspace = current.workspaces.find(entry => entry.id === id); if (!workspace) throw new ApiError(404, "workspace_missing", "Missing project"); return workspace; },
  });
  const call = async (method: string, path: string, body?: unknown, requestActor: Actor = { type: "remote", scope: "collaborator" }, agentAccess?: RequestContext["agentAccess"]) => {
    const url = new URL(path, "http://synthetic.invalid"), route = matchRoute(routes, method, url.pathname);
    if (!route) throw new Error(`Missing route ${method} ${path}`);
    const request = new Request(url, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }) });
    return route.handler({ request, url, params: route.params, config, approvals, reloadEvents, tokens, actor: requestActor, agentAccess });
  };
  return { root, config, firstPath, call, privateWikis, unreadableSharedWikis, setOrgId: (value: string | null) => { orgId = value; }, setNative: (state: { inbox?: typeof inbox; history?: boolean; lookupFails?: boolean }) => {
    inbox = state.inbox ?? inbox; history = state.history ?? history; lookupFails = state.lookupFails ?? lookupFails;
  }, close: async () => {
    engine.stop(true); await closeTaskStore(config);
    if (previous === undefined) delete process.env.LEGALWORK_RUNTIME_DB; else process.env.LEGALWORK_RUNTIME_DB = previous;
    await rm(root, { recursive: true, force: true });
  } };
}

test("run routes materialize distinct immutable inputs and associate only the selected real output", async () => {
  const f = await fixture();
  try {
    const store = await taskStore(f.config);
    const task = store.createTask({ title: "Check equipment delivery", projectId: "first" }, actor);
    await store.addAttachment(task.id, { filename: "contract.txt", contentType: "text/plain", bytes: new TextEncoder().encode("First version") }, { id: "original" });
    const run = responseRun.parse(await (await f.call("POST", `/workspace/first/tasks/${task.id}/runs`, { id: randomUUID(), workspaceId: "first", workflowName: "due-diligence", model: null })).json()).run;
    await f.call("POST", `/workspace/first/task-runs/${run.id}/materialize`);
    const input = run.inputs.find(file => file.attachmentId === "original"); if (!input?.path) throw new Error("Missing frozen input");
    expect(await readFile(join(f.firstPath, input.path), "utf8")).toBe("First version");
    await f.call("POST", `/workspace/first/task-runs/${run.id}/materialize`);
    await expect(f.call("PATCH", `/workspace/first/task-runs/${run.id}`, { sessionId: "wrong-project" })).rejects.toMatchObject({ status: 404 });
    await f.call("PATCH", `/workspace/first/task-runs/${run.id}`, { sessionId: "session-first" });
    await mkdir(join(f.firstPath, "reports")); await writeFile(join(f.firstPath, "reports", "report.txt"), "Actual first report");
    const artifact = { kind: "export", path: "reports/report.txt", revision: "v1" };
    const recorded = responseRun.parse(await (await f.call("POST", "/workspace/first/task-runs/sessions/session-first/artifacts", artifact)).json()).run;
    expect(responseRun.parse(await (await f.call("POST", "/workspace/first/task-runs/sessions/session-first/artifacts", artifact)).json()).run.outputs).toHaveLength(1);
    await store.deleteAttachment(task.id, "original");
    await store.addAttachment(task.id, { filename: "contract.txt", contentType: "text/plain", bytes: new TextEncoder().encode("Other version") }, { id: "changed" });
    const second = responseRun.parse(await (await f.call("POST", `/workspace/first/tasks/${task.id}/runs`, { id: randomUUID(), workspaceId: "first", workflowName: "due-diligence", model: null })).json()).run;
    await f.call("PATCH", `/workspace/first/task-runs/${second.id}`, { sessionId: "session-second" });
    expect(second.outputs).toHaveLength(0); expect(second.inputs.find(file => file.attachmentId === "changed")?.sha256).not.toBe(input.sha256);
    await writeFile(join(f.firstPath, "reports", "report.txt"), "Later overwritten report");
    const output = recorded.outputs[0]; if (!output) throw new Error("Missing actual output");
    expect(await (await f.call("GET", `/workspace/first/task-runs/${run.id}/files/${output.id}`)).text()).toBe("Actual first report");
    expect(await (await f.call("GET", `/workspace/first/task-runs/${run.id}/files/${output.id}`, undefined, { type: "remote", scope: "viewer" })).text()).toBe("Actual first report");
    await expect(f.call("POST", `/workspace/first/task-runs/${run.id}/files/${output.id}/copy`, { path: "reports/editable.txt" }, { type: "remote", scope: "viewer" })).rejects.toMatchObject({ status: 403 });
    expect((await f.call("POST", `/workspace/first/task-runs/${run.id}/files/${output.id}/copy`, { path: "reports/editable.txt" })).status).toBe(200);
    expect(await readFile(join(f.firstPath, "reports", "editable.txt"), "utf8")).toBe("Actual first report");
    await expect(f.call("POST", `/workspace/first/task-runs/${run.id}/files/${output.id}/copy`, { path: "reports/editable.txt" })).rejects.toThrow();
    expect(store.getRun(run.id)?.outputs).toHaveLength(1);
    expect(await (await f.call("GET", `/workspace/first/task-runs/${run.id}/files/${input.id}`)).text()).toBe("First version");
    await writeFile(join(f.firstPath, input.path), "Changed working copy");
    await expect(f.call("POST", `/workspace/first/task-runs/${run.id}/materialize`)).rejects.toMatchObject({ status: 409, code: "task_run_working_copy_changed" });
    await expect(f.call("GET", `/workspace/second/task-runs/${run.id}/files/${input.id}`)).rejects.toMatchObject({ status: 404 });
    await expect(f.call("POST", "/workspace/first/task-runs/sessions/session-first/artifacts", { kind: "file", path: "../outside.txt" })).rejects.toMatchObject({ status: 400 });
    expect(await (await f.call("POST", "/workspace/first/task-runs/sessions/unrelated/artifacts", artifact)).json()).toEqual({ run: null });
    await expect(f.call("PATCH", `/workspace/first/task-runs/${run.id}`, { dispatchStatus: "sent" })).rejects.toMatchObject({ status: 409 });
  } finally { await f.close(); }
});

test("task artifacts freeze the selected historical workbench report rather than the latest report", async () => {
  const f = await fixture();
  try {
    const store = await taskStore(f.config), task = store.createTask({ title: "Synthetic citation check", projectId: "first" }, actor);
    const run = await store.createRun(task.id, { id: randomUUID(), workspaceId: "first", workflowName: "cn-cite-check", model: null }, actor, null);
    store.updateRun(run.id, { sessionId: "session-first" });
    const workspace = { id: "first", path: f.firstPath };
    const first = await runCiteWorkbench(workspace, "session-first", { kind: "text", title: "Synthetic draft v1", text: "Synthetic first draft.", asOf: "2026-03-03", expectedReportId: null });
    if (!first.result) throw new Error("Missing first report");
    const second = await runCiteWorkbench(workspace, "session-first", { kind: "text", title: "Synthetic draft v2", text: "Synthetic second draft.", asOf: "2026-03-03", expectedReportId: first.result.report.id });
    expect(second.result?.report.id).not.toBe(first.result.report.id);
    const recorded = responseRun.parse(await (await f.call("POST", "/workspace/first/task-runs/sessions/session-first/artifacts", { kind: "report", reportId: first.result.report.id })).json()).run;
    const output = recorded.outputs[0]; if (!output) throw new Error("Missing report artifact");
    const frozen = z.object({ result: z.object({ report: z.object({ id: z.string() }), document: z.object({ title: z.string() }) }) }).parse(await (await f.call("GET", `/workspace/first/task-runs/${run.id}/files/${output.id}`)).json());
    expect(frozen.result.report.id).toBe(first.result.report.id);
    expect(frozen.result.document.title).toBe("Synthetic draft v1");
  } finally { await f.close(); }
});

test("viewer reads retain permission checks and recovery inspects actual admission before retry", async () => {
  const f = await fixture();
  try {
    const store = await taskStore(f.config), task = store.createTask({ title: "Check delivery", projectId: "first" }, actor);
    const run = await store.createRun(task.id, { id: randomUUID(), workspaceId: "first", workflowName: "due-diligence", model: null }, actor, null);
    store.updateRun(run.id, { sessionId: "session", dispatchStatus: "unknown" });
    const viewer: Actor = { type: "remote", scope: "viewer" };
    expect((await f.call("GET", `/workspace/first/task-runs/${run.id}`, undefined, viewer)).status).toBe(200);
    await expect(f.call("POST", "/workspace/first/task-runs/sessions/session/artifacts", { path: "report.txt" }, viewer)).rejects.toMatchObject({ status: 403 });
    await expect(f.call("PATCH", `/workspace/first/task-runs/${run.id}`, { error: null }, viewer)).rejects.toMatchObject({ status: 403 });
    await expect(f.call("GET", `/workspace/first/task-runs/${run.id}`, undefined, { type: "remote" })).rejects.toMatchObject({ status: 403 });
    f.setNative({ lookupFails: true });
    await expect(f.call("POST", `/workspace/first/task-runs/${run.id}/reconcile`)).rejects.toThrow();
    expect(store.getRun(run.id)?.dispatchStatus).toBe("unknown");
    f.setNative({ lookupFails: false });
    expect(responseRun.parse(await (await f.call("POST", `/workspace/first/task-runs/${run.id}/reconcile`)).json()).run.dispatchStatus).toBe("failed");
    f.setNative({ inbox: [{ id: taskRunMessageId(run.id), type: "user" }] });
    expect(responseRun.parse(await (await f.call("POST", `/workspace/first/task-runs/${run.id}/reconcile`)).json()).run.dispatchStatus).toBe("sent");
    await store.removeTask(task.id);
    await expect(f.call("GET", `/workspace/first/task-runs/${run.id}`, undefined, viewer)).rejects.toMatchObject({ status: 404 });
  } finally { await f.close(); }
});

test("project history cannot use an unrelated relay while global Tasks has an explicit task-scoped entry", async () => {
  const f = await fixture();
  try {
    const store = await taskStore(f.config), task = store.createTask({ title: "Check delivery", projectId: "first" }, actor);
    const first = await store.createRun(task.id, { id: randomUUID(), workspaceId: "first", workflowName: null, model: null }, actor, null);
    store.updateRun(first.id, { sessionId: "first-run" });
    await expect(f.call("GET", `/workspace/second/tasks/${task.id}/runs`)).rejects.toMatchObject({ status: 404 });
    store.patchTask(task.id, { projectId: "second" }, actor);
    const second = await store.createRun(task.id, { id: randomUUID(), workspaceId: "second", workflowName: null, model: null }, actor, null);
    store.updateRun(second.id, { sessionId: "second-run" });
    const schema = z.object({ runs: z.array(TaskRunSchema) });
    expect(schema.parse(await (await f.call("GET", `/workspace/first/tasks/${task.id}/runs`)).json()).runs.map(run => run.id)).toEqual([first.id]);
    expect(schema.parse(await (await f.call("GET", `/workspace/second/tasks/${task.id}/runs`)).json()).runs.map(run => run.id)).toEqual([second.id]);
    expect(schema.parse(await (await f.call("GET", `/tasks/${task.id}/runs`)).json()).runs.map(run => run.id).sort()).toEqual([first.id, second.id].sort());
    const workspace = f.config.workspaces[0]; if (!workspace) throw new Error("Missing project");
    await expect(f.call("GET", `/tasks/${task.id}/runs`, undefined, { type: "remote", scope: "collaborator" }, { actor: { type: "remote", scope: "collaborator" }, workspace, directory: workspace.path, sessionId: "origin", originSessionId: "origin", generation: "synthetic-generation" })).rejects.toMatchObject({ status: 403, code: "task_run_global_scope" });
    await expect(f.call("GET", `/tasks/${task.id}/runs`, undefined, { type: "remote" })).rejects.toMatchObject({ status: 403 });
    await expect(f.call("GET", `/workspace/second/task-runs/${first.id}/files/anything`)).rejects.toMatchObject({ status: 404 });
    f.config.workspaces = f.config.workspaces.filter(workspace => workspace.id !== "first");
    expect(schema.parse(await (await f.call("GET", `/tasks/${task.id}/runs`)).json()).runs.map(run => run.id)).toEqual([second.id]);
  } finally { await f.close(); }
});

test("global history and saved bytes obey the same private and shared project role guards", async () => {
  const f = await fixture();
  try {
    const store = await taskStore(f.config), task = store.createTask({ title: "Private run", projectId: "first" }, actor);
    const run = await store.createRun(task.id, { id: randomUUID(), workspaceId: "first", workflowName: null, model: null }, actor, null);
    store.updateRun(run.id, { sessionId: "first-run" });
    f.privateWikis.add("first");
    const schema = z.object({ runs: z.array(TaskRunSchema) });
    const viewer: Actor = { type: "remote", scope: "viewer" }, owner: Actor = { type: "remote", scope: "owner" };
    expect(schema.parse(await (await f.call("GET", `/tasks/${task.id}/runs`, undefined, viewer)).json()).runs).toEqual([]);
    expect(schema.parse(await (await f.call("GET", `/tasks/${task.id}/runs`, undefined, owner)).json()).runs.map(item => item.id)).toEqual([run.id]);
    await expect(f.call("GET", `/workspace/first/tasks/${task.id}/runs`, undefined, viewer)).rejects.toMatchObject({ status: 404 });
    await expect(f.call("GET", `/workspace/first/task-runs/${run.id}/files/anything`, undefined, viewer)).rejects.toMatchObject({ status: 404 });
    f.privateWikis.clear(); f.unreadableSharedWikis.add("first");
    expect(schema.parse(await (await f.call("GET", `/tasks/${task.id}/runs`, undefined, owner)).json()).runs).toEqual([]);
    await expect(f.call("GET", `/workspace/first/task-runs/${run.id}`, undefined, owner)).rejects.toMatchObject({ status: 403 });
  } finally { await f.close(); }
});

test("switching the connected firm never exposes the previous firm's saved run", async () => {
  const f = await fixture();
  try {
    const store = await taskStore(f.config), template = store.createTask({ title: "Synthetic intake", projectId: "first" }, actor);
    const remote = { ...template, id: randomUUID(), origin: "intake", projectId: "first", notes: [], submission: null } satisfies Parameters<typeof store.applyRemoteTask>[0];
    const task = store.applyRemoteTask(remote, "firm-first");
    const run = await store.createRun(task.id, { id: randomUUID(), workspaceId: "first", workflowName: null, model: null }, actor, "firm-first");
    store.updateRun(run.id, { sessionId: "first-run" });
    f.setOrgId("firm-first");
    expect(z.object({ runs: z.array(TaskRunSchema) }).parse(await (await f.call("GET", `/tasks/${task.id}/runs`)).json()).runs).toHaveLength(1);
    f.setOrgId("firm-second");
    await expect(f.call("GET", `/workspace/first/tasks/${task.id}/runs`)).rejects.toMatchObject({ status: 404 });
    await expect(f.call("GET", `/tasks/${task.id}/runs`)).rejects.toMatchObject({ status: 404 });
    await expect(f.call("GET", `/workspace/first/task-runs/${run.id}/files/anything`)).rejects.toMatchObject({ status: 404 });
    store.applyRemoteTask(remote, "firm-second");
    expect(z.object({ runs: z.array(TaskRunSchema) }).parse(await (await f.call("GET", `/tasks/${task.id}/runs`)).json()).runs).toEqual([]);
    await expect(f.call("GET", `/workspace/first/task-runs/${run.id}`)).rejects.toMatchObject({ status: 403 });
  } finally { await f.close(); }
});
