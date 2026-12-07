import { z } from "zod";
import { ApiError } from "../errors.js";
import { addRoute, type RequestContext, type Route } from "../routes/registry.js";
import type { TokenScope } from "../types.js";
import { readRegionalResourceCatalog } from "./resource-catalog.js";

const querySchema = z.strictObject({
  jurisdictions: z.string().max(800).optional(),
  all: z.literal("1").optional(),
});

export function registerLexorderResourceCatalogRoutes(options: {
  routes: Route[];
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  jsonResponse: (data: unknown, status?: number) => Response;
}) {
  addRoute(options.routes, "GET", "/lexorder/resource-catalog", "client", async ctx => {
    options.requireClientScope(ctx, "viewer");
    const query = querySchema.safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!query.success) throw new ApiError(400, "lexorder_resource_scope", "请选择资料地区或查看全部。");
    const jurisdictions = query.data.jurisdictions?.split(",").map(value => value.trim()).filter(Boolean) ?? [];
    if (jurisdictions.length > 20 || jurisdictions.some(value => value.length > 80)) {
      throw new ApiError(400, "lexorder_resource_scope", "资料范围最多选择二十个地区。");
    }
    const response = options.jsonResponse(await readRegionalResourceCatalog({ jurisdictions, all: query.data.all === "1" }));
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
}
