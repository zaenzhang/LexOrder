import { z } from "zod";
import { announceSyncChange } from "../../app-sync-events.js";
import type { DocumentPreparation } from "../../document-preparation/service.js";
import { ApiError } from "../../errors.js";
import { scheduleProjectSync } from "../../project-sync.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../../types.js";
import { exportChronologyWord } from "./export.js";
import { verifyChronologyExport } from "./export-history.js";
import { extractChronology, readChronology, reviewChronologyEvent } from "./store.js";
import { ChronologyExportInputSchema, ChronologyExtractInputSchema, ChronologyReviewInputSchema } from "./schema.js";

export type ChronologyRouteOptions = {
  routes: Route[];
  config: ServerConfig;
  preparation: DocumentPreparation;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  resolveWorkspace: (config: ServerConfig, id: string) => Promise<WorkspaceInfo>;
};

export function registerChronologyRoutes(options: ChronologyRouteOptions): void {
  const input = async <T extends z.ZodType>(ctx: RequestContext, schema: T): Promise<z.output<T>> => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, 512 * 1024));
    if (!parsed.success) throw new ApiError(400, "lexorder_chronology_input", parsed.error.issues[0]?.message ?? "请检查输入。", { issues: parsed.error.issues });
    return parsed.data;
  };
  const route = (method: "GET" | "POST" | "PUT", suffix: string,
    action: (ctx: RequestContext, workspace: WorkspaceInfo) => Promise<unknown>) => {
    addRoute(options.routes, method, "/lexorder/workspaces/:id/chronology" + suffix, "client", async ctx => {
      options.requireClientScope(ctx, method === "GET" ? "viewer" : "collaborator");
      if (method !== "GET") options.ensureWritable(options.config);
      if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== ctx.params.id) {
        throw new ApiError(403, "lexorder_chronology_scope", "请在当前案件会话中操作大事记。");
      }
      const workspace = await options.resolveWorkspace(options.config, ctx.params.id);
      const result = await action(ctx, workspace);
      if (method !== "GET") {
        announceSyncChange(options.config, "projects");
        scheduleProjectSync(options.config, 500);
      }
      const response = options.jsonResponse(result);
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  route("GET", "", (_ctx, workspace) => readChronology(workspace));
  route("GET", "/exports/:exportId", (ctx, workspace) => verifyChronologyExport(workspace, ctx.params.exportId));
  route("POST", "/extract", async (ctx, workspace) => extractChronology(
    workspace, await input(ctx, ChronologyExtractInputSchema), options.preparation, ctx.request.signal,
  ));
  route("PUT", "/events/:eventId", async (ctx, workspace) => reviewChronologyEvent(
    workspace, ctx.params.eventId, await input(ctx, ChronologyReviewInputSchema),
  ));
  route("POST", "/export", async (ctx, workspace) => exportChronologyWord(workspace, await input(ctx, ChronologyExportInputSchema)));
}
