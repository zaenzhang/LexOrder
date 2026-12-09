import { z } from "zod";
import { ApiError } from "../../errors.js";
import { addRoute, type RequestContext, type Route } from "../../routes/registry.js";
import type { ServerConfig, TokenScope, WorkspaceInfo } from "../../types.js";
import { listFinanceLedger } from "../ledger/finance.js";
import { exportFinanceLedgerXlsx } from "../ledger/finance-export-xlsx.js";
import { calculateContingency } from "./contingency.js";
import { assessFeeArrangement, previewFeeArrangement, saveFeeArrangement, voidBillingReceivable } from "./fee-arrangements.js";
import { recordFapiaoAction, requestFapiao } from "./fapiao.js";
import { CHINESE_INVOICE_TEMPLATE } from "./invoice-template.js";
import { reconcileBillingPayment, recordBillingPayment } from "./reconciliation.js";
import {
  BillingCurrencySchema, BillingPaymentInputSchema, BillingReconcileInputSchema, BillingSettingsSchema,
  ContingencyCalculationInputSchema, FeeAssessmentInputSchema, FapiaoActionInputSchema, FapiaoRequestInputSchema, SaveFeeArrangementSchema,
} from "./schema.js";
import { BillingInvoiceExportSchema, exportBillingInvoice, readBillingCaseView } from "./service.js";
import { configureBillingSettings, readBillingSettings, writeBillingSettings } from "./settings.js";
import { VoidBillingReceivableSchema } from "./tools.js";
import { creditBillingReceivable, terminateFeeArrangement, voidBillingReceivableCredit } from "./adjustments.js";
import { CreditReceivableSchema, TerminateFeeArrangementSchema, VoidReceivableCreditSchema } from "./schema.js";

type BillingRouteOptions = {
  routes: Route[]; config: ServerConfig;
  listP6Workspaces: (ctx: RequestContext) => Promise<WorkspaceInfo[]>;
  jsonResponse: (data: unknown, status?: number) => Response;
  readJsonBodyLimited: (request: Request, maxBytes: number) => Promise<Record<string, unknown>>;
  ensureWritable: (config: ServerConfig) => void;
  requireClientScope: (ctx: RequestContext, scope: TokenScope) => void;
  onBillingChanged?: () => void;
};

/** Mount from routes/lexorder.ts; all existing visibility, session and write scopes remain in force. */
export function registerP8BillingRoutes(options: BillingRouteOptions): void {
  const { config, routes } = options;
  configureBillingSettings(config);
  const body = async <T extends z.ZodType>(ctx: RequestContext, schema: T): Promise<z.output<T>> => {
    const result = schema.safeParse(await options.readJsonBodyLimited(ctx.request, 1024 * 1024));
    if (!result.success) throw new ApiError(400, "billing_input", result.error.issues[0]?.message ?? "请核对计费输入。", { issues: result.error.issues });
    return result.data;
  };
  const register = (method: "GET" | "POST" | "PUT", suffix: string, action: (ctx: RequestContext) => Promise<unknown>, flags: { readOnly?: boolean; settings?: boolean } = {}) => {
    addRoute(routes, method, "/lexorder" + suffix, flags.settings ? "host-token" : "client", async ctx => {
      options.requireClientScope(ctx, flags.settings ? "owner" : method === "GET" || flags.readOnly ? "viewer" : "collaborator");
      if (flags.settings && (ctx.agentAccess || ctx.actor?.type !== "host")) throw new ApiError(403, "billing_settings_scope", "请在律所后台设置中修改计费设置。");
      if (method !== "GET" && !flags.readOnly) options.ensureWritable(config);
      const result = await action(ctx);
      if (method !== "GET" && !flags.readOnly) options.onBillingChanged?.();
      const response = options.jsonResponse(result);
      response.headers.set("Cache-Control", "no-store");
      return response;
    });
  };
  const visible = async (ctx: RequestContext) => {
    const workspaces = await options.listP6Workspaces(ctx);
    return ctx.agentAccess ? workspaces.filter(item => item.id === ctx.agentAccess?.workspace?.id) : workspaces;
  };
  const currentCase = async (ctx: RequestContext) => {
    const workspace = (await visible(ctx)).find(item => item.id === ctx.params.id);
    if (!workspace) throw new ApiError(404, "billing_case_missing", "找不到可访问的案件。");
    return workspace;
  };
  const filters = (ctx: RequestContext) => {
    const schema = z.strictObject({ query: z.string().max(500).optional(), currency: BillingCurrencySchema.optional(), asOf: z.iso.date().optional() });
    const result = schema.safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!result.success) throw new ApiError(400, "billing_filters", "请核对台账筛选日期和币种。");
    return result.data;
  };
  register("GET", "/billing/settings", () => readBillingSettings(config));
  register("PUT", "/billing/settings", async ctx => writeBillingSettings(config, await body(ctx, BillingSettingsSchema)), { settings: true });
  register("GET", "/billing/templates", async () => ({ templates: [CHINESE_INVOICE_TEMPLATE] }));
  register("GET", "/billing/finance-ledger", async ctx => listFinanceLedger(await visible(ctx), filters(ctx)));
  register("GET", "/billing/finance-ledger/export", async ctx => exportFinanceLedgerXlsx(await listFinanceLedger(await visible(ctx), filters(ctx))));
  register("GET", "/workspaces/:id/billing/finance-ledger", async ctx => listFinanceLedger([await currentCase(ctx)], filters(ctx)));
  register("GET", "/workspaces/:id/billing", async ctx => readBillingCaseView(config, await currentCase(ctx)));
  register("POST", "/workspaces/:id/billing/arrangements", async ctx => saveFeeArrangement((await currentCase(ctx)).path, await body(ctx, SaveFeeArrangementSchema)));
  register("POST", "/workspaces/:id/billing/arrangements/terminate", async ctx => terminateFeeArrangement((await currentCase(ctx)).path, await body(ctx, TerminateFeeArrangementSchema)));
  register("POST", "/workspaces/:id/billing/receivables/credit", async ctx => creditBillingReceivable((await currentCase(ctx)).path, await body(ctx, CreditReceivableSchema)));
  register("POST", "/workspaces/:id/billing/receivables/credit/void", async ctx => voidBillingReceivableCredit((await currentCase(ctx)).path, await body(ctx, VoidReceivableCreditSchema)));
  register("POST", "/workspaces/:id/billing/quote", async ctx => previewFeeArrangement((await currentCase(ctx)).path, await body(ctx, FeeAssessmentInputSchema), (await readBillingSettings(config)).provinceCode), { readOnly: true });
  register("POST", "/workspaces/:id/billing/assess", async ctx => assessFeeArrangement((await currentCase(ctx)).path, await body(ctx, FeeAssessmentInputSchema), (await readBillingSettings(config)).provinceCode));
  register("POST", "/workspaces/:id/billing/contingency", async ctx => { await currentCase(ctx); return calculateContingency(await body(ctx, ContingencyCalculationInputSchema)); }, { readOnly: true });
  register("POST", "/workspaces/:id/billing/receivables/void", async ctx => voidBillingReceivable((await currentCase(ctx)).path, await body(ctx, VoidBillingReceivableSchema)));
  register("POST", "/workspaces/:id/billing/fapiao", async ctx => requestFapiao((await currentCase(ctx)).path, await body(ctx, FapiaoRequestInputSchema)));
  register("POST", "/workspaces/:id/billing/fapiao/action", async ctx => recordFapiaoAction((await currentCase(ctx)).path, await body(ctx, FapiaoActionInputSchema)));
  register("POST", "/workspaces/:id/billing/payments", async ctx => recordBillingPayment((await currentCase(ctx)).path, await body(ctx, BillingPaymentInputSchema)));
  register("PUT", "/workspaces/:id/billing/reconciliation", async ctx => reconcileBillingPayment((await currentCase(ctx)).path, await body(ctx, BillingReconcileInputSchema)));
  register("POST", "/workspaces/:id/billing/invoice", async ctx => exportBillingInvoice(config, await currentCase(ctx), await body(ctx, BillingInvoiceExportSchema)), { readOnly: true });
}
