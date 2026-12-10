import { CitationDocumentSessionInputSchema, createCitationDocumentSession } from "../lexorder/cite-check/document-session.js";
import { registerCaseLibraryRoutes } from "../lexorder/case-library/routes.js";
import { registerLawDataRoutes } from "../lexorder/law-data/routes.js";
import { registerTeamPlatformRoutes } from "../lexorder/team-platform.js";
import { registerLexorderEngineRoutes } from "../lexorder/engine/routes.js";
import { registerLexorderResourceCatalogRoutes } from "../lexorder/resource-catalog-routes.js";
import { jurisdictionProvider } from "../lexorder/jurisdiction-provider.js";
import { readRegionalResourceCatalog } from "../lexorder/resource-catalog.js";
import { JurisdictionPurposeSchema } from "../lexorder/resource-catalog-schema.js";
import { registerLexorderSkillCatalogRoutes } from "../lexorder/skill-catalog-routes.js";
import { registerWatchAuthorizationRoutes } from "../lexorder/watch/authorization-routes.js";
import { registerTrialCaseRoutes } from "../lexorder/trial-case-routes.js";
import { registerTrialPracticeRoutes } from "../lexorder/trial-practice-routes.js";
import { WatchCredentialsPatchSchema, readP6Settings, p6ExpressOptions, patchWatchCredentials } from "../lexorder/watch/settings.js";
export { readP6Settings, p6ExpressOptions } from "../lexorder/watch/settings.js";
import { registerPersonalLegalPreferenceRoutes } from "../lexorder/personal-preferences-routes.js";
import { readLexorderOrgDefaults, initializeMatterLegalContext } from "../lexorder/org-defaults.js";
import { effectiveJurisdiction, effectiveJurisdictionProfile, jurisdictionProfileView } from "../lexorder/effective-jurisdiction.js";
import { researchNotesSeed } from "../lexorder/research-notes.js";
import {
  alignJurisdictionActivation, readJurisdictionActivation, recordReviewPackImport, setJurisdictionActivation,
} from "../lexorder/jurisdiction-activation.js";
import { JurisdictionActivationToggleSchema } from "@legalwork/types/lexorder-jurisdiction-profile";
import { NewMatterLegalContextInitializationSchema } from "../lexorder/org-defaults-schema.js";
import { readCaseCard } from "../lexorder/matter/case-card.js";
import { registerLexorderImAppRoutes } from "../lexorder/notify/apps/routes.js";
import { registerLexorderNotifyRoutes } from "../lexorder/notify/routes.js";
import { registerCorrespondenceRoutes } from "../lexorder/mail/routes.js";
import type { WechatImportOptions } from "../lexorder/wechat/import.js";
import { writeLegalworkRuntimeConfigFile } from "../legalwork-runtime-config.js";
import { registerP8BillingRoutes } from "../lexorder/billing/routes.js";
import type { DocumentPreparation } from "../document-preparation/service.js";
import { downloadEvidenceCatalog } from "../lexorder/evidence/catalog-download.js";
import { registerClaimEvidenceRoutes } from "../lexorder/evidence/claims-routes.js";
import { registerChronologyRoutes } from "../lexorder/chronology/routes.js";
import { registerFileSourceRoutes } from "../lexorder/file-source-routes.js";
import type { OcrManager } from "../ocr/manager.js";
import { OcrError } from "../ocr/types.js";
import { createRedactionNameModelCatalog } from "../lexorder/redaction/name-model.js";
import {
  applyRedaction, previewRedaction, readRedactionOptions, restoreRedaction,
  type RedactionDependencies,
} from "../lexorder/redaction/service.js";
import {
  REDACTION_MAX_REQUEST_BYTES, RedactionApplyRequestSchema,
  RedactionPreviewRequestSchema, RedactionRestoreRequestSchema,
} from "../lexorder/redaction/schema.js";
import type { DestinationsView } from "@legalwork/types/lexorder-destinations";
import type { DestinationContext } from "../lexorder/destinations.js";
import { RescheduleDateCandidateInputSchema, LexorderReviewPackImportSchema, CITE_CHECK_MAX_REQUEST_BYTES, CiteCheckInputSchema, CiteCheckMarkInputSchema, ExpressTrackingInputSchema, ServiceRecordInputSchema, ServiceRecordPatchSchema, EvidenceListWriteSchema, MatterFactsPatchSchema, type LegalContext, type LegalContextView } from "../lexorder/schema.js";
import { announceSyncChange } from "../app-sync-events.js";
import { calendarVisible } from "../calendar/service.js";
import { calculateCourtFee, CourtFeeInputSchema } from "../lexorder/calc/court-fee.js";
import { calculateLateInterest, LateInterestInputSchema } from "../lexorder/calc/late-interest.js";
import {
  createDateCandidate, deleteDateCandidate, listCaseDates, registerDateCandidate, rescheduleDateCandidate, recalculateDateCandidate,
} from "../lexorder/deadlines/candidates.js";
import {
  CnDeadlineRequestSchema, listCnDeadlineRules,
} from "../lexorder/deadlines/service.js";
import { calculateMatterCnDeadline, listMatterDeadlineRules } from "../lexorder/deadlines/matter-service.js";
import { scheduleProjectSync } from "../project-sync.js";

import {
  documentDraftSchema, documentRestyleSchema, generateDocumentDraft,
  listDocumentTemplates, readDraftingLookups, restyleDocument,
} from "../lexorder/drafting/service.js";
import { generateMarkdownDraft, markdownDraftSchema } from "../lexorder/drafting/markdown.js";


import { importReviewPacks, listReviewPacks, readReviewPack } from "../lexorder/review-packs.js";
import { readLexorderResearchSources, ResearchSourcesFilterSchema } from "../lexorder/research-sources.js";

import { isInternalSession } from "../native-shared-values.js";
import { createEngineClient, getWorkspaceEngineSession, workspaceEngineLocation } from "../engine-client.js";

import { exportCiteCheck, listCiteCheckHistory, markCiteCheckRow, readCiteCheck, runCiteCheck } from "../lexorder/cite-check/service.js";
import { readCiteCheckInputSource } from "../lexorder/cite-check/input-archive.js";
import { registerCiteWorkbenchRoutes } from "../lexorder/cite-check/workbench-routes.js";



import { trackExpress } from "../lexorder/express/track.js";
import { exportMatterLedgerXlsx } from "../lexorder/ledger/export-xlsx.js";
import { importMatterLedger, MatterLedgerImportInputSchema, matterLedgerImportMaxBytes } from "../lexorder/ledger/import.js";
import { listMatterLedger } from "../lexorder/ledger/matters.js";
import { listServiceRecords, updateServiceRecord, updateServiceTracking, upsertServiceRecord } from "../lexorder/service-records/store.js";
import { createCourtSmsMatterMatcher } from "../lexorder/sms/match.js";
import { normalizeSmsCourt } from "../lexorder/court-directory.js";
import { parseCourtSms } from "../lexorder/sms/parser.js";
import { assignCourtSms, ingestCourtSms, listUnassignedCourtSms, readCourtSmsInbox, registerCourtSmsCandidate, reviewCourtSmsCandidate } from "../lexorder/sms/suggestions.js";
import { readLexorderToday, readMatterFeed } from "../lexorder/watch/feed.js";
import { addStatedHearings, unassignCourtSmsMessage } from "../lexorder/pending-dates/service.js";
import { registerPendingDateRoutes } from "../lexorder/pending-dates/routes.js";


import { z } from "zod";
import { calendarStore } from "../calendar/store.js";
import { ApiError } from "../errors.js";
import { readLegalContext, writeLegalContext } from "../lexorder/legal-context-store.js";
import { LegalContextUpdateSchema, normalizeJurisdictionCode } from "../lexorder/multi-jurisdiction-schema.js";
import {
  ArbitrationInstitutionFilterSchema,
  ReferenceQuerySchema,
  readArbitrationInstitutions,
  readChineseLegalGlossary,
} from "../lexorder/arbitration/reference-data.js";
import { ModelSourceSchema, readModelSource, writeModelSource } from "../lexorder/model-mirrors.js";
import { readMatterFacts, writeMatterFacts } from "../lexorder/matter/store.js";
import { readEvidenceView, writeEvidenceList } from "../lexorder/evidence/store.js";
import { startEvidenceExport, readLatestEvidenceExport, readEvidenceExport } from "../lexorder/evidence/export-jobs.js";
import {
  lookupStatute, readStatuteSettings, StatuteLookupSchema, StatuteSettingsSchema,
  StatuteVerifySchema, verifyStatuteQuote, writeStatuteSettings,
} from "../lexorder/statute-library.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../types.js";
import { addRoute, type RequestContext, type Route } from "./registry.js";

type RouteOptions = {
  correspondenceOcr?: WechatImportOptions["ocr"];
  redactionOcr: OcrManager;
  readDestinations: (
    ctx: RequestContext,
    selection: Pick<DestinationContext, "workspaceId" | "selectedModel">,
  ) => Promise<DestinationsView>;
  routes: Route[];
  listP6Workspaces: (ctx: RequestContext) => Promise<WorkspaceInfo[]>;
  onWorkspacesChanged: () => void;
  config: ServerConfig;
  preparation: DocumentPreparation;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  resolveWorkspace: (config: ServerConfig, id: string) => Promise<WorkspaceInfo>;
};

async function legalContextView(
  config: ServerConfig, workspace: WorkspaceInfo, context: LegalContext, includeCalculations: boolean,
): Promise<LegalContextView> {
  const switchedAt = context.history.at(-1)?.at;
  const calculationsNeedingReview = includeCalculations && switchedAt && await calendarVisible(config, workspace)
    ? (await calendarStore(config)).list(workspace.id)
      .filter(item => item.kind === "deadline" && item.provenance.kind === "calculated"
        && item.provenance.calculation.createdAt <= switchedAt)
      .map(({ id, title }) => ({ id, title }))
    : [];
  return { context, calculationsNeedingReview };
}

function p6Account(ctx: RequestContext) {
  if (ctx.actor?.type === "host") return "desktop-host";
  const credential = ctx.actor?.tokenHash;
  if (!credential) throw new ApiError(403, "lexorder_sms_account", "无法确定短信收件箱所属的服务器凭据。");
  return credential;
}

function registerP6Routes(options: RouteOptions) {
  const { config, routes } = options;
  const body = async <T extends z.ZodType>(ctx: RequestContext, schema: T, limit = 512 * 1024) => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, limit));
    if (!parsed.success) throw new ApiError(400, "lexorder_p6_input", parsed.error.issues[0]?.message ?? "请核对输入。", { issues: parsed.error.issues });
    return parsed.data;
  };
  const register = (method: "GET" | "POST" | "PUT", suffix: string, scope: TokenScope,
    action: (ctx: RequestContext) => Promise<unknown>, flags: { readOnly?: boolean; host?: boolean } = {}) => {
    addRoute(routes, method, "/lexorder" + suffix, flags.host ? "host-token" : "client", async ctx => {
      options.requireClientScope(ctx, scope);
      if (flags.host && (ctx.agentAccess || ctx.actor?.type !== "host")) throw new ApiError(403, "lexorder_host_settings", "请在本机设置中操作。");
      if (method !== "GET" && !flags.readOnly) options.ensureWritable(config);
      const response = options.jsonResponse(await action(ctx));
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  const caseList = (ctx: RequestContext) => options.listP6Workspaces(ctx);
  const caseRoute = async (ctx: RequestContext) => {
    if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== ctx.params.id)
      throw new ApiError(403, "lexorder_p6_session", "请在当前案件会话中使用工具。");
    const workspace = (await caseList(ctx)).find(item => item.id === ctx.params.id);
    if (!workspace) throw new ApiError(404, "lexorder_p6_case", "找不到可访问的案件。");
    return workspace;
  };
  const smsText = z.string().max(64_000).refine(value => Boolean(value.trim()), "请粘贴法院短信。");
  const workspaceId = z.string().trim().min(1).max(255);
  const sourceId = z.string().regex(/^[0-9a-f]{64}$/);
  const caseById = (workspaces: WorkspaceInfo[], id: string) => {
    const workspace = workspaces.find(item => item.id === id);
    if (!workspace) throw new ApiError(404, "lexorder_p6_case", "找不到可访问的案件。");
    return workspace;
  };
  const p6Changed = () => announceSyncChange(config, "projects");

  register("GET", "/sms/inbox", "viewer", async ctx => {
    const workspaces = await caseList(ctx);
    const id = ctx.url.searchParams.get("workspaceId") ?? undefined;
    if (id) caseById(workspaces, id);
    return readCourtSmsInbox(config, workspaces, p6Account(ctx), id);
  });
  register("POST", "/sms/parse", "collaborator", async ctx => {
    const input = await body(ctx, z.strictObject({ text: smsText, workspaceId: workspaceId.optional(), reviewAssignment: z.boolean().optional(), assignHere: z.boolean().optional() }));
    const workspaces = await caseList(ctx);
    if (input.workspaceId) caseById(workspaces, input.workspaceId);
    const result = await ingestCourtSms(config, workspaces, { ...input, account: p6Account(ctx) });
    p6Changed();
    return { messages: await addStatedHearings(config, workspaces, result.messages) };
  });
  register("POST", "/sms/assign", "collaborator", async ctx => {
    const input = await body(ctx, z.strictObject({ sourceId, workspaceId }));
    const workspaces = await caseList(ctx);
    const result = await assignCourtSms(config, workspaces, caseById(workspaces, input.workspaceId), input.sourceId, p6Account(ctx));
    p6Changed();
    return { messages: await addStatedHearings(config, workspaces, result.messages) };
  });
  register("POST", "/sms/unassign", "collaborator", async ctx => {
    const input = await body(ctx, z.strictObject({ sourceId, workspaceId }));
    const workspaces = await caseList(ctx);
    const result = await unassignCourtSmsMessage(config, workspaces, caseById(workspaces, input.workspaceId), input.sourceId, p6Account(ctx));
    p6Changed();
    return result;
  });
  register("POST", "/sms/register", "collaborator", async ctx => {
    const input = await body(ctx, z.strictObject({ workspaceId, candidateId: z.uuid() }));
    return registerCourtSmsCandidate(config, caseById(await caseList(ctx), input.workspaceId), input.candidateId);
  });
  register("POST", "/sms/review", "collaborator", async ctx => {
    const input = await body(ctx, z.strictObject({ workspaceId, candidateId: z.uuid() }));
    return reviewCourtSmsCandidate(config, caseById(await caseList(ctx), input.workspaceId), input.candidateId);
  });
  register("POST", "/workspaces/:id/sms/parse", "viewer", async ctx => {
    const workspace = await caseRoute(ctx);
    const { text } = await body(ctx, z.strictObject({ text: smsText }));
    const match = await createCourtSmsMatterMatcher([workspace]);
    const messages = parseCourtSms(text).map(normalizeSmsCourt).map(sms => ({ sms, match: match(sms, workspace.id) }));
    return { messages };
  }, { readOnly: true });

  register("GET", "/workspaces/:id/service-records", "viewer", async ctx => ({ records: await listServiceRecords((await caseRoute(ctx)).path) }));
  register("POST", "/workspaces/:id/service-records", "collaborator", async ctx => {
    const workspace = await caseRoute(ctx);
    const record = await upsertServiceRecord(workspace.path, await body(ctx, ServiceRecordInputSchema));
    p6Changed();
    return { record };
  });
  register("PUT", "/workspaces/:id/service-records/:recordId", "collaborator", async ctx => {
    const workspace = await caseRoute(ctx);
    const record = await updateServiceRecord(workspace.path, ctx.params.recordId, await body(ctx, ServiceRecordPatchSchema));
    p6Changed();
    return { record };
  });
  register("POST", "/workspaces/:id/service-records/:recordId/track", "collaborator", async ctx => {
    const workspace = await caseRoute(ctx);
    const record = (await listServiceRecords(workspace.path)).find(item => item.id === ctx.params.recordId);
    if (!record || record.method !== "postal" || !record.trackingNumber)
      throw new ApiError(404, "lexorder_service_tracking", "请先登记邮寄送达记录和运单号。");
    const { phoneNumber } = await body(ctx, ExpressTrackingInputSchema.pick({ phoneNumber: true }));
    const request = { trackingNumber: record.trackingNumber, companyCode: record.companyCode, phoneLastFour: record.phoneLastFour, phoneNumber };
    const result = await trackExpress(request, { ...await p6ExpressOptions(config), signal: ctx.request.signal });
    if (result.status === "ok" && (await updateServiceTracking(workspace.path, record.id, result, request))?.changed) p6Changed();
    return result;
  });
  const expressLookup = async (ctx: RequestContext) => trackExpress(await body(ctx, ExpressTrackingInputSchema), {
    ...await p6ExpressOptions(config), signal: ctx.request.signal,
  });
  register("POST", "/express/track", "collaborator", expressLookup, { readOnly: true });
  register("POST", "/workspaces/:id/express/track", "collaborator", async ctx => {
    await caseRoute(ctx);
    return expressLookup(ctx);
  }, { readOnly: true });

  const filters = (ctx: RequestContext) => {
    const get = (key: string) => ctx.url.searchParams.get(key)?.slice(0, 500);
    return { stage: get("stage"), assignee: get("assignee"), query: get("query") };
  };
  const ledger = async (ctx: RequestContext, workspaces = caseList(ctx)) => listMatterLedger(config, await workspaces, filters(ctx));
  register("GET", "/ledger", "viewer", ctx => ledger(ctx));
  register("GET", "/ledger/export", "viewer", async ctx => exportMatterLedgerXlsx((await ledger(ctx)).rows));
  register("POST", "/ledger/import", "owner", async ctx => {
    const input = await body(ctx, MatterLedgerImportInputSchema, 4 * Math.ceil(matterLedgerImportMaxBytes / 3) + 4096);
    const result = await importMatterLedger(config, () => caseList(ctx), input, options.onWorkspacesChanged);
    p6Changed();
    return result;
  });
  register("GET", "/workspaces/:id/ledger", "viewer", async ctx => ledger(ctx, Promise.resolve([await caseRoute(ctx)])));
  register("GET", "/workspaces/:id/watch/feed", "viewer", async ctx => readMatterFeed(config, await caseRoute(ctx)));
  register("GET", "/watch/today", "viewer", async ctx => readLexorderToday(config, await caseList(ctx), Date.now(), {
    unassignedSms: ctx.agentAccess ? [] : await listUnassignedCourtSms(config, p6Account(ctx)),
    includeInboxTasks: !ctx.agentAccess,
  }));

  const settingsView = async () => {
    const saved = await readP6Settings(config);
    return {
      kdniao: Boolean(saved.kdniaoBusinessId && saved.kdniaoApiKey || process.env.KDNIAO_EBUSINESS_ID && process.env.KDNIAO_API_KEY),
      kuaidi100: Boolean(saved.kuaidi100Customer && saved.kuaidi100Key || process.env.KUAIDI100_CUSTOMER && process.env.KUAIDI100_KEY),
      yuandian: Boolean(saved.yuandianApiKey || process.env.YUANDIAN_API_KEY),
    };
  };
  register("GET", "/watch/settings", "owner", settingsView, { host: true });
  register("PUT", "/watch/settings", "owner", async ctx => {
    const patch = await body(ctx, WatchCredentialsPatchSchema);
    await patchWatchCredentials(config, patch);
    return settingsView();
  }, { host: true });
}

export function registerLexorderRoutes(options: RouteOptions) {
  registerLexorderResourceCatalogRoutes(options);
  registerLexorderSkillCatalogRoutes(options);
  registerWatchAuthorizationRoutes(options);
  registerTrialCaseRoutes(options);
  registerTrialPracticeRoutes(options);
  const { routes, config, jsonResponse, requireClientScope, resolveWorkspace, ensureWritable } = options;
  const destinationQuery = z.strictObject({
    workspaceId: z.string().trim().min(1).max(255).optional(),
    providerId: z.string().trim().min(1).max(255).optional(),
    modelId: z.string().trim().min(1).max(512).optional(),
    variantId: z.string().trim().max(255).optional(),
  }).superRefine((value, ctx) => {
    if (Boolean(value.providerId) !== Boolean(value.modelId)
      || (value.providerId && !value.workspaceId)
      || (value.variantId !== undefined && !value.providerId)) {
      ctx.addIssue({ code: "custom", message: "请同时提供当前案件和完整模型选择。" });
    }
  });
  addRoute(routes, "GET", "/lexorder/destinations", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    for (const key of ctx.url.searchParams.keys()) {
      if (ctx.url.searchParams.getAll(key).length !== 1) {
        throw new ApiError(400, "lexorder_destinations_query", "数据去向参数重复，请刷新页面。");
      }
    }
    const parsed = destinationQuery.safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!parsed.success) throw new ApiError(400, "lexorder_destinations_query", "数据去向参数无效，请刷新页面。");
    const { workspaceId, providerId, modelId, variantId } = parsed.data;
    const response = jsonResponse(await options.readDestinations(ctx, {
      workspaceId,
      selectedModel: providerId && modelId ? {
        providerId, modelId,
        ...(variantId !== undefined ? { variantId: variantId || null } : {}),
      } : undefined,
    }));
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
  const input = async <T extends z.ZodType>(ctx: RequestContext, schema: T, maxBytes = 512 * 1024): Promise<z.output<T>> => {
    const parsed = schema.safeParse(await options.readJsonBodyLimited(ctx.request, maxBytes));
    if (!parsed.success) throw new ApiError(400, "lexorder_input", parsed.error.issues[0]?.message ?? "Check the form inputs.", { issues: parsed.error.issues });
    return parsed.data;
  };
  const workspaceRoute = (
    method: "GET" | "PUT" | "POST", path: string,
    action: (ctx: RequestContext, workspace: WorkspaceInfo) => Promise<unknown>,
    flags: { readOnly?: boolean } = {},
  ) => {
    addRoute(routes, method, "/lexorder/workspaces/:id/" + path, "client", async ctx => {
      requireClientScope(ctx, method === "GET" || flags.readOnly ? "viewer" : "collaborator");
      if (method !== "GET" && !flags.readOnly) ensureWritable(config);
      const workspace = await resolveWorkspace(config, ctx.params.id);
      if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== workspace.id)
        throw new ApiError(403, "lexorder_workspace_scope", "请在当前案件会话中使用工具。");
      const response = jsonResponse(await action(ctx, workspace));
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  function assertRedactionWorkspace(ctx: RequestContext, workspace: WorkspaceInfo) {
    if (ctx.agentAccess && ctx.agentAccess.workspace?.id !== workspace.id) {
      throw new ApiError(403, "lexorder_redaction_workspace", "请在当前案件中使用脱敏工具。");
    }
  }
  const redactionSessionId = z.string().min(1).max(200).optional();
  async function withRedactionServices<T>(
    ctx: RequestContext,
    workspace: WorkspaceInfo,
    requestedSessionId: string | undefined,
    action: (dependencies: RedactionDependencies) => Promise<T>,
  ): Promise<T> {
    assertRedactionWorkspace(ctx, workspace);
    const sessionId = redactionSessionId.parse(requestedSessionId);
    if (ctx.agentAccess && sessionId && sessionId !== ctx.agentAccess.sessionId) {
      throw new ApiError(403, "lexorder_redaction_session", "名称识别须使用当前案件对话。");
    }
    let nameModels: RedactionDependencies["nameModels"];
    if (sessionId) {
      const client = createEngineClient(config, workspace);
      const session = await getWorkspaceEngineSession(client, workspace, sessionId, ctx.request.signal);
      if (isInternalSession(session)) throw new ApiError(404, "session_not_found", "找不到该对话。");
      nameModels = createRedactionNameModelCatalog(client, workspaceEngineLocation(workspace), session);
    } else {
      // 无引擎连接仍可用名单/号码规则。选定模型后的失败不会降级换模型。
      try {
        nameModels = createRedactionNameModelCatalog(createEngineClient(config, workspace), workspaceEngineLocation(workspace));
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== "opencode_unavailable") throw error;
      }
    }
    const ocrService = await options.redactionOcr.service();
    try {
      const view = await options.redactionOcr.view(config.readOnly);
      const ocrDestinations = ocrService.listEngines().map(engine => {
        const configured = view.engines.find(item => item.id === engine.id);
        let destination = engine.execution === "local" ? "当前服务设备" : engine.label;
        if (configured?.endpoint) {
          try { destination = new URL(configured.endpoint).origin; } catch { destination = engine.label; }
        }
        return { id: engine.id, label: engine.label, execution: engine.execution,
          destination, model: engine.model, regions: engine.regions };
      });
      return await action({ nameModels, ocr: ocrService, ocrDestinations });
    } finally { ocrService.close(); }
  }
  async function redactionResponse<T>(action: () => Promise<T>): Promise<T> {
    try { return await action(); }
    catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof OcrError) throw new ApiError(422, "lexorder_redaction_ocr", "OCR 未完成：" + error.message);
      if (error instanceof z.ZodError) throw new ApiError(400, "lexorder_redaction_input", "脱敏数据格式不正确，请重新识别材料。", { issues: error.issues });
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new ApiError(422, "lexorder_redaction_document", error instanceof Error ? error.message : "材料处理未完成，请核对文件格式后重试。");
    }
  }
  workspaceRoute("GET", "redaction/options", (ctx, workspace) => redactionResponse(() =>
    withRedactionServices(ctx, workspace, ctx.url.searchParams.get("sessionId") || undefined,
      dependencies => readRedactionOptions(workspace, dependencies, ctx.request.signal))));
  workspaceRoute("POST", "redaction/preview", async (ctx, workspace) => redactionResponse(async () => {
    const request = await input(ctx, RedactionPreviewRequestSchema);
    return withRedactionServices(ctx, workspace, request.sessionId,
      dependencies => previewRedaction(workspace, request, dependencies, ctx.request.signal));
  }));
  workspaceRoute("POST", "redaction/apply", async (ctx, workspace) => redactionResponse(async () => {
    assertRedactionWorkspace(ctx, workspace);
    return applyRedaction(workspace, await input(ctx, RedactionApplyRequestSchema, REDACTION_MAX_REQUEST_BYTES), ctx.request.signal);
  }));
  workspaceRoute("POST", "redaction/restore", async (ctx, workspace) => redactionResponse(async () => {
    assertRedactionWorkspace(ctx, workspace);
    return restoreRedaction(workspace, await input(ctx, RedactionRestoreRequestSchema), ctx.request.signal);
  }));
  addRoute(routes, "GET", "/lexorder/jurisdiction-profile", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    const requested = ctx.url.searchParams.get("jurisdiction");
    const response = jsonResponse(requested
      ? await jurisdictionProfileView(normalizeJurisdictionCode(requested), "selected")
      : await effectiveJurisdictionProfile(config, ctx.actor));
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
  addRoute(routes, "GET", "/lexorder/research-notes", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    const jurisdiction = ctx.url.searchParams.get("jurisdiction");
    if (!jurisdiction) throw new ApiError(400, "invalid_jurisdiction", "Name the jurisdiction.");
    return jsonResponse(await researchNotesSeed(jurisdiction));
  });
  addRoute(routes, "GET", "/lexorder/org-defaults", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    const response = jsonResponse(await readLexorderOrgDefaults(config));
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
  registerPersonalLegalPreferenceRoutes({
    ...options, readOrganizationDefaults: () => readLexorderOrgDefaults(config),
    onOwnerPreferenceSaved: () => alignJurisdictionActivation(config),
  });
  addRoute(routes, "GET", "/lexorder/jurisdiction-activation", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    const response = jsonResponse(await readJurisdictionActivation(config));
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
  addRoute(routes, "PUT", "/lexorder/jurisdiction-activation", "client", async ctx => {
    requireClientScope(ctx, "collaborator");
    ensureWritable(config);
    if (ctx.agentAccess || ctx.actor?.type !== "host") throw new ApiError(403, "host_required", "请从本机桌面显示或隐藏地区内容。");
    return jsonResponse(await setJurisdictionActivation(config, await input(ctx, JurisdictionActivationToggleSchema, 4096)));
  });
  workspaceRoute("POST", "legal-context/initialize", async (ctx, workspace) => {
    const defaults = await input(ctx, NewMatterLegalContextInitializationSchema);
    const context = await initializeMatterLegalContext(config, workspace.path, defaults, ctx.actor);
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
    return legalContextView(config, workspace, context, false);
  });
  workspaceRoute("GET", "case-card", async (_ctx, workspace) => readCaseCard(workspace));
  workspaceRoute("GET", "jurisdiction-profile", async (ctx, workspace) => effectiveJurisdictionProfile(config, ctx.actor, workspace));
  workspaceRoute("GET", "jurisdiction-resources", async (ctx, workspace) => {
    const purpose = JurisdictionPurposeSchema.safeParse(ctx.url.searchParams.get("purpose") ?? "reference");
    if (!purpose.success) throw new ApiError(400, "lexorder_jurisdiction_purpose", "请选择有效的法域资料用途。");
    return jurisdictionProvider.snapshot(await jurisdictionProvider.forWorkspace(workspace, purpose.data));
  });
  workspaceRoute("GET", "resource-catalog", async (_ctx, workspace) => {
    const scope = await jurisdictionProvider.forWorkspace(workspace, "reference");
    return readRegionalResourceCatalog({ jurisdictions: scope.jurisdictions }, scope);
  });
  workspaceRoute("GET", "legal-context", async (ctx, workspace) => legalContextView(
    config, workspace, await readLegalContext(workspace.path), ctx.url.searchParams.get("include") === "calculations",
  ));
  workspaceRoute("PUT", "legal-context", async (ctx, workspace) => {
    const change = await input(ctx, LegalContextUpdateSchema);
    const context = await writeLegalContext(workspace.path, change);
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
    return legalContextView(config, workspace, context, false);
  });
  workspaceRoute("GET", "matter-facts", async (_ctx, workspace) => readMatterFacts(workspace.path));
  workspaceRoute("PUT", "matter-facts", async (ctx, workspace) => writeMatterFacts(workspace.path, await input(ctx, MatterFactsPatchSchema)));
  workspaceRoute("GET", "evidence", async (_ctx, workspace) => readEvidenceView(workspace));
  workspaceRoute("PUT", "evidence", async (ctx, workspace) => writeEvidenceList(workspace, await input(ctx, EvidenceListWriteSchema)));
  workspaceRoute("POST", "evidence/export", async (ctx, workspace) => {
    const { revision } = await input(ctx, z.strictObject({ revision: z.number().int().nonnegative() }));
    return startEvidenceExport(workspace, revision);
  });
  workspaceRoute("GET", "evidence/export", async (_ctx, workspace) => readLatestEvidenceExport(workspace));
  workspaceRoute("GET", "evidence/export/:jobId", async (ctx, workspace) => readEvidenceExport(workspace, ctx.params.jobId));
  workspaceRoute("GET", "evidence/catalog", async (ctx, workspace) => {
    const parsed = z.strictObject({
      format: z.enum(["docx", "xlsx"]).default("docx"),
      exportId: z.string().min(1).max(300).optional(),
    }).safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!parsed.success) {
      throw new ApiError(400, "lexorder_evidence_catalog_input", "请选择 Word 或 Excel 目录格式。", {
        issues: parsed.error.issues,
      });
    }
    return downloadEvidenceCatalog(workspace, parsed.data.format, parsed.data.exportId);
  });
  addRoute(routes, "GET", "/lexorder/model-source", "host", async () => jsonResponse(await readModelSource(config)));
  addRoute(routes, "PUT", "/lexorder/model-source", "host", async ctx => {
    ensureWritable(config);
    return jsonResponse(await writeModelSource(config, await input(ctx, ModelSourceSchema)));
  });
  registerCaseLibraryRoutes(routes, config);
  registerLawDataRoutes(routes, config);
  registerTeamPlatformRoutes(routes, config);
  addRoute(routes, "GET", "/lexorder/statutes/settings", "host", async () => jsonResponse(await readStatuteSettings(config)));
  addRoute(routes, "PUT", "/lexorder/statutes/settings", "host", async ctx => {
    ensureWritable(config);
    return jsonResponse(await writeStatuteSettings(config, await input(ctx, StatuteSettingsSchema)));
  });
  // Outside a matter, statutes follow the member's effective jurisdiction.
  const practiceScope = async (ctx: RequestContext) =>
    jurisdictionProvider.forSelection([(await effectiveJurisdiction(config, ctx.actor)).jurisdiction], false, config);
  addRoute(routes, "POST", "/lexorder/statutes/get", "client", async ctx =>
    jsonResponse(await lookupStatute(config, await input(ctx, StatuteLookupSchema), await practiceScope(ctx))));
  addRoute(routes, "POST", "/lexorder/statutes/verify", "client", async ctx =>
    jsonResponse(await verifyStatuteQuote(config, await input(ctx, StatuteVerifySchema), await practiceScope(ctx))));
  workspaceRoute("POST", "cite-check/session", async (ctx, workspace) => {
    const { title } = await input(ctx, CitationDocumentSessionInputSchema);
    const result = await createCitationDocumentSession(config, workspace, title);
    announceSyncChange(config, "projects");
    return result;
  });
  // A new matter often has a forum and no governing law yet; statute text is then read for the forum.
  const statuteScope = async (workspace: { path: string; id?: string }) => {
    const governing = await jurisdictionProvider.forWorkspace(workspace, "governing-law");
    return governing.jurisdictions.length ? governing : jurisdictionProvider.forWorkspace(workspace, "procedure");
  };
  workspaceRoute("POST", "statutes/get", async (ctx, workspace) =>
    lookupStatute(config, await input(ctx, StatuteLookupSchema),
      await statuteScope(workspace)), { readOnly: true });
  workspaceRoute("POST", "statutes/verify", async (ctx, workspace) =>
    verifyStatuteQuote(config, await input(ctx, StatuteVerifySchema),
      await statuteScope(workspace)), { readOnly: true });
  workspaceRoute("GET", "research-sources", async (ctx, workspace) => {
    const filter = ResearchSourcesFilterSchema.parse(Object.fromEntries(ctx.url.searchParams));
    const scope = await jurisdictionProvider.forWorkspace(workspace, "reference");
    const catalog = await readRegionalResourceCatalog({ jurisdictions: scope.jurisdictions }, scope);
    const query = filter.query?.toLowerCase();
    return { ...catalog, sources: catalog.sources.filter(source =>
      (!query || `${source.name} ${source.id}`.toLowerCase().includes(query))
      && (!filter.region || source.region === filter.region)
      && (!filter.scope || ("scope" in source && source.scope === filter.scope))
      && (!filter.kind || (filter.kind === "commercial-database" ? source.category === "commercial"
        : "kind" in source && source.kind === filter.kind))) };
  });

  workspaceRoute("GET", "document-templates", async (ctx, workspace) => listDocumentTemplates(workspace, {
    templateId: ctx.url.searchParams.get("template") || undefined,
    summary: ctx.url.searchParams.get("summary") === "1",
  }));
  workspaceRoute("POST", "document-draft", async (ctx, workspace) =>
    generateDocumentDraft(workspace, await input(ctx, documentDraftSchema)));
  workspaceRoute("POST", "document-markdown", async (ctx, workspace) =>
    generateMarkdownDraft(workspace, await input(ctx, markdownDraftSchema)));
  workspaceRoute("POST", "document-restyle", async (ctx, workspace) =>
    restyleDocument(workspace, await input(ctx, documentRestyleSchema)));
  workspaceRoute("GET", "drafting-lookups", async (_ctx, workspace) => readDraftingLookups(workspace));

// Only the review sets the matter's region names are offered; a region without any gets an empty list.
workspaceRoute("GET", "review-packs", async (ctx, workspace) => {
  const [list, profile] = await Promise.all([listReviewPacks(config), effectiveJurisdictionProfile(config, ctx.actor, workspace)]);
  return { packs: list.packs.filter(pack => profile.practice.reviewPacks?.includes(pack.id)) };
});
workspaceRoute("GET", "review-packs/:packId", async ctx => readReviewPack(ctx.params.packId ?? ""));
workspaceRoute("POST", "review-packs/import", async ctx => {
  const request = await input(ctx, LexorderReviewPackImportSchema);
  const result = await importReviewPacks(config, request);
  if (request.packId) await recordReviewPackImport(config, request.packId);
  return result;
});

addRoute(routes, "GET", "/lexorder/research-sources", "client", async ctx => {
  requireClientScope(ctx, "viewer");
  const parsed = ResearchSourcesFilterSchema.safeParse(Object.fromEntries(ctx.url.searchParams));
  if (!parsed.success) {
    throw new ApiError(400, "lexorder_input", "请检查检索来源筛选条件。", { issues: parsed.error.issues });
  }
  const response = jsonResponse(await readLexorderResearchSources(parsed.data));
  response.headers.set("Cache-Control", "no-store");
  return response;
});

  const noStore = (body: unknown) => {
    const response = jsonResponse(body);
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
  addRoute(routes, "GET", "/lexorder/arbitration-institutions", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    const parsed = ArbitrationInstitutionFilterSchema.safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!parsed.success) {
      throw new ApiError(400, "lexorder_input", "请检查仲裁机构筛选条件。", { issues: parsed.error.issues });
    }
    return noStore(await readArbitrationInstitutions(parsed.data));
  });
  addRoute(routes, "GET", "/lexorder/legal-glossary", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    const parsed = ReferenceQuerySchema.safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!parsed.success) {
      throw new ApiError(400, "lexorder_input", "请检查法律术语检索条件。", { issues: parsed.error.issues });
    }
    return noStore(await readChineseLegalGlossary(parsed.data));
  });

  const deadlineRoute = (
    method: "GET" | "POST" | "PUT" | "DELETE", path: string,
    action: (ctx: RequestContext, workspace: WorkspaceInfo, store: Awaited<ReturnType<typeof calendarStore>>) => Promise<unknown>,
  ) => {
    addRoute(routes, method, "/lexorder/workspace/:id/deadline/" + path, "client", async ctx => {
      requireClientScope(ctx, method === "GET" ? "viewer" : "collaborator");
      if (method !== "GET") ensureWritable(config);
      const workspace = await resolveWorkspace(config, ctx.params.id);
      if (!(await calendarVisible(config, workspace))) {
        throw new ApiError(403, "calendar_not_shared", "此项目未共享案件日历。");
      }
      return noStore(await action(ctx, workspace, await calendarStore(config)));
    });
  };
  const notifyCalendarChange = () => {
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
  };
  const candidateId = (ctx: RequestContext) => {
    const id = z.uuid().safeParse(ctx.params.candidateId);
    if (!id.success) throw new ApiError(400, "lexorder_candidate_id", "候选编号无效。");
    return id.data;
  };
  addRoute(routes, "GET", "/lexorder/deadline/rules", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    return noStore(await listCnDeadlineRules());
  });
  deadlineRoute("GET", "rules", async (_ctx, workspace) => listMatterDeadlineRules(workspace));
  deadlineRoute("POST", "calculate", async (ctx, workspace, store) => {
    const facts = await input(ctx, CnDeadlineRequestSchema);
    const result = await calculateMatterCnDeadline(workspace, facts, store);
    if (result.status !== "calculated") return result;
    const candidate = await createDateCandidate(workspace.path, {
      workspaceId: workspace.id, ruleId: result.rule.id, triggerDate: result.triggerDate,
      ...(result.rule.parameters?.designatedAmount ? { amount: result.rule.amount } : {}),
      title: result.rule.name, due: result.due, sourceKind: "calculation",
      sourceId: result.receipt.id, calculationId: result.receipt.id, matterSnapshot: result.receipt.matterSnapshot,
      calculatedAt: result.receipt.createdAt, details: result.details,
    });
    return { ...result, candidate };
  });
  deadlineRoute("GET", "candidates", async (_ctx, workspace, store) => listCaseDates(workspace.path, workspace.id, store));
  deadlineRoute("POST", "candidates/:candidateId/recalculate", async (ctx, workspace, store) => {
    const facts = await input(ctx, CnDeadlineRequestSchema);
    return recalculateDateCandidate(workspace.path, workspace.id, candidateId(ctx), store, facts);
  });
  deadlineRoute("POST", "candidates/:candidateId/register", async (ctx, workspace, store) => {
    const result = await registerDateCandidate(workspace.path, workspace.id, candidateId(ctx), store);
    notifyCalendarChange();
    return result;
  });
  deadlineRoute("DELETE", "candidates/:candidateId", async (ctx, workspace, store) => {
    await deleteDateCandidate(workspace.path, workspace.id, candidateId(ctx), store);
    return { deleted: true };
  });
  deadlineRoute("PUT", "candidates/:candidateId", async (ctx, workspace, store) => {
    const change = await input(ctx, RescheduleDateCandidateInputSchema);
    const result = await rescheduleDateCandidate(workspace.path, workspace.id, candidateId(ctx), change, store);
    if (result.calendarItemId) notifyCalendarChange();
    return result;
  });
  const calculatorRoute = <T extends z.ZodType>(
    path: string, schema: T, calculate: (value: z.output<T>) => unknown,
  ) => {
    addRoute(routes, "POST", "/lexorder/calc/" + path, "client", async ctx => {
      requireClientScope(ctx, "viewer");
      const value = await input(ctx, schema);
      try {
        return noStore(calculate(value));
      } catch (error) {
        if (error instanceof RangeError) throw new ApiError(400, "lexorder_calculator_input", error.message);
        throw error;
      }
    });
  };
  calculatorRoute("court-fee", CourtFeeInputSchema, calculateCourtFee);
  calculatorRoute("late-interest", LateInterestInputSchema, calculateLateInterest);

  const citeCheckPath = "/lexorder/workspaces/:id/sessions/:sessionId/cite-check";
  const citeCheckRoute = (
    method: "GET" | "POST" | "PUT",
    suffix: string,
    action: (ctx: RequestContext, workspace: WorkspaceInfo, sessionId: string) => Promise<unknown>,
  ) => {
    addRoute(routes, method, citeCheckPath + suffix, "client", async ctx => {
      requireClientScope(ctx, method === "GET" ? "viewer" : "collaborator");
      if (method !== "GET") ensureWritable(config);
      const { id, sessionId } = ctx.params;
      if (!sessionId || sessionId.length > 200) {
        throw new ApiError(400, "lexorder_cite_check_session", "请选择有效的对话。");
      }
      if (ctx.agentAccess && (ctx.agentAccess.sessionId !== sessionId || ctx.agentAccess.workspace?.id !== id)) {
        throw new ApiError(403, "lexorder_cite_check_session", "引文核对须使用当前对话和项目。");
      }
      const workspace = await resolveWorkspace(config, id);
      if (workspace.id !== id) throw new ApiError(404, "workspace_not_found", "找不到该项目。");
      const session = await getWorkspaceEngineSession(createEngineClient(config, workspace), workspace, sessionId, ctx.request.signal);
      if (isInternalSession(session)) throw new ApiError(404, "session_not_found", "找不到该对话。");
      const response = jsonResponse(await action(ctx, workspace, sessionId));
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  citeCheckRoute("GET", "", (ctx, workspace, sessionId) => readCiteCheck(workspace, sessionId, ctx.url.searchParams.get("reportId") ?? undefined));
  citeCheckRoute("GET", "/history", (_ctx, workspace, sessionId) => listCiteCheckHistory(workspace, sessionId));
  citeCheckRoute("GET", "/input", (ctx, workspace, sessionId) => {
    const reportId = ctx.url.searchParams.get("reportId");
    if (!reportId) throw new ApiError(400, "lexorder_cite_check_report_id", "请选择需要查看原文的核对报告。");
    return readCiteCheckInputSource(workspace, sessionId, reportId);
  });
  citeCheckRoute("POST", "", async (ctx, workspace, sessionId) => runCiteCheck(
    workspace, sessionId, await input(ctx, CiteCheckInputSchema, CITE_CHECK_MAX_REQUEST_BYTES), ctx.request.signal, config,
  ));
  citeCheckRoute("PUT", "/rows/:rowId", async (ctx, workspace, sessionId) => markCiteCheckRow(
    workspace, sessionId, ctx.params.rowId, await input(ctx, CiteCheckMarkInputSchema, 4096),
  ));
  citeCheckRoute("GET", "/export", (ctx, workspace, sessionId) => exportCiteCheck(
    workspace, sessionId, ctx.url.searchParams.get("reportId") ?? undefined,
  ));

  registerCiteWorkbenchRoutes({ route: citeCheckRoute, input, config });

  registerP6Routes(options);
  registerLexorderNotifyRoutes(options);
  registerLexorderImAppRoutes(options);
registerCorrespondenceRoutes({
  ...options,
  listWorkspaces: options.listP6Workspaces,
  onMaterialChange: () => {
    announceSyncChange(config, "projects");
    scheduleProjectSync(config, 500);
  },
  onAccountsChanged: async () => {
    const workspace = config.workspaces.find(item => item.workspaceType === "local");
    if (workspace) await writeLegalworkRuntimeConfigFile(config, workspace.id);
  },
  ocr: options.correspondenceOcr,
});
  registerP8BillingRoutes({
    ...options,
    onBillingChanged: () => {
      announceSyncChange(options.config, "projects");
      scheduleProjectSync(options.config, 500);
    },
  });
  registerClaimEvidenceRoutes(options);
  registerChronologyRoutes(options);
  registerPendingDateRoutes(options);
  registerFileSourceRoutes(options);
  registerLexorderEngineRoutes(options);
}
