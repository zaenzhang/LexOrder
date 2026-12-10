import { z } from "zod";
import { announceSyncChange } from "../../app-sync-events.js";
import type { DocumentPreparation } from "../../document-preparation/service.js";
import { ApiError } from "../../errors.js";
import { scheduleProjectSync } from "../../project-sync.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../../types.js";
import { enableAutomaticChronology } from "./automatic.js";
import { exportChronologyWord } from "./export.js";
import { verifyChronologyExport } from "./export-history.js";
import { createChronologyEvent, structureChronology, readChronologyMaterial } from "./workbench.js";
import { adoptClearChronologyEvents, extractChronology, readChronology, reviewChronologyEvent } from "./store.js";
import { ChronologyCreateInputSchema, ChronologyStructureInputSchema, ChronologyExportInputSchema, ChronologyExtractInputSchema, ChronologyReviewInputSchema, type ChronologyHistory } from "./schema.js";
import { ChronologyManagerEventsInputSchema, ChronologyManagerTopicPutSchema, ChronologyManagerTopicDeleteSchema, ChronologyManagerScopeSchema, ChronologyManagerAckSchema, ChronologyManagerRegisterMaterialsSchema } from "./manager-schema.js";
import { readChronologyManager, chronologyManagerEvents, putChronologyTopic, deleteChronologyTopic, scopeChronologyMaterials, acknowledgeChronologyReview, registerChronologyMaterials } from "./manager.js";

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
  enableAutomaticChronology(options.preparation);
  const actor = (ctx: RequestContext): ChronologyHistory["actor"] => ({ kind: ctx.agentAccess ? "agent" : "client", role: ctx.actor?.scope ?? "local", sessionId: ctx.agentAccess?.originSessionId ?? null });
  const input = async <T extends z.ZodType>(ctx: RequestContext, schema: T): Promise<z.output<T>> => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, 512 * 1024));
    if (!parsed.success) throw new ApiError(400, "lexorder_chronology_input", parsed.error.issues[0]?.message ?? "请检查输入。", { issues: parsed.error.issues });
    return parsed.data;
  };
  const route = (method: "GET" | "POST" | "PUT", suffix: string,
    action: (ctx: RequestContext, workspace: WorkspaceInfo) => Promise<unknown>, readOnly = false) => {
    addRoute(options.routes, method, "/lexorder/workspaces/:id/chronology" + suffix, "client", async ctx => {
      const writing = method !== "GET" && !readOnly;
      options.requireClientScope(ctx, writing ? "collaborator" : "viewer");
      if (writing) options.ensureWritable(options.config);
      if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== ctx.params.id) {
        throw new ApiError(403, "lexorder_chronology_scope", "请在当前案件会话中操作大事记。");
      }
      const workspace = await options.resolveWorkspace(options.config, ctx.params.id);
      const result = await action(ctx, workspace);
      if (writing) {
        announceSyncChange(options.config, "projects");
        scheduleProjectSync(options.config, 500);
      }
      const response = options.jsonResponse(result);
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  route("GET", "", (_ctx, workspace) => readChronology(workspace));
  route("GET", "/manager", (ctx, workspace) => readChronologyManager(workspace, workspace.id, ctx.request.signal));
  route("POST", "/manager/events", async (ctx, workspace) => chronologyManagerEvents(workspace, await input(ctx, ChronologyManagerEventsInputSchema)), true);
  route("PUT", "/manager/topics/:viewId", async (ctx, workspace) => putChronologyTopic(workspace, workspace.id, ctx.params.viewId, await input(ctx, ChronologyManagerTopicPutSchema), actor(ctx)));
  route("POST", "/manager/topics/:viewId/delete", async (ctx, workspace) => deleteChronologyTopic(workspace, workspace.id, ctx.params.viewId, await input(ctx, ChronologyManagerTopicDeleteSchema), actor(ctx)));
  route("POST", "/manager/material-scope", async (ctx, workspace) => scopeChronologyMaterials(workspace, workspace.id, await input(ctx, ChronologyManagerScopeSchema), actor(ctx)));
  route("POST", "/manager/materials", async (ctx, workspace) => registerChronologyMaterials(workspace, workspace.id, await input(ctx, ChronologyManagerRegisterMaterialsSchema), actor(ctx), ctx.request.signal));
  route("POST", "/manager/ack", async (ctx, workspace) => acknowledgeChronologyReview(workspace, workspace.id, await input(ctx, ChronologyManagerAckSchema), actor(ctx)));
  route("GET", "/exports/:exportId", (ctx, workspace) => verifyChronologyExport(workspace, ctx.params.exportId));
  route("POST", "/extract", async (ctx, workspace) => extractChronology(
    workspace, await input(ctx, ChronologyExtractInputSchema), options.preparation, ctx.request.signal, actor(ctx),
  ));
  route("PUT", "/events/:eventId", async (ctx, workspace) => reviewChronologyEvent(
    workspace, ctx.params.eventId, await input(ctx, ChronologyReviewInputSchema), actor(ctx),
  ));
  route("POST", "/events/adopt-clear", async (ctx, workspace) => adoptClearChronologyEvents(
    workspace, (await input(ctx, z.strictObject({ revision: z.int().nonnegative() }))).revision, actor(ctx),
  ));
  route("POST", "/events", async (ctx, workspace) => createChronologyEvent(workspace, await input(ctx, ChronologyCreateInputSchema), options.preparation, ctx.request.signal, actor(ctx)));
  route("POST", "/material", async (ctx, workspace) => readChronologyMaterial(workspace, (await input(ctx, z.strictObject({ path: z.string().min(1) }))).path, options.preparation, ctx.request.signal));
  route("POST", "/structure", async (ctx, workspace) => structureChronology(workspace, await input(ctx, ChronologyStructureInputSchema), actor(ctx)));
  route("POST", "/export", async (ctx, workspace) => exportChronologyWord(workspace, await input(ctx, ChronologyExportInputSchema)));
}
