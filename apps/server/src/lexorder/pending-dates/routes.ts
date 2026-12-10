import { z } from "zod";
import { ApiError } from "../../errors.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../../types.js";
import { actOnPendingDate, listAllPendingDates, listPendingDates, PendingDateActionSchema } from "./service.js";

export type PendingDateRouteOptions = {
  routes: Route[];
  config: ServerConfig;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  listP6Workspaces: (ctx: RequestContext) => Promise<WorkspaceInfo[]>;
};

const ActionSchema = z.strictObject({
  key: z.string().min(1).max(1000), action: PendingDateActionSchema,
  receivedDate: z.iso.date().optional(), ruleId: z.string().max(150).optional(), amount: z.number().optional(),
});

export function registerPendingDateRoutes(options: PendingDateRouteOptions): void {
  const { config } = options;
  const route = (method: "GET" | "POST", path: string, action: (ctx: RequestContext) => Promise<unknown>) => {
    addRoute(options.routes, method, "/lexorder" + path, "client", async ctx => {
      options.requireClientScope(ctx, method === "GET" ? "viewer" : "collaborator");
      if (method !== "GET") options.ensureWritable(config);
      const response = options.jsonResponse(await action(ctx));
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  // An agent session sees only its own matter, as with the other case tools.
  const matters = async (ctx: RequestContext) => (await options.listP6Workspaces(ctx))
    .filter(workspace => !ctx.agentAccess || ctx.agentAccess.workspace?.id === workspace.id);
  const matter = async (ctx: RequestContext) => {
    const workspace = (await matters(ctx)).find(item => item.id === ctx.params.id);
    if (!workspace) throw new ApiError(404, "lexorder_p6_case", "找不到可访问的案件。");
    return workspace;
  };
  route("GET", "/pending-dates", async ctx => listAllPendingDates(config, await matters(ctx)));
  route("GET", "/workspaces/:id/pending-dates", async ctx => listPendingDates(config, await matter(ctx)));
  route("POST", "/workspaces/:id/pending-dates", async ctx => {
    const workspace = await matter(ctx);
    const parsed = ActionSchema.safeParse(await options.readJsonBodyLimited(ctx.request, 16 * 1024));
    if (!parsed.success) throw new ApiError(400, "lexorder_pending_date_input", "请刷新后重试。", { issues: parsed.error.issues });
    return actOnPendingDate(config, workspace, parsed.data.key, parsed.data.action, parsed.data);
  });
}
