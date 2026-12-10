import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { SectionHeading, Surface } from "@/react-app/design-system/surface";
import { useCalendarRefresh } from "@/react-app/domains/calendar/calendar-queries";
import { actOnPendingDate, pendingDatesQuery, type PendingDate, type PendingDateAction, type PendingDateCalculation } from "./client";

// Court SMS times carry their own +08:00 clock; show it as written, never converted to UTC.
const dateLabel = (date: string) => date.includes("T") ? `${date.slice(0, 10)} ${date.slice(11, 16)}` : date;

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/** A period without a known start: the received date and, when several rules fit, the rule to count by. */
function CalcFields({ calc, busy, onCalculate }: {
  calc: NonNullable<PendingDate["calc"]>; busy: boolean; onCalculate: (calculation: PendingDateCalculation) => void;
}) {
  const [date, setDate] = useState("");
  const [ruleId, setRuleId] = useState(calc.options[0]?.ruleId ?? "");
  const calculate = (nextDate: string, nextRuleId: string) => {
    const option = calc.options.find(item => item.ruleId === nextRuleId);
    if (option && validDate(nextDate)) onCalculate({ receivedDate: nextDate, ruleId: option.ruleId, amount: option.amount });
  };
  const choices = calc.options.map(item => ({ value: item.ruleId, label: item.label }));
  return <div className="flex flex-wrap items-center gap-2 text-xs" aria-busy={busy}>
    <label className="flex items-center gap-1.5">
      <span className="text-muted-foreground">{t("lexorder.pending_dates.received_date")}</span>
      <Input type="date" className="h-8 w-40" value={date} disabled={busy}
        onChange={event => { setDate(event.target.value); calculate(event.target.value, ruleId); }} />
    </label>
    {choices.length > 1 && <Select value={ruleId} items={choices} disabled={busy}
      onValueChange={value => { if (value) { setRuleId(value); calculate(date, value); } }}>
      <SelectTrigger size="sm" aria-label={t("lexorder.pending_dates.rule")}><SelectValue /></SelectTrigger>
      <SelectContent>{choices.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
    </Select>}
    {calc.hint && <span className="text-muted-foreground">{calc.hint}</span>}
  </div>;
}

function PendingDatesList({ client, items, showMatter }: { client: LegalworkServerClient; items: PendingDate[]; showMatter: boolean }) {
  const refresh = useCalendarRefresh();
  const act = useMutation({
    mutationFn: ({ item, action, calculation }: { item: PendingDate; action: PendingDateAction; calculation?: PendingDateCalculation }) =>
      actOnPendingDate(client, item, action, calculation),
    onSuccess: refresh,
    onError: error => toast.error(`${t("lexorder.pending_dates.action_failed")} · ${error.message}`),
  });
  const button = (item: PendingDate, action: PendingDateAction, label: string, variant: "default" | "outline" | "ghost", disabled = false) =>
    <Button type="button" size="sm" variant={variant} disabled={disabled || act.isPending}
      title={disabled ? item.calc ? t("lexorder.pending_dates.fill_received_date") : item.note ?? undefined : undefined}
      aria-busy={act.isPending && act.variables?.item.key === item.key && act.variables.action === action}
      onClick={() => act.mutate({ item, action })}>{label}</Button>;
  return <ul className="divide-y divide-border/60">{items.map(item => <li key={`${item.workspaceId}:${item.key}`} className="flex flex-wrap items-start justify-between gap-2 py-3">
    <div className="min-w-0 flex-1 space-y-1">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <Badge variant="secondary">{t(`lexorder.pending_dates.kind.${item.kind}`)}</Badge>
        {item.state === "auto-added" && <Badge variant="outline">{t("lexorder.pending_dates.auto_added")}</Badge>}
        {item.date ? <time className="tabular-nums text-muted-foreground" dateTime={item.date}>{dateLabel(item.date)}</time>
          : <span className="font-medium text-amber-11">{t("lexorder.pending_dates.check_date")}</span>}
      </div>
      <p className="break-words text-sm font-medium">{item.title}</p>
      {showMatter && <p className="truncate text-xs text-muted-foreground">{item.workspaceName}</p>}
      <p className="line-clamp-3 border-s-2 border-border ps-2 text-xs text-muted-foreground">
        {t(`lexorder.pending_dates.source.${item.source}`)}：“{item.quote}”
      </p>
      {item.calc && <CalcFields calc={item.calc} busy={act.isPending && act.variables?.item.key === item.key}
        onCalculate={calculation => act.mutate({ item, action: "calculate", calculation })} />}
      {item.note && <p className="text-xs text-muted-foreground">{item.note}</p>}
    </div>
    <div className="flex shrink-0 items-center gap-1">
      {item.state === "auto-added" ? <>
        {button(item, "keep", t("lexorder.pending_dates.keep"), "outline")}
        {button(item, "undo", t("lexorder.pending_dates.undo"), "ghost")}
      </> : <>
        {button(item, "add", t("lexorder.pending_dates.add"), item.canAdd ? "default" : "outline", !item.canAdd)}
        {button(item, "ignore", t("lexorder.pending_dates.ignore"), "ghost")}
      </>}
    </div>
  </li>)}</ul>;
}

/** Older or remote servers without this list answer 404; the matter page then shows nothing. */
const unsupported = (error: Error) => error instanceof LegalworkServerError && error.status === 404;

/** How many rows were ignored; with a matter, a link that brings them all back. */
function IgnoredNote({ client, workspaceId, ignored }: { client: LegalworkServerClient; workspaceId?: string; ignored: number }) {
  const refresh = useCalendarRefresh();
  const restore = useMutation({
    mutationFn: (id: string) => actOnPendingDate(client, { key: "*", workspaceId: id }, "restore"),
    onSuccess: refresh,
    onError: error => toast.error(`${t("lexorder.pending_dates.action_failed")} · ${error.message}`),
  });
  return <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
    {t("lexorder.pending_dates.ignored", { count: ignored })}
    {workspaceId && <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" disabled={restore.isPending}
      onClick={() => restore.mutate(workspaceId)}>{t("lexorder.pending_dates.restore")}</Button>}
  </p>;
}

/**
 * Lexorder: the list at the top of a matter's home, or across all matters (each row naming its matter) on the calendar.
 * Hidden while nothing is waiting or ignored.
 */
export function PendingDatesPanel({ client, workspaceId, className }: { client: LegalworkServerClient; workspaceId?: string; className?: string }) {
  const query = useQuery(pendingDatesQuery(client, workspaceId));
  if (query.isPending || (query.isError && unsupported(query.error)) || (query.data?.count === 0 && query.data.ignored === 0 && !query.data.unavailable.length)) return null;
  return <section aria-label={t("lexorder.pending_dates.title")} className={className}>
    <Surface className="overflow-hidden rounded-xl border-border/60 shadow-none">
      <Collapsible defaultOpen={(query.data?.count ?? 0) <= 3}>
      <CollapsibleTrigger className="group block w-full text-left">
        <SectionHeading className="items-center px-4 py-3" title={t("lexorder.pending_dates.title")}
          action={<span className="flex items-center gap-2">{query.data && <Badge variant="secondary">{query.data.count}</Badge>}
            <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-data-panel-open:rotate-180" /></span>} />
      </CollapsibleTrigger>
      <CollapsibleContent className="max-h-[45vh] overflow-y-auto border-t border-border/50 px-4">
        {query.isError ? <div role="alert" className="flex items-center justify-between gap-3 py-3 text-xs">
          <span>{t("lexorder.pending_dates.load_failed")}</span>
          <Button size="sm" variant="ghost" onClick={() => void query.refetch()}>{t("workspace_files.try_again")}</Button>
        </div> : <>
          {query.data.unavailable.length > 0 && <p role="status" className="py-3 text-xs text-muted-foreground">
            {t("lexorder.pending_dates.unavailable", { projects: query.data.unavailable.join("、") })}</p>}
          {query.data.items.length > 0 && <PendingDatesList client={client} items={query.data.items} showMatter={!workspaceId} />}
          {query.data.ignored > 0 && <div className="py-3"><IgnoredNote client={client} workspaceId={workspaceId} ignored={query.data.ignored} /></div>}
        </>}
      </CollapsibleContent>
      </Collapsible>
    </Surface>
  </section>;
}

/** Lexorder: how many rows wait across all matters, as a small count on the calendar's navigation entry. Hidden at zero. */
export function PendingDatesCount({ client, className }: { client: LegalworkServerClient; className?: string }) {
  const count = useQuery(pendingDatesQuery(client)).data?.count;
  if (!count) return null;
  return <span role="img" aria-label={t("lexorder.pending_dates.count", { count })} title={t("lexorder.pending_dates.count", { count })}
    className={cn("min-w-4 rounded-full bg-primary px-1 text-center text-[10px] font-medium leading-4 tabular-nums text-primary-foreground", className)}>
    {count > 99 ? "99+" : count}
  </span>;
}
