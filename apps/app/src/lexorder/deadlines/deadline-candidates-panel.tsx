import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calculator, ChevronRight, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import type { DateCandidate, DeadlineStep, RegisteredDeadline } from "@legalwork/types/lexorder-dates";
import type { LegalContextView } from "@legalwork/types/lexorder-legal-context";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { currentLocale, t } from "@/i18n";
import { useCalendarRefresh } from "@/react-app/domains/calendar/calendar-queries";
import { SectionHeading, Surface } from "@/react-app/design-system/surface";
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion";
import { getLegalContext } from "../legal-context-client";
import { MatterFactsButton } from "../matter/matter-facts-form";
import { p6Text } from "../p6-ui";
import { caseDeadlineQuery, deadlineLegalContextKey, deleteDeadlineCandidate, getDeadlineRules, recalculateDeadlineCandidate, registerDeadlineCandidate } from "./deadline-client";
import { ManualDeadlineForm } from "./manual-deadline-form";

type CaseProps = { client: LegalworkServerClient; workspaceId: string };
type OpenSms = (input: { workspaceId: string; smsId: string }) => void;

function needsReview(calculatedAt: string | null | undefined, switchedAt: string | undefined) {
  return Boolean(calculatedAt && switchedAt && Date.parse(calculatedAt) <= Date.parse(switchedAt));
}

function candidateNeedsReview(candidate: DateCandidate) {
  return candidate.reviewRequired ?? !candidate.matterSnapshot;
}

const reviewCopy = {
  zh: { recalculate: "核对并重新计算", trigger: "已核实的起算日期", rule: "适用期限规则", submit: "按当前本案重新计算", busy: "正在重新计算…", legacy: "此候选缺少本案事实快照，请核对起算日期和规则后重新计算。", missing: "待补资料", failed: "重新计算未完成", sms: "此候选来自法院短信，请从本案短信记录核对送达事实并重新计算。", rulesFailed: "无法读取期限规则", facts: "缺少案件事实时，可在案件信息中补齐；法院地和受理机关仍从本案资料更正。" },
  en: { recalculate: "Review and recalculate", trigger: "Confirmed trigger date", rule: "Applicable deadline rule", submit: "Recalculate for this matter", busy: "Recalculating…", legacy: "This candidate lacks a matter snapshot. Check the trigger date and rule before recalculating.", missing: "Information needed", failed: "Could not recalculate", sms: "This candidate comes from a court SMS. Review its service facts in this matter's SMS records and recalculate there.", rulesFailed: "Could not read the deadline rules", facts: "Complete missing matter facts in Matter details. Correct the forum and institution in this matter's own settings." },
  de: { recalculate: "Prüfen und neu berechnen", trigger: "Bestätigtes auslösendes Datum", rule: "Anwendbare Fristenregel", submit: "Für diese Akte neu berechnen", busy: "Wird neu berechnet…", legacy: "Diesem Vorschlag fehlt der Stand der Aktenangaben. Auslösendes Datum und Regel vor der Neuberechnung prüfen.", missing: "Angaben fehlen", failed: "Neuberechnung fehlgeschlagen", sms: "Dieser Vorschlag stammt aus einer Gerichts-SMS. Zustellungsangaben in den SMS-Einträgen dieser Akte prüfen und dort neu berechnen.", rulesFailed: "Fristenregeln konnten nicht gelesen werden", facts: "Fehlende Angaben in den Akteninformationen ergänzen. Gerichtsstand und Institution in den Einstellungen dieser Akte korrigieren." },
};

const rowCopy = {
  zh: { trigger: "起算依据日", remove: "删除候选", removeFailed: "未能删除候选" },
  en: { trigger: "Trigger date", remove: "Delete candidate", removeFailed: "Could not delete the candidate" },
  de: { trigger: "Auslösendes Datum", remove: "Vorschlag löschen", removeFailed: "Vorschlag konnte nicht gelöscht werden" },
};

function RecalculateCandidate({ client, workspaceId, candidate, onOpenSms, active }: CaseProps & { candidate: DateCandidate; onOpenSms?: OpenSms; active: boolean }) {
  const c = reviewCopy[currentLocale()];
  const id = useId();
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [ruleId, setRuleId] = useState(candidate.ruleId);
  const [triggerDate, setTriggerDate] = useState(candidate.triggerDate);
  const [ruleOpen, setRuleOpen] = useState(false);
  useEffect(() => { if (!active) setRuleOpen(false); }, [active]);
  const rules = useQuery({ queryKey: ["lexorder-deadline-rules", client.baseUrl, client.credentialScope], queryFn: ({ signal }) => getDeadlineRules(client, signal), enabled: open && candidate.sourceKind !== "sms", retry: false });
  const recalculate = useMutation({
    mutationFn: () => recalculateDeadlineCandidate(client, workspaceId, candidate.id, { ruleId, triggerDate }),
    onSuccess: result => {
      if (result.status !== "calculated") return;
      cache.setQueryData(caseDeadlineQuery(client, workspaceId).queryKey, current => current && ({ ...current, candidates: current.candidates.map(item => item.id === candidate.id ? result.candidate : item) }));
    },
  });
  if (candidate.sourceKind === "sms") return <div className="space-y-2">
    <p className="text-xs text-muted-foreground">{c.sms}</p>
    {onOpenSms && <Button type="button" size="sm" variant="outline" onClick={() => onOpenSms({ workspaceId, smsId: candidate.sourceId })}>{p6Text("lexorder.p6.sms.title")}</Button>}
  </div>;
  const choices = rules.data?.rules.map(rule => ({ value: rule.id, label: rule.name })) ?? [];
  const knownRule = choices.some(choice => choice.value === ruleId);
  return <div className="space-y-3">
    <Button size="sm" variant="outline" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls={id}>{c.recalculate}</Button>
    {open && <div className="space-y-2"><p className="text-xs text-muted-foreground">{c.facts}</p><MatterFactsButton client={client} workspaceId={workspaceId} active={active} /></div>}
    {open && <form id={id} className="space-y-3 rounded-lg border border-border p-3" onSubmit={event => { event.preventDefault(); if (triggerDate && knownRule && !recalculate.isPending) recalculate.mutate(); }}>
      <div className="grid gap-3 @min-[440px]/project-page:grid-cols-2">
        <Label className="grid gap-2">{c.trigger}<Input type="date" required value={triggerDate} disabled={recalculate.isPending} onChange={event => { setTriggerDate(event.target.value); recalculate.reset(); }} /></Label>
        <div className="space-y-2"><Label htmlFor={id + "-rule"}>{c.rule}</Label>
          <Select items={choices} value={knownRule ? ruleId : null} onValueChange={value => { if (value) { setRuleId(value); recalculate.reset(); } }} disabled={recalculate.isPending || rules.isPending}
            open={active && ruleOpen} onOpenChange={open => { if (active) setRuleOpen(open); }}>
            <SelectTrigger id={id + "-rule"} className="w-full"><SelectValue placeholder={candidate.title} /></SelectTrigger>
            <SelectContent finalFocus={active ? undefined : false}>{choices.map(choice => <SelectItem key={choice.value} value={choice.value}>{choice.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      {rules.isError && <p role="alert" className="text-xs text-destructive">{c.rulesFailed} <Button size="sm" variant="link" type="button" onClick={() => void rules.refetch()}>{t("common.refresh")}</Button></p>}
      {recalculate.data && recalculate.data.status !== "calculated" && <div role="status" className="space-y-1 text-sm text-muted-foreground"><p>{c.missing} · {recalculate.data.message}</p><ul className="list-disc ps-4">{recalculate.data.missingFacts.map(fact => <li key={fact}>{fact}</li>)}</ul></div>}
      {recalculate.isError && <p role="alert" className="text-sm text-destructive">{c.failed} · {recalculate.error.message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={recalculate.isPending || !triggerDate || !knownRule} aria-busy={recalculate.isPending}>{recalculate.isPending ? c.busy : c.submit}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={recalculate.isPending} onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
      </div>
    </form>}
  </div>;
}

function ReviewBadge() {
  return <Badge variant="outline">{t("lexorder.deadline.review")}</Badge>;
}

function CalculationDetails({ candidate, calculation }: {
  candidate: DateCandidate | null;
  calculation: RegisteredDeadline["calculation"] | undefined;
}) {
  const details = candidate?.details;
  if (!details && !calculation) return null;
  const basis = details?.basis.map(({ law, article, url }) => ({ label: `${law} ${article}`, url }))
    ?? calculation?.sources.map(source => ({ label: source, url: source })) ?? [];
  const steps: DeadlineStep[] = details?.steps ?? calculation?.trace.map(label => ({ label })) ?? [];

  return <Collapsible>
    <CollapsibleTrigger render={<Button type="button" variant="ghost" size="sm" className="group px-0" />}>
      <ChevronRight className="group-aria-expanded:rotate-90" aria-hidden />
      {t("lexorder.deadline.calculation")}
    </CollapsibleTrigger>
    <CollapsibleContent className="space-y-3 pb-2 text-sm">
      {details?.status === "draft" && <Badge variant="outline">{t("lexorder.deadline.draft")}</Badge>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {candidate && <>
          <dt className="text-muted-foreground">{t("lexorder.deadline.trigger_date")}</dt>
          <dd><time dateTime={candidate.triggerDate}>{candidate.triggerDate}</time></dd>
        </>}
        <dt className="text-muted-foreground">{t("lexorder.deadline.rule_version")}</dt>
        <dd>{details?.ruleVersion ?? calculation?.version}</dd>
        {details && <>
          <dt className="text-muted-foreground">{t("lexorder.deadline.nominal_due")}</dt>
          <dd><time dateTime={details.nominalDue}>{details.nominalDue}</time></dd>
          <dt className="text-muted-foreground">{t("lexorder.deadline.profile_version")}</dt>
          <dd>{details.profileVersion}</dd>
          {details.coveredYears.length > 0 && <>
            <dt className="text-muted-foreground">{t("lexorder.deadline.covered_years")}</dt>
            <dd>{details.coveredYears.join(" · ")}</dd>
          </>}
        </>}
      </dl>
      {basis.length > 0 && <div>
        <p className="font-medium">{t("lexorder.deadline.basis")}</p>
        <ul className="mt-1 list-disc space-y-1 break-words pl-5 text-muted-foreground">
          {basis.map(({ label, url }, index) => <li key={index}>
            {/^https?:\/\//i.test(url)
              ? <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-foreground">{label}</a>
              : label}
          </li>)}
        </ul>
      </div>}
      {steps.length > 0 && <div>
        <p className="font-medium">{t("lexorder.deadline.steps")}</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted-foreground">
          {steps.map((step, index) => <li key={index}>
            {step.label}{step.date && <> <time dateTime={step.date}>{step.date}</time></>}
            {step.note && <span className="block">{step.note}</span>}
          </li>)}
        </ol>
      </div>}
    </CollapsibleContent>
  </Collapsible>;
}

function DeadlineRow({ title, due, candidate, calculation, review, action, children, motionIndex }: {
  title: string;
  due: string;
  candidate: DateCandidate | null;
  calculation?: RegisteredDeadline["calculation"];
  review: boolean;
  action?: ReactNode;
  children?: ReactNode;
  motionIndex: number;
}) {
  const calculationCandidate = !calculation || candidate?.sourceId === calculation.sourceId ? candidate : null;
  const uncovered = calculationCandidate?.details?.covered === false;
  return <li {...surfaceMotionItem(motionIndex)} className="space-y-1 py-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 break-words text-sm font-medium">{title}</p>
          {review && <ReviewBadge />}
        </div>
        <p className="text-xs text-muted-foreground">
          {t(uncovered && due === calculationCandidate?.details?.nominalDue ? "lexorder.deadline.nominal_due" : "lexorder.deadline.due")}
          {" "}<time className="tabular-nums" dateTime={due}>{due}</time>
          {candidate && <> · {rowCopy[currentLocale()].trigger} <time className="tabular-nums" dateTime={candidate.triggerDate}>{candidate.triggerDate}</time></>}
        </p>
        {uncovered && <p className="text-xs text-muted-foreground">{t("lexorder.deadline.uncovered")}</p>}
      </div>
      {action}
    </div>
    {children}
    <CalculationDetails candidate={calculationCandidate} calculation={calculation} />
  </li>;
}

export function DeadlineCandidatesPanel({ client, workspaceId, active, onOpenSms, manualRequest }: CaseProps & { active: boolean; onOpenSms?: OpenSms; manualRequest?: number }) {
  const queryClient = useQueryClient();
  const manualId = useId();
  const [manualOpen, setManualOpen] = useState(false);
  useEffect(() => { if (manualRequest) setManualOpen(true); }, [manualRequest]);
  const refreshCalendar = useCalendarRefresh();
  const contextKey = deadlineLegalContextKey(client, workspaceId);
  const query = useQuery({ ...caseDeadlineQuery(client, workspaceId), refetchInterval: active ? 60_000 : false });
  const context = useQuery({ queryKey: contextKey, queryFn: ({ signal }) => getLegalContext(client, workspaceId, signal) });
  const switchedAt = context.data?.context.history.at(-1)?.at;
  const register = useMutation({
    mutationFn: (id: string) => registerDeadlineCandidate(client, workspaceId, id),
    onSuccess: () => {
      refreshCalendar();
      void queryClient.invalidateQueries({ queryKey: contextKey });
      toast.success(t("lexorder.deadline.registered_success"));
    },
    onError: () => toast.error(t("lexorder.deadline.register_failed")),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteDeadlineCandidate(client, workspaceId, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: caseDeadlineQuery(client, workspaceId).queryKey }),
    onError: error => toast.error(rowCopy[currentLocale()].removeFailed + " · " + error.message),
  });

  return <section aria-label={t("lexorder.deadline.title")} aria-busy={query.isPending || context.isPending}>
    <Surface className="overflow-hidden border-border/60 shadow-none">
      <SectionHeading className="items-center border-b border-border/50 px-4 py-3" title={t("lexorder.deadline.title")} action={
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" aria-expanded={manualOpen} aria-controls={manualId} onClick={() => setManualOpen(open => !open)}>
            <Calculator aria-hidden />{t("lexorder.deadline.manual_calculate")}
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" disabled={query.isFetching}
            onClick={() => { void query.refetch(); }} aria-label={t("common.refresh")} title={t("common.refresh")}>
            <RefreshCw aria-hidden />
          </Button>
        </div>
      } />
      {manualOpen && <ManualDeadlineForm client={client} workspaceId={workspaceId} active={active} id={manualId} onClose={() => setManualOpen(false)} />}
      {context.isError && <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <p role="alert" className="text-sm text-destructive">{t("lexorder.deadline.context_failed")}</p>
        <Button type="button" variant="outline" size="sm" disabled={context.isFetching}
          onClick={() => { void context.refetch(); }}>{t("workspace_files.try_again")}</Button>
      </div>}
      {query.isPending && <p role="status" className="p-4 text-sm text-muted-foreground">{t("lexorder.deadline.loading")}</p>}
      {query.isError && <div className="flex items-center justify-between gap-2 px-4 py-3">
        <p role="alert" className="text-sm text-destructive">{t("lexorder.deadline.load_failed")}</p>
        <Button type="button" variant="outline" size="sm" disabled={query.isFetching}
          onClick={() => { void query.refetch(); }}>{t("workspace_files.try_again")}</Button>
      </div>}
      {query.data && <div className="grid gap-5 p-4 @min-[640px]/project-page:grid-cols-2">
        <div className="min-w-0">
          <SectionHeading size="sidebar" title={t("lexorder.deadline.candidates")} />
          {query.data.candidates.length === 0
            ? <p className="py-3 text-sm text-muted-foreground">{t("lexorder.deadline.no_candidates")}</p>
            : <ul {...surfaceMotionGroup} className="divide-y divide-border/60">{query.data.candidates.map((candidate, index) => <DeadlineRow
                key={candidate.id} motionIndex={index} title={candidate.title} due={candidate.due} candidate={candidate}
                review={candidateNeedsReview(candidate)}
                action={<div className="flex items-center gap-1">
                  <Button type="button" size="sm" variant="outline" disabled={register.isPending || candidateNeedsReview(candidate)}
                    onClick={() => register.mutate(candidate.id)}>
                    {t(register.isPending && register.variables === candidate.id ? "lexorder.deadline.registering" : "lexorder.deadline.register")}
                  </Button>
                  {candidate.sourceKind === "calculation" && <Button type="button" size="icon-sm" variant="ghost" disabled={remove.isPending || register.isPending}
                    aria-label={rowCopy[currentLocale()].remove} title={rowCopy[currentLocale()].remove} onClick={() => remove.mutate(candidate.id)}>
                    <Trash2 aria-hidden />
                  </Button>}
                </div>}
              >
                {candidateNeedsReview(candidate) && <div className="space-y-2 pt-2"><p role="status" className="text-xs text-muted-foreground">{candidate.reviewReason || reviewCopy[currentLocale()].legacy}</p><RecalculateCandidate client={client} workspaceId={workspaceId} candidate={candidate} onOpenSms={onOpenSms} active={active} /></div>}
                {register.isError && register.variables === candidate.id && <p role="alert" className="text-xs text-destructive">{register.error.message}</p>}
              </DeadlineRow>)}</ul>}
        </div>
        <div className="min-w-0">
          <SectionHeading size="sidebar" title={t("lexorder.deadline.registered")} />
          {query.data.registered.length === 0
            ? <p className="py-3 text-sm text-muted-foreground">{t("lexorder.deadline.no_registered")}</p>
            : <ul {...surfaceMotionGroup} className="divide-y divide-border/60">{query.data.registered.map((item, index) => <DeadlineRow
                key={item.calendarItemId} motionIndex={index} title={item.title} due={item.date} candidate={item.candidate}
                calculation={item.calculation} review={needsReview(item.calculatedAt, switchedAt)}
              />)}</ul>}
        </div>
      </div>}
    </Surface>
  </section>;
}

export function DeadlineJurisdictionReview({ client, workspaceId, view }: CaseProps & { view: LegalContextView | undefined }) {
  const switchedAt = view?.context.history.at(-1)?.at;
  const query = useQuery({ ...caseDeadlineQuery(client, workspaceId), enabled: Boolean(view) });
  const entries = new Map<string, { title: string; date?: string }>();

  for (const item of view?.calculationsNeedingReview ?? []) {
    entries.set(item.id, { title: item.title });
  }
  for (const item of query.data?.registered ?? []) {
    if (entries.has(item.calendarItemId) || needsReview(item.calculatedAt, switchedAt)) {
      entries.set(item.calendarItemId, { title: item.title, date: item.date });
    }
  }
  for (const item of query.data?.candidates ?? []) {
    if (candidateNeedsReview(item)) entries.set(item.id, { title: item.title, date: item.due });
  }
  if (!view || (entries.size === 0 && !query.isPending && !query.isError)) return null;

  return <>
    <DropdownMenuSeparator />
    <DropdownMenuGroup>
      {query.isPending && <p role="status" className="px-3 py-2 text-sm text-muted-foreground">{t("lexorder.deadline.loading")}</p>}
      {query.isError && <>
        <p role="alert" className="px-3 py-2 text-sm text-destructive">{t("lexorder.deadline.load_failed")}</p>
        <DropdownMenuItem disabled={query.isFetching} closeOnClick={false} onClick={() => { void query.refetch(); }}>
          {t("workspace_files.try_again")}
        </DropdownMenuItem>
      </>}
      {entries.size > 0 && <>
        <DropdownMenuLabel>{t("lexorder.calculation_review", { count: entries.size })}</DropdownMenuLabel>
        <ul className="space-y-2 px-3 pb-2 text-sm">
          {[...entries].map(([id, item]) => <li key={id} className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 break-words">{item.title}</span>
            {item.date && <time className="text-xs tabular-nums text-muted-foreground" dateTime={item.date}>{item.date}</time>}
            <ReviewBadge />
          </li>)}
        </ul>
      </>}
    </DropdownMenuGroup>
  </>;
}
