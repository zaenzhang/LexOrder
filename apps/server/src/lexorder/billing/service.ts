import { z } from "zod";
import { ApiError } from "../../errors.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";
import { readLegalContext } from "../legal-context-store.js";
import { readMatterFacts } from "../matter/store.js";
import { billingGuidance } from "./guidance.js";
import { renderChineseInvoice } from "./invoice-template.js";
import { decimal, sumMoney } from "./money.js";
import { billingReconciliation } from "./reconciliation.js";
import type { BillingCaseView, BillingFileDownload } from "./schema.js";
import { readBillingSettings } from "./settings.js";
import { readBillingState } from "./store.js";

export const BillingInvoiceExportSchema = z.strictObject({
  receivableIds: z.array(z.uuid()).min(1).max(1000), number: z.string().trim().max(100), date: z.iso.date(),
  clientName: z.string().trim().min(1).max(2000), clientAddress: z.string().trim().max(2000),
});

export async function readBillingCaseView(config: Pick<ServerConfig, "configPath">, workspace: WorkspaceInfo): Promise<BillingCaseView> {
  const [state, settings, legal] = await Promise.all([readBillingState(workspace.path), readBillingSettings(config), readLegalContext(workspace.path)]);
  const guidance = billingGuidance(settings.provinceCode);
  if (legal.forum !== "cn-mainland") guidance.national.notes.push(legal.forum
    ? "本案法域不是中国内地；这里展示内地收费参考，具体适用性请另行核对。"
    : "本案尚未设置法域；这里展示内地收费参考，不能由界面语言推断适用法。");
  return { state, settings, guidance, reconciliation: billingReconciliation(state) };
}

export async function exportBillingInvoice(config: Pick<ServerConfig, "configPath">, workspace: WorkspaceInfo, input: unknown): Promise<BillingFileDownload> {
  const request = BillingInvoiceExportSchema.parse(input);
  if (new Set(request.receivableIds).size !== request.receivableIds.length) throw new ApiError(400, "billing_invoice_duplicates", "同一应收请只选择一次。");
  const [state, settings, facts] = await Promise.all([readBillingState(workspace.path), readBillingSettings(config), readMatterFacts(workspace.path)]);
  const selected = request.receivableIds.map(id => {
    const item = state.receivables.find(value => value.id === id && !value.voidedAt);
    if (!item) throw new ApiError(404, "billing_invoice_receivable", "部分应收记录不存在或已更正，请刷新。");
    return item;
  });
  const currency = selected[0].currency;
  if (selected.some(item => item.currency !== currency)) throw new ApiError(400, "billing_invoice_currency", "一张账单请只选择同一币种的应收。");
  const clientName = selected[0].arrangementSnapshot.clientName;
  if (selected.some(item => item.arrangementSnapshot.clientName !== clientName) || request.clientName !== clientName)
    throw new ApiError(400, "billing_invoice_client", "一张账单请只选择同一委托人的应收，并使用收费约定中的委托人抬头。");
  if (!settings.firmName || !settings.accountName || !settings.bankName || !settings.bankAccount)
    throw new ApiError(400, "billing_invoice_settings", "请先在计费设置中填写律所抬头和收款账户。");
  const bytes = await renderChineseInvoice({
    number: request.number, date: request.date, firmName: settings.firmName, clientName: request.clientName,
    clientAddress: request.clientAddress, caseName: [workspace.displayName || workspace.name, facts.caseNumber].filter(Boolean).join(" · "),
    currency, accountName: settings.accountName, bankName: settings.bankName, bankAccount: settings.bankAccount,
    lines: selected.map(item => ({ date: item.issuedOn, description: item.description, amount: item.amount })),
    totalAmount: decimal(sumMoney(selected.map(item => item.amount))),
  });
  return { filename: `法律服务账单-${request.date}.docx`, contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", base64: bytes.toString("base64") };
}

