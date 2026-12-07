import { announceSyncChange } from "../app-sync-events.js";
import { recordAudit } from "../audit.js";
import { ApiError } from "../errors.js";
import { requireOrgPolicyAllows } from "../org-policy.js";
import { addRoute, type RequestContext, type Route } from "../routes/registry.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../types.js";
import { shortId } from "../utils.js";
import { globalSkillsDir, projectSkillsDir } from "../workspace-files.js";
import { LexorderContentScopeSchema, LexorderSkillInstallSchema } from "./content-catalog-schema.js";
import { installLexorderSkill, listLexorderSkillCatalog } from "./skills-install.js";

type Options = {
  routes: Route[]; config: ServerConfig;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  resolveWorkspace: (config: ServerConfig, id: string) => Promise<WorkspaceInfo>;
};

export function registerLexorderSkillCatalogRoutes(options: Options) {
  const prefix = "/lexorder/workspaces/:id/skill-catalog";
  const reply = (data: unknown) => {
    const response = options.jsonResponse(data);
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
  const scopeFor = (ctx: RequestContext, value: unknown) => {
    const result = LexorderContentScopeSchema.safeParse(value);
    if (!result.success) throw new ApiError(400, "lexorder_skill_scope", "请选择本项目或本机共享库。");
    if (result.data === "global" && ctx.actor?.type !== "host") throw new ApiError(403, "host_required", "请从本机桌面管理共享技能与工作流。");
    return result.data;
  };
  const workspaceFor = async (ctx: RequestContext, scope: TokenScope) => {
    options.requireClientScope(ctx, scope);
    // Like native package imports, selecting instructions is an app action.
    // Do not widen the session-tool allowlist or let a scoped session install them.
    if (ctx.agentAccess) throw new ApiError(403, "wiki_agent_endpoint_denied", "请从工作流或技能库明确选装随包内容。");
    return options.resolveWorkspace(options.config, ctx.params.id);
  };
  addRoute(options.routes, "GET", prefix, "client", async ctx => {
    const workspace = await workspaceFor(ctx, "viewer");
    return reply(await listLexorderSkillCatalog(options.config, workspace, scopeFor(ctx, ctx.url.searchParams.get("scope") ?? "project")));
  });
  addRoute(options.routes, "POST", prefix + "/:name/install", "client", async ctx => {
    const workspace = await workspaceFor(ctx, "collaborator");
    options.ensureWritable(options.config);
    await requireOrgPolicyAllows(options.config, "skills.allowCustom");
    const parsed = LexorderSkillInstallSchema.safeParse(await options.readJsonBodyLimited(ctx.request, 4096));
    if (!parsed.success) throw new ApiError(400, "lexorder_skill_input", "选装请求不完整，请重新打开随包原件后重试。");
    const scope = scopeFor(ctx, parsed.data.scope);
    const name = ctx.params.name ?? "";
    const approval = await ctx.approvals.requestApproval({
      actor: ctx.actor ?? { type: "remote" }, workspaceId: workspace.id,
      action: "skills.install_hub", summary: `选装律迹随包内容 ${name}`,
      paths: [scope === "global" ? globalSkillsDir() : projectSkillsDir(workspace.path)],
    }, ctx.request.signal);
    if (!approval.allowed) throw new ApiError(403, "write_denied", "选装未获允许。", { requestId: approval.id, reason: approval.reason });
    const result = await installLexorderSkill(options.config, workspace, name, parsed.data);
    if (result.changed) {
      await recordAudit(workspace.path, { id: shortId(), workspaceId: workspace.id, actor: ctx.actor ?? { type: "remote" }, action: "skills.install_hub", target: result.item.installedName ?? name, summary: `选装律迹随包内容 ${result.item.title}`, timestamp: Date.now() });
      for (const target of scope === "global" ? options.config.workspaces : [workspace]) ctx.reloadEvents.recordDebounced(target.id, "skills", { type: "skill", name: result.item.installedName ?? name, action: "added" });
      announceSyncChange(options.config, "hub");
    }
    return reply(result);
  });
}
