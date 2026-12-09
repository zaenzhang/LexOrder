import { useJurisdictionProfile } from "../jurisdiction-profile-client";
import { billingText as c, useBillingLocale, billingMessage, billingMessageText, type BillingMessage } from "./billing-copy";
import { useLayoutEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { BillingCaseView, BillingState, FeeArrangement, FeeArrangementInput } from "@legalwork/types/lexorder-billing";
import { Button } from "@/components/ui/button";
import { saveFeeArrangement } from "./client";
import { AgreementHistory } from "./adjustments-panel";
import { adjustmentCopy } from "./adjustment-copy";
import { BillingError, BillingNotes, BillingSection, CheckField, Choice, currencyOptions, NotesField, percentageBps, TextField, useBillingRequestId } from "./ui";

export const feeModeOptions: { value: FeeArrangementInput["mode"]; label: string }[] = [
  { value: "hourly", get label() { return c("计时收费"); } }, { value: "fixed", get label() { return c("按件收费"); } },
  { value: "contingency", get label() { return c("风险代理"); } }, { value: "mixed", get label() { return c("混合收费"); } },
];
const basisOptions: { value: "received" | "judgment" | "debt-reduction"; label: string }[] = [
  { value: "received", get label() { return c("实际回款"); } }, { value: "judgment", get label() { return c("判决金额"); } }, { value: "debt-reduction", get label() { return c("减免债务金额"); } },
];
const scopeOptions: { value: "matter" | "stages"; label: string }[] = [{ value: "matter", get label() { return c("整案"); } }, { value: "stages", get label() { return c("分阶段"); } }];
type Stage = { id: string; title: string; amount: string };
type TierDraft = { id: string; upTo: string; percentage: string };

type SavedArrangement = { state: BillingState; arrangementId: string };

function ArrangementEditor({ client, workspaceId, view, initial, initialRevision, onStarted, onReload, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; initial?: FeeArrangement;
  initialRevision: number; onStarted: () => void; onReload: () => void; onSaved: (result: SavedArrangement) => Promise<void>;
}) {
  useBillingLocale();
  const [baselineRevision, setBaselineRevision] = useState(initialRevision);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [clientName, setClientName] = useState(initial?.clientName ?? "");
  const [currency, setCurrency] = useState(initial?.currency ?? view.settings.defaultCurrency);
  const [mode, setMode] = useState<FeeArrangementInput["mode"]>(initial?.mode ?? "fixed");
  const [withHourly, setWithHourly] = useState(Boolean(initial?.hourly) || !initial);
  const [withFixed, setWithFixed] = useState(Boolean(initial?.fixed));
  const [withContingency, setWithContingency] = useState(Boolean(initial?.contingency) || !initial);
  const [rate, setRate] = useState(initial?.hourly?.rate ?? "");
  const [scope, setScope] = useState<"matter" | "stages">(initial?.fixed?.scope ?? "matter");
  const [stages, setStages] = useState<Stage[]>(() => initial?.fixed?.stages ?? [{ id: crypto.randomUUID(), title: c("整案服务费"), amount: "" }]);
  const [baseFee, setBaseFee] = useState(initial?.contingency?.baseFee ?? "0.00");
  const [basis, setBasis] = useState<"received" | "judgment" | "debt-reduction">(initial?.contingency?.basis ?? "received");
  const [trigger, setTrigger] = useState(initial?.contingency?.triggerCondition ?? "");
  const [tiers, setTiers] = useState<TierDraft[]>(() => initial?.contingency?.tiers.map(tier => ({ id: crypto.randomUUID(), upTo: tier.upTo ?? "", percentage: String(tier.rateBps / 100) }))
    ?? [{ id: crypto.randomUUID(), upTo: "", percentage: "" }]);
  const [signedOn, setSignedOn] = useState(initial?.signedOn ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const stageRows = useRef(new Map<string, HTMLDivElement>());
  const tierRows = useRef(new Map<string, HTMLDivElement>());
  const addStageButton = useRef<HTMLButtonElement>(null);
  const addTierButton = useRef<HTMLButtonElement>(null);
  const listFocus = useRef<{ kind: "stage" | "tier"; id: string | null } | null>(null);
  const [stageNotice, setStageNotice] = useState<BillingMessage | null>(null);
  const [tierNotice, setTierNotice] = useState<BillingMessage | null>(null);
  useLayoutEffect(() => {
    const intent = listFocus.current;
    if (!intent) return;
    listFocus.current = null;
    const row = intent.id ? (intent.kind === "stage" ? stageRows : tierRows).current.get(intent.id) : undefined;
    const field = row?.querySelector<HTMLInputElement>("input");
    if (field) field.focus();
    else (intent.kind === "stage" ? addStageButton : addTierButton).current?.focus();
  }, [stages, tiers]);
  const requestId = useBillingRequestId();
  const hourly = mode === "hourly" || mode === "mixed" && withHourly;
  const fixed = mode === "fixed" || mode === "mixed" && withFixed;
  const contingent = mode === "contingency" || mode === "mixed" && withContingency;
  const save = useMutation({
    mutationFn: async () => {
      const fields: Omit<FeeArrangementInput, "id"> = {
        title, clientName, currency, mode, hourly: hourly ? { rate } : null,
        fixed: fixed ? { scope, stages: scope === "matter" ? stages.slice(0, 1) : stages } : null,
        contingency: contingent ? { baseFee, basis, triggerCondition: trigger, tiers: tiers.map((tier, index) => ({
          upTo: index === tiers.length - 1 ? null : tier.upTo, rateBps: percentageBps(tier.percentage),
        })) } : null,
        signedOn: signedOn || null, notes,
      };
      const arrangementId = initial?.id ?? requestId.forInput(fields);
      const state = await saveFeeArrangement(client, workspaceId, { expectedRevision: baselineRevision,
        arrangement: { ...fields, id: arrangementId } });
      return { state, arrangementId };
    },
    onSuccess: async result => { setBaselineRevision(result.state.revision); requestId.reset(); await onSaved(result); },
  });
  const changeStage = (id: string, patch: Partial<Stage>) => setStages(old => old.map(stage => stage.id === id ? { ...stage, ...patch } : stage));
  const changeTier = (id: string, patch: Partial<TierDraft>) => setTiers(old => old.map(tier => tier.id === id ? { ...tier, ...patch } : tier));
  function addStage() {
    const stage = { id: crypto.randomUUID(), title: "", amount: "" };
    listFocus.current = { kind: "stage", id: stage.id };
    setStages([...stages, stage]);
    setStageNotice(billingMessage("已添加第 {value0} 个阶段，现有 {value1} 个阶段。", { value0: stages.length + 1, value1: stages.length + 1 }));
  }
  function removeStage(stage: Stage, index: number) {
    const next = stages.filter(item => item.id !== stage.id);
    listFocus.current = { kind: "stage", id: next[index]?.id ?? next[index - 1]?.id ?? null };
    setStages(next);
    setStageNotice(billingMessage("已移除第 {value0} 个阶段{value1}，剩余 {value2} 个阶段。", { value0: index + 1, value1: stage.title ? ` “${stage.title}”` : "", value2: next.length }));
  }
  function addTier() {
    const tier = { id: crypto.randomUUID(), upTo: "", percentage: "" };
    listFocus.current = { kind: "tier", id: tier.id };
    setTiers([...tiers.slice(0, -1), tier, ...tiers.slice(-1)]);
    setTierNotice(billingMessage("已添加第 {value0} 个比例分段，现有 {value1} 段。", { value0: tiers.length, value1: tiers.length + 1 }));
  }
  function removeTier(tier: TierDraft, index: number) {
    const next = tiers.filter(item => item.id !== tier.id);
    listFocus.current = { kind: "tier", id: next[index]?.id ?? next[index - 1]?.id ?? null };
    setTiers(next);
    setTierNotice(billingMessage("已移除第 {value0} 个比例分段，剩余 {value1} 段。", { value0: index + 1, value1: next.length }));
  }
  const newerVersion = view.state.revision > baselineRevision;
  const reloadAvailable = !initial || view.state.arrangements.some(item => item.id === initial.id);
  return <form className="space-y-4" onSubmit={event => {
    event.preventDefault();
    if (!save.isPending) { onStarted(); save.mutate(); }
  }}>
    {newerVersion && <div role="status" className="space-y-2 text-sm text-[var(--lw-text-secondary)]">
      <p>{c("收费资料已有新版本。本页输入和原编辑基线（修订 {revision}）仍保留，保存仍按该基线核对。", { revision: baselineRevision })}</p>
      {reloadAvailable && <Button type="button" variant="outline" disabled={save.isPending} onClick={onReload}>{c("重新载入（替换当前草稿）")}</Button>}
      {!reloadAvailable && <p>{c("最新清单中未找到此收费约定，草稿仍保留，请刷新收费资料后核对。")}</p>}
    </div>}
    <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={c("收费约定名称")} value={title} onChange={setTitle} required maxLength={500} />
        <TextField label={c("委托人")} value={clientName} onChange={setClientName} required maxLength={500} />
        <Choice label={c("收费方式")} value={mode} options={feeModeOptions} onChange={setMode} />
        <Choice label={c("币种")} value={currency} options={currencyOptions} onChange={setCurrency} />
        <TextField label={c("签署日期（可留空）")} value={signedOn} type="date" onChange={setSignedOn} />
      </div>
      {mode === "mixed" && <div className="flex flex-wrap gap-4">
        <CheckField label={c("包含计时")} checked={withHourly} onChange={setWithHourly} />
        <CheckField label={c("包含按件")} checked={withFixed} onChange={setWithFixed} />
        <CheckField label={c("包含风险代理")} checked={withContingency} onChange={setWithContingency} />
      </div>}
      {hourly && <TextField label={c("每小时费率（{value0}）", { value0: currency })} value={rate} onChange={setRate} inputMode="decimal" required />}
      {fixed && <fieldset className="min-w-0 space-y-3 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3">
        <legend className="px-1 text-sm font-medium">{c("按件收费")}</legend>
        <Choice label={c("计费范围")} value={scope} options={scopeOptions} onChange={setScope} />
        {(scope === "matter" ? stages.slice(0, 1) : stages).map((stage, index) => <div key={stage.id} ref={element => {
          if (element) stageRows.current.set(stage.id, element);
          else stageRows.current.delete(stage.id);
        }} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <TextField label={scope === "matter" ? c("整案项目") : c("阶段名称")} value={stage.title} onChange={value => changeStage(stage.id, { title: value })} required maxLength={500} />
          <TextField label={c("约定金额（{value0}）", { value0: currency })} value={stage.amount} onChange={value => changeStage(stage.id, { amount: value })} required inputMode="decimal" />
          {scope === "stages" && stages.length > 1 && <Button type="button" variant="ghost"
            aria-label={c("移除第 {value0} 个阶段：{value1}", { value0: index + 1, value1: stage.title ||c("未命名阶段") })} onClick={() => removeStage(stage, index)}>{c("移除阶段")}</Button>}
        </div>)}
        {scope === "stages" && <Button ref={addStageButton} type="button" variant="outline" disabled={stages.length >= 50}
          onClick={addStage}>{c("添加阶段")}</Button>}
        <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{billingMessageText(stageNotice)}</p>
      </fieldset>}
      {contingent && <fieldset className="min-w-0 space-y-3 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3">
        <legend className="px-1 text-sm font-medium">{c("风险代理条款")}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={c("基础费用（{value0}）", { value0: currency })} value={baseFee} onChange={setBaseFee} inputMode="decimal" required />
          <Choice label={c("合同约定基数")} value={basis} options={basisOptions} onChange={setBasis} />
        </div>
        <TextField label={c("触发条件")} value={trigger} onChange={setTrigger} required maxLength={500} hint={c("按已约定条款登记，例如实际收到执行款后支付成果报酬。")} />
        <p className="text-sm text-[var(--lw-text-secondary)]">{c("比例按各区间分别计算。统一比例只需保留最后一行；分段上限须依次递增。")}</p>
        {tiers.map((tier, index) => <div key={tier.id} ref={element => {
          if (element) tierRows.current.set(tier.id, element);
          else tierRows.current.delete(tier.id);
        }} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          {index === tiers.length - 1 ? <p className="py-2 text-sm">{tiers.length === 1 ? c("全部基数") : c("超过前一段上限的部分")}</p>
            : <TextField label={c("本段累计上限（{value0}）", { value0: currency })} value={tier.upTo} onChange={value => changeTier(tier.id, { upTo: value })} required inputMode="decimal" />}
          <TextField label={c("约定比例（%）")} value={tier.percentage} onChange={value => changeTier(tier.id, { percentage: value })} required inputMode="decimal" />
          {tiers.length > 1 && index < tiers.length - 1 && <Button type="button" variant="ghost"
            aria-label={c("移除第 {value0} 个比例分段", { value0: index + 1 })} onClick={() => removeTier(tier, index)}>{c("移除此段")}</Button>}
        </div>)}
        <Button ref={addTierButton} type="button" variant="outline" disabled={tiers.length >= 30} onClick={addTier}>{c("添加比例分段")}</Button>
        <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{billingMessageText(tierNotice)}</p>
      </fieldset>}
      <NotesField value={notes} onChange={setNotes} />
    </fieldset>
    {initial && <p className="text-sm text-[var(--lw-text-secondary)]">{c("修改约定不改写已登记应收或原有计算记录。")}</p>}
    <BillingError error={save.error} />
    <Button type="submit" disabled={save.isPending}>{save.isPending ? c("正在保存…") : c("保存收费约定")}</Button>
  </form>;
}

type ArrangementSlot = {
  id: string;
  generation: number;
  initial?: FeeArrangement;
  stateRevision: number;
  notice: BillingMessage | null;
  refreshError: unknown;
};

export function FeeArrangementsPanel({ client, workspaceId, view, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; onSaved: () => Promise<void>;
}) {
  useBillingLocale();
  const [selected, setSelected] = useState("");
  const [editors, setEditors] = useState<ArrangementSlot[]>(() => [{
    id: "", generation: 0, stateRevision: view.state.revision, notice: null, refreshError: null,
  }]);
  const editorElements = useRef(new Map<string, HTMLDivElement>());
  const reloadFocus = useRef<string | null>(null);
  useLayoutEffect(() => {
    const id = reloadFocus.current;
    if (id === null) return;
    reloadFocus.current = null;
    const element = editorElements.current.get(id);
    if (selected === id && element && !element.closest("[hidden]")) element.querySelector<HTMLInputElement>("form input")?.focus();
  }, [editors, selected]);
  function choose(id: string) {
    if (!editors.some(editor => editor.id === id)) {
      const initial = view.state.arrangements.find(item => item.id === id);
      if (id && !initial) return;
      setEditors(current => [...current, { id, initial, generation: 0,
        stateRevision: id ? view.state.revision : Math.max(view.state.revision, ...current.map(editor => editor.stateRevision)), notice: null, refreshError: null }]);
    }
    setSelected(id);
  }
  function reload(id: string) {
    const initial = view.state.arrangements.find(item => item.id === id);
    if (id && !initial) return;
    reloadFocus.current = id;
    setEditors(current => current.map(editor => editor.id === id ? {
      ...editor, initial, stateRevision: view.state.revision, generation: editor.generation + 1, notice: null, refreshError: null,
    } : editor));
  }
  async function saved(id: string, result: SavedArrangement) {
    const arrangement = result.state.arrangements.find(item => item.id === result.arrangementId);
    setEditors(current => current.map(editor => editor.id === id ? {
      ...editor,
      id: result.arrangementId,
      initial: arrangement ?? editor.initial,
      stateRevision: result.state.revision,
      notice: billingMessage("上次保存的收费约定{value0}已记录。后续修改尚需再次保存。", { value0: arrangement ? ` “${arrangement.title}”` : "" }),
      refreshError: null,
    } : editor));
    setSelected(current => current === id ? result.arrangementId : current);
    // Saving succeeded even when the subsequent read cannot refresh the billing view.
    try { await onSaved(); }
    catch (error) {
      setEditors(current => current.map(editor => editor.id === result.arrangementId ? { ...editor, refreshError: error } : editor));
    }
  }
  const missingEditors = editors.filter(editor => editor.id && !view.state.arrangements.some(item => item.id === editor.id));
  // The mainland fee reference belongs to matters whose region lists it, as on the receivables tab.
  const showGuidance = useJurisdictionProfile(client, { workspaceId }).data?.practice.projectEntries?.includes("fee-reference") ?? false;
  return <BillingSection title={c("收费约定")}>
    {showGuidance && <details className="space-y-2 text-sm"><summary className="cursor-pointer">{adjustmentCopy().guidance}</summary><BillingNotes notes={view.guidance.national.notes} /></details>}
    <Choice label={c("选择收费约定")} value={selected} onChange={choose} options={[
      { value: "", label: c("新建收费约定") }, ...view.state.arrangements.map(item => ({ value: item.id, label: `${item.title}（${item.clientName}）` })),
      ...missingEditors.map(editor => ({ value: editor.id, label: c("{value0}（保留的编辑草稿）", { value0: editor.initial?.title ?? c("收费约定") }) })),
    ]} />
    {editors.map(editor => <div key={editor.id} hidden={selected !== editor.id} className="space-y-3" ref={element => {
      if (element) editorElements.current.set(editor.id, element);
      else editorElements.current.delete(editor.id);
    }}>
      <fieldset disabled={view.state.terminations.some(item => item.arrangementId === editor.id)} className="min-w-0">
      <ArrangementEditor key={editor.generation} client={client} workspaceId={workspaceId} view={view}
        initial={editor.initial} initialRevision={editor.stateRevision} onReload={() => reload(editor.id)}
        onStarted={() => setEditors(current => current.map(item => item.id === editor.id ? { ...item, notice: null, refreshError: null } : item))}
        onSaved={result => saved(editor.id, result)} /></fieldset>
      {editor.notice && <p role="status" className="text-sm">{billingMessageText(editor.notice)}</p>}
      {!!editor.refreshError && <div className="space-y-2"><p className="text-sm">{c("保存已完成，最新收费资料暂未读取成功；可在收费面板重新加载。")}</p>
        <BillingError error={editor.refreshError} /></div>}
    </div>)}
    {selected && <AgreementHistory key={selected} client={client} workspaceId={workspaceId} view={view} onSaved={onSaved} arrangementId={selected} />}
  </BillingSection>;
}
