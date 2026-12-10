import { z } from "zod";
import { ApiError } from "../../errors.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import { refreshWatchTimeZone } from "../watch/feed.js";
import type { ServerConfig, TokenScope } from "../../types.js";
import { getNotifySettings, patchNotifySettings, sendNotifyTest } from "./index.js";
import { NotifySettingsPatchSchema, NotifyTestInputSchema } from "./store.js";

type NotifyRouteOptions = {
  routes: Route[];
  config: ServerConfig;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
};

/** Same host/owner boundary as P6 credentials; these routes are not assistant tools. */
export function registerLexorderNotifyRoutes(options: NotifyRouteOptions) {
  const body = async <T extends z.ZodType>(ctx: RequestContext, schema: T): Promise<z.output<T>> => {
    const result = schema.safeParse(await options.readJsonBodyLimited(ctx.request, 16 * 1024));
    if (!result.success) throw new ApiError(400, "lexorder_notify_input", "群机器人设置格式不正确，请核对后重试。");
    return result.data;
  };
  const register = (method: "GET" | "PUT" | "POST", path: string, action: (ctx: RequestContext) => Promise<unknown>) => {
    addRoute(options.routes, method, "/lexorder/notify/" + path, "host-token", async ctx => {
      options.requireClientScope(ctx, "owner");
      if (ctx.agentAccess || ctx.actor?.type !== "host") {
        throw new ApiError(403, "lexorder_host_settings", "请在本机设置中管理群机器人。");
      }
      if (method !== "GET") options.ensureWritable(options.config);
      const response = options.jsonResponse(await action(ctx));
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  register("GET", "settings", async () => { await refreshWatchTimeZone(options.config); return getNotifySettings(options.config); });
  register("PUT", "settings", async ctx => patchNotifySettings(options.config, await body(ctx, NotifySettingsPatchSchema)));
  register("POST", "test", async ctx => {
    const { platform, expectedRevision } = await body(ctx, NotifyTestInputSchema);
    return sendNotifyTest(options.config, platform, expectedRevision, ctx.request.signal);
  });
}
