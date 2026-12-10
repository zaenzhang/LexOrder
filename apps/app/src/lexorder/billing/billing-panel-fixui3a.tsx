import { billingText as c, useBillingLocale } from "./billing-copy";
import { t } from "@/i18n";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { billingQueryKey, getBillingCase } from "./client";
import { FeeArrangementsPanel } from "./fee-arrangement-editor-fixui3a";
import { FeeAssessmentPanel } from "./fee-assessment-panel-fixui3a";
import { FapiaoPanel } from "./fapiao-panel-fixui3a";
import { useJurisdictionProfile } from "../jurisdiction-profile-client";
import { PaymentsPanel } from "./payments-panel-fixui3a";
import { BillingError } from "./ui";

export type BillingTab = "arrangements" | "receivables" | "fapiao" | "payments";
const tabs: { value: BillingTab; label: string }[] = [
  { value: "arrangements", get label() { return c("收费约定"); } }, { value: "receivables", get label() { return c("应收与账单"); } },
  { value: "fapiao", get label() { return c("开票登记"); } }, { value: "payments", get label() { return c("收款与对账"); } },
];

function BillingWorkspace({ client, workspaceId, tab, onTabChange }: BillingPanelProps) {
  useBillingLocale();
  const [selected, setSelected] = useState<BillingTab>("arrangements");
  const active = tab ?? selected;
  const [visited, setVisited] = useState<BillingTab[]>([active]);
  function selectTab(tab: BillingTab) {
    setVisited(current => current.includes(tab) ? current : [...current, tab]);
    setSelected(tab);
    onTabChange?.(tab);
  }
  // Tax invoice registration follows the firm's region, not the matter's forum: it is the firm that issues them.
  const invoices = useJurisdictionProfile(client).data?.practice.projectEntries?.includes("fee-reference") ?? false;
  const queryClient = useQueryClient();
  const billing = useQuery({ queryKey: billingQueryKey(client, "case", workspaceId), queryFn: ({ signal }) => getBillingCase(client, workspaceId, signal) });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: billingQueryKey(client, "finance-ledger") });
    const refreshed = await billing.refetch();
    if (refreshed.isError) throw refreshed.error;
  };
  return <section className="min-w-0 space-y-4 wrap-anywhere" aria-label={c("案件收费管理")}>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-heading text-xl font-semibold">{t("lexorder.billing.title")}</h2><p className="mt-1 text-sm text-[var(--lw-text-secondary)]">{c("从收费约定登记应收，再核对发票与实际收款。")}</p></div>
      <Button type="button" variant="outline" disabled={billing.isFetching} onClick={() => void billing.refetch()}>{billing.isFetching ? c("正在刷新…") : c("刷新账务")}</Button>
    </header>
    <nav className="flex flex-wrap gap-2" aria-label={c("收费管理页面")}>{tabs.filter(tab => invoices || tab.value !== "fapiao").map(tab => <Button key={tab.value} type="button" variant="choice"
      aria-pressed={active === tab.value} onClick={() => selectTab(tab.value)}>{tab.label}</Button>)}</nav>
    {billing.isPending && <p role="status">{c("正在加载本案收费记录…")}</p>}
    <BillingError error={billing.error} retry={() => void billing.refetch()} />
    {billing.data && <>
      {(active === "arrangements" || visited.includes("arrangements")) && <div hidden={active !== "arrangements"}>
        <FeeArrangementsPanel client={client} workspaceId={workspaceId} view={billing.data} onSaved={refresh} />
      </div>}
      {(active === "receivables" || visited.includes("receivables")) && <div hidden={active !== "receivables"}>
        <FeeAssessmentPanel client={client} workspaceId={workspaceId} view={billing.data} onSaved={refresh} />
      </div>}
      {invoices && (active === "fapiao" || visited.includes("fapiao")) && <div hidden={active !== "fapiao"}>
        <FapiaoPanel client={client} workspaceId={workspaceId} view={billing.data} onSaved={refresh} />
      </div>}
      {(active === "payments" || visited.includes("payments")) && <div hidden={active !== "payments"}>
        <PaymentsPanel client={client} workspaceId={workspaceId} view={billing.data} onSaved={refresh} />
      </div>}
    </>}
  </section>;
}

type BillingPanelProps = { client: LegalworkServerClient; workspaceId: string; tab?: BillingTab; onTabChange?: (tab: BillingTab) => void };

export function BillingPanel(props: BillingPanelProps) {
  return <BillingWorkspace key={JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId])} {...props} />;
}
