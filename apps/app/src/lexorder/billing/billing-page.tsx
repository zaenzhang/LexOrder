import { useSearchParams, Link } from "react-router-dom";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { BillingPanel, type BillingTab } from "./billing-panel-fixui3a";
import { financeReturnRoute } from "../ledger/finance-navigation";
import { t } from "@/i18n";

function billingTab(value: string | null): BillingTab {
  return value === "receivables" || value === "fapiao" || value === "payments" ? value : "arrangements";
}

export function BillingPage({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  const [params, setParams] = useSearchParams();
  const returnTo = financeReturnRoute(params.get("financeReturn"));
  const currency = params.get("financeCurrency");
  return <main className="lw-project-page-content lw-project-page-top min-w-0 space-y-4 pb-8">
    {returnTo && <div className="flex flex-wrap items-center justify-between gap-2">
      <Button variant="outline" size="sm" nativeButton={false} render={<Link to={returnTo} />}>{t("lexorder.billing.back_finance")}</Button>
      {currency && <p className="text-sm text-muted-foreground">{t("lexorder.billing.selected_currency").replace("{currency}", currency)}</p>}
    </div>}
    <BillingPanel client={client} workspaceId={workspaceId} tab={billingTab(params.get("billingTab"))}
      onTabChange={tab => setParams(current => { current.set("billingTab", tab); return current; }, { replace: true })} />
  </main>;
}
