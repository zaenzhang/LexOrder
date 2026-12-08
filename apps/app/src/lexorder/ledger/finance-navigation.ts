import type { FinanceLedgerFilters } from "./finance-client";

export type FinanceMatterContext = { currency: string; returnTo: string };

export function financeRoute(filters: FinanceLedgerFilters, focus?: string) {
  const params = new URLSearchParams({ lexorder: "finance" });
  if (filters.query) params.set("query", filters.query);
  if (filters.currency) params.set("currency", filters.currency);
  if (filters.asOf) params.set("asOf", filters.asOf);
  if (focus) params.set("focus", focus);
  return "/home?" + params.toString();
}

/** Only the local finance page can be a drill-down return destination. */
export function financeReturnRoute(value: string | null) {
  if (!value?.startsWith("/home?")) return null;
  const params = new URLSearchParams(value.slice(6));
  if (params.get("lexorder") !== "finance") return null;
  return financeRoute({ query: params.get("query") ?? "", currency: params.get("currency") ?? "", asOf: params.get("asOf") ?? "" }, params.get("focus") ?? undefined);
}
