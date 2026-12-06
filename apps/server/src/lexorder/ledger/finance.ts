import { stat } from "node:fs/promises";
import type { WorkspaceInfo } from "../../types.js";
import type { MatterFacts } from "../schema.js";
import { readLegalContext } from "../legal-context-store.js";
import { readMatterFacts } from "../matter/store.js";
import { yuanToFen } from "../calc/cn-amount.js";
import { decimal, minor } from "../billing/money.js";
import { billingAsOf, billingReconciliation, billingSnapshotAt, effectiveFapiaoAmount } from "../billing/reconciliation.js";
import { readBillingState } from "../billing/store.js";
import {
  BillingCurrencySchema, type BillingState, type FinanceAging,
  type FinanceLedgerResponse, type FinanceLedgerRow,
} from "../billing/schema.js";

type LedgerIssue = FinanceLedgerResponse["issues"][number];
const textKey = (value: string) => value.normalize("NFKC").trim().toLowerCase();
const distinct = (values: string[]) => [...new Set(values.filter(Boolean))];
const emptyAging = (): Record<keyof FinanceAging, bigint> => ({
  undated: 0n, notDue: 0n, days1to30: 0n, days31to60: 0n, days61to90: 0n, over90: 0n,
});

function agingView(aging: Record<keyof FinanceAging, bigint>): FinanceAging {
  return {
    undated: decimal(aging.undated), notDue: decimal(aging.notDue), days1to30: decimal(aging.days1to30),
    days31to60: decimal(aging.days31to60), days61to90: decimal(aging.days61to90), over90: decimal(aging.over90),
  };
}

function caseRows(workspace: WorkspaceInfo, state: BillingState, facts: MatterFacts, forum: string | null, asOf: string): FinanceLedgerRow[] {
  const snapshot = billingSnapshotAt(state, asOf);
  const reconciliation = billingReconciliation(snapshot, asOf);
  const balances = new Map(reconciliation.receivables.map(item => [item.id, item]));
  const invoiceBalances = new Map(reconciliation.fapiao.map(item => [item.id, item]));
  const arrangements = snapshot.arrangements.filter(item => item.signedOn === null || item.signedOn <= asOf);
  const assessedArrangements = new Set(snapshot.receivables.filter(item => item.voidedAt === null).map(item => item.arrangementId));
  const currencies = new Set([
    ...arrangements.map(item => item.currency), ...snapshot.receivables.map(item => item.currency),
    ...snapshot.fapiao.map(item => item.currency), ...snapshot.payments.map(item => item.currency),
  ]);
  return [...currencies].sort().map(currency => {
    const receivables = snapshot.receivables.filter(item => item.currency === currency);
    const invoices = snapshot.fapiao.filter(item => item.currency === currency);
    const payments = snapshot.payments.filter(item => item.currency === currency);
    const aging = emptyAging();
    const notes: string[] = [];
    let receivable = 0n;
    let allocated = 0n;
    let outstanding = 0n;
    let overdueDays: number | null = null;
    let receivableReviewCount = 0;
    for (const item of receivables) {
      const balance = balances.get(item.id);
      if (!balance) throw new Error("应收对账结果不完整。");
      const open = yuanToFen(balance.outstanding);
      const assigned = yuanToFen(balance.allocated);
      const amount = yuanToFen(balance.amount);
      receivable += amount;
      allocated += assigned;
      outstanding += open;
      if (assigned < 0n || assigned > amount) receivableReviewCount += 1;
      if (open === 0n) continue;
      const days = balance.overdueDays;
      if (days === null) aging.undated += open;
      else {
        overdueDays = Math.max(overdueDays ?? 0, days);
        if (days === 0) aging.notDue += open;
        else if (days <= 30) aging.days1to30 += open;
        else if (days <= 60) aging.days31to60 += open;
        else if (days <= 90) aging.days61to90 += open;
        else aging.over90 += open;
      }
    }
    const received = payments.reduce((sum, item) => sum + (item.direction === "receipt" ? 1n : -1n) * minor(item.amount), 0n);
    const invoiced = invoices.reduce((sum, item) => sum + effectiveFapiaoAmount(item), 0n);
    const invoiceReviewCount = invoices.filter(item => invoiceBalances.get(item.id)?.status === "review").length;
    if (receivableReviewCount) notes.push(`${receivableReviewCount}项应收的核销金额需要复核，余额未通过跨项目抵销隐藏差异。`);
    if (invoiceReviewCount) notes.push(`${invoiceReviewCount}张发票需重新对账（含红冲后分配超过净开票额）；实际收退款未自动改动。`);
    if (received < allocated) notes.push("净核销超过净实收，请检查原收款与退款分配。");
    if (received < 0n) notes.push("截至日期的退款超过收款，请检查收退款关联与业务日期。");
    if (aging.undated > 0n) notes.push("有未填写付款期限的应收，已单列无到期日金额，不推定逾期天数。");
    if (!receivables.length && !payments.length && !invoices.length) notes.push("已有收费约定，尚未登记应收、发票或收退款。");
    if (forum === "cn-hk") notes.push("案件法域：中国香港；所在地收费及发票规则须结合具体约定核对。");
    if (forum === null) notes.push("案件尚未选择法域。");
    notes.push("按业务日期截至统计；后续重新分配按当前记录回算，不是历史核销操作日志。");
    return {
      workspaceId: workspace.id, name: workspace.displayName?.trim() || workspace.name,
      caseNumber: facts.caseNumber,
      clientNames: distinct([
        ...receivables.filter(item => item.voidedAt === null).map(item => item.arrangementSnapshot.clientName),
        ...arrangements.filter(item => item.currency === currency && !assessedArrangements.has(item.id)).map(item => item.clientName),
      ]).sort((a, b) => a.localeCompare(b, "zh-CN")),
      currency, receivable: decimal(receivable), invoiced: decimal(invoiced), received: decimal(received),
      allocated: decimal(allocated), outstanding: decimal(outstanding), unallocated: decimal(received - allocated),
      overdueDays, aging: agingView(aging), notes,
    };
  });
}

function totalRows(rows: readonly FinanceLedgerRow[]): FinanceLedgerResponse["totals"] {
  const grouped = new Map<string, FinanceLedgerRow[]>();
  for (const row of rows) {
    const group = grouped.get(row.currency) ?? [];
    group.push(row);
    grouped.set(row.currency, group);
  }
  return [...grouped].sort(([a], [b]) => a.localeCompare(b)).map(([currency, group]) => {
    const sum = (pick: (row: FinanceLedgerRow) => string) => decimal(group.reduce((amount, row) => amount + yuanToFen(pick(row)), 0n));
    return {
      currency, receivable: sum(row => row.receivable), invoiced: sum(row => row.invoiced),
      received: sum(row => row.received), allocated: sum(row => row.allocated),
      outstanding: sum(row => row.outstanding), unallocated: sum(row => row.unallocated),
      aging: {
        undated: sum(row => row.aging.undated), notDue: sum(row => row.aging.notDue), days1to30: sum(row => row.aging.days1to30),
        days31to60: sum(row => row.aging.days31to60), days61to90: sum(row => row.aging.days61to90), over90: sum(row => row.aging.over90),
      },
    };
  });
}

export async function listFinanceLedger(
  workspaces: readonly WorkspaceInfo[],
  filters: { query?: string; currency?: string; asOf?: string } = {},
): Promise<FinanceLedgerResponse> {
  const asOf = billingAsOf(filters.asOf);
  const currency = filters.currency?.trim() ? BillingCurrencySchema.parse(filters.currency.trim().toUpperCase()) : undefined;
  const query = textKey(filters.query ?? "");
  const unique = [...new Map(workspaces.map(workspace => [workspace.id, workspace])).values()];
  const results = await Promise.all(unique.map(async (workspace): Promise<{ rows: FinanceLedgerRow[]; issues: LedgerIssue[] }> => {
    const name = workspace.displayName?.trim() || workspace.name;
    const issue = (message: string): LedgerIssue => ({ workspaceId: workspace.id, name, message });
    try {
      const directory = await stat(workspace.path);
      if (!directory.isDirectory()) return { rows: [], issues: [issue("案件目录不可用，该案未计入财务汇总。")] };
    } catch {
      return { rows: [], issues: [issue("无法访问案件目录，该案未计入财务汇总；请检查存储连接和权限。")] };
    }
    const [billing, facts, context] = await Promise.allSettled([
      readBillingState(workspace.path), readMatterFacts(workspace.path), readLegalContext(workspace.path),
    ]);
    const issues: LedgerIssue[] = [];
    if (billing.status === "rejected") issues.push(issue("无法读取账务文件，该案未计入财务汇总；请检查账务记录格式及文件权限。"));
    if (facts.status === "rejected") issues.push(issue("无法读取案件信息，该案未计入财务汇总；请检查案件信息文件。"));
    if (context.status === "rejected") issues.push(issue("无法读取案件法域，该案未计入财务汇总；请检查法域记录文件。"));
    if (billing.status !== "fulfilled" || facts.status !== "fulfilled" || context.status !== "fulfilled") return { rows: [], issues };
    try {
      const parties = facts.value.parties.map(party => party.type === "person" ? party.name : party.organizationName);
      const rows = caseRows(workspace, billing.value, facts.value, context.value.forum, asOf).filter(row => {
        if (currency && row.currency !== currency) return false;
        return !query || textKey([row.name, row.caseNumber, ...row.clientNames, ...parties].join("\n")).includes(query);
      });
      return { rows, issues };
    } catch {
      return { rows: [], issues: [issue("账务记录无法完成汇总，该案未计入合计；请检查金额、日期、核销和红冲记录。")] };
    }
  }));
  const rows = results.flatMap(result => result.rows).sort((a, b) =>
    a.name.localeCompare(b.name, "zh-CN") || a.workspaceId.localeCompare(b.workspaceId) || a.currency.localeCompare(b.currency));
  return {
    asOf, rows, totals: totalRows(rows),
    issues: results.flatMap(result => result.issues).sort((a, b) => a.workspaceId.localeCompare(b.workspaceId) || a.message.localeCompare(b.message, "zh-CN")),
  };
}
