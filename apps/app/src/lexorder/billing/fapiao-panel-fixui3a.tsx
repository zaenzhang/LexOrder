import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { BillingCaseView, FapiaoRecord, FapiaoRequestInput } from "@legalwork/types/lexorder-billing";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { actOnFapiao, requestFapiao } from "./client";
import { allocationValues, AllocationFields, BillingError, BillingNotes, BillingSection, billingToday, Choice, NotesField, percentageBps, SourceLink, TextField, useBillingRequestId } from "./ui";
import { BillingWriteRefreshError, useBillingWriteRefresh } from "./write-refresh-fixui3a";

const kindOptions: { value: FapiaoRequestInput["kind"]; label: string }[] = [
  { value: "digital-ordinary", label: "数电普通发票" }, { value: "digital-special", label: "数电专用发票" },
  { value: "paper-ordinary", label: "纸质普通发票" }, { value: "paper-special", label: "纸质专用发票" }, { value: "other", label: "其他票种" },
];
const buyerOptions: { value: FapiaoRequestInput["buyerKind"]; label: string }[] = [
  { value: "enterprise", label: "企业" }, { value: "individual", label: "个人" }, { value: "other", label: "其他单位或境外购买方" },
];
const taxOptions: { value: FapiaoRequestInput["taxTreatment"]; label: string }[] = [
  { value: "taxable", label: "应税" }, { value: "exempt", label: "免税" }, { value: "non-taxable", label: "不征税" },
];
const statusNames: Record<FapiaoRecord["status"], string> = { pending: "待开", issued: "已开", void: "作废／申请已撤销", red: "已登记红冲" };

function RequestForm({ client, workspaceId, view, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; onSaved: () => Promise<void>;
}) {
  const [kind, setKind] = useState<FapiaoRequestInput["kind"]>("digital-ordinary");
  const [buyerKind, setBuyerKind] = useState<FapiaoRequestInput["buyerKind"]>("enterprise");
  const [buyerTitle, setBuyerTitle] = useState("");
  const [buyerTaxId, setBuyerTaxId] = useState("");
  const [sellerTitle, setSellerTitle] = useState(view.settings.firmName);
  const [sellerTaxId, setSellerTaxId] = useState(view.settings.firmTaxId);
  const [itemName, setItemName] = useState(view.settings.invoiceItemName);
  const [amount, setAmount] = useState("");
  const [taxTreatment, setTaxTreatment] = useState<FapiaoRequestInput["taxTreatment"]>("taxable");
  const [taxRate, setTaxRate] = useState("");
  const [requestedOn, setRequestedOn] = useState(billingToday());
  const [notes, setNotes] = useState("");
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const requestId = useBillingRequestId();
  const targets = view.state.receivables.filter(item => item.currency === "CNY" && !item.voidedAt)
    .map(item => ({ id: item.id, label: item.description, amount: item.amount }));
  const save = useMutation({
    mutationFn: () => {
      const fields = {
        kind, buyerKind, buyerTitle, buyerTaxId, sellerTitle, sellerTaxId, itemName, amount, taxTreatment,
        taxRateBps: taxTreatment === "taxable" ? percentageBps(taxRate) : 0,
        requestedOn, notes, receivables: allocationValues(allocations, targets),
      };
      return requestFapiao(client, workspaceId, { ...fields, expectedRevision: view.state.revision, id: requestId.forInput(fields) });
    },
    onSuccess: async () => { requestId.reset(); await onSaved(); },
  });
  return <form className="space-y-4" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
    <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Choice label="发票类型" value={kind} options={kindOptions} onChange={setKind} />
        <Choice label="购买方类型" value={buyerKind} options={buyerOptions} onChange={setBuyerKind} />
        <TextField label="发票抬头（购买方）" value={buyerTitle} onChange={setBuyerTitle} required maxLength={500} />
        <TextField label="购买方纳税人识别号" value={buyerTaxId} onChange={setBuyerTaxId} required={buyerKind === "enterprise"}
          hint={buyerKind === "enterprise" ? "企业填写纳税人识别号或统一社会信用代码。" : "个人或其他购买方按实际票面填写，可留空。"} />
        <TextField label="销售方名称" value={sellerTitle} onChange={setSellerTitle} required maxLength={500} />
        <TextField label="销售方纳税人识别号" value={sellerTaxId} onChange={setSellerTaxId} />
        <TextField label="项目名称" value={itemName} onChange={setItemName} required maxLength={500} />
        <TextField label="价税合计（人民币元）" value={amount} onChange={setAmount} required inputMode="decimal" />
        <Choice label="税务处理" value={taxTreatment} options={taxOptions} onChange={setTaxTreatment} />
        {taxTreatment === "taxable" && <TextField label="税率或征收率（%）" value={taxRate} onChange={setTaxRate} required inputMode="decimal"
          hint="按本次实际适用税率填写，系统不预设为 6%。" />}
        <TextField label="申请日期" value={requestedOn} onChange={setRequestedOn} type="date" required />
      </div>
      <AllocationFields title="对应的应收事项（可稍后核对）" targets={targets} values={allocations} onChange={setAllocations} />
      <NotesField label={taxTreatment === "taxable" ? "备注" : "免税／不征税依据与备注"} value={notes} onChange={setNotes} />
    </fieldset>
    <BillingError error={save.error} />
    <Button type="submit" disabled={save.isPending}>{save.isPending ? "正在登记…" : "登记开票申请"}</Button>
  </form>;
}

function InvoiceActions({ client, workspaceId, view, invoice, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; invoice: FapiaoRecord; onSaved: () => Promise<void>;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [invoice.id]);
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [issuedOn, setIssuedOn] = useState(billingToday());
  const [issuer, setIssuer] = useState("");
  const [redNumber, setRedNumber] = useState("");
  const [redCode, setRedCode] = useState("");
  const [redDate, setRedDate] = useState(billingToday());
  const [redAmount, setRedAmount] = useState("");
  const [redReason, setRedReason] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const [voidDate, setVoidDate] = useState(billingToday());
  const requestId = useBillingRequestId();
  const [latestAction, setLatestAction] = useState<"issue" | "red" | "void" | null>(null);
  const running = useRef(false);
  const issue = useMutation({ mutationFn: () => actOnFapiao(client, workspaceId, {
    action: "issue", id: invoice.id, expectedRevision: view.state.revision, number, code, issuedOn, issuer,
  }), onSuccess: onSaved, onSettled: () => { running.current = false; } });
  const red = useMutation({ mutationFn: () => {
    const fields = { id: invoice.id, number: redNumber, code: redCode, issuedOn: redDate, amount: redAmount, reason: redReason };
    return actOnFapiao(client, workspaceId, { ...fields, action: "red", redId: requestId.forInput(fields), expectedRevision: view.state.revision });
  }, onSuccess: async () => { requestId.reset(); setRedNumber(""); setRedCode(""); setRedAmount(""); setRedReason(""); await onSaved(); },
  onSettled: () => { running.current = false; } });
  const voidInvoice = useMutation({ mutationFn: () => actOnFapiao(client, workspaceId, {
    action: "void", expectedRevision: view.state.revision, id: invoice.id, occurredOn: voidDate, reason: voidReason,
  }), onSuccess: onSaved, onSettled: () => { running.current = false; } });
  const pending = issue.isPending || red.isPending || voidInvoice.isPending;
  const receipt = latestAction === "issue" ? issue : latestAction === "red" ? red : latestAction === "void" ? voidInvoice : null;
  const actionLabel = latestAction === "issue" ? "开票信息" : latestAction === "red" ? "红冲信息" : "作废／撤销信息";
  const start = (action: "issue" | "red" | "void") => {
    if (running.current || pending) return;
    running.current = true;
    // Reset receipts only: an unchanged failed red request must retain its idempotency ID.
    issue.reset(); red.reset(); voidInvoice.reset();
    setLatestAction(action);
    if (action === "issue") issue.mutate();
    else if (action === "red") red.mutate();
    else voidInvoice.mutate();
  };
  const electronic = invoice.request.kind === "digital-ordinary" || invoice.request.kind === "digital-special";
  return <div className="space-y-4 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-4">
    <h3 ref={heading} tabIndex={-1} className="font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{invoice.request.buyerTitle}：{invoice.amount} 元，{statusNames[invoice.status]}</h3>
    <p className="text-sm">不含税金额 {invoice.netAmount} 元；税额 {invoice.taxAmount} 元。{invoice.number && `发票号码 ${invoice.number}，开票日期 ${invoice.issuedOn}。`}</p>
    {invoice.status === "pending" && <form className="space-y-3" onSubmit={event => { event.preventDefault(); start("issue"); }}>
      <h4 className="text-sm font-medium">回填已开票信息</h4>
      <fieldset disabled={pending} className="min-w-0 grid gap-3 sm:grid-cols-2">
        <TextField label="实际发票号码" value={number} onChange={setNumber} required maxLength={80} hint={electronic ? "数电发票号码为 20 位，按票面原样填写。" : undefined} />
        {!electronic && <TextField label="发票代码" value={code} onChange={setCode} required={invoice.request.kind.startsWith("paper-")} />}
        <TextField label="实际开票日期" value={issuedOn} onChange={setIssuedOn} type="date" required />
        <TextField label="开票人（可留空）" value={issuer} onChange={setIssuer} />
      </fieldset>
      <Button type="submit" disabled={pending}>{issue.isPending ? "正在登记…" : "登记已开票"}</Button>
    </form>}
    {(invoice.status === "issued" || invoice.status === "red") && <form className="space-y-3" onSubmit={event => { event.preventDefault(); start("red"); }}>
      <h4 className="text-sm font-medium">登记实际红冲</h4>
      <p className="text-sm text-[var(--lw-text-secondary)]">支持部分红冲。按实际红字票填写；红冲减少已开票金额，不自动登记退款。</p>
      <fieldset disabled={pending} className="min-w-0 grid gap-3 sm:grid-cols-2">
        <TextField label="红字发票号码" value={redNumber} onChange={setRedNumber} required maxLength={80} />
        {!electronic && <TextField label="红字发票代码" value={redCode} onChange={setRedCode} required={invoice.request.kind.startsWith("paper-")} />}
        <TextField label="红字开票日期" value={redDate} onChange={setRedDate} type="date" required />
        <TextField label="本次红冲金额（正数，元）" value={redAmount} onChange={setRedAmount} inputMode="decimal" required />
        <TextField label="红冲原因" value={redReason} onChange={setRedReason} required maxLength={500} />
      </fieldset>
      <Button type="submit" variant="outline" disabled={pending}>{red.isPending ? "正在登记…" : "登记红冲"}</Button>
    </form>}
    {(invoice.status === "pending" || invoice.status === "issued" && !electronic) && <details className="space-y-3">
      <summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring text-sm">{invoice.status === "pending" ? "撤销未开的申请" : "登记纸质票等已作废事实"}</summary>
      <form className="space-y-3" onSubmit={event => { event.preventDefault(); start("void"); }}>
        <fieldset disabled={pending} className="min-w-0 grid gap-3 sm:grid-cols-2">
          <TextField label="日期" type="date" value={voidDate} onChange={setVoidDate} required />
          <TextField label="原因" value={voidReason} onChange={setVoidReason} required maxLength={500} />
        </fieldset>
        <Button type="submit" variant="outline" disabled={pending}>{voidInvoice.isPending ? "正在保存…" : invoice.status === "pending" ? "撤销申请" : "登记作废"}</Button>
      </form>
    </details>}
    {electronic && invoice.status !== "pending" && invoice.status !== "void" && <p className="text-sm text-[var(--lw-text-secondary)]">已开数电票出现错误请按实际红字票登记红冲，电子票不作税务作废。</p>}
    <BillingError error={receipt?.error} />
    {receipt?.isSuccess && <p role="status" className="text-sm">{invoice.request.buyerTitle}的{actionLabel}已更新。</p>}
    {invoice.redRecords.length > 0 && <ul className="space-y-1 text-sm">{invoice.redRecords.map(item => <li key={item.id}>
      {item.issuedOn} 红字票 {item.code ? item.code + "／" : ""}{item.number}，冲减 {item.amount} 元：{item.reason}
    </li>)}</ul>}
    <details className="text-sm"><summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">登记历史</summary><ul className="mt-2 space-y-1">
      {invoice.history.map((item, index) => <li key={index}>{item.occurredOn}：{item.note}</li>)}
    </ul></details>
  </div>;
}

export function FapiaoPanel({ client, workspaceId, view, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; onSaved: () => Promise<void>;
}) {
  const [selection, setSelection] = useState("");
  const [formVersion, setFormVersion] = useState(0);
  const savedRefresh = useBillingWriteRefresh(view.state.revision, onSaved);
  const [notice, setNotice] = useState<string | null>(null);
  const selected = view.state.fapiao.find(item => item.id === selection);
  return <BillingSection title="开票登记">
    <BillingWriteRefreshError failure={savedRefresh.failure} />
    <p className="text-sm text-[var(--lw-text-secondary)]">这里只登记申请、实际开票与红冲信息，不连接税务接口。税务开票完成后再回填号码和日期。</p>
    <details className="space-y-3" open={!view.state.fapiao.length}><summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring text-sm font-medium">新建开票申请</summary>
      <RequestForm key={formVersion} client={client} workspaceId={workspaceId} view={view}
        onSaved={async () => { await savedRefresh.refresh(); setNotice("上一笔开票申请已登记。"); setFormVersion(value => value + 1); }} />
    </details>
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {!view.state.fapiao.length && <p className="text-sm text-[var(--lw-text-secondary)]">暂无开票记录，可在上方登记开票申请。</p>}
    {view.state.fapiao.length > 0 && <>
      <div tabIndex={0} role="region" aria-label="发票登记列表" className="min-w-0 overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <Table containerClassName="overflow-visible"><TableHeader><TableRow>{["抬头", "项目", "价税合计", "净已开票", "已对账收款", "状态", "操作"].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{view.state.fapiao.map(item => {
          const match = view.reconciliation.fapiao.find(row => row.id === item.id);
          return <TableRow key={item.id}><TableCell className="max-w-56 whitespace-normal wrap-anywhere">{item.request.buyerTitle}</TableCell><TableCell className="max-w-56 whitespace-normal wrap-anywhere">{item.request.itemName}</TableCell>
            <TableCell>{item.amount}</TableCell><TableCell>{match?.issued ?? "0.00"}</TableCell><TableCell>{match?.allocated ?? "0.00"}</TableCell>
            <TableCell>{statusNames[item.status]}{match?.status === "review" && <p className="text-xs">票款差异待核对</p>}</TableCell>
            <TableCell><Button type="button" size="sm" variant="outline" aria-pressed={selection === item.id} aria-label={`查看或登记 ${item.request.buyerTitle} 的发票`} onClick={() => setSelection(item.id)}>查看／登记</Button></TableCell></TableRow>;
        })}</TableBody>
      </Table>
      </div>
      {selected && <InvoiceActions key={selected.id} client={client} workspaceId={workspaceId} view={view} invoice={selected} onSaved={savedRefresh.refresh} />}
    </>}
    <details className="space-y-2 text-sm"><summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">发票依据与字段说明（草稿）</summary>
      {view.guidance.fapiaoBasis.map((item, index) => <div key={index} className="space-y-1"><SourceLink url={item.url}>{item.law} {item.article}</SourceLink><BillingNotes notes={item.notes} /></div>)}
    </details>
  </BillingSection>;
}
