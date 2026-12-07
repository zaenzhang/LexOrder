import { z } from "zod";
import { ApiError } from "../../../errors.js";
import { addRoute, type RequestContext, type Route } from "../../../routes/registry.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../../../types.js";
import { createAppConnector } from "./index.js";
import { cacheAppMessages, importAppMessages } from "./materials.js";
import {
  appMessagesImportSchema, appMessagesReadSchema, appOperationSchema,
  appSettingsPatchSchema, appSyncResolutionSchema, appItemSyncSchema,
} from "./schema.js";
import { getAppSettings, patchAppSettings, requireAppChannel } from "./store.js";
import { resolveAppSync, syncAppMatter, syncAppItem, previewAppMatterSync } from "./sync.js";
import { AppApiError } from "./transport.js";

type AppRouteOptions = {
  routes: Route[]; config: ServerConfig;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  listP6Workspaces: (ctx: RequestContext) => Promise<WorkspaceInfo[]>;
};

/** Reuses the existing host-owner credential boundary; no agent tool or new approval flow. */
export function registerLexorderImAppRoutes(options: AppRouteOptions) {
  const body = async <T extends z.ZodType>(ctx: RequestContext, schema: T): Promise<z.output<T>> => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, 32 * 1024));
    if (!parsed.success) throw new ApiError(400, "lexorder_im_input", "请求格式不正确，请核对平台编号、时间范围及同步选项。");
    return parsed.data;
  };
  const workspace = async (ctx: RequestContext): Promise<WorkspaceInfo> => {
    const found = (await options.listP6Workspaces(ctx)).find(value => value.id === ctx.params.id);
    if (!found) throw new ApiError(404, "lexorder_im_workspace", "找不到可访问的案件。");
    return found;
  };
  const register = (method: "GET" | "PUT" | "POST", suffix: string, write: boolean, action: (ctx: RequestContext) => Promise<unknown>) => {
    addRoute(options.routes, method, "/lexorder" + suffix, "host-token", async ctx => {
      options.requireClientScope(ctx, "owner");
      if (ctx.agentAccess || ctx.actor?.type !== "host") throw new ApiError(403, "lexorder_host_settings", "请使用桌面主机连接操作自建应用。");
      if (write) options.ensureWritable(options.config);
      try {
        const response = options.jsonResponse(await action(ctx));
        response.headers.set("Cache-Control", "no-store");
        return response;
      } catch (error) {
        if (error instanceof ApiError) throw error;
        if (error instanceof AppApiError) throw new ApiError(error.code === "configuration" ? 400 : 502,
          "lexorder_im_" + error.code, error.message, { uncertain: error.uncertain });
        // Do not leak OAuth paths, request URLs, token-bearing causes, or provider response bodies.
        throw new ApiError(503, "lexorder_im_operation", "自建应用操作未完成，请检查连接和已保存记录后重试。");
      }
    });
  };
  register("GET", "/notify/apps/settings", false, () => getAppSettings(options.config));
  register("PUT", "/notify/apps/settings", true, async ctx => patchAppSettings(options.config, await body(ctx, appSettingsPatchSchema)));
  register("POST", "/notify/apps/test", false, async ctx => {
    const input = await body(ctx, appOperationSchema);
    const { credentials } = await requireAppChannel(options.config, input.platform, input.expectedRevision);
    return createAppConnector(credentials).testConnection(ctx.request.signal);
  });
  const prefix = "/workspaces/:id/notify/apps/";
  register("POST", prefix + "preview", false, async ctx => previewAppMatterSync(options.config,
    await workspace(ctx), await body(ctx, appOperationSchema)));
  register("POST", prefix + "sync-item", true, async ctx => syncAppItem(options.config,
    await workspace(ctx), await body(ctx, appItemSyncSchema), ctx.request.signal));
  register("POST", prefix + "sync", true, async ctx => syncAppMatter(options.config,
    await workspace(ctx), await body(ctx, appOperationSchema), ctx.request.signal));
  register("POST", prefix + "resolve", true, async ctx => resolveAppSync(options.config,
    await workspace(ctx), await body(ctx, appSyncResolutionSchema)));
  register("POST", prefix + "messages/preview", false, async ctx => {
    const current = await workspace(ctx), input = await body(ctx, appMessagesReadSchema);
    const { credentials } = await requireAppChannel(options.config, input.platform, input.expectedRevision);
    const result = await createAppConnector(credentials).readGroupMessages(input, ctx.request.signal);
    return cacheAppMessages(options.config, current, input, result);
  });
  register("POST", prefix + "messages/import", true, async ctx => {
    const current = await workspace(ctx), input = await body(ctx, appMessagesImportSchema);
    await requireAppChannel(options.config, input.platform, input.expectedRevision);
    return importAppMessages(options.config, current, input);
  });
}
