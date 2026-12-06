import { useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatP6Date, P6Error, P6Loading, P6Notes, p6QueryKey, P6Sources, p6Text } from "../p6-ui";
import { SmsRegisterButton } from "../sms/sms-inbox";
import { getToday, type TodayEntry } from "./client";
import { MatterFeedEvents } from "./feed-panel";

function TodayColumn({ title, entries, onOpenMatter, client }: {
  title: string;
  entries: readonly TodayEntry[];
  onOpenMatter?: (workspaceId: string) => void;
  client?: LegalworkServerClient;
}) {
  return <Card variant="outline" size="sm" className="min-w-0">
    <CardHeader><CardTitle role="heading" aria-level={2}>{title}</CardTitle></CardHeader>
    <CardContent>
      {entries.length === 0 && <p className="text-sm text-[var(--lw-text-secondary)]">
        {p6Text("lexorder.p6.watch.column_empty")}
      </p>}
      {entries.length > 0 && <ul className="divide-y divide-[var(--lw-border)]">
        {entries.map(entry => {
          const workspaceId = entry.workspaceId;
          return <li key={entry.id} className="space-y-1 break-words py-3 first:pt-0 last:pb-0">
            <h3 className="text-sm font-medium">{entry.title}</h3>
            {entry.date
              ? <time className="text-sm tabular-nums" dateTime={entry.date}>{formatP6Date(entry.date)}</time>
              : <p className="text-sm text-[var(--lw-text-secondary)]">{p6Text("lexorder.p6.pending_date")}</p>}
            {entry.workspaceName && (workspaceId && onOpenMatter
              ? <Button title={p6Text("lexorder.p6.open_case")} type="button" variant="link" size="sm"
                  className="flex h-auto min-w-0 justify-start whitespace-normal p-0 text-start"
                  onClick={() => onOpenMatter(workspaceId)}>{entry.workspaceName}</Button>
              : <p className="text-sm text-[var(--lw-text-secondary)]">{entry.workspaceName}</p>)}
            <P6Notes notes={entry.notes} />
            {(entry.basis || entry.sourceLinks) && <P6Sources basis={entry.basis ?? []} links={entry.sourceLinks ?? []} />}
            {workspaceId && client && entry.candidateKind && <SmsRegisterButton client={client} workspaceId={workspaceId}
              candidateId={entry.id} disabled={!entry.date} />}
          </li>;
        })}
      </ul>}
    </CardContent>
  </Card>;
}

export function TodayPage({ client, onOpenMatter }: {
  client: LegalworkServerClient;
  onOpenMatter?: (workspaceId: string) => void;
}) {
  const query = useQuery({
    queryKey: p6QueryKey(client, "today"),
    queryFn: ({ signal }) => getToday(client, signal),
    retry: false,
    refetchInterval: 60_000,
  });
  const result = query.data;
  const empty = query.isSuccess && result
    && !result.registeredDeadlines.length && !result.taskDates.length && !result.candidates.length;
  return <section className="mx-auto min-h-0 min-w-0 w-full max-w-7xl flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="font-heading text-2xl font-semibold">{p6Text("lexorder.p6.watch.today")}</h1>
        {query.isSuccess && result && <p className="mt-1 text-sm tabular-nums text-[var(--lw-text-secondary)]">
          <time dateTime={result.today}>{formatP6Date(result.today)}</time>
          {" – "}
          <time dateTime={result.through}>{formatP6Date(result.through)}</time>
        </p>}
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching}>
        {p6Text("lexorder.p6.refresh")}
      </Button>
    </header>
    {query.isPending && <P6Loading>{p6Text("lexorder.p6.watch.today_loading")}</P6Loading>}
    {query.isError && <P6Error title={p6Text("lexorder.p6.watch.today_failed")} error={query.error} retry={() => void query.refetch()} />}
    {query.isSuccess && result && <>
      <P6Notes notes={result.notes} />
      {empty && <p role="status" className="text-sm font-medium">{p6Text("lexorder.p6.watch.today_empty")}</p>}
      <div className="grid gap-3 lg:grid-cols-3">
        <TodayColumn title={p6Text("lexorder.p6.watch.registered")} entries={result.registeredDeadlines} onOpenMatter={onOpenMatter} />
        <TodayColumn title={p6Text("lexorder.p6.watch.tasks")} entries={result.taskDates} onOpenMatter={onOpenMatter} />
        <TodayColumn title={p6Text("lexorder.p6.watch.candidates")} entries={result.candidates} onOpenMatter={onOpenMatter} client={client} />
      </div>
      <Card variant="outline">
        <CardHeader><CardTitle role="heading" aria-level={2}>{p6Text("lexorder.p6.watch.recent")}</CardTitle></CardHeader>
        <CardContent><MatterFeedEvents events={result.events} onOpenMatter={onOpenMatter} /></CardContent>
      </Card>
    </>}
  </section>;
}
