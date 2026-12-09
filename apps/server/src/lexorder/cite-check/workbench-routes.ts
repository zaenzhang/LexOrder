import { z } from "zod";
import { ApiError } from "../../errors.js";
import { announceSyncChange } from "../../app-sync-events.js";
import { scheduleProjectSync } from "../../project-sync.js";
import type { RequestContext } from "../../routes/registry.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { renderFileSourcePage } from "../file-source-page.js";
import { exportCiteWorkbench, markCiteWorkbenchRow, readCiteWorkbench, runCiteWorkbench } from "./workbench-service.js";
import { listWorkbenchHistory, readWorkbenchArchiveFile, readWorkbenchReport } from "./workbench-store.js";
import { attachWorkbenchSource, findWorkbenchSources, getWorkbenchResearch, getWorkbenchSource, recordWorkbenchLookup, saveWorkbenchReview } from "./workbench-research.js";
import { readTauriCitation, readTauriHistory, readTauriMaterial, saveTauriEntry, previewTauriPin, registerTauriCitations, bindTauriSource, saveTauriReadingLayout, readTauriExport } from "./tauri/service.js";
import { writeCiteReport } from "./tauri/export.js";
import { listCiteSavedExports, readCiteSavedExport, saveCiteExport } from "./tauri/export-store.js";
import {
  CITE_WORKBENCH_MAX_REQUEST_BYTES, CiteWorkbenchInputSchema, CiteCheckLawyerMarkInputSchema,
  CiteWorkbenchExportQuerySchema, CiteWorkbenchSourceInputSchema, CiteWorkbenchLookupInputSchema, CiteWorkbenchReviewInputSchema, type CiteCheckActorIdentity,
} from "./workbench-schema.js";

type CiteRoute = (method: "GET" | "POST" | "PUT", suffix: string,
  action: (ctx: RequestContext, workspace: WorkspaceInfo, sessionId: string) => Promise<unknown>) => void;
type Input = <T extends z.ZodType>(ctx: RequestContext, schema: T, maxBytes?: number) => Promise<z.output<T>>;
const querySchema = z.strictObject({ reportId: z.uuid(), sourceId: z.uuid().optional(),
  page: z.coerce.number().int().positive().optional(), quote: z.string().max(64_000).optional() });
function query(ctx: RequestContext) {
  const parsed = querySchema.safeParse(Object.fromEntries(ctx.url.searchParams));
  if (!parsed.success) throw new ApiError(400, "lexorder_cite_workbench_query", "请选择本报告的原件、来源和有效页码。", { issues: parsed.error.issues });
  return parsed.data;
}
/** Uses the owning route's existing case/session authorization and write gates. */
export function registerCiteWorkbenchRoutes({ route: register, input, config }: { route: CiteRoute; input: Input; config: ServerConfig }) {
  const route: CiteRoute = (method, suffix, action) => register(method, suffix, async (ctx, workspace, sessionId) => {
    try { return await action(ctx, workspace, sessionId); }
    catch (error) {
      if (error instanceof z.ZodError) throw new ApiError(400, "lexorder_cite_workbench_input", "核引请求或选区格式不正确，请重新选择。", { issues: error.issues });
      throw error;
    }
  });
  const actor = (ctx: RequestContext) => ctx.agentAccess ? "assistant" : "lawyer";
  const identity = (ctx: RequestContext): CiteCheckActorIdentity | undefined => ctx.agentAccess
    ? { type: "agent", sessionId: ctx.agentAccess.sessionId, clientId: ctx.actor?.clientId, scope: ctx.actor?.scope }
    : ctx.actor ? { type: ctx.actor.type, clientId: ctx.actor.clientId, scope: ctx.actor.scope } : undefined;
  const changed = () => { announceSyncChange(config, "projects"); scheduleProjectSync(config, 500); };
  const writable = (ctx: RequestContext) => !config.readOnly && ctx.actor?.scope !== "viewer";
  route("GET", "/workbench", (ctx, workspace, sessionId) => readCiteWorkbench(workspace, sessionId, ctx.url.searchParams.get("reportId") ?? undefined));
  route("GET", "/workbench/history", (_ctx, workspace, sessionId) => listWorkbenchHistory(workspace, sessionId));
  route("GET", "/workbench/tauri/history", async (ctx, workspace, sessionId) => ({ ...await readTauriHistory(workspace, sessionId), canWrite: writable(ctx) }));
  route("GET", "/workbench/tauri/material", (ctx, workspace, sessionId) => {
    const parsed = z.strictObject({ reportId: z.uuid(), documentId: z.string().min(1).max(512) }).parse(Object.fromEntries(ctx.url.searchParams));
    return readTauriMaterial(workspace, sessionId, parsed.reportId, parsed.documentId);
  });
  route("GET", "/workbench/tauri", async (ctx, workspace, sessionId) => {
    const parsed = z.strictObject({ reportId: z.uuid(), citation: z.uuid().optional(), revision: z.coerce.number().int().positive().transform(String).optional(), view: z.enum(["runs", "marks", "reading-scope"]).optional() }).parse(Object.fromEntries(ctx.url.searchParams));
    const result = await readTauriCitation(workspace, sessionId, parsed.reportId, parsed);
    return { ...result, canWrite: writable(ctx), canConfirm: writable(ctx) };
  });
  const writers: { suffix: string; action: (...args: Parameters<typeof saveTauriEntry>) => Promise<unknown> }[] = [{ suffix: "save", action: saveTauriEntry }, { suffix: "register", action: registerTauriCitations }, { suffix: "bind", action: bindTauriSource }];
  for (const { suffix, action } of writers) {
    route("POST", `/workbench/tauri/${suffix}`, async (ctx, workspace, sessionId) => {
      const body = await input(ctx, z.strictObject({ reportId: z.uuid(), value: z.unknown() }), CITE_WORKBENCH_MAX_REQUEST_BYTES);
      const result = await action(workspace, sessionId, body.reportId, body.value, actor(ctx), identity(ctx)); changed(); return result;
    });
  }
  route("POST", "/workbench/tauri/pin", async (ctx, workspace, sessionId) => {
    const body = await input(ctx, z.strictObject({ reportId: z.uuid(), value: z.unknown() }), 32 * 1024);
    return previewTauriPin(workspace, sessionId, body.reportId, body.value);
  });
  route("POST", "/workbench/tauri/layout", async (ctx, workspace, sessionId) => {
    const body = await input(ctx, z.strictObject({ reportId: z.uuid(), value: z.unknown() }), CITE_WORKBENCH_MAX_REQUEST_BYTES);
    const result = await saveTauriReadingLayout(workspace, sessionId, body.reportId, body.value); changed(); return result;
  });
  route("GET", "/workbench/tauri/export", async (ctx, workspace, sessionId) => {
    const { reportId, format } = z.strictObject({ reportId: z.uuid(), format: z.enum(["docx", "csv", "xlsx"]) }).parse(Object.fromEntries(ctx.url.searchParams));
    const result = await readWorkbenchReport(workspace, sessionId, reportId);
    if (!result) throw new ApiError(404, "lexorder_cite_workbench_report", "找不到本报告。");
    if (format === "xlsx") return exportCiteWorkbench(workspace, sessionId, { documentId: result.document.id, reportId, format });
    const saved = await readTauriExport(workspace, sessionId, reportId);
    const bytes = await writeCiteReport(saved.snapshot, format, saved);
    return { fileName: `${result.document.title.replace(/\.[^.]+$/u, "")}-核引报告.${format}`, mimeType: format === "csv" ? "text/csv;charset=utf-8" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document", base64: Buffer.from(bytes).toString("base64") };
  });
  route("GET", "/workbench/tauri/exports", (_ctx, workspace, sessionId) => listCiteSavedExports(workspace, sessionId));
  route("GET", "/workbench/tauri/exports/:exportId", (ctx, workspace, sessionId) => readCiteSavedExport(workspace, sessionId, z.uuid().parse(ctx.params.exportId)));
  route("POST", "/workbench/tauri/export", async (ctx, workspace, sessionId) => {
    const body = await input(ctx, z.strictObject({ reportId: z.uuid(), format: z.enum(["docx", "csv", "xlsx"]) }), 32 * 1024);
    const result = await saveCiteExport(workspace, sessionId, body.reportId, body.format, identity(ctx)); changed(); return result;
  });
  route("POST", "/workbench", async (ctx, workspace, sessionId) => {
    const result = await runCiteWorkbench(workspace, sessionId, await input(ctx, CiteWorkbenchInputSchema, CITE_WORKBENCH_MAX_REQUEST_BYTES), ctx.request.signal, actor(ctx), identity(ctx), config);
    changed(); return result;
  });
  route("PUT", "/workbench/rows/:rowId", async (ctx, workspace, sessionId) => {
    const result = await markCiteWorkbenchRow(workspace, sessionId, ctx.params.rowId, await input(ctx, CiteCheckLawyerMarkInputSchema, 32 * 1024), actor(ctx), identity(ctx));
    changed(); return result;
  });
  route("GET", "/workbench/export", (ctx, workspace, sessionId) => {
    const parsed = CiteWorkbenchExportQuerySchema.safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!parsed.success) throw new ApiError(400, "lexorder_cite_workbench_export_input", "请选择本报告和 Word 或 Excel 格式。", { issues: parsed.error.issues });
    return exportCiteWorkbench(workspace, sessionId, parsed.data);
  });
  route("GET", "/workbench/research", (ctx, workspace, sessionId) => getWorkbenchResearch(workspace, sessionId, query(ctx).reportId));
  route("GET", "/workbench/sources/:sourceId", (ctx, workspace, sessionId) => getWorkbenchSource(workspace, sessionId, query(ctx).reportId, ctx.params.sourceId));
  route("GET", "/workbench/rows/:rowId/find-sources", (ctx, workspace, sessionId) => findWorkbenchSources(workspace, sessionId, query(ctx).reportId, ctx.params.rowId));
  route("POST", "/workbench/sources", async (ctx, workspace, sessionId) => {
    const result = await attachWorkbenchSource(workspace, sessionId, await input(ctx, CiteWorkbenchSourceInputSchema, CITE_WORKBENCH_MAX_REQUEST_BYTES), actor(ctx), ctx.request.signal, identity(ctx));
    changed(); return result;
  });
  route("POST", "/workbench/lookups", async (ctx, workspace, sessionId) => {
    const result = await recordWorkbenchLookup(workspace, sessionId, await input(ctx, CiteWorkbenchLookupInputSchema, 32 * 1024), actor(ctx), identity(ctx));
    changed(); return result;
  });
  route("PUT", "/workbench/rows/:rowId/review", async (ctx, workspace, sessionId) => {
    const result = await saveWorkbenchReview(workspace, sessionId, ctx.params.rowId, await input(ctx, CiteWorkbenchReviewInputSchema, 32 * 1024), actor(ctx), identity(ctx));
    changed(); return result;
  });
  route("GET", "/workbench/archive", async (ctx, workspace, sessionId) => {
    const selected = query(ctx);
    const result = await readWorkbenchReport(workspace, sessionId, selected.reportId);
    if (!result) throw new ApiError(404, "lexorder_cite_workbench_report", "找不到本报告。");
    const archive = selected.sourceId
      ? (await getWorkbenchResearch(workspace, sessionId, selected.reportId)).sources.find(source => source.id === selected.sourceId)?.archive
      : result.inputArchive;
    if (!archive) throw new ApiError(404, "lexorder_cite_workbench_original_missing", "此报告未保存所选原件；当前文书不能代替原版本。");
    const file = await readWorkbenchArchiveFile(workspace, sessionId, selected.reportId, archive);
    if (selected.page !== undefined) {
      if (archive.kind !== "pdf") throw new ApiError(400, "lexorder_cite_workbench_page_kind", "仅 PDF 原件支持物理页预览。");
      return { ...file, preview: await renderFileSourcePage(Buffer.from(file.base64, "base64"), selected.page, selected.quote, ctx.request.signal) };
    }
    return file;
  });
}
