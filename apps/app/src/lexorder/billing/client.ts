import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type {
  BillingCaseView, BillingFileDownload, BillingPaymentInput, BillingReconcileInput, BillingSettings, BillingState,
  FapiaoActionInput, FapiaoRequestInput, FeeAssessmentInput, FeeQuote, SaveFeeArrangement,
  CreditReceivable, TerminateFeeArrangement, VoidReceivableCredit,
} from "@legalwork/types/lexorder-billing";

export const billingQueryKey = (client: LegalworkServerClient, ...parts: string[]) =>
  ["lexorder-p8", client.baseUrl, client.credentialScope, ...parts];
const casePath = (workspaceId: string) => "/workspaces/" + encodeURIComponent(workspaceId) + "/billing";

export const getBillingSettings = (client: LegalworkServerClient, signal?: AbortSignal) =>
  client.lexorder<BillingSettings>("/billing/settings", { signal });
export const saveBillingSettings = (client: LegalworkServerClient, body: BillingSettings) =>
  client.lexorder<BillingSettings>("/billing/settings", { method: "PUT", body });
export const getBillingCase = (client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) =>
  client.lexorder<BillingCaseView>(casePath(workspaceId), { signal });
export const saveFeeArrangement = (client: LegalworkServerClient, workspaceId: string, body: SaveFeeArrangement) =>
  client.lexorder<BillingState>(casePath(workspaceId) + "/arrangements", { method: "POST", body });
export const terminateFeeArrangement = (client: LegalworkServerClient, workspaceId: string, body: TerminateFeeArrangement) =>
  client.lexorder<BillingState>(casePath(workspaceId) + "/arrangements/terminate", { method: "POST", body });
export const creditReceivable = (client: LegalworkServerClient, workspaceId: string, body: CreditReceivable) =>
  client.lexorder<BillingState>(casePath(workspaceId) + "/receivables/credit", { method: "POST", body });
export const voidReceivableCredit = (client: LegalworkServerClient, workspaceId: string, body: VoidReceivableCredit) =>
  client.lexorder<BillingState>(casePath(workspaceId) + "/receivables/credit/void", { method: "POST", body });
export const quoteFee = (client: LegalworkServerClient, workspaceId: string, body: FeeAssessmentInput) =>
  client.lexorder<FeeQuote>(casePath(workspaceId) + "/quote", { method: "POST", body });
export const assessFee = (client: LegalworkServerClient, workspaceId: string, body: FeeAssessmentInput) =>
  client.lexorder<BillingState>(casePath(workspaceId) + "/assess", { method: "POST", body });
export const voidReceivable = (client: LegalworkServerClient, workspaceId: string, body: { expectedRevision: number; id: string; reason: string }) =>
  client.lexorder<BillingState>(casePath(workspaceId) + "/receivables/void", { method: "POST", body });
export const requestFapiao = (client: LegalworkServerClient, workspaceId: string, body: FapiaoRequestInput) =>
  client.lexorder<BillingState>(casePath(workspaceId) + "/fapiao", { method: "POST", body });
export const actOnFapiao = (client: LegalworkServerClient, workspaceId: string, body: FapiaoActionInput) =>
  client.lexorder<BillingState>(casePath(workspaceId) + "/fapiao/action", { method: "POST", body });
export const recordPayment = (client: LegalworkServerClient, workspaceId: string, body: BillingPaymentInput) =>
  client.lexorder<BillingState>(casePath(workspaceId) + "/payments", { method: "POST", body });
export const reconcilePayment = (client: LegalworkServerClient, workspaceId: string, body: BillingReconcileInput) =>
  client.lexorder<BillingState>(casePath(workspaceId) + "/reconciliation", { method: "PUT", body });

export function downloadBillingFile(file: BillingFileDownload): void {
  const bytes = Uint8Array.from(atob(file.base64), character => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: file.contentType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export async function exportBillingInvoice(client: LegalworkServerClient, workspaceId: string, body: {
  receivableIds: string[]; number: string; date: string; clientName: string; clientAddress: string;
}): Promise<void> {
  downloadBillingFile(await client.lexorder<BillingFileDownload>(casePath(workspaceId) + "/invoice", { method: "POST", body }));
}
