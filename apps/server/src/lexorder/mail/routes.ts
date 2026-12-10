import { z } from "zod";
import { ApiError } from "../../errors.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../../types.js";
import { importMail, reextractMail } from "./import.js";
import { queueAutomaticChronology } from "../chronology/automatic.js";
import { matterTimeZone } from "../matter-time-zone.js";
import { addCorrespondenceEvidence, listMailImports, listWechatImports, readCorrespondenceImport } from "./materials.js";
import { correspondenceRendering, createMailService, mailApiError } from "./service.js";
import { mailMcpAvailability } from "./runtime-config.js";
import { taskOriginalMail } from "./task-original.js";
import { MailAccountInputSchema, MailOperationSchema, type MailOperation } from "./runtime.js";
import {
  CORRESPONDENCE_MAX_REQUEST_BYTES, CorrespondenceEvidenceInputSchema, CorrespondenceImportIdSchema,
  MailImportInputSchema, WechatImportInputSchema, WechatReextractInputSchema,
} from "./schema.js";
import { importWechat, reextractWechat, type WechatImportOptions } from "../wechat/import.js";

type Options = {
  routes: Route[];
  config: ServerConfig;
  jsonResponse: (value: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  ensureWritable: (config: ServerConfig) => void;
  /** Existing visible-workspace resolver; never trust a workspace path from JSON. */
  listWorkspaces: (ctx: RequestContext) => Promise<WorkspaceInfo[]>;
  onMaterialChange: () => void;
  onAccountsChanged?: () => Promise<void>;
  ocr?: WechatImportOptions["ocr"];
  ocrEngineId?: string;
};

export function registerCorrespondenceRoutes(options: Options) {
  const { config, routes } = options;
  const service = createMailService(config, options.onMaterialChange);
  const refreshAccounts = async () => {
    try { await options.onAccountsChanged?.(); return undefined; }
    catch { return "账号变更已保存；邮箱工具刷新未完成，请重新进入案件会话。"; }
  };
  const input = async <T extends z.ZodType>(ctx: RequestContext, schema: T, max = 256 * 1024) => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, max));
    if (!parsed.success) throw new ApiError(400, "lexorder_correspondence_input", "请检查邮箱、文件内容和导入参数。");
    return parsed.data;
  };
  const noStore = async (action: () => Promise<unknown>) => {
    try {
      const response = options.jsonResponse(await action());
      response.headers.set("Cache-Control", "no-store");
      return response;
    } catch (error) { throw mailApiError(error); }
  };
  const host = (ctx: RequestContext) => {
    options.requireClientScope(ctx, "owner");
    if (ctx.agentAccess || ctx.actor?.type !== "host") throw new ApiError(403, "lexorder_mail_host", "请使用本机邮箱设置或该案件的邮箱工具。");
  };
  const hostRoute = (method: "GET" | "POST", path: string, write: boolean, action: (ctx: RequestContext) => Promise<unknown>) => {
    addRoute(routes, method, "/lexorder/mail/" + path, "host-token", async ctx => {
      host(ctx);
      if (write) options.ensureWritable(config);
      return noStore(() => action(ctx));
    });
  };
  const workspace = async (ctx: RequestContext) => {
    if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== ctx.params.id) {
      throw new ApiError(403, "lexorder_correspondence_case", "请在当前案件中导入材料。");
    }
    const selected = (await options.listWorkspaces(ctx)).find(item => item.id === ctx.params.id);
    if (!selected) throw new ApiError(404, "lexorder_correspondence_case", "找不到可访问的案件。");
    return selected;
  };
  hostRoute("GET", "providers", false, async () => service.providers());
  hostRoute("GET", "accounts", false, async () => ({ accounts: await service.accounts.list(), mcp: await mailMcpAvailability() }));
  hostRoute("POST", "accounts", true, async ctx => {
    const account = await service.accounts.save(await input(ctx, MailAccountInputSchema));
    return { account, note: await refreshAccounts() };
  });
  hostRoute("POST", "accounts/:accountId/remove", true, async ctx => {
    const result = await service.accounts.remove(z.uuid().parse(ctx.params.accountId));
    return { ...result, note: await refreshAccounts() };
  });
  hostRoute("POST", "accounts/:accountId/check", false, async ctx => service.check(ctx.params.accountId));

  const remoteOperations: MailOperation[] = ["mailboxes", "search", "read", "import", "draft", "send"];
  for (const operation of remoteOperations) {
    addRoute(routes, "POST", "/lexorder/workspaces/:id/mail/" + operation, "host-token", async ctx => {
      host(ctx);
      if (["import", "draft", "send"].includes(operation)) options.ensureWritable(config);
      return noStore(async () => service.execute(await workspace(ctx), MailOperationSchema.parse(operation),
        await options.readJsonBodyLimited(ctx.request, 36 * 1024 * 1024), ctx.request.signal));
    });
  }
  const caseRoute = (method: "GET" | "POST", suffix: string, action: (ctx: RequestContext, selected: WorkspaceInfo) => Promise<unknown>) => {
    addRoute(routes, method, "/lexorder/workspaces/:id/" + suffix, "client", async ctx => {
      options.requireClientScope(ctx, method === "GET" ? "viewer" : "collaborator");
      if (method !== "GET") options.ensureWritable(config);
      return noStore(async () => action(ctx, await workspace(ctx)));
    });
  };
  caseRoute("POST", "mail/eml", async (ctx, selected) => {
    const result = await importMail(selected, await input(ctx, MailImportInputSchema, CORRESPONDENCE_MAX_REQUEST_BYTES),
      { ...correspondenceRendering(config, ctx.request.signal), timeZone: await matterTimeZone(config, ctx.actor, selected) });
    options.onMaterialChange();
    queueAutomaticChronology(selected, [result.transcriptPath]);
    return result;
  });
  // A mail that reached the firm's intake mailbox: the team platform keeps it on the task it became.
  caseRoute("POST", "mail/task-import", async (ctx, selected) => {
    const { taskId } = await input(ctx, z.strictObject({ taskId: z.string().min(1).max(200) }), 4096);
    const original = await taskOriginalMail(config, taskId);
    if (original.projectId !== selected.id) throw new ApiError(409, "lexorder_task_mail_project", "请先把任务关联到这个项目。");
    const result = await importMail(selected, { rawBase64: Buffer.from(original.bytes).toString("base64"), originalName: "原始邮件.eml" },
      { ...correspondenceRendering(config, ctx.request.signal), timeZone: await matterTimeZone(config, ctx.actor, selected) });
    options.onMaterialChange();
    queueAutomaticChronology(selected, [result.transcriptPath]);
    return result;
  });
  caseRoute("GET", "mail/imports", (ctx, selected) => listMailImports(selected, ctx.url.searchParams.get("cursor")));
  caseRoute("POST", "mail/reextract", async (ctx, selected) => {
    const { importId } = await input(ctx, z.strictObject({ importId: CorrespondenceImportIdSchema }));
    const result = await reextractMail(selected, importId, { ...correspondenceRendering(config, ctx.request.signal), timeZone: await matterTimeZone(config, ctx.actor, selected) });
    options.onMaterialChange();
    // A fresh transcript is read into the timeline like a first import.
    queueAutomaticChronology(selected, [result.transcriptPath]);
    return result;
  });
  caseRoute("POST", "wechat/import", async (ctx, selected) => {
    const result = await importWechat(selected, await input(ctx, WechatImportInputSchema, CORRESPONDENCE_MAX_REQUEST_BYTES), {
      ...correspondenceRendering(config, ctx.request.signal), timeZone: await matterTimeZone(config, ctx.actor, selected), ocr: options.ocr,
      ocrEngineId: options.ocrEngineId, signal: ctx.request.signal,
    });
    options.onMaterialChange();
    queueAutomaticChronology(selected, [result.transcriptPath]);
    return result;
  });
  caseRoute("GET", "wechat/imports", (ctx, selected) => listWechatImports(selected, ctx.url.searchParams.get("cursor")));
  caseRoute("POST", "wechat/reextract", async (ctx, selected) => {
    const result = await reextractWechat(selected, await input(ctx, WechatReextractInputSchema), {
      ...correspondenceRendering(config, ctx.request.signal), timeZone: await matterTimeZone(config, ctx.actor, selected), ocr: options.ocr,
      ocrEngineId: options.ocrEngineId, signal: ctx.request.signal,
    });
    options.onMaterialChange();
    // A fresh transcript is read into the timeline like a first import.
    queueAutomaticChronology(selected, [result.transcriptPath]);
    return result;
  });
  caseRoute("GET", "correspondence/:importId", async (ctx, selected) =>
    readCorrespondenceImport(selected, CorrespondenceImportIdSchema.parse(ctx.params.importId)));
  caseRoute("POST", "correspondence/evidence", async (ctx, selected) => {
    const result = await addCorrespondenceEvidence(selected, await input(ctx, CorrespondenceEvidenceInputSchema));
    options.onMaterialChange();
    return result;
  });
}
