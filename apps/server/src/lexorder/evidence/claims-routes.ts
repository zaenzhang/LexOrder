import { announceSyncChange } from "../../app-sync-events.js";
import { ApiError } from "../../errors.js";
import { scheduleProjectSync } from "../../project-sync.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../../types.js";
import { CLAIM_EVIDENCE_MAX_REQUEST_BYTES, ClaimEvidenceWriteSchema } from "./claims-schema.js";
import { readClaimEvidence, writeClaimEvidence } from "./claims.js";

type ClaimEvidenceRouteOptions = {
  routes: Route[];
  config: ServerConfig;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  resolveWorkspace: (config: ServerConfig, id: string) => Promise<WorkspaceInfo>;
};

/** Register alongside the existing Lexorder routes; reuse their identity and write checks. */
export function registerClaimEvidenceRoutes(options: ClaimEvidenceRouteOptions): void {
  const path = "/lexorder/workspaces/:id/claim-evidence";
  const workspace = async (ctx: RequestContext, write: boolean) => {
    options.requireClientScope(ctx, write ? "collaborator" : "viewer");
    if (write) options.ensureWritable(options.config);
    if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== ctx.params.id) {
      throw new ApiError(403, "lexorder_claim_evidence_session", "请在当前案件会话中读取或保存主张与证据。");
    }
    return options.resolveWorkspace(options.config, ctx.params.id);
  };
  const respond = (value: unknown) => {
    const response = options.jsonResponse(value);
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
  addRoute(options.routes, "GET", path, "client", async ctx => respond(await readClaimEvidence(await workspace(ctx, false))));
  addRoute(options.routes, "PUT", path, "client", async ctx => {
    const target = await workspace(ctx, true);
    const parsed = ClaimEvidenceWriteSchema.safeParse(await options.readJsonBodyLimited(ctx.request, CLAIM_EVIDENCE_MAX_REQUEST_BYTES));
    if (!parsed.success) throw new ApiError(400, "lexorder_claim_evidence_input", parsed.error.issues[0]?.message ?? "请核对主张与证据表。", { issues: parsed.error.issues });
    const result = await writeClaimEvidence(target, parsed.data);
    announceSyncChange(options.config, "projects");
    scheduleProjectSync(options.config, 500);
    return respond(result);
  });
}
