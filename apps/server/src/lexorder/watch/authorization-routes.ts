import { ApiError } from "../../errors.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../../types.js";
import { WatchAuthorizationUpdateSchema } from "./authorization-schema.js";
import { readWatchAuthorization, updateWatchAuthorization } from "./authorization.js";

export function registerWatchAuthorizationRoutes(options: {
  routes: Route[]; config: ServerConfig;
  jsonResponse: (value: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, limit: number) => Promise<Record<string, unknown>>;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  listP6Workspaces: (ctx: RequestContext) => Promise<WorkspaceInfo[]>;
}) {
  for (const method of ["GET", "PUT"]) addRoute(options.routes, method, "/lexorder/watch/authorization", "host-token", async ctx => {
    options.requireClientScope(ctx, "owner");
    if (ctx.agentAccess || ctx.actor?.type !== "host") throw new ApiError(403, "lexorder_watch_host", "请从本机桌面设置案件外查范围。");
    const workspaces = await options.listP6Workspaces(ctx);
    const parsed = method === "PUT" ? WatchAuthorizationUpdateSchema.safeParse(await options.readJsonBodyLimited(ctx.request, 300_000)) : null;
    if (parsed && !parsed.success) throw new ApiError(400, "lexorder_watch_input", "请核对服务、案件选择和当前授权版本。");
    const authorization = parsed?.success
      ? await updateWatchAuthorization(options.config, parsed.data, workspaces.map(workspace => workspace.id))
      : await readWatchAuthorization(options.config);
    const response = options.jsonResponse({ revision: authorization.revision, grants: authorization.grants,
      workspaces: workspaces.map(workspace => ({ id: workspace.id, name: workspace.displayName || workspace.name })), writable: !options.config.readOnly });
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
}
