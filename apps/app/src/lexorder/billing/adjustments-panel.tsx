import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { BillingCaseView } from "@legalwork/types/lexorder-billing";
import { Button } from "@/components/ui/button";
import { creditReceivable, terminateFeeArrangement, voidReceivableCredit } from "./client";
import { adjustmentCopy } from "./adjustment-copy";
import { BillingError, Choice, TextField, billingToday, moneyText, percentText, useBillingRequestId } from "./ui";
import { BillingWriteRefreshError, useBillingWriteRefresh } from "./write-refresh-fixui3a";

type Props = { client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; onSaved: () => Promise<void> };

export function AgreementHistory({ client, workspaceId, view, onSaved, arrangementId }: Props & { arrangementId: string }) {
  const c = adjustmentCopy();
  const recorded = [...view.state.receivables.map(item => item.arrangementSnapshot), ...view.state.arrangementHistory, ...view.state.arrangements].filter(item => item.id === arrangementId);
  const versions = [...new Map(recorded.map(item => [item.revision, item])).values()].sort((a, b) => b.revision - a.revision);
  const termination = view.state.terminations.find(item => item.arrangementId === arrangementId);
  const [date, setDate] = useState(billingToday());
  const [reason, setReason] = useState("");
  const requestId = useBillingRequestId();
  const refresh = useBillingWriteRefresh(view.state.revision, onSaved);
  const save = useMutation({ mutationFn: () => {
    const fields = { arrangementId, occurredOn: date, reason };
    return terminateFeeArrangement(client, workspaceId, { ...fields, id: requestId.forInput(fields), expectedRevision: view.state.revision });
  }, onSuccess: async () => { requestId.reset(); await refresh.refresh(); } });
  return <details className="space-y-4 rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">{c.history}</summary>
    <p className="text-sm text-muted-foreground">{c.historyNote}</p>
    {!versions.length && <p>{c.historyEmpty}</p>}
    {versions.map(item => <details key={item.revision} className="space-y-2 border-b pb-2 text-sm">
      <summary className="cursor-pointer">{c.version} {item.revision} · {item.title} · {item.currency} · {item.clientName}</summary>
      <p>{c.signed}: {item.signedOn ?? "—"} · {c.saved}: {item.updatedAt}</p>
      {item.hourly && <p>{c.rate}: {moneyText(item.hourly.rate, item.currency)}</p>}
      {item.fixed?.stages.map(stage => <p key={stage.id}>{stage.title}: {moneyText(stage.amount, item.currency)}</p>)}
      {item.contingency && <div><p>{c.base}: {moneyText(item.contingency.baseFee, item.currency)} · {item.contingency.basis}</p>
        <p>{c.trigger}: {item.contingency.triggerCondition}</p>
        {item.contingency.tiers.map((tier, i) => <p key={i}>{tier.upTo ?? "∞"}: {percentText(tier.rateBps)}</p>)}</div>}
      <p>{c.notes}: {item.notes || "—"}</p>
    </details>)}
    <p className="text-sm text-muted-foreground">{c.terminationNote}</p>
    {termination ? <p role="status">{c.terminated} · {termination.occurredOn} · {termination.reason} · {c.version} {termination.arrangementRevision}</p>
      : <form className="space-y-3" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
        <fieldset disabled={save.isPending || save.isSuccess} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <TextField label={c.date} value={date} onChange={setDate} type="date" required />
          <TextField label={c.reason} value={reason} onChange={setReason} required maxLength={500} />
        </fieldset>
        <BillingError error={save.error} /><Button type="submit" disabled={save.isPending || save.isSuccess} variant="outline">{save.isPending ? c.busy : c.terminate}</Button>
      </form>}
    {save.isSuccess && <p role="status">{c.terminateDone}</p>}<BillingWriteRefreshError failure={refresh.failure} />
  </details>;
}

export function ReceivableCredits({ client, workspaceId, view, onSaved }: Props) {
  const c = adjustmentCopy();
  const active = view.state.receivables.filter(item => !item.voidedAt);
  const [target, setTarget] = useState(active[0]?.id ?? "");
  const selected = active.find(item => item.id === target) ?? active[0];
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(billingToday());
  const [reason, setReason] = useState("");
  const [reverseId, setReverseId] = useState("");
  const [reverseDate, setReverseDate] = useState(billingToday());
  const [reverseReason, setReverseReason] = useState("");
  const requestId = useBillingRequestId();
  const refresh = useBillingWriteRefresh(view.state.revision, onSaved);
  const save = useMutation({ mutationFn: () => {
    if (!selected) throw new Error(c.target);
    const fields = { receivableId: selected.id, amount, occurredOn: date, reason };
    return creditReceivable(client, workspaceId, { ...fields, id: requestId.forInput(fields), expectedRevision: view.state.revision });
  }, onSuccess: async () => { requestId.reset(); setAmount(""); setReason(""); await refresh.refresh(); } });
  const reverse = useMutation({ mutationFn: () => voidReceivableCredit(client, workspaceId, {
    id: reverseId, occurredOn: reverseDate, reason: reverseReason, expectedRevision: view.state.revision,
  }), onSuccess: async () => { setReverseId(""); setReverseReason(""); await refresh.refresh(); } });
  const busy = save.isPending || reverse.isPending;
  return <details className="space-y-4 rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">{c.credit}</summary>
    <p className="text-sm text-muted-foreground">{c.creditNote}</p>
    {selected && <form className="space-y-3" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <Choice label={c.target} value={selected.id} options={active.map(item => ({ value: item.id, label: `${item.description} · ${item.currency} ${view.reconciliation.receivables.find(row => row.id === item.id)?.amount ?? item.amount}` }))} onChange={setTarget} />
        <TextField label={`${c.amount} (${selected.currency})`} value={amount} onChange={setAmount} required inputMode="decimal" />
        <TextField label={c.date} type="date" value={date} onChange={setDate} required />
        <TextField label={c.reason} value={reason} onChange={setReason} required maxLength={500} />
      </fieldset>
      <BillingError error={save.error} />{save.isSuccess && <p role="status">{c.done}</p>}
      <Button type="submit" disabled={busy}>{save.isPending ? c.busy : c.save}</Button>
    </form>}
    {!view.state.credits.length ? <p className="text-sm">{c.none}</p> : <ul className="space-y-2 text-sm">{view.state.credits.map(item => <li key={item.id} className="border-b pb-2">
      <p>{view.state.receivables.find(row => row.id === item.receivableId)?.description} · {moneyText(item.amount, item.currency)} · {item.occurredOn} · {item.voidedOn ? c.reversed : c.active}</p>
      <p>{item.reason}</p>{item.voidedOn && <p>{item.voidedOn} · {item.voidReason}</p>}
    </li>)}</ul>}
    {view.state.credits.some(item => item.voidedOn === null) && <form className="space-y-3" onSubmit={event => { event.preventDefault(); reverse.mutate(); }}>
      <h4 className="text-sm font-medium">{c.reverse}</h4>
      <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <Choice label={c.reverseTarget} value={reverseId} options={[{ value: "", label: "—" }, ...view.state.credits.filter(item => item.voidedOn === null).map(item => ({ value: item.id, label: `${item.occurredOn} · ${item.currency} ${item.amount} · ${item.reason}` }))]} onChange={setReverseId} />
        <TextField label={c.reverseDate} type="date" value={reverseDate} onChange={setReverseDate} required />
        <TextField label={c.reverseReason} value={reverseReason} onChange={setReverseReason} required maxLength={500} />
      </fieldset>
      <BillingError error={reverse.error} />{reverse.isSuccess && <p role="status">{c.reverseDone}</p>}
      <Button type="submit" variant="outline" disabled={busy || !reverseId}>{reverse.isPending ? c.busy : c.reverse}</Button>
    </form>}
    <BillingWriteRefreshError failure={refresh.failure} />
  </details>;
}
