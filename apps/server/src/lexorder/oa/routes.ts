import { z } from "zod";
import { ApiError } from "../../errors.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, TokenScope } from "../../types.js";
import type { OaAdapter } from "./adapter.js";
import { OaBindInputSchema, OaPushInputSchema, OaResolveInputSchema, OaSettingsInputSchema } from "./schema.js";

type Options = {
  routes: Route[]; config: ServerConfig; adapter: OaAdapter;
  jsonResponse: (value: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  ensureWritable: (config: ServerConfig) => void;
};

/** Use the existing owner/host settings boundary; credentials are never assistant tools. */
export function registerLexorderOaRoutes(options: Options) {
  const input = async <T extends z.ZodType>(ctx: RequestContext, schema: T): Promise<z.output<T>> => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, 32 * 1024));
    if (!parsed.success) throw new ApiError(400, "lexorder_oa_input", "OA 请求格式不正确，请核对设置或刷新后重试。");
    return parsed.data;
  };
  const register = (method: "GET" | "PUT" | "POST", path: string, action: (ctx: RequestContext) => Promise<unknown>) => {
    addRoute(options.routes, method, "/lexorder/oa/" + path, "host-token", async ctx => {
      options.requireClientScope(ctx, "owner");
      if (ctx.agentAccess || ctx.actor?.type !== "host") {
        throw new ApiError(403, "lexorder_oa_host", "请在律迹的律所 OA 设置中进行此操作。");
      }
      if (method !== "GET") options.ensureWritable(options.config);
      const response = options.jsonResponse(await action(ctx));
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  const { adapter } = options;
  register("GET", "settings", () => adapter.getSettings());
  register("PUT", "settings", async ctx => adapter.saveSettings(await input(ctx, OaSettingsInputSchema)));
  register("GET", "mappings", () => adapter.mappings());
  register("GET", "history", () => adapter.history());
  register("GET", "conflicts", () => adapter.conflicts());
  register("GET", "unmatched", () => adapter.unmatched());
  register("POST", "push", async ctx => adapter.push((await input(ctx, OaPushInputSchema)).workspaceId, ctx.request.signal));
  register("POST", "pull", async ctx => {
    await input(ctx, z.strictObject({}));
    return adapter.pull(ctx.request.signal);
  });
  register("POST", "bind", async ctx => adapter.bind(await input(ctx, OaBindInputSchema), ctx.request.signal));
  register("POST", "conflicts/:id/resolve", async ctx => {
    const id = z.uuid().safeParse(ctx.params.id);
    if (!id.success) throw new ApiError(400, "lexorder_oa_conflict", "冲突记录编号不正确，请刷新后重试。");
    return adapter.resolve(id.data, await input(ctx, OaResolveInputSchema), ctx.request.signal);
  });
}
