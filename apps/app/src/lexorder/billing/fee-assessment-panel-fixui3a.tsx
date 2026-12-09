import { billingText as c, useBillingLocale, BillingTextError } from "./billing-copy";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { BillingCaseView, ContingencyCalculation, FeeArrangement, FeeAssessmentInput, FeeQuote } from "@legalwork/types/lexorder-billing";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { assessFee, exportBillingInvoice, getBillingCase, quoteFee, voidReceivable } from "./client";
import { BillingError, BillingNotes, BillingSection, billingToday, CheckField, Choice, moneyText, percentText, SourceLink, TextField, useBillingRequestId } from "./ui";
import { BillingWriteRefreshError, useBillingWriteRefresh } from "./write-refresh-fixui3a";
import { ReceivableCredits } from "./adjustments-panel";
import { adjustmentCopy } from "./adjustment-copy";
import { BillingSettingsSection } from "./settings-section";
import { useJurisdictionProfile } from "../jurisdiction-profile-client";

/** Mainland fee guidance shows only where the matter's profile lists the fee-reference entry. */
const FeeReferenceVisible = createContext(true);

function ContingencyReference({ result }: { result: ContingencyCalculation }) {
  useBillingLocale();
  const showGuidance = useContext(FeeReferenceVisible);
  return <div className="space-y-3">
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3">
        <h4 className="font-medium">{c("合同约定计算")}</h4>
        <p>{c("基础费：")}{moneyText(result.baseFee, result.currency)}</p>
        <p>{c("成果报酬：")}{moneyText(result.variableFee, result.currency)}</p>
        <p className="font-medium">{c("合计：")}{moneyText(result.total, result.currency)}</p>
        {result.slices.map((slice, index) => <p key={index} className="text-sm">{c("约定比例")} {slice.rateBps === null ? "—" : percentText(slice.rateBps)}：{slice.formula}（{result.currency}）</p>)}
        <p className="text-sm">{c("触发条件：")}{result.triggerMet ? c("已记录为满足") : c("尚未满足，成果报酬暂不计入")}</p>
      </div>
      {showGuidance && <div className="space-y-2 rounded-[var(--lw-radius-lg)] border border-[var(--lw-border)] p-3">
        <h4 className="font-medium">{result.guidance.province.name}{c("收费指引与全国参考（草稿）")}</h4>
        <p className="text-sm">{c("全国参考按最终实现的债权或减免的债务金额，分段累加；判决金额不自动视为实际实现额。")}</p>
        <ul className="space-y-1 text-sm">{result.guidance.national.tiers.map((tier, index) => {
          const previous = result.guidance.national.tiers[index - 1]?.upTo;
          return <li key={index}>{previous ? c("超过 {value0}", { value0: moneyText(previous, "CNY") }) : c("从零起")}{tier.upTo ? c(" 至 {value0} 的部分", { value0: moneyText(tier.upTo, "CNY") }) : c("的部分")}：{percentText(tier.rateBps)}</li>;
        })}</ul>
        <p>{c("最终实现基数：")}{result.reference.realizedAmount === null ? c("未填写") : moneyText(result.reference.realizedAmount, "CNY")}</p>
        <p>{c("参考限额：")}{result.reference.limit === null ? c("尚不能比较") : moneyText(result.reference.limit, "CNY")}</p>
        <p>{c("比较的服务费合计：")}{moneyText(result.reference.comparedServiceFees, result.currency)}</p>
        {result.reference.exceeds !== null && <p className="font-medium">{result.reference.exceeds ? c("约定服务费高于当前参考值，请核对适用规则与统计范围。") : c("按所填基数，服务费合计未超过当前参考值。")}</p>}
        <p className="text-sm"><SourceLink url={result.guidance.national.url}>{result.guidance.national.law} {result.guidance.national.article}</SourceLink></p>
        <p className="text-sm"><SourceLink url={result.guidance.province.url}>{result.guidance.province.title}</SourceLink></p>
        <BillingNotes notes={result.guidance.province.notes} />
      </div>}
    </div>
    <BillingNotes notes={result.notes} />
    {showGuidance && <details className="space-y-2 text-sm"><summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{c("风险代理适用范围与依据（草稿）")}</summary>
      {result.guidance.restrictions.map((item, index) => <div key={index} className="space-y-1"><p lang="zh">{item.label}</p>
        {item.basis.map(basis => <p key={basis.law + basis.article}><SourceLink url={basis.url}>{basis.law} {basis.article}</SourceLink></p>)}
        <BillingNotes notes={item.notes} /></div>)}
      <BillingNotes notes={result.guidance.national.notes} />
    </details>}
  </div>;
}

function QuoteResult({ quote }: { quote: FeeQuote }) {
  useBillingLocale();
  return <section className="space-y-3" aria-label={c("收费计算过程")}>
    <p className="font-medium">{c("累计应收 {total}，已登记 {previous}，本次新增 {increment}。", { total: moneyText(quote.total, quote.currency), previous: moneyText(quote.previouslyAssessed, quote.currency), increment: moneyText(quote.incrementalAmount, quote.currency) })}</p>
    <p className="text-xs text-[var(--lw-text-secondary)]">{c("原始计算记录（中文；用户填写内容保留原语）")}</p>
    <div tabIndex={0} role="region" aria-label={c("收费计算明细")} className="min-w-0 overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
    <Table containerClassName="overflow-visible"><TableHeader><TableRow><TableHead>{c("项目")}</TableHead><TableHead>{c("计算过程")}</TableHead><TableHead>{c("金额")}</TableHead></TableRow></TableHeader>
      <TableBody>{quote.lines.map((line, index) => <TableRow key={index}><TableCell className="max-w-60 whitespace-normal wrap-anywhere">{line.label}</TableCell>
        <TableCell className="whitespace-normal wrap-anywhere">{line.formula}</TableCell><TableCell>{moneyText(line.amount, quote.currency)}</TableCell></TableRow>)}</TableBody>
    </Table>
    </div>
    <BillingNotes notes={quote.notes} />
    {quote.contingency && <ContingencyReference result={quote.contingency} />}
  </section>;
}

function AssessmentForm({ client, workspaceId, view: latestView, arrangement: latestArrangement, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; arrangement: FeeArrangement; onSaved: () => Promise<void>;
}) {
  useBillingLocale();
  const [baseline, setBaseline] = useState(() => ({ view: latestView, arrangement: latestArrangement }));
  const { view, arrangement } = baseline;
  const [observedView, setObservedView] = useState<BillingCaseView | null>(null);
  const currentView = observedView && observedView.state.revision > latestView.state.revision ? observedView : latestView;
  const hasNewVersion = currentView.state.revision > view.state.revision;
  const heading = useRef<HTMLHeadingElement>(null);
  const previousRecord = view.state.receivables.filter(item => item.arrangementId === arrangement.id && !item.voidedAt).at(-1);
  const previous = previousRecord?.arrangementRevision === arrangement.revision ? previousRecord.request : undefined;
  const [description, setDescription] = useState(arrangement.title);
  const [issuedOn, setIssuedOn] = useState(billingToday());
  const [dueOn, setDueOn] = useState("");
  const [minutes, setMinutes] = useState(String(previous?.totalMinutes ?? 0));
  const [completed, setCompleted] = useState(previous?.completedStageIds ?? []);
  const [resultAmount, setResultAmount] = useState(previous?.resultAmount ?? "0.00");
  const [triggerMet, setTriggerMet] = useState(previous?.triggerMet ?? false);
  const [realized, setRealized] = useState(previous?.referenceRealizedAmount ?? "");
  const [other, setOther] = useState(previous?.otherServiceFees ?? "0.00");
  const requestId = useBillingRequestId();
  const body = (): FeeAssessmentInput => {
    const fields = {
      arrangementId: arrangement.id, description, issuedOn, dueOn: dueOn || null,
      totalMinutes: arrangement.hourly ? Number(minutes) : 0, completedStageIds: arrangement.fixed ? completed : [],
      resultAmount: arrangement.contingency ? resultAmount : "0.00", triggerMet: Boolean(arrangement.contingency && triggerMet),
      referenceRealizedAmount: realized || null, otherServiceFees: other,
    };
    return { ...fields, id: requestId.forInput(fields), expectedRevision: view.state.revision };
  };
  async function checkCalculationBaseline(expectedRevision: number) {
    const current = await getBillingCase(client, workspaceId);
    setObservedView(previous => !previous || current.state.revision >= previous.state.revision ? current : previous);
    if (current.state.revision !== expectedRevision) {
      throw new BillingTextError("账务版本已变化，本次计算结果未采用；当前输入和原编辑基线仍保留，请使用“重新载入（替换当前草稿）”后重新计算。");
    }
  }
  const preview = useMutation({ mutationFn: async () => {
    const input = body();
    // The existing quote endpoint reads current terms without checking expectedRevision.
    // Read before and after it so an intervening update cannot label a newer quote as this draft's calculation.
    await checkCalculationBaseline(input.expectedRevision);
    const quote = await quoteFee(client, workspaceId, input);
    await checkCalculationBaseline(input.expectedRevision);
    return quote;
  } });
  const save = useMutation({ mutationFn: () => assessFee(client, workspaceId, body()), onSuccess: async state => {
    const savedArrangement = state.arrangements.find(item => item.id === arrangement.id);
    const savedView = { ...view, state };
    const savedId = body().id;
    // Only advance automatically for this append. A replay may return unrelated
    // later state and must not silently adopt new terms or cumulative assessments.
    const ownAppend = state.revision === view.state.revision + 1
      && state.receivables.at(-1)?.id === savedId
      && JSON.stringify(state.receivables.slice(0, -1)) === JSON.stringify(view.state.receivables)
      && JSON.stringify(state.arrangements) === JSON.stringify(view.state.arrangements)
      && JSON.stringify(state.fapiao) === JSON.stringify(view.state.fapiao)
      && JSON.stringify(state.payments) === JSON.stringify(view.state.payments);
    if (ownAppend && savedArrangement?.revision === arrangement.revision) setBaseline({ view: savedView, arrangement: savedArrangement });
    else setObservedView(savedView);
    requestId.reset(); preview.reset(); await onSaved();
  } });
  const change = <T,>(setValue: (value: T) => void, value: T) => { setValue(value); preview.reset(); save.reset(); };
  const busy = save.isPending || preview.isPending;
  const reload = () => {
    const current = currentView.state.arrangements.find(item => item.id === arrangement.id);
    if (!current) return;
    const last = currentView.state.receivables.filter(item => item.arrangementId === current.id && !item.voidedAt).at(-1);
    const prior = last?.arrangementRevision === current.revision ? last.request : undefined;
    setBaseline({ view: currentView, arrangement: current });
    setDescription(current.title); setIssuedOn(billingToday()); setDueOn("");
    setMinutes(String(prior?.totalMinutes ?? 0)); setCompleted(prior?.completedStageIds ?? []);
    setResultAmount(prior?.resultAmount ?? "0.00"); setTriggerMet(prior?.triggerMet ?? false);
    setRealized(prior?.referenceRealizedAmount ?? ""); setOther(prior?.otherServiceFees ?? "0.00");
    preview.reset(); save.reset();
    heading.current?.focus();
  };
  return <form className="space-y-4" onSubmit={event => { event.preventDefault(); preview.mutate(); }}>
    <h3 ref={heading} tabIndex={-1} className="text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{c("{title}的应收草稿", { title: arrangement.title })}</h3>
    {hasNewVersion && <div role="status" className="space-y-2 text-sm text-[var(--lw-text-secondary)]">
      <p>{c("账务已有新版本。当前输入、收费条款和已有计算仍按打开时的版本保留；重新载入会以最新条款和已登记累计用量替换当前草稿。")}</p>
      <Button type="button" variant="outline" disabled={busy} onClick={reload}>{c("重新载入（替换当前草稿）")}</Button>
    </div>}
    <p className="text-sm text-[var(--lw-text-secondary)]">{c("填写本约定截至本次的累计用量、已完成阶段和累计成果金额；系统扣除已登记应收，只追加差额。未填到期日的余额单列为“未约定日期”。")}</p>
    {previousRecord && !previous && <p className="text-sm text-[var(--lw-text-secondary)]">{c("收费约定已修改，请按当前条款重新填写累计用量和成果；已登记金额仍参与差额计算。")}</p>}
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={c("应收事项")} value={description} onChange={value => change(setDescription, value)} required maxLength={500} />
        <TextField label={c("登记日期")} type="date" value={issuedOn} onChange={value => change(setIssuedOn, value)} required />
        <TextField label={c("到期日期（可留空）")} type="date" value={dueOn} onChange={value => change(setDueOn, value)} />
        {arrangement.hourly && <TextField label={c("累计计费分钟")} type="number" min="0" step="1" value={minutes} onChange={value => change(setMinutes, value)} required
          hint={c("约定小时费率：{value0}", { value0: moneyText(arrangement.hourly.rate, arrangement.currency) })} />}
      </div>
      {arrangement.fixed && <div className="space-y-2"><h4 className="text-sm font-medium">{c("本次累计计入应收的项目")}</h4>
        {arrangement.fixed.stages.map(stage => <CheckField key={stage.id} label={`${stage.title}：${moneyText(stage.amount, arrangement.currency)}`}
          checked={completed.includes(stage.id)} onChange={checked => change(setCompleted, checked ? [...completed, stage.id] : completed.filter(id => id !== stage.id))} />)}
      </div>}
      {arrangement.contingency && <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={c("累计合同基数（{value0}，{value1}）", { value0: arrangement.contingency.basis === "judgment" ? c("判决金额") : arrangement.contingency.basis === "received" ? c("实际回款") : c("减免债务"), value1: arrangement.currency })}
            value={resultAmount} onChange={value => change(setResultAmount, value)} required inputMode="decimal" />
          <TextField label={c("全国参考的最终实现额（人民币元，可留空）")} value={realized} onChange={value => change(setRealized, value)} inputMode="decimal"
            hint={c("与合同基数分开填写，不自动以判决金额替代。")} />
          <TextField label={c("本约定以外其他环节服务费（{value0}）", { value0: arrangement.currency })} value={other} onChange={value => change(setOther, value)} required inputMode="decimal"
            hint={c("用于比较各环节服务费合计；不要重复填本约定基础费。")} />
        </div>
        <CheckField label={c("已满足合同触发条件：{value0}", { value0: arrangement.contingency.triggerCondition })} checked={triggerMet} onChange={value => change(setTriggerMet, value)} />
      </div>}
    </fieldset>
    <BillingError error={preview.error || save.error} />
    {save.isSuccess && <p role="status">{c("应收差额已登记。")}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="outline" disabled={busy}>{preview.isPending ? c("正在计算…") : c("查看计算过程")}</Button>
      <Button type="button" disabled={busy} onClick={event => { if (event.currentTarget.form?.reportValidity()) save.mutate(); }}>
        {save.isPending ? c("正在登记…") : c("登记本次新增应收")}
      </Button>
    </div>
    {preview.data && <div className="space-y-2">
      {hasNewVersion && <p role="status" className="text-sm text-[var(--lw-text-secondary)]">{c("下方为原编辑版本的计算结果；账务已有新版本，尚未按最新记录重新计算。")}</p>}
      <QuoteResult quote={preview.data} />
    </div>}
  </form>;
}

function InvoiceExport({ client, workspaceId, view }: { client: LegalworkServerClient; workspaceId: string; view: BillingCaseView }) {
  useBillingLocale();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [number, setNumber] = useState("");
  const [date, setDate] = useState(billingToday());
  const [clientName, setClientName] = useState(view.state.arrangements[0]?.clientName ?? "");
  const [address, setAddress] = useState("");
  const active = view.state.receivables.filter(item => !item.voidedAt);
  const exportFile = useMutation({ mutationFn: () => exportBillingInvoice(client, workspaceId, {
    receivableIds: selected.filter(id => active.some(item => item.id === id)), number, date, clientName, clientAddress: address,
  }) });
  return <details className="space-y-4"><summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring text-sm font-medium">{c("导出中文 Word 账单")}</summary>
    {(!view.settings.firmName || !view.settings.accountName || !view.settings.bankName || !view.settings.bankAccount) &&
      <details className="space-y-3" onToggle={event => setSettingsOpen(event.currentTarget.open)}><summary className="cursor-pointer text-sm underline">{adjustmentCopy().settings}</summary>{settingsOpen && <BillingSettingsSection client={client} />}</details>}
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); exportFile.mutate(); }}>
      <fieldset disabled={exportFile.isPending} className="min-w-0 space-y-4">
        <p className="text-sm text-[var(--lw-text-secondary)]">{c("选择同一委托人、同一币种的应收事项。账单为服务明细，不是税务发票；抬头和收款账户来自收费设置。")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={c("账单编号")} value={number} onChange={setNumber} required maxLength={100} />
          <TextField label={c("账单日期")} type="date" value={date} onChange={setDate} required />
          <TextField label={c("委托人")} value={clientName} onChange={setClientName} required maxLength={500} />
          <TextField label={c("委托人地址（可留空）")} value={address} onChange={setAddress} />
        </div>
        <div className="space-y-2">{active.map(item => <CheckField key={item.id} label={`${item.arrangementSnapshot.clientName}：${item.description} ${moneyText(view.reconciliation.receivables.find(row => row.id === item.id)?.amount ?? item.amount, item.currency)}（${item.issuedOn}）`}
          checked={selected.includes(item.id)} onChange={checked => {
            if (checked && selected.length === 0) setClientName(item.arrangementSnapshot.clientName);
            setSelected(old => checked ? [...old, item.id] : old.filter(id => id !== item.id));
          }} />)}</div>
        {!active.length && <p className="text-sm text-[var(--lw-text-secondary)]">{c("暂无可导出的有效应收，请先登记应收事项。")}</p>}
      </fieldset>
      <BillingError error={exportFile.error} />
      {exportFile.isSuccess && <p role="status" className="text-sm">{c("上次中文账单已生成，已请求下载。")}</p>}
      <Button type="submit" variant="outline" disabled={exportFile.isPending || !selected.some(id => active.some(item => item.id === id))}>
        {exportFile.isPending ? c("正在导出…") : c("下载中文账单")}
      </Button>
    </form>
  </details>;
}

function ReceivableCorrection({ client, workspaceId, view, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; onSaved: () => Promise<void>;
}) {
  useBillingLocale();
  const [selected, setSelected] = useState("");
  const [reason, setReason] = useState("");
  const active = view.state.receivables.filter(item => !item.voidedAt);
  const save = useMutation({ mutationFn: () => {
    if (!active.some(item => item.id === selected)) throw new BillingTextError("请选择需要更正的应收记录。");
    return voidReceivable(client, workspaceId, { expectedRevision: view.state.revision, id: selected, reason });
  }, onSuccess: async () => { setSelected(""); setReason(""); await onSaved(); } });
  if (!active.length) return null;
  return <details className="space-y-3"><summary className="cursor-pointer rounded-[var(--lw-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring text-sm font-medium">{c("更正尚未收付或开票的应收")}</summary>
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
      <p className="text-sm text-[var(--lw-text-secondary)]">{c("选定记录将标记为作废并保留原计算。从同一约定最后一笔累计应收开始更正；如已关联票款，先核对并解除相关分配。更正后可按正确用量重新登记差额。")}</p>
      <fieldset disabled={save.isPending} className="min-w-0 grid gap-3 sm:grid-cols-2">
        <Choice label={c("原应收记录")} value={selected} onChange={setSelected} options={[
          { value: "", label: c("请选择原应收") }, ...active.map(item => ({ value: item.id, label: `${item.issuedOn} ${item.description} ${moneyText(item.amount, item.currency)}` })),
        ]} />
        <TextField label={c("更正原因")} value={reason} onChange={setReason} required maxLength={500} />
      </fieldset>
      <BillingError error={save.error} />
      {save.isSuccess && <p role="status" className="text-sm">{c("原应收已标记作废并保留历史。")}</p>}
      <Button type="submit" variant="outline" disabled={save.isPending}>{save.isPending ? c("正在更正…") : c("作废所选应收")}</Button>
    </form>
  </details>;
}

export function FeeAssessmentPanel({ client, workspaceId, view, onSaved }: {
  client: LegalworkServerClient; workspaceId: string; view: BillingCaseView; onSaved: () => Promise<void>;
}) {
  useBillingLocale();
  const [selection, setSelection] = useState(view.state.arrangements[0]?.id ?? "");
  const [visited, setVisited] = useState(() => view.state.arrangements.slice(0, 1).map(item => item.id));
  const savedRefresh = useBillingWriteRefresh(view.state.revision, onSaved);
  const activeArrangements = view.state.arrangements.filter(item => !view.state.terminations.some(event => event.arrangementId === item.id));
  const arrangement = activeArrangements.find(item => item.id === selection) ?? activeArrangements[0];
  const arrangementId = arrangement?.id;
  useEffect(() => {
    if (arrangementId) setVisited(current => current.includes(arrangementId) ? current : [...current, arrangementId]);
  }, [arrangementId]);
  const profile = useJurisdictionProfile(client, { workspaceId });
  const showGuidance = profile.data?.practice.projectEntries?.includes("fee-reference") ?? false;
  return <FeeReferenceVisible value={showGuidance}><BillingSection title={c("应收与中文账单")}>
    <BillingWriteRefreshError failure={savedRefresh.failure} />
    {showGuidance && <details className="space-y-2 text-sm"><summary className="cursor-pointer">{adjustmentCopy().guidance}</summary><BillingNotes notes={view.guidance.national.notes} /></details>}
    {arrangement ? <>
      <Choice label={c("本次使用的收费约定")} value={arrangement.id} options={activeArrangements.map(item => ({ value: item.id, label: item.title + "（" + item.currency + "）" }))} onChange={id => {
        setVisited(current => [...new Set([...current, arrangement.id, id])]);
        setSelection(id);
      }} />
      {activeArrangements.filter(item => item.id === arrangement.id || visited.includes(item.id)).map(item => <div key={item.id} hidden={item.id !== arrangement.id}>
        <AssessmentForm client={client} workspaceId={workspaceId} view={view} arrangement={item} onSaved={savedRefresh.refresh} />
      </div>)}
    </> : <p className="text-sm">{c("请先在“收费约定”登记本案收费方式。")}</p>}
    <h3 className="text-sm font-medium">{c("已登记应收")}</h3>
    {!view.state.receivables.length ? <p className="text-sm text-[var(--lw-text-secondary)]">{c("暂无应收记录。")}</p> : <div tabIndex={0} role="region" aria-label={c("已登记应收")} className="min-w-0 overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
    <Table containerClassName="overflow-visible">
      <TableHeader><TableRow>{[c("事项"),c("币种"), adjustmentCopy().original, adjustmentCopy().net,c("已分配收款"),c("未收"),c("到期日"),c("账龄")].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{view.state.receivables.map(item => {
        const match = view.reconciliation.receivables.find(row => row.id === item.id);
        return <TableRow key={item.id}><TableCell className="max-w-60 whitespace-normal wrap-anywhere">{item.description}{item.voidedAt ? c("（已作废）") : ""}</TableCell><TableCell>{item.currency}</TableCell>
          <TableCell>{item.amount}</TableCell><TableCell>{match?.amount ?? "—"}</TableCell><TableCell>{match?.allocated ?? "0.00"}</TableCell><TableCell>{match?.outstanding ?? "—"}</TableCell>
          <TableCell>{item.dueOn ?? c("未约定")}</TableCell><TableCell>{match?.overdueDays === null || match?.overdueDays === undefined ? "—" : match.overdueDays > 0 ? c("逾期 {value0} 天", { value0: match.overdueDays }) : c("未逾期")}</TableCell></TableRow>;
      })}</TableBody>
    </Table>
    </div>}
    <ReceivableCredits client={client} workspaceId={workspaceId} view={view} onSaved={savedRefresh.refresh} />
    <ReceivableCorrection client={client} workspaceId={workspaceId} view={view} onSaved={savedRefresh.refresh} />
    <InvoiceExport client={client} workspaceId={workspaceId} view={view} />
  </BillingSection></FeeReferenceVisible>;
}
