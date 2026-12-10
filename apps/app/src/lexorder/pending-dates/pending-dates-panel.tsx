import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { SectionHeading, Surface } from "@/react-app/design-system/surface";
import { useCalendarRefresh } from "@/react-app/domains/calendar/calendar-queries";
import { actOnPendingDate, pendingDatesQuery, type PendingDate, type PendingDateAction } from "./client";

// Court SMS times carry their own +08:00 clock; show it as written, never converted to UTC.
const dateLabel = (date: string) => date.includes("T") ? `${date.slice(0, 10)} ${date.slice(11, 16)}` : date;

function PendingDatesList({ client, items, showMatter }: { client: LegalworkServerClient; items: PendingDate[]; showMatter: boolean }) {
  const refresh = useCalendarRefresh();
  const act = useMutation({
    mutationFn: ({ item, action }: { item: PendingDate; action: PendingDateAction }) => actOnPendingDate(client, item, action),
    onSuccess: refresh,
    onError: error => toast.error(`${t("lexorder.pending_dates.action_failed")} · ${error.message}`),
  });
  const button = (item: PendingDate, action: PendingDateAction, label: string, variant: "outline" | "ghost", disabled = false) =>
    <Button type="button" size="sm" variant={variant} disabled={disabled || act.isPending} title={disabled ? item.note ?? undefined : undefined}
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
      {item.note && <p className="text-xs text-muted-foreground">{item.note}</p>}
    </div>
    <div className="flex shrink-0 items-center gap-1">
      {item.state === "auto-added" ? <>
        {button(item, "keep", t("lexorder.pending_dates.keep"), "outline")}
        {button(item, "undo", t("lexorder.pending_dates.undo"), "ghost")}
      </> : <>
        {button(item, "add", t("lexorder.pending_dates.add"), "outline", !item.canAdd)}
        {button(item, "ignore", t("lexorder.pending_dates.ignore"), "ghost")}
      </>}
    </div>
  </li>)}</ul>;
}

/** Older or remote servers without this list answer 404; the matter page then shows nothing. */
const unsupported = (error: Error) => error instanceof LegalworkServerError && error.status === 404;

/** Lexorder: the matter's own list, beside "即将到来的期限" on the project home. Hidden while empty. */
export function PendingDatesPanel({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  const query = useQuery(pendingDatesQuery(client, workspaceId));
  if (query.isPending || (query.isError && unsupported(query.error)) || query.data?.count === 0) return null;
  return <section aria-label={t("lexorder.pending_dates.title")}>
    <Surface className="overflow-hidden rounded-xl border-border/60 shadow-none">
      <SectionHeading className="items-center border-b border-border/50 px-4 py-3" title={t("lexorder.pending_dates.title")}
        action={query.data && <Badge variant="secondary">{query.data.count}</Badge>} />
      <div className="px-4">
        {query.isError ? <div role="alert" className="flex items-center justify-between gap-3 py-3 text-xs">
          <span>{t("lexorder.pending_dates.load_failed")}</span>
          <Button size="sm" variant="ghost" onClick={() => void query.refetch()}>{t("workspace_files.try_again")}</Button>
        </div> : <PendingDatesList client={client} items={query.data.items} showMatter={false} />}
      </div>
    </Surface>
  </section>;
}

/** Lexorder: the unhandled count on the calendar; opens the same list for this matter or all matters. */
export function PendingDatesButton({ client, workspaceId }: { client: LegalworkServerClient; workspaceId?: string }) {
  const [open, setOpen] = useState(false);
  const query = useQuery(pendingDatesQuery(client, workspaceId));
  const data = query.data;
  if (!data || (data.count === 0 && !open)) return null;
  return <>
    <Button variant="outline" onClick={() => setOpen(true)}>
      <CalendarPlus />{t("lexorder.pending_dates.count", { count: data.count })}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("lexorder.pending_dates.title")}</DialogTitle>
          <DialogDescription>{t("lexorder.pending_dates.description")}</DialogDescription>
        </DialogHeader>
        {data.unavailable.length > 0 && <p role="status" className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
          {t("lexorder.pending_dates.unavailable", { projects: data.unavailable.join("、") })}</p>}
        <div className={cn("max-h-[60vh] overflow-y-auto", data.count === 0 && "py-6 text-center text-sm text-muted-foreground")}>
          {data.count === 0 ? t("lexorder.pending_dates.empty") : <PendingDatesList client={client} items={data.items} showMatter={!workspaceId} />}
        </div>
        {data.ignored > 0 && <p className="text-xs text-muted-foreground">{t("lexorder.pending_dates.ignored", { count: data.ignored })}</p>}
      </DialogContent>
    </Dialog>
  </>;
}
