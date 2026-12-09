import { LawDataSettingsSchema } from "@legalwork/types/lexorder-law-data";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { addRoute, type Route } from "../../routes/registry.js";
import type { ServerConfig } from "../../types.js";
import {
  cancelLawDataPack, deleteLawDataPack, installedLawData, installLawDataPack, readLawData, refreshLawDataCatalog, writeLawDataSettings,
} from "./packs.js";
import { searchBundledStatuteText } from "../statute-library.js";
import { searchPackStatuteText } from "./statutes.js";

const SearchSchema = z.object({ q: z.string().trim().min(1).max(200), limit: z.coerce.number().int().min(1).max(100).default(20) });

/** Release packs of lexorder-law-data: catalog, per-pack install and full-text statute search. */
export function registerLawDataRoutes(routes: Route[], config: ServerConfig): void {
  const response = (value: unknown) => Response.json(value, { headers: { "Cache-Control": "no-store" } });
  addRoute(routes, "GET", "/lexorder/law-data", "host", async () => {
    const view = await readLawData(config);
    // The first visit fetches the catalog; a failure is reported in the view instead.
    if (view.catalog || view.catalogError) return response(view);
    return response(await refreshLawDataCatalog(config).then(() => readLawData(config), () => readLawData(config)));
  });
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
    const parsed = SearchSchema.safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!parsed.success) throw new ApiError(400, "lexorder_statute_search", "Invalid statute search", { issues: parsed.error.issues });
    const terms = parsed.data.q.split(/\s+/u).filter(Boolean);
    const hits = [];
    const packs = await installedLawData(config, "statutes");
    for (const pack of packs) {
      if (hits.length >= parsed.data.limit) break;
      hits.push(...await searchPackStatuteText(pack.path, terms, parsed.data.limit - hits.length));
    }
    // Without a downloaded pack the statutes shipped with the app are still searchable.
    if (!packs.length) hits.push(...await searchBundledStatuteText(terms, parsed.data.limit));
    return response({ items: hits });
  });
}
