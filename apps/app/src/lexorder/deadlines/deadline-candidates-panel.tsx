import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import type { DateCandidate, DeadlineStep, RegisteredDeadline } from "@legalwork/types/lexorder-dates";
import type { LegalContextView } from "@legalwork/types/lexorder-legal-context";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { useCalendarRefresh } from "@/react-app/domains/calendar/calendar-queries";
import { SectionHeading, Surface } from "@/react-app/design-system/surface";
import { getLegalContext } from "../legal-context-client";
import { caseDeadlineQuery, deadlineLegalContextKey, registerDeadlineCandidate } from "./deadline-client";

type CaseProps = { client: LegalworkServerClient; workspaceId: string };

function needsReview(calculatedAt: string | null | undefined, switchedAt: string | undefined) {
  return Boolean(calculatedAt && switchedAt && Date.parse(calculatedAt) <= Date.parse(switchedAt));
}

function candidateCalculatedAt(candidate: DateCandidate) {
  return candidate.calculatedAt ?? (candidate.sourceKind === "calculation" ? candidate.createdAt : undefined);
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

function DeadlineRow({ title, due, candidate, calculation, review, action }: {
  title: string;
  due: string;
  candidate: DateCandidate | null;
  calculation?: RegisteredDeadline["calculation"];
  review: boolean;
  action?: ReactNode;
}) {
  const calculationCandidate = !calculation || candidate?.sourceId === calculation.sourceId ? candidate : null;
  const uncovered = calculationCandidate?.details?.covered === false;
  return <li className="space-y-1 py-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 break-words text-sm font-medium">{title}</p>
          {review && <ReviewBadge />}
        </div>
        <p className="text-xs text-muted-foreground">
          {t(uncovered && due === calculationCandidate?.details?.nominalDue ? "lexorder.deadline.nominal_due" : "lexorder.deadline.due")}
          {" "}<time className="tabular-nums" dateTime={due}>{due}</time>
        </p>
        {uncovered && <p className="text-xs text-muted-foreground">{t("lexorder.deadline.uncovered")}</p>}
      </div>
      {action}
    </div>
    <CalculationDetails candidate={calculationCandidate} calculation={calculation} />
  </li>;
}

export function DeadlineCandidatesPanel({ client, workspaceId, active }: CaseProps & { active: boolean }) {
  const queryClient = useQueryClient();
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

  return <section aria-label={t("lexorder.deadline.title")} aria-busy={query.isPending || context.isPending}>
    <Surface className="overflow-hidden border-border/60 shadow-none">
      <SectionHeading className="items-center border-b border-border/50 px-4 py-3" title={t("lexorder.deadline.title")} action={
        <Button type="button" variant="ghost" size="icon-sm" disabled={query.isFetching}
          onClick={() => { void query.refetch(); }} aria-label={t("common.refresh")} title={t("common.refresh")}>
          <RefreshCw aria-hidden />
        </Button>
      } />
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
            : <ul className="divide-y divide-border/60">{query.data.candidates.map(candidate => <DeadlineRow
                key={candidate.id} title={candidate.title} due={candidate.due} candidate={candidate}
                review={needsReview(candidateCalculatedAt(candidate), switchedAt)}
                action={<Button type="button" size="sm" variant="outline" disabled={register.isPending}
                  onClick={() => register.mutate(candidate.id)}>
                  {t(register.isPending && register.variables === candidate.id ? "lexorder.deadline.registering" : "lexorder.deadline.register")}
                </Button>}
              />)}</ul>}
        </div>
        <div className="min-w-0">
          <SectionHeading size="sidebar" title={t("lexorder.deadline.registered")} />
          {query.data.registered.length === 0
            ? <p className="py-3 text-sm text-muted-foreground">{t("lexorder.deadline.no_registered")}</p>
            : <ul className="divide-y divide-border/60">{query.data.registered.map(item => <DeadlineRow
                key={item.calendarItemId} title={item.title} due={item.date} candidate={item.candidate}
                calculation={item.calculation} review={needsReview(item.calculatedAt, switchedAt)}
              />)}</ul>}
        </div>
      </div>}
    </Surface>
  </section>;
}

export function DeadlineJurisdictionReview({ client, workspaceId, view }: CaseProps & { view: LegalContextView | undefined }) {
  const switchedAt = view?.context.history.at(-1)?.at;
  const query = useQuery({ ...caseDeadlineQuery(client, workspaceId), enabled: Boolean(switchedAt) });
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
    if (needsReview(candidateCalculatedAt(item), switchedAt)) entries.set(item.id, { title: item.title, date: item.due });
  }
  if (!switchedAt || (entries.size === 0 && !query.isPending && !query.isError)) return null;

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
