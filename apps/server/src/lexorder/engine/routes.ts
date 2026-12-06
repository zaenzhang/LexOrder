import { z } from "zod";
import { ApiError } from "../../errors.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../../types.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import { getLexorderEngineRuntime } from "./runtime.js";

type EngineRouteOptions = {
  routes: Route[];
  config: ServerConfig;
  /** Reuse the same visible-case collection as the existing Lexorder routes. */
  listP6Workspaces: (ctx: RequestContext) => Promise<WorkspaceInfo[]>;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
};

const toolCall = z.object({
  name: z.string().regex(/^[A-Za-z0-9_.-]{1,128}$/),
  arguments: z.record(z.string(), z.unknown()).default({}),
}).strict();

/** Registration is explicit, so importing this module never starts an engine. */
export function registerLexorderEngineRoutes(options: EngineRouteOptions): void {
  const { config, routes } = options;
  const runtime = getLexorderEngineRuntime(config);
  const currentCase = async (ctx: RequestContext) => {
    if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== ctx.params.id) {
      throw new ApiError(403, "lexorder_engine_session", "请在当前案件会话中使用引擎工具。");
    }
    const workspace = (await options.listP6Workspaces(ctx)).find(item => item.id === ctx.params.id);
    if (!workspace) throw new ApiError(404, "lexorder_engine_case", "找不到可访问的案件。");
    return workspace;
  };
  const body = async <T extends z.ZodType>(ctx: RequestContext, schema: T, limit = 2 * 1024 * 1024) => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, limit));
    if (!parsed.success) throw new ApiError(400, "lexorder_engine_input", "引擎请求格式不正确。", { issues: parsed.error.issues });
    return parsed.data;
  };
  const route = (
    method: "GET" | "POST" | "PUT", path: string, scope: TokenScope,
    handle: (ctx: RequestContext) => Promise<unknown>,
  ) => addRoute(routes, method, "/lexorder" + path, "client", async ctx => {
    options.requireClientScope(ctx, scope);
    if (method !== "GET") options.ensureWritable(config);
    const response = options.jsonResponse(await handle(ctx));
    response.headers.set("Cache-Control", "no-store");
    return response;
  });

  route("GET", "/workspaces/:id/engine/status", "viewer", async ctx => runtime.readStatus(await currentCase(ctx)));
  route("PUT", "/engine/settings", "owner", async ctx => {
    const value = await body(ctx, z.object({ enabled: z.boolean() }).strict(), 1024);
    return runtime.setEnabled(value.enabled);
  });
  route("POST", "/workspaces/:id/engine/rebuild", "collaborator", async ctx => {
    await body(ctx, z.object({}).strict(), 1024);
    return runtime.rebuild(await currentCase(ctx));
  });
  // The host chooses case.info, a real stateful query. Arbitrary names/flags from
  // a caller cannot cause a new vault merely while inspecting the tool catalog.
  route("POST", "/workspaces/:id/engine/case", "collaborator", async ctx => {
    await body(ctx, z.object({}).strict(), 1024);
    const workspace = await currentCase(ctx);
    const info = await runtime.callTool(workspace, "case.info", {}, { stateful: true });
    return { source: "engine", case: info, tools: await runtime.listTools(workspace) };
  });
  route("GET", "/workspaces/:id/engine/tools", "viewer", async ctx => ({ tools: await runtime.listTools(await currentCase(ctx)) }));
  route("POST", "/workspaces/:id/engine/call", "collaborator", async ctx => {
    const workspace = await currentCase(ctx);
    const value = await body(ctx, toolCall);
    // Both read and write tools are scoped to this already-bound case. `false`
    // means "do not create a case", not an assertion that the tool is read-only.
    return { source: "engine", result: await runtime.callTool(workspace, value.name, value.arguments, { stateful: false }) };
  });
}
