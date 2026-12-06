import { LegalContextInputSchema, type LegalContext, type LegalContextView } from "@legalwork/types/lexorder-legal-context";
import { MatterFactsPatchSchema } from "@legalwork/types/lexorder-matter";
import { z } from "zod";
import { calendarStore } from "../calendar/store.js";
import { ApiError } from "../errors.js";
import { readLegalContext, writeLegalContext } from "../lexorder/legal-context-store.js";
import { ModelSourceSchema, readModelSource, writeModelSource } from "../lexorder/model-mirrors.js";
import { readMatterFacts, writeMatterFacts } from "../lexorder/matter/store.js";
import {
  lookupStatute, readStatuteSettings, StatuteLookupSchema, StatuteSettingsSchema,
  StatuteVerifySchema, verifyStatuteQuote, writeStatuteSettings,
} from "../lexorder/statute-library.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../types.js";
import { addRoute, type RequestContext, type Route } from "./registry.js";

type RouteOptions = {
  routes: Route[];
  config: ServerConfig;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  resolveWorkspace: (config: ServerConfig, id: string) => Promise<WorkspaceInfo>;
};

async function legalContextView(config: ServerConfig, workspaceId: string, context: LegalContext, includeCalculations: boolean): Promise<LegalContextView> {
  const switchedAt = context.history.at(-1)?.at;
  const calculationsNeedingReview = includeCalculations && switchedAt
    ? (await calendarStore(config)).list(workspaceId)
      .filter(item => item.provenance.kind === "calculated" && item.provenance.calculation.createdAt <= switchedAt)
      .map(({ id, title }) => ({ id, title }))
    : [];
  return { context, calculationsNeedingReview };
}

export function registerLexorderRoutes(options: RouteOptions) {
  const { routes, config, jsonResponse, requireClientScope, resolveWorkspace, ensureWritable } = options;
  const input = async <T extends z.ZodType>(ctx: RequestContext, schema: T): Promise<z.output<T>> => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, 512 * 1024));
    if (!parsed.success) throw new ApiError(400, "lexorder_input", parsed.error.issues[0]?.message ?? "Check the form inputs.", { issues: parsed.error.issues });
    return parsed.data;
  };
  const workspaceRoute = (method: "GET" | "PUT", path: string, action: (ctx: RequestContext, workspace: WorkspaceInfo) => Promise<unknown>) => {
    addRoute(routes, method, "/lexorder/workspaces/:id/" + path, "client", async ctx => {
      requireClientScope(ctx, method === "GET" ? "viewer" : "collaborator");
      if (method === "PUT") ensureWritable(config);
      const workspace = await resolveWorkspace(config, ctx.params.id);
      const response = jsonResponse(await action(ctx, workspace));
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  workspaceRoute("GET", "legal-context", async (ctx, workspace) => legalContextView(
    config, workspace.id, await readLegalContext(workspace.path), ctx.url.searchParams.get("include") === "calculations",
  ));
  workspaceRoute("PUT", "legal-context", async (ctx, workspace) => {
    const { forum } = await input(ctx, LegalContextInputSchema);
    return legalContextView(config, workspace.id, await writeLegalContext(workspace.path, forum), false);
  });
  workspaceRoute("GET", "matter-facts", async (_ctx, workspace) => readMatterFacts(workspace.path));
  workspaceRoute("PUT", "matter-facts", async (ctx, workspace) => writeMatterFacts(workspace.path, await input(ctx, MatterFactsPatchSchema)));
  addRoute(routes, "GET", "/lexorder/model-source", "host", async () => jsonResponse(await readModelSource(config)));
  addRoute(routes, "PUT", "/lexorder/model-source", "host", async ctx => {
    ensureWritable(config);
    return jsonResponse(await writeModelSource(config, await input(ctx, ModelSourceSchema)));
  });
  addRoute(routes, "GET", "/lexorder/statutes/settings", "host", async () => jsonResponse(await readStatuteSettings(config)));
  addRoute(routes, "PUT", "/lexorder/statutes/settings", "host", async ctx => {
    ensureWritable(config);
    return jsonResponse(await writeStatuteSettings(config, await input(ctx, StatuteSettingsSchema)));
  });
  addRoute(routes, "POST", "/lexorder/statutes/get", "client", async ctx =>
    jsonResponse(await lookupStatute(config, await input(ctx, StatuteLookupSchema))));
  addRoute(routes, "POST", "/lexorder/statutes/verify", "client", async ctx =>
    jsonResponse(await verifyStatuteQuote(config, await input(ctx, StatuteVerifySchema))));
}
