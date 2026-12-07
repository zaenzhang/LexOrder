import { ApiError } from "../errors.js";
import { addRoute, type RequestContext, type Route } from "../routes/registry.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../types.js";
import { readTrialPractice } from "./trial-practice.js";

export function registerTrialPracticeRoutes(options: {
  routes: Route[]; config: ServerConfig;
  jsonResponse: (value: unknown, status?: number) => Response;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  resolveWorkspace: (config: ServerConfig, id: string) => Promise<WorkspaceInfo>;
}) {
  addRoute(options.routes, "GET", "/lexorder/workspaces/:id/trial-progress", "host-token", async ctx => {
    options.requireClientScope(ctx, "owner");
    if (ctx.agentAccess || ctx.actor?.type !== "host") throw new ApiError(403, "lexorder_trial_host", "请从本机桌面的首次上手或帮助查看五步演练。");
    const workspace = await options.resolveWorkspace(options.config, ctx.params.id);
    const response = options.jsonResponse(await readTrialPractice(options.config, workspace));
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
}
