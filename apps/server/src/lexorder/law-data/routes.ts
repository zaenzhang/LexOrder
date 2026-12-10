import { LawDataSettingsSchema } from "../schema.js";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { addRoute, type Route } from "../../routes/registry.js";
import type { ServerConfig } from "../../types.js";
import {
  applyPracticeData, cancelLawDataPack, deleteLawDataPack, installedLawData, installLawDataPack, readLawData, readLawDataStatus, refreshLawDataCatalog,
  writeLawDataSettings,
} from "./packs.js";
import { listStatuteRegions, listStatutes, readStatute, searchBundledStatuteText, StatuteListSchema, StatuteReadSchema } from "../statute-library.js";
import { searchPackStatuteText } from "./statutes.js";

const SearchSchema = z.object({
  q: z.string().trim().min(1, "请输入关键词。").max(200, "关键词最多 200 个字。"),
  limit: z.coerce.number({ error: "条数须为数字。" }).int("条数须为整数。").min(1, "条数无效。").max(100, "最多显示 100 条。").default(20),
  region: z.string().trim().max(50, "地区最多 50 个字。").default(""),
});

function queryInput<T extends z.ZodType>(schema: T, url: URL, code: string): z.infer<T> {
  const parsed = schema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) throw new ApiError(400, code, parsed.error.issues[0]?.message ?? "查询条件无效。", { issues: parsed.error.issues });
  return parsed.data;
}

/** Release packs of lexorder-law-data: catalog, per-pack install and full-text statute search. */
export function registerLawDataRoutes(routes: Route[], config: ServerConfig): void {
  const response = (value: unknown) => Response.json(value, { headers: { "Cache-Control": "no-store" } });
  applyPracticeData(config);
  addRoute(routes, "GET", "/lexorder/law-data", "host", async () => {
    const view = await readLawData(config);
    // The first visit fetches the catalog; a failure is reported in the view instead.
    if (view.catalog || view.catalogError) return response(view);
    return response(await refreshLawDataCatalog(config).then(() => readLawData(config), () => readLawData(config)));
  });
  // The sidebar's new-version notice: never fetches in the request, never reports a failed background check.
  addRoute(routes, "GET", "/lexorder/law-data/status", "host", async () => response(await readLawDataStatus(config)));
  addRoute(routes, "POST", "/lexorder/law-data/catalog", "host", async () => {
    await refreshLawDataCatalog(config);
    return response(await readLawData(config));
  });
  addRoute(routes, "PUT", "/lexorder/law-data/settings", "host", async ctx => {
    const parsed = LawDataSettingsSchema.safeParse(await ctx.request.json());
    if (!parsed.success) throw new ApiError(400, "lexorder_law_data_settings", "Invalid law data settings", { issues: parsed.error.issues });
    return response(await writeLawDataSettings(config, parsed.data));
  });
  addRoute(routes, "POST", "/lexorder/law-data/packs/:id/install", "host", async ctx => response(await installLawDataPack(config, ctx.params.id ?? "")));
  addRoute(routes, "POST", "/lexorder/law-data/packs/:id/cancel", "host", async ctx => response(await cancelLawDataPack(config, ctx.params.id ?? "")));
  addRoute(routes, "DELETE", "/lexorder/law-data/packs/:id", "host", async ctx => response(await deleteLawDataPack(config, ctx.params.id ?? "")));
  addRoute(routes, "GET", "/lexorder/statutes/search", "client", async ctx => {
    const { q, limit, region } = queryInput(SearchSchema, ctx.url, "lexorder_statute_search");
    const terms = q.split(/\s+/u).filter(Boolean);
    const hits = [];
    const packs = await installedLawData(config, "statutes");
    for (const pack of packs) {
      if (hits.length >= limit) break;
      hits.push(...await searchPackStatuteText(pack.path, terms, limit - hits.length, region));
    }
    // Without a downloaded pack the statutes shipped with the app are still searchable.
    if (!packs.length) hits.push(...await searchBundledStatuteText(terms, limit, region));
    return response({ items: hits });
  });
  addRoute(routes, "GET", "/lexorder/statutes/list", "client", async ctx =>
    response(await listStatutes(config, queryInput(StatuteListSchema, ctx.url, "lexorder_statute_list"))));
  addRoute(routes, "GET", "/lexorder/statutes/regions", "client", async () => response(await listStatuteRegions(config)));
  addRoute(routes, "GET", "/lexorder/statutes/read", "client", async ctx =>
    response(await readStatute(config, queryInput(StatuteReadSchema, ctx.url, "lexorder_statute_read"))));
}
