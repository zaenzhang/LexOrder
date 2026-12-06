import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { BillingFileDownload, FinanceLedgerResponse } from "@legalwork/types/lexorder-billing";
import { downloadBillingFile } from "../billing/client";

export type FinanceLedgerFilters = { query: string; currency: string; asOf: string };
function financeQuery(filters: FinanceLedgerFilters): string {
  const params = new URLSearchParams();
  if (filters.query.trim()) params.set("query", filters.query.trim());
  if (filters.currency) params.set("currency", filters.currency);
  if (filters.asOf) params.set("asOf", filters.asOf);
  return params.size ? "?" + params.toString() : "";
}
export function getFinanceLedger(client: LegalworkServerClient, filters: FinanceLedgerFilters, signal?: AbortSignal) {
  return client.lexorder<FinanceLedgerResponse>("/billing/finance-ledger" + financeQuery(filters), { signal });
}
export async function exportFinanceLedger(client: LegalworkServerClient, filters: FinanceLedgerFilters): Promise<void> {
  downloadBillingFile(await client.lexorder<BillingFileDownload>("/billing/finance-ledger/export" + financeQuery(filters)));
}
