import { z } from "zod";
import { ApiError } from "../errors.js";
import { addRoute, type RequestContext, type Route } from "../routes/registry.js";
import type { ServerConfig, TokenScope } from "../types.js";
import { openTrialCase } from "./trial-case.js";

export function registerTrialCaseRoutes(options: {
  routes: Route[]; config: ServerConfig; onWorkspacesChanged: () => void;
  jsonResponse: (value: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, limit: number) => Promise<Record<string, unknown>>;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
}) {
  addRoute(options.routes, "POST", "/lexorder/trial-case", "host-token", async ctx => {
    options.requireClientScope(ctx, "owner");
    if (ctx.agentAccess || ctx.actor?.type !== "host") throw new ApiError(403, "lexorder_trial_host", "请从本机桌面的首次上手或帮助打开演练案件。");
    const parsed = z.strictObject({}).safeParse(await options.readJsonBodyLimited(ctx.request, 2048));
    if (!parsed.success) throw new ApiError(400, "lexorder_trial_input", "演练案件使用随包合成材料，请从首次上手或帮助打开。");
    const result = await openTrialCase(options.config);
    options.onWorkspacesChanged();
    const response = options.jsonResponse(result, result.reused ? 200 : 201);
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
}
