import { ApiError } from "../errors.js";
import { addRoute, type RequestContext, type Route } from "../routes/registry.js";
import type { ServerConfig, TokenScope } from "../types.js";
import type { LexorderOrgDefaultsView } from "./org-defaults-schema.js";
import { PersonalLegalPreferenceUpdateSchema, type PersonalLegalPreferenceView } from "./personal-preferences-schema.js";
import { isLocalPreferenceOwner, readPersonalLegalPreference, writePersonalLegalPreference } from "./personal-preferences.js";

type PreferenceRouteOptions = {
  routes: Route[];
  config: ServerConfig;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  readOrganizationDefaults: () => Promise<LexorderOrgDefaultsView>;
  /** Runs after the desktop owner's region is saved; it reports its own failures. */
  onOwnerPreferenceSaved?: () => Promise<void>;
};

export function registerPersonalLegalPreferenceRoutes(options: PreferenceRouteOptions): void {
  for (const method of ["GET", "PUT"]) {
    addRoute(options.routes, method, "/lexorder/personal-preferences", "client", async ctx => {
      options.requireClientScope(ctx, "viewer");
      if (ctx.agentAccess) throw new ApiError(403, "lexorder_personal_preferences_agent", "助手使用本案资料，不能读取或更改个人常用办案地区。");
      const organization = (await options.readOrganizationDefaults()).context;
      let preference: PersonalLegalPreferenceView;
      if (method === "GET") preference = await readPersonalLegalPreference(options.config, ctx.actor, organization);
      else {
        const parsed = PersonalLegalPreferenceUpdateSchema.safeParse(await options.readJsonBodyLimited(ctx.request, 4096));
        if (!parsed.success) throw new ApiError(400, "lexorder_personal_preferences_input", "常用办案地区格式不正确，请刷新后重试。");
        preference = await writePersonalLegalPreference(options.config, ctx.actor, parsed.data, organization);
        if (isLocalPreferenceOwner(ctx.actor)) await options.onOwnerPreferenceSaved?.();
      }
      const response = options.jsonResponse(preference);
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  }
}
