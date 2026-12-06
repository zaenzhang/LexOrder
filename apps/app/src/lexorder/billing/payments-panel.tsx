import { useEffect, useRef, useState, type RefObject } from "react";
import { useMutation } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { BillingCaseView, BillingPayment, BillingSettings } from "@legalwork/types/lexorder-billing";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { reconcilePayment, recordPayment } from "./client";
import { allocationValues, AllocationFields, BillingError, BillingSection, billingToday, Choice, currencyOptions, moneyText, NotesField, TextField, useBillingRequestId } from "./ui";

function paymentTargets(view: BillingCaseView, currency: string, original?: BillingPayment, editing?: BillingPayment) {
  return {
    receivables: view.state.receivables.filter(item => item.currency === currency &&
      (original ? original.receivables.some(allocation => allocation.targetId === item.id) : !item.voidedAt || editing?.receivables.some(allocation => allocation.targetId === item.id)))
      .map(item => ({ id: item.id, label: item.description + (item.voidedAt ? "（已作废）" : ""), amount: item.amount })),
    fapiao: currency === "CNY" ? view.state.fapiao.filter(item => original ? original.fapiao.some(allocation => allocation.targetId === item.id)
      : item.status === "issued" || item.status === "red" || editing?.fapiao.some(allocation => allocation.targetId === item.id))
      .map(item => ({ id: item.id, label: `${item.request.buyerTitle} ${item.number || "待开号码"}`,
        amount: view.reconciliation.fapiao.find(row => row.id === item.id)?.issued ?? item.amount })) : [],
  };
}

function PaymentForm({ client, workspaceId, view, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; onSaved: () => Promise<void>;
}) {
  const [direction, setDirection] = useState<"receipt" | "refund">("receipt");
  const [refundId, setRefundId] = useState("");
  const [selectedCurrency, setCurrency] = useState<BillingSettings["defaultCurrency"]>(view.settings.defaultCurrency);
  const [amount, setAmount] = useState("");
  const [receivedOn, setReceivedOn] = useState(billingToday());
  const [payer, setPayer] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [receivableAmounts, setReceivableAmounts] = useState<Record<string, string>>({});
  const [invoiceAmounts, setInvoiceAmounts] = useState<Record<string, string>>({});
  const requestId = useBillingRequestId();
  const receipts = view.state.payments.filter(item => item.direction === "receipt");
  const original = direction === "refund" ? receipts.find(item => item.id === refundId) : undefined;
  const currency = original?.currency ?? selectedCurrency;
  const targets = paymentTargets(view, currency, original);
  const save = useMutation({
    mutationFn: () => {
      if (direction === "refund" && !original) throw new Error("请选择对应的原收款。");
      const fields = {
        direction, refundOf: original?.id ?? null, currency, amount, receivedOn, payer, reference, notes,
        receivables: allocationValues(receivableAmounts, targets.receivables), fapiao: allocationValues(invoiceAmounts, targets.fapiao),
      };
      return recordPayment(client, workspaceId, { ...fields, expectedRevision: view.state.revision, id: requestId.forInput(fields) });
    },
    onSuccess: async () => { requestId.reset(); await onSaved(); },
  });
  return <form className="space-y-4" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
    <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Choice label="资金方向" value={direction} options={[{ value: "receipt", label: "收款" }, { value: "refund", label: "退款" }]}
          onChange={value => { setDirection(value); setReceivableAmounts({}); setInvoiceAmounts({}); }} />
        {direction === "refund" ? <Choice label="对应原收款" value={refundId} options={[
          { value: "", label: "请选择原收款" }, ...receipts.map(item => ({ value: item.id, label: `${item.receivedOn} ${item.payer} ${moneyText(item.amount, item.currency)} ${item.reference}` })),
        ]} onChange={value => { setRefundId(value); setReceivableAmounts({}); setInvoiceAmounts({}); }} />
          : <Choice label="收款币种" value={selectedCurrency} options={currencyOptions} onChange={value => { setCurrency(value); setReceivableAmounts({}); setInvoiceAmounts({}); }} />}
        <TextField label={`${direction === "refund" ? "退款" : "收款"}金额（${currency}）`} value={amount} onChange={setAmount} required inputMode="decimal" />
        <TextField label={direction === "refund" ? "退款日期" : "收款日期"} value={receivedOn} onChange={setReceivedOn} type="date" required />
        <TextField label={direction === "refund" ? "收款人" : "付款人"} value={payer} onChange={setPayer} required maxLength={500} />
        <TextField label="银行流水号或凭证号（可留空）" value={reference} onChange={setReference} />
      </div>
      {direction === "refund" && <p className="text-sm text-[var(--lw-text-secondary)]">退款记为资金流出。填写需要冲回的原应收分配与原发票对账金额；未分配预收款退款可留空。不会自动红冲发票。</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <AllocationFields title={direction === "refund" ? "冲回原应收分配" : "分配至应收"} targets={targets.receivables} values={receivableAmounts} onChange={setReceivableAmounts} />
        <AllocationFields title={direction === "refund" ? "冲回原发票对账" : "与发票对账"} targets={targets.fapiao} values={invoiceAmounts} onChange={setInvoiceAmounts} />
      </div>
      <NotesField value={notes} onChange={setNotes} />
    </fieldset>
    <BillingError error={save.error} />
    <Button type="submit" disabled={save.isPending}>{save.isPending ? "正在登记…" : direction === "refund" ? "登记退款" : "登记收款"}</Button>
  </form>;
}

function receiptFamily(view: BillingCaseView, payment: BillingPayment): BillingPayment[] {
  const receiptId = payment.direction === "receipt" ? payment.id : payment.refundOf;
  const receipt = view.state.payments.find(item => item.id === receiptId && item.direction === "receipt");
  return receipt ? [receipt, ...view.state.payments.filter(item => item.direction === "refund" && item.refundOf === receipt.id)] : [];
}

type PaymentAllocationDraft = { receivables: Record<string, string>; fapiao: Record<string, string> };

function ReconciliationEditor({ client, workspaceId, view, payment, onSaved, headingRef }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; payment: BillingPayment; onSaved: () => Promise<void>;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const family = receiptFamily(view, payment);
  const [drafts, setDrafts] = useState<Record<string, PaymentAllocationDraft>>(() => family.reduce<Record<string, PaymentAllocationDraft>>((values, member) => {
    values[member.id] = {
      receivables: Object.fromEntries(member.receivables.map(item => [item.targetId, item.amount])),
      fapiao: Object.fromEntries(member.fapiao.map(item => [item.targetId, item.amount])),
    };
    return values;
  }, {}));
  const knownReceivables = new Set(family.flatMap(member => member.receivables.map(item => item.targetId)));
  const knownInvoices = new Set(family.flatMap(member => member.fapiao.map(item => item.targetId)));
  // Every family member can choose the same new targets. The server validates the
  // completed batch, so moving a fully refunded allocation never requires an invalid intermediate state.
  const targets = {
    receivables: view.state.receivables.filter(item => item.currency === payment.currency && (!item.voidedAt || knownReceivables.has(item.id)))
      .map(item => ({ id: item.id, label: item.description + (item.voidedAt ? "（已作废）" : ""), amount: item.amount })),
    fapiao: payment.currency === "CNY" ? view.state.fapiao.filter(item => item.status === "issued" || item.status === "red" || knownInvoices.has(item.id))
      .map(item => ({ id: item.id, label: `${item.request.buyerTitle} ${item.number || "待开号码"}`,
        amount: view.reconciliation.fapiao.find(row => row.id === item.id)?.issued ?? item.amount })) : [],
  };
  const changeDraft = (id: string, axis: keyof PaymentAllocationDraft, values: Record<string, string>) =>
    setDrafts(current => ({ ...current, [id]: { receivables: current[id]?.receivables ?? {}, fapiao: current[id]?.fapiao ?? {}, [axis]: values } }));
  const save = useMutation({ mutationFn: () => {
    const updates = family.map(member => ({
      paymentId: member.id,
      receivables: allocationValues(drafts[member.id]?.receivables ?? {}, targets.receivables),
      fapiao: allocationValues(drafts[member.id]?.fapiao ?? {}, targets.fapiao),
    }));
    const primary = updates.find(item => item.paymentId === payment.id);
    if (!primary) throw new Error("找不到对应原收款，请刷新账务后重试。");
    return reconcilePayment(client, workspaceId, {
      expectedRevision: view.state.revision, ...primary,
      relatedPayments: updates.filter(item => item.paymentId !== payment.id),
    });
  }, onSuccess: onSaved });
  return <form className="space-y-4 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-4" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
    <h4 ref={headingRef} tabIndex={-1} className="text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">共同调整原收款及其退款的分配</h4>
    <p className="text-sm text-[var(--lw-text-secondary)]">以下列出原收款及它的全部退款，每条都是完整分配。一次保存共同更新这些分配，资金金额保持不变。迁移或解除已全额退款的关联时，同时修改原收款和对应退款的小节。</p>
    <p className="text-sm text-[var(--lw-text-secondary)]">退款分配应对应本表单中原收款的分配；可以为两者选择同一个新目标。每条流水的应收分配与发票对账分别核对。</p>
    {!family.length && <p role="alert" className="text-sm text-destructive">找不到对应原收款，请刷新账务后重试。</p>}
    <fieldset disabled={save.isPending} className="min-w-0 space-y-5">
      {family.map((member, index) => <section key={member.id} className="space-y-3" aria-label={`${member.direction === "receipt" ? "原收款" : "退款"} ${member.receivedOn} ${member.payer}`}>
        <h5 className="text-sm font-medium">{member.direction === "receipt" ? "原收款" : `退款 ${index}`}：{member.receivedOn} {member.payer} {moneyText(member.amount, member.currency)}{member.reference ? `（${member.reference}）` : ""}</h5>
        <div className="grid gap-4 lg:grid-cols-2">
          <AllocationFields title={member.direction === "receipt" ? "应收分配" : "冲回应收分配"} targets={targets.receivables}
            values={drafts[member.id]?.receivables ?? {}} onChange={values => changeDraft(member.id, "receivables", values)} />
          <AllocationFields title={member.direction === "receipt" ? "发票对账" : "冲回发票对账"} targets={targets.fapiao}
            values={drafts[member.id]?.fapiao ?? {}} onChange={values => changeDraft(member.id, "fapiao", values)} />
        </div>
      </section>)}
    </fieldset>
    <BillingError error={save.error} />
    {save.isSuccess && <p role="status" className="text-sm">原收款及相关退款的分配已共同更新。</p>}
    <Button type="submit" disabled={save.isPending || !family.length}>{save.isPending ? "正在保存…" : "共同保存对账分配"}</Button>
  </form>;
}

export function PaymentsPanel({ client, workspaceId, view, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; onSaved: () => Promise<void>;
}) {
  const [version, setVersion] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const editorHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { editorHeading.current?.focus(); }, [selectedId]);
  const [notice, setNotice] = useState<string | null>(null);
  const selected = view.state.payments.find(item => item.id === selectedId);
  return <BillingSection title="收款与对账">
    <PaymentForm key={version} client={client} workspaceId={workspaceId} view={view}
      onSaved={async () => { await onSaved(); setNotice("上一笔收退款流水已登记。"); setVersion(old => old + 1); }} />
    {notice && <p role="status" className="text-sm">{notice}</p>}
    <h3 className="text-sm font-medium">收退款流水</h3>
    {!view.state.payments.length ? <p className="text-sm text-[var(--lw-text-secondary)]">暂无资金流水。</p> : <div tabIndex={0} role="region" aria-label="收退款流水" className="min-w-0 overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
    <Table containerClassName="overflow-visible">
      <TableHeader><TableRow>{["日期", "方向", "付款／收款人", "币种", "金额", "未分配至应收", "未与发票对账", "凭证号", "操作"].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{view.state.payments.map(item => {
        const balance = view.reconciliation.unallocatedPayments.find(row => row.id === item.id);
        return <TableRow key={item.id}><TableCell>{item.receivedOn}</TableCell><TableCell>{item.direction === "receipt" ? "收款" : "退款"}</TableCell>
          <TableCell className="max-w-56 whitespace-normal wrap-anywhere">{item.payer}</TableCell><TableCell>{item.currency}</TableCell><TableCell>{item.direction === "refund" ? "−" : ""}{item.amount}</TableCell>
          <TableCell>{balance?.receivableBalance ?? "0.00"}</TableCell><TableCell>{balance?.fapiaoBalance ?? "0.00"}</TableCell>
          <TableCell className="max-w-40 whitespace-normal wrap-anywhere">{item.reference || "—"}</TableCell>
          <TableCell><Button type="button" size="sm" variant="outline" aria-pressed={selectedId === item.id} aria-label={`调整 ${item.receivedOn} ${item.payer} 的收退款分配`} onClick={() => setSelectedId(item.id)}>调整分配</Button></TableCell></TableRow>;
      })}</TableBody>
    </Table>
    </div>}
    {selected && <ReconciliationEditor key={selected.id + ":" + receiptFamily(view, selected).map(item => item.id + ":" + item.updatedAt).join("|")}
      client={client} workspaceId={workspaceId} view={view} payment={selected} headingRef={editorHeading} onSaved={async () => { await onSaved(); setNotice("上次对账分配已保存，原收款及相关退款已共同更新。"); }} />}
    {view.reconciliation.fapiao.some(item => item.status === "review") && <div role="status" className="space-y-2 text-sm">
      <h3 className="font-medium">票款差异</h3>
      {view.reconciliation.fapiao.filter(item => item.status === "review").map(item => {
        const invoice = view.state.fapiao.find(row => row.id === item.id);
        return <p key={item.id}>发票 {invoice?.number || invoice?.request.buyerTitle}：净已开票 {item.issued} 元，已关联收款 {item.allocated} 元，超出 {item.overAllocated} 元。请按实际退款或其他票据调整对应流水的分配。</p>;
      })}
    </div>}
  </BillingSection>;
}
