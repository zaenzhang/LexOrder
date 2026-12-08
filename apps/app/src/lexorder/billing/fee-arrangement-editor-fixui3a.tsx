import { useLayoutEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { BillingCaseView, BillingState, FeeArrangement, FeeArrangementInput } from "@legalwork/types/lexorder-billing";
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

type SavedArrangement = { state: BillingState; arrangementId: string };

function ArrangementEditor({ client, workspaceId, view, initial, initialRevision, onStarted, onReload, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; initial?: FeeArrangement;
  initialRevision: number; onStarted: () => void; onReload: () => void; onSaved: (result: SavedArrangement) => Promise<void>;
}) {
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
  const [stages, setStages] = useState<Stage[]>(() => initial?.fixed?.stages ?? [{ id: crypto.randomUUID(), title: "整案服务费", amount: "" }]);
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
  const [stageNotice, setStageNotice] = useState("");
  const [tierNotice, setTierNotice] = useState("");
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
    setStageNotice(`已添加第 ${stages.length + 1} 个阶段，现有 ${stages.length + 1} 个阶段。`);
  }
  function removeStage(stage: Stage, index: number) {
    const next = stages.filter(item => item.id !== stage.id);
    listFocus.current = { kind: "stage", id: next[index]?.id ?? next[index - 1]?.id ?? null };
    setStages(next);
    setStageNotice(`已移除第 ${index + 1} 个阶段${stage.title ? `“${stage.title}”` : ""}，剩余 ${next.length} 个阶段。`);
  }
  function addTier() {
    const tier = { id: crypto.randomUUID(), upTo: "", percentage: "" };
    listFocus.current = { kind: "tier", id: tier.id };
    setTiers([...tiers.slice(0, -1), tier, ...tiers.slice(-1)]);
    setTierNotice(`已添加第 ${tiers.length} 个比例分段，现有 ${tiers.length + 1} 段。`);
  }
  function removeTier(tier: TierDraft, index: number) {
    const next = tiers.filter(item => item.id !== tier.id);
    listFocus.current = { kind: "tier", id: next[index]?.id ?? next[index - 1]?.id ?? null };
    setTiers(next);
    setTierNotice(`已移除第 ${index + 1} 个比例分段，剩余 ${next.length} 段。`);
  }
  const newerVersion = view.state.revision > baselineRevision;
  const reloadAvailable = !initial || view.state.arrangements.some(item => item.id === initial.id);
  return <form className="space-y-4" onSubmit={event => {
    event.preventDefault();
    if (!save.isPending) { onStarted(); save.mutate(); }
  }}>
    {newerVersion && <div role="status" className="space-y-2 text-sm text-[var(--lw-text-secondary)]">
      <p>收费资料已有新版本。本页输入和原编辑基线（修订 {baselineRevision}）仍保留，保存仍按该基线核对。</p>
      {reloadAvailable && <Button type="button" variant="outline" disabled={save.isPending} onClick={onReload}>重新载入（替换当前草稿）</Button>}
      {!reloadAvailable && <p>最新清单中未找到此收费约定，草稿仍保留，请刷新收费资料后核对。</p>}
    </div>}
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
        {(scope === "matter" ? stages.slice(0, 1) : stages).map((stage, index) => <div key={stage.id} ref={element => {
          if (element) stageRows.current.set(stage.id, element);
          else stageRows.current.delete(stage.id);
        }} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <TextField label={scope === "matter" ? "整案项目" : "阶段名称"} value={stage.title} onChange={value => changeStage(stage.id, { title: value })} required maxLength={500} />
          <TextField label={`约定金额（${currency}）`} value={stage.amount} onChange={value => changeStage(stage.id, { amount: value })} required inputMode="decimal" />
          {scope === "stages" && stages.length > 1 && <Button type="button" variant="ghost"
            aria-label={`移除第 ${index + 1} 个阶段：${stage.title || "未命名阶段"}`} onClick={() => removeStage(stage, index)}>移除阶段</Button>}
        </div>)}
        {scope === "stages" && <Button ref={addStageButton} type="button" variant="outline" disabled={stages.length >= 50}
          onClick={addStage}>添加阶段</Button>}
        <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{stageNotice}</p>
      </fieldset>}
      {contingent && <fieldset className="min-w-0 space-y-3 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3">
        <legend className="px-1 text-sm font-medium">风险代理条款</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={`基础费用（${currency}）`} value={baseFee} onChange={setBaseFee} inputMode="decimal" required />
          <Choice label="合同约定基数" value={basis} options={basisOptions} onChange={setBasis} />
        </div>
        <TextField label="触发条件" value={trigger} onChange={setTrigger} required maxLength={500} hint="按已约定条款登记，例如实际收到执行款后支付成果报酬。" />
        <p className="text-sm text-[var(--lw-text-secondary)]">比例按各区间分别计算。统一比例只需保留最后一行；分段上限须依次递增。</p>
        {tiers.map((tier, index) => <div key={tier.id} ref={element => {
          if (element) tierRows.current.set(tier.id, element);
          else tierRows.current.delete(tier.id);
        }} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          {index === tiers.length - 1 ? <p className="py-2 text-sm">{tiers.length === 1 ? "全部基数" : "超过前一段上限的部分"}</p>
            : <TextField label={`本段累计上限（${currency}）`} value={tier.upTo} onChange={value => changeTier(tier.id, { upTo: value })} required inputMode="decimal" />}
          <TextField label="约定比例（%）" value={tier.percentage} onChange={value => changeTier(tier.id, { percentage: value })} required inputMode="decimal" />
          {tiers.length > 1 && index < tiers.length - 1 && <Button type="button" variant="ghost"
            aria-label={`移除第 ${index + 1} 个比例分段`} onClick={() => removeTier(tier, index)}>移除此段</Button>}
        </div>)}
        <Button ref={addTierButton} type="button" variant="outline" disabled={tiers.length >= 30} onClick={addTier}>添加比例分段</Button>
        <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{tierNotice}</p>
      </fieldset>}
      <NotesField value={notes} onChange={setNotes} />
    </fieldset>
    {initial && <p className="text-sm text-[var(--lw-text-secondary)]">修改约定不改写已登记应收或原有计算记录。</p>}
    <BillingError error={save.error} />
    <Button type="submit" disabled={save.isPending}>{save.isPending ? "正在保存…" : "保存收费约定"}</Button>
  </form>;
}

type ArrangementSlot = {
  id: string;
  generation: number;
  initial?: FeeArrangement;
  stateRevision: number;
  notice: string;
  refreshError: unknown;
};

export function FeeArrangementsPanel({ client, workspaceId, view, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; onSaved: () => Promise<void>;
}) {
  const [selected, setSelected] = useState("");
  const [editors, setEditors] = useState<ArrangementSlot[]>(() => [{
    id: "", generation: 0, stateRevision: view.state.revision, notice: "", refreshError: null,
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
        stateRevision: id ? view.state.revision : Math.max(view.state.revision, ...current.map(editor => editor.stateRevision)), notice: "", refreshError: null }]);
    }
    setSelected(id);
  }
  function reload(id: string) {
    const initial = view.state.arrangements.find(item => item.id === id);
    if (id && !initial) return;
    reloadFocus.current = id;
    setEditors(current => current.map(editor => editor.id === id ? {
      ...editor, initial, stateRevision: view.state.revision, generation: editor.generation + 1, notice: "", refreshError: null,
    } : editor));
  }
  async function saved(id: string, result: SavedArrangement) {
    const arrangement = result.state.arrangements.find(item => item.id === result.arrangementId);
    setEditors(current => current.map(editor => editor.id === id ? {
      ...editor,
      id: result.arrangementId,
      initial: arrangement ?? editor.initial,
      stateRevision: result.state.revision,
      notice: `上次保存的收费约定${arrangement ? `“${arrangement.title}”` : ""}已记录。后续修改尚需再次保存。`,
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
  return <BillingSection title="收费约定">
    <div className="space-y-2"><p className="text-sm font-medium">收费参考说明（草稿）</p><BillingNotes notes={view.guidance.national.notes} /></div>
    <Choice label="选择收费约定" value={selected} onChange={choose} options={[
      { value: "", label: "新建收费约定" }, ...view.state.arrangements.map(item => ({ value: item.id, label: `${item.title}（${item.clientName}）` })),
      ...missingEditors.map(editor => ({ value: editor.id, label: `${editor.initial?.title ?? "收费约定"}（保留的编辑草稿）` })),
    ]} />
    {editors.map(editor => <div key={editor.id} hidden={selected !== editor.id} className="space-y-3" ref={element => {
      if (element) editorElements.current.set(editor.id, element);
      else editorElements.current.delete(editor.id);
    }}>
      <ArrangementEditor key={editor.generation} client={client} workspaceId={workspaceId} view={view}
        initial={editor.initial} initialRevision={editor.stateRevision} onReload={() => reload(editor.id)}
        onStarted={() => setEditors(current => current.map(item => item.id === editor.id ? { ...item, notice: "", refreshError: null } : item))}
        onSaved={result => saved(editor.id, result)} />
      {editor.notice && <p role="status" className="text-sm">{editor.notice}</p>}
      {!!editor.refreshError && <div className="space-y-2"><p className="text-sm">保存已完成，最新收费资料暂未读取成功；可在收费面板重新加载。</p>
        <BillingError error={editor.refreshError} /></div>}
    </div>)}
  </BillingSection>;
}
