import { t } from "@/i18n";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { billingQueryKey, getBillingCase } from "./client";
import { FeeArrangementsPanel } from "./fee-arrangement-editor";
import { FeeAssessmentPanel } from "./fee-assessment-panel";
import { FapiaoPanel } from "./fapiao-panel";
import { PaymentsPanel } from "./payments-panel";
import { BillingError } from "./ui";

type BillingTab = "arrangements" | "receivables" | "fapiao" | "payments";
const tabs: { value: BillingTab; label: string }[] = [
  { value: "arrangements", label: "收费约定" }, { value: "receivables", label: "应收与账单" },
  { value: "fapiao", label: "开票登记" }, { value: "payments", label: "收款与对账" },
];

function BillingWorkspace({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  const [active, setActive] = useState<BillingTab>("arrangements");
  const queryClient = useQueryClient();
  const billing = useQuery({ queryKey: billingQueryKey(client, "case", workspaceId), queryFn: ({ signal }) => getBillingCase(client, workspaceId, signal) });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: billingQueryKey(client, "finance-ledger") });
    await billing.refetch();
  };
  return <section className="min-w-0 space-y-4 wrap-anywhere" aria-label="案件收费管理">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-heading text-xl font-semibold">{t("lexorder.billing.title")}</h2><p className="mt-1 text-sm text-[var(--lw-text-secondary)]">从收费约定登记应收，再核对发票与实际收款。</p></div>
      <Button type="button" variant="outline" disabled={billing.isFetching} onClick={() => void billing.refetch()}>{billing.isFetching ? "正在刷新…" : "刷新账务"}</Button>
    </header>
    <nav className="flex flex-wrap gap-2" aria-label="收费管理页面">{tabs.map(tab => <Button key={tab.value} type="button" variant="choice"
      aria-pressed={active === tab.value} onClick={() => setActive(tab.value)}>{tab.label}</Button>)}</nav>
    {billing.isPending && <p role="status">正在加载本案收费记录…</p>}
    <BillingError error={billing.error} retry={() => void billing.refetch()} />
    {billing.data && <>
      {active === "arrangements" && <FeeArrangementsPanel client={client} workspaceId={workspaceId} view={billing.data} onSaved={refresh} />}
      {active === "receivables" && <FeeAssessmentPanel client={client} workspaceId={workspaceId} view={billing.data} onSaved={refresh} />}
      {active === "fapiao" && <FapiaoPanel client={client} workspaceId={workspaceId} view={billing.data} onSaved={refresh} />}
      {active === "payments" && <PaymentsPanel client={client} workspaceId={workspaceId} view={billing.data} onSaved={refresh} />}
    </>}
  </section>;
}

export function BillingPanel({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  return <BillingWorkspace key={client.baseUrl + ":" + client.credentialScope + ":" + workspaceId} client={client} workspaceId={workspaceId} />;
}
