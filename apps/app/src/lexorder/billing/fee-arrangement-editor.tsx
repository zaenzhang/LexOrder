import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { BillingCaseView, FeeArrangement, FeeArrangementInput } from "@legalwork/types/lexorder-billing";
import { Button } from "@/components/ui/button";
import { saveFeeArrangement } from "./client";
import { BillingError, BillingNotes, BillingSection, CheckField, Choice, currencyOptions, NotesField, percentageBps, TextField, useBillingRequestId } from "./ui";

export const feeModeOptions: { value: FeeArrangementInput["mode"]; label: string }[] = [
  { value: "hourly", label: "计时收费" }, { value: "fixed", label: "按件收费" },
  { value: "contingency", label: "风险代理" }, { value: "mixed", label: "混合收费" },
];
const basisOptions: { value: "received" | "judgment" | "debt-reduction"; label: string }[] = [
  { value: "received", label: "实际回款" }, { value: "judgment", label: "判决金额" }, { value: "debt-reduction", label: "减免债务金额" },
];
const scopeOptions: { value: "matter" | "stages"; label: string }[] = [{ value: "matter", label: "整案" }, { value: "stages", label: "分阶段" }];
type Stage = { id: string; title: string; amount: string };
type TierDraft = { id: string; upTo: string; percentage: string };

function ArrangementEditor({ client, workspaceId, view, initial, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; initial?: FeeArrangement; onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [clientName, setClientName] = useState(initial?.clientName ?? "");
  const [currency, setCurrency] = useState(initial?.currency ?? view.settings.defaultCurrency);
  const [mode, setMode] = useState<FeeArrangementInput["mode"]>(initial?.mode ?? "fixed");
  const [withHourly, setWithHourly] = useState(Boolean(initial?.hourly) || !initial);
  const [withFixed, setWithFixed] = useState(Boolean(initial?.fixed));
  const [withContingency, setWithContingency] = useState(Boolean(initial?.contingency) || !initial);
  const [rate, setRate] = useState(initial?.hourly?.rate ?? "");
  const [scope, setScope] = useState<"matter" | "stages">(initial?.fixed?.scope ?? "matter");
  const [stages, setStages] = useState<Stage[]>(() => initial?.fixed?.stages ?? [{ id: crypto.randomUUID(), title: "整案服务费", amount: "" }]);
  const [baseFee, setBaseFee] = useState(initial?.contingency?.baseFee ?? "0.00");
  const [basis, setBasis] = useState<"received" | "judgment" | "debt-reduction">(initial?.contingency?.basis ?? "received");
  const [trigger, setTrigger] = useState(initial?.contingency?.triggerCondition ?? "");
  const [tiers, setTiers] = useState<TierDraft[]>(() => initial?.contingency?.tiers.map(tier => ({ id: crypto.randomUUID(), upTo: tier.upTo ?? "", percentage: String(tier.rateBps / 100) }))
    ?? [{ id: crypto.randomUUID(), upTo: "", percentage: "" }]);
  const [signedOn, setSignedOn] = useState(initial?.signedOn ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const requestId = useBillingRequestId();
  const hourly = mode === "hourly" || mode === "mixed" && withHourly;
  const fixed = mode === "fixed" || mode === "mixed" && withFixed;
  const contingent = mode === "contingency" || mode === "mixed" && withContingency;
  const save = useMutation({
    mutationFn: () => {
      const fields: Omit<FeeArrangementInput, "id"> = {
        title, clientName, currency, mode, hourly: hourly ? { rate } : null,
        fixed: fixed ? { scope, stages: scope === "matter" ? stages.slice(0, 1) : stages } : null,
        contingency: contingent ? { baseFee, basis, triggerCondition: trigger, tiers: tiers.map((tier, index) => ({
          upTo: index === tiers.length - 1 ? null : tier.upTo, rateBps: percentageBps(tier.percentage),
        })) } : null,
        signedOn: signedOn || null, notes,
      };
      return saveFeeArrangement(client, workspaceId, { expectedRevision: view.state.revision,
        arrangement: { ...fields, id: initial?.id ?? requestId.forInput(fields) } });
    },
    onSuccess: async () => { requestId.reset(); await onSaved(); },
  });
  const changeStage = (id: string, patch: Partial<Stage>) => setStages(old => old.map(stage => stage.id === id ? { ...stage, ...patch } : stage));
  const changeTier = (id: string, patch: Partial<TierDraft>) => setTiers(old => old.map(tier => tier.id === id ? { ...tier, ...patch } : tier));
  return <form className="space-y-4" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
    <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="收费约定名称" value={title} onChange={setTitle} required maxLength={500} />
        <TextField label="委托人" value={clientName} onChange={setClientName} required maxLength={500} />
        <Choice label="收费方式" value={mode} options={feeModeOptions} onChange={setMode} />
        <Choice label="币种" value={currency} options={currencyOptions} onChange={setCurrency} />
        <TextField label="签署日期（可留空）" value={signedOn} type="date" onChange={setSignedOn} />
      </div>
      {mode === "mixed" && <div className="flex flex-wrap gap-4">
        <CheckField label="包含计时" checked={withHourly} onChange={setWithHourly} />
        <CheckField label="包含按件" checked={withFixed} onChange={setWithFixed} />
        <CheckField label="包含风险代理" checked={withContingency} onChange={setWithContingency} />
      </div>}
      {hourly && <TextField label={`每小时费率（${currency}）`} value={rate} onChange={setRate} inputMode="decimal" required />}
      {fixed && <fieldset className="min-w-0 space-y-3 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3">
        <legend className="px-1 text-sm font-medium">按件收费</legend>
        <Choice label="计费范围" value={scope} options={scopeOptions} onChange={setScope} />
        {(scope === "matter" ? stages.slice(0, 1) : stages).map(stage => <div key={stage.id} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <TextField label={scope === "matter" ? "整案项目" : "阶段名称"} value={stage.title} onChange={value => changeStage(stage.id, { title: value })} required maxLength={500} />
          <TextField label={`约定金额（${currency}）`} value={stage.amount} onChange={value => changeStage(stage.id, { amount: value })} required inputMode="decimal" />
          {scope === "stages" && stages.length > 1 && <Button type="button" variant="ghost" onClick={() => setStages(old => old.filter(item => item.id !== stage.id))}>移除阶段</Button>}
        </div>)}
        {scope === "stages" && <Button type="button" variant="outline" disabled={stages.length >= 50}
          onClick={() => setStages(old => [...old, { id: crypto.randomUUID(), title: "", amount: "" }])}>添加阶段</Button>}
      </fieldset>}
      {contingent && <fieldset className="min-w-0 space-y-3 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3">
        <legend className="px-1 text-sm font-medium">风险代理条款</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={`基础费用（${currency}）`} value={baseFee} onChange={setBaseFee} inputMode="decimal" required />
          <Choice label="合同约定基数" value={basis} options={basisOptions} onChange={setBasis} />
        </div>
        <TextField label="触发条件" value={trigger} onChange={setTrigger} required maxLength={500} hint="按已约定条款登记，例如实际收到执行款后支付成果报酬。" />
        <p className="text-sm text-[var(--lw-text-secondary)]">比例按各区间分别计算。统一比例只需保留最后一行；分段上限须依次递增。</p>
        {tiers.map((tier, index) => <div key={tier.id} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          {index === tiers.length - 1 ? <p className="py-2 text-sm">{tiers.length === 1 ? "全部基数" : "超过前一段上限的部分"}</p>
            : <TextField label={`本段累计上限（${currency}）`} value={tier.upTo} onChange={value => changeTier(tier.id, { upTo: value })} required inputMode="decimal" />}
          <TextField label="约定比例（%）" value={tier.percentage} onChange={value => changeTier(tier.id, { percentage: value })} required inputMode="decimal" />
          {tiers.length > 1 && index < tiers.length - 1 && <Button type="button" variant="ghost" onClick={() => setTiers(old => old.filter(item => item.id !== tier.id))}>移除此段</Button>}
        </div>)}
        <Button type="button" variant="outline" disabled={tiers.length >= 30} onClick={() => setTiers(old => [
          ...old.slice(0, -1), { id: crypto.randomUUID(), upTo: "", percentage: "" }, ...old.slice(-1),
        ])}>添加比例分段</Button>
      </fieldset>}
      <NotesField value={notes} onChange={setNotes} />
    </fieldset>
    {initial && <p className="text-sm text-[var(--lw-text-secondary)]">修改约定不改写已登记应收或原有计算记录。</p>}
    <BillingError error={save.error} />
    {save.isSuccess && <p role="status">收费约定已保存。</p>}
    <Button type="submit" disabled={save.isPending}>{save.isPending ? "正在保存…" : "保存收费约定"}</Button>
  </form>;
}

export function FeeArrangementsPanel({ client, workspaceId, view, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; onSaved: () => Promise<void>;
}) {
  const [selected, setSelected] = useState("");
  const [newVersion, setNewVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const initial = view.state.arrangements.find(item => item.id === selected);
  return <BillingSection title="收费约定">
    <div className="space-y-2"><p className="text-sm font-medium">收费参考说明（草稿）</p><BillingNotes notes={view.guidance.national.notes} /></div>
    <Choice label="选择收费约定" value={selected} onChange={value => { setSelected(value); setNotice(null); }} options={[
      { value: "", label: "新建收费约定" }, ...view.state.arrangements.map(item => ({ value: item.id, label: `${item.title}（${item.clientName}）` })),
    ]} />
    <ArrangementEditor key={initial ? initial.id + ":" + initial.revision : "new:" + newVersion} client={client} workspaceId={workspaceId}
      view={view} initial={initial} onSaved={async () => { await onSaved(); setNotice("上次操作已保存收费约定。"); if (!initial) setNewVersion(value => value + 1); }} />
    {notice && <p role="status" className="text-sm">{notice}</p>}
  </BillingSection>;
}
