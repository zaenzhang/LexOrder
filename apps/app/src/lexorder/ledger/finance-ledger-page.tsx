import { t } from "@/i18n";
import { useDeferredValue, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { FinanceAging, FinanceLedgerResponse } from "@legalwork/types/lexorder-billing";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { billingQueryKey } from "../billing/client";
import { BillingError, BillingNotes, billingToday, Choice, currencyOptions, TextField } from "../billing/ui";
import { exportFinanceLedger, getFinanceLedger, type FinanceLedgerFilters } from "./finance-client";
import { financeRoute, type FinanceMatterContext } from "./finance-navigation";

const agingFields: { key: keyof FinanceAging; label: string }[] = [
  { key: "undated", label: "未约定日期" }, { key: "notDue", label: "未到期" }, { key: "days1to30", label: "逾期 1—30 天" },
  { key: "days31to60", label: "逾期 31—60 天" }, { key: "days61to90", label: "逾期 61—90 天" }, { key: "over90", label: "逾期超过 90 天" },
];

function AgingDetails({ aging }: { aging: FinanceAging }) {
  return <details className="text-xs"><summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">账龄明细</summary><dl className="mt-2 space-y-1">
    {agingFields.map(field => <div key={field.key} className="flex justify-between gap-5"><dt>{field.label}</dt><dd className="tabular-nums">{aging[field.key]}</dd></div>)}
  </dl></details>;
}

function LedgerTotals({ data }: { data: FinanceLedgerResponse }) {
  return <section className="space-y-2" aria-label="财务汇总">
    <h2 className="text-base font-medium">按币种汇总</h2>
    <div tabIndex={0} role="region" aria-label="按币种汇总的财务金额" className="min-w-0 overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
    <Table containerClassName="overflow-visible rounded-[var(--lw-radius-xl)] border border-[var(--lw-border)]">
      <TableHeader><TableRow>{["币种", "应收", "净已开票", "净已收", "已分配至应收", "未收", "未分配收款", "账龄"].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{data.totals.map(total => <TableRow key={total.currency}><TableCell>{total.currency}</TableCell>
        <TableCell>{total.receivable}</TableCell><TableCell>{total.invoiced}</TableCell><TableCell>{total.received}</TableCell>
        <TableCell>{total.allocated}</TableCell><TableCell>{total.outstanding}</TableCell><TableCell>{total.unallocated}</TableCell>
        <TableCell><AgingDetails aging={total.aging} /></TableCell></TableRow>)}</TableBody>
    </Table>
    </div>
  </section>;
}

type FinanceLedgerPageProps = { client: LegalworkServerClient; onOpenMatter?: (workspaceId: string, context: FinanceMatterContext) => void };

function FinanceLedgerContent({ client, onOpenMatter }: FinanceLedgerPageProps) {
  const [params, setParams] = useSearchParams();
  const query = params.get("query") ?? "";
  const deferredQuery = useDeferredValue(query);
  const currency = params.get("currency") ?? "";
  const asOf = params.get("asOf") || billingToday();
  const focus = params.get("focus");
  const setFilter = (key: string, value: string) => setParams(current => {
    if (value) current.set(key, value); else current.delete(key);
    current.delete("focus");
    return current;
  }, { replace: true });
  const filters: FinanceLedgerFilters = { query: deferredQuery, currency, asOf };
  const ledger = useQuery({
    queryKey: billingQueryKey(client, "finance-ledger", deferredQuery, currency, asOf),
    queryFn: ({ signal }) => getFinanceLedger(client, filters, signal),
  });
  useEffect(() => {
    if (!focus || !ledger.data) return;
    const frame = requestAnimationFrame(() => document.getElementById("finance-row-" + focus)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [focus, ledger.data]);
  const exportFile = useMutation({ mutationFn: () => exportFinanceLedger(client, filters) });
  return <main className="min-h-0 min-w-0 flex-1 overflow-y-auto p-5 sm:p-8">
    <section className="mx-auto min-w-0 max-w-7xl space-y-5 wrap-anywhere">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="font-heading text-2xl font-semibold">{t("lexorder.billing.finance")}</h1>
          <p className="mt-2 text-sm text-[var(--lw-text-secondary)]">按案件查看应收、发票、收款和账龄。各币种分别汇总，未收按尚未分配收款的应收余额计算。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={ledger.isFetching} onClick={() => void ledger.refetch()}>{ledger.isFetching ? "正在刷新…" : "刷新"}</Button>
          <Button type="button" variant="outline" disabled={exportFile.isPending || ledger.isPending || ledger.isError}
            onClick={() => exportFile.mutate()}>{exportFile.isPending ? "正在导出…" : "导出 Excel"}</Button>
        </div>
      </header>
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <TextField label="搜索案件、案号或委托人" value={query} onChange={value => setFilter("query", value)} type="search" />
        <Choice label="币种" value={currency} options={[{ value: "", label: "全部币种" }, ...currencyOptions]} onChange={value => setFilter("currency", value)} />
        <TextField label="账龄截止日期（北京时间）" type="date" value={asOf} onChange={value => setFilter("asOf", value)} required />
      </div>
      <BillingError error={exportFile.error} />
      {exportFile.isSuccess && <p role="status" className="text-sm">上次财务台账已生成，已请求下载。</p>}
      {ledger.isPending && <p role="status">正在汇总可访问案件的财务记录…</p>}
      <BillingError error={ledger.error} retry={() => void ledger.refetch()} />
      {ledger.data && <>
        <p className="text-sm text-[var(--lw-text-secondary)]">截止 {ledger.data.asOf}，共 {ledger.data.rows.length} 条案件币种记录。净已开票扣除红冲；净已收扣除退款，未分配收款单列。</p>
        {ledger.data.issues.length > 0 && <details className="space-y-2 text-sm" open>
          <summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">有 {ledger.data.issues.length} 项读取问题，以下汇总未包含无法读取的部分</summary>
          <BillingNotes notes={ledger.data.issues.map(issue => `${issue.name}：${issue.message}`)} />
        </details>}
        {!ledger.data.rows.length ? <p role="status" className="text-sm text-[var(--lw-text-secondary)]">当前筛选下没有财务记录。可进入案件的“收费与发票”登记收费约定、应收及收款。</p> : <>
          <LedgerTotals data={ledger.data} />
          <div tabIndex={0} role="region" aria-label="案件财务明细" className="min-w-0 overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          <Table containerClassName="overflow-visible rounded-[var(--lw-radius-xl)] border border-[var(--lw-border)]" className="min-w-max">
            <TableHeader><TableRow>{["案件", "案号", "委托人", "币种", "应收", "净已开票", "净已收", "未收", "未分配收款", "最长逾期", "明细"].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{ledger.data.rows.map(row => <TableRow key={row.workspaceId + ":" + row.currency}>
              <TableCell className="max-w-60 whitespace-normal wrap-anywhere">{onOpenMatter ? <Button id={"finance-row-" + row.workspaceId + ":" + row.currency} type="button" variant="link" className="h-auto max-w-full whitespace-normal wrap-anywhere p-0 text-start" onClick={() => onOpenMatter(row.workspaceId, {
                currency: row.currency, returnTo: financeRoute({ query, currency, asOf }, row.workspaceId + ":" + row.currency),
              })}>{row.name}</Button> : row.name}</TableCell>
              <TableCell className="max-w-48 whitespace-normal wrap-anywhere">{row.caseNumber || "—"}</TableCell><TableCell className="max-w-48 whitespace-normal wrap-anywhere">{row.clientNames.join("、") || "—"}</TableCell>
              <TableCell>{row.currency}</TableCell><TableCell>{row.receivable}</TableCell><TableCell>{row.invoiced}</TableCell>
              <TableCell>{row.received}</TableCell><TableCell>{row.outstanding}</TableCell><TableCell>{row.unallocated}</TableCell>
              <TableCell>{row.overdueDays === null ? "未约定日期／无余额" : row.overdueDays > 0 ? `${row.overdueDays} 天` : "未逾期"}</TableCell>
              <TableCell className="max-w-72 whitespace-normal wrap-anywhere"><AgingDetails aging={row.aging} /><BillingNotes notes={row.notes} /></TableCell>
            </TableRow>)}</TableBody>
          </Table>
          </div>
        </>}
      </>}
    </section>
  </main>;
}

export function FinanceLedgerPage({ client, onOpenMatter }: FinanceLedgerPageProps) {
  return <FinanceLedgerContent key={client.baseUrl + ":" + client.credentialScope} client={client} onOpenMatter={onOpenMatter} />;
}
