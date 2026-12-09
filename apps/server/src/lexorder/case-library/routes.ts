import { CaseSearchQuerySchema } from "@legalwork/types/lexorder-case-library";
import { ApiError } from "../../errors.js";
import { addRoute, type Route } from "../../routes/registry.js";
import type { ServerConfig } from "../../types.js";
import { lawDataSource } from "../statute-sources/registry.js";
import { getStatuteSourceStatus } from "../statute-sources/service.js";
import { readCase, searchCases } from "./service.js";
import { installedLawData } from "../law-data/packs.js";

/** Read-only case library APIs. Download and import live under /lexorder/cases/sources/:id. */
export function registerCaseLibraryRoutes(routes: Route[], config: ServerConfig): void {
  const response = (value: unknown) => Response.json(value, { headers: { "Cache-Control": "no-store" } });
  addRoute(routes, "GET", "/lexorder/cases/status", "client", async () => {
    const [pack] = await installedLawData(config, "cases");
    if (pack) return response({ hasLibrary: true, count: Number(pack.counts.cases) || 0, version: pack.version, importedAt: pack.installedAt });
    const status = await getStatuteSourceStatus(config, lawDataSource, "cases");
    return response({ hasLibrary: status.hasLibrary, count: status.importedCases, version: status.version, importedAt: status.importedAt });
  });
  addRoute(routes, "GET", "/lexorder/cases/search", "client", async ctx => {
    const parsed = CaseSearchQuerySchema.safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!parsed.success) throw new ApiError(400, "lexorder_case_query", "Invalid case search", { issues: parsed.error.issues });
    return response(await searchCases(config, parsed.data));
  });
  addRoute(routes, "GET", "/lexorder/cases/items/:id", "client", async ctx => response(await readCase(config, ctx.params.id)));
}
