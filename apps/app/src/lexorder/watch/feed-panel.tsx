import { useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatP6Date, P6Error, P6Loading, P6Notes, p6QueryKey, P6Sources, p6Text } from "../p6-ui";
import { getMatterFeed, type MatterFeedEvent } from "./client";

export function MatterFeedEvents({ events, onOpenMatter }: {
  events: readonly MatterFeedEvent[];
  onOpenMatter?: (workspaceId: string) => void;
}) {
  if (!events.length) return <p className="text-sm text-[var(--lw-text-secondary)]">
    {p6Text("lexorder.p6.watch.feed_empty")}
  </p>;
  return <ol className="divide-y divide-[var(--lw-border)]">
    {events.map(event => {
      const workspaceId = event.workspaceId;
      return <li key={event.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Badge variant="outline">{p6Text(`lexorder.p6.watch.${event.kind}`)}</Badge>
          <h3 className="min-w-0 max-w-full break-words text-sm font-medium">{event.title}</h3>
          <time dateTime={event.occurredAt} className="text-xs text-[var(--lw-text-secondary)]">
            {formatP6Date(event.occurredAt)}
          </time>
          {workspaceId && onOpenMatter && <Button variant="link" size="sm" type="button" onClick={() => onOpenMatter(workspaceId)}>
            {p6Text("lexorder.p6.open_case")}
          </Button>}
        </div>
        {event.detail && <p className="break-words text-sm text-[var(--lw-text-secondary)]">{event.detail}</p>}
        <P6Notes notes={event.notes} />
        <P6Sources basis={event.basis} links={event.sourceLinks} />
      </li>;
    })}
  </ol>;
}

export function MatterFeedPanel({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  const feed = useQuery({
    queryKey: p6QueryKey(client, "feed", workspaceId),
    queryFn: ({ signal }) => getMatterFeed(client, workspaceId, signal),
    retry: false,
    refetchInterval: 60_000,
  });
  return <Card variant="outline">
    <CardHeader>
      <CardTitle role="heading" aria-level={2}>{p6Text("lexorder.p6.watch.feed")}</CardTitle>
      <CardAction><Button variant="outline" type="button" size="sm" onClick={() => void feed.refetch()} disabled={feed.isFetching}>
        {p6Text("lexorder.p6.refresh")}
      </Button></CardAction>
    </CardHeader>
    <CardContent className="space-y-3">
      {feed.isPending && <P6Loading>{p6Text("lexorder.p6.watch.feed_loading")}</P6Loading>}
      {feed.isError && <P6Error title={p6Text("lexorder.p6.watch.feed_failed")} error={feed.error} retry={() => void feed.refetch()} />}
      {feed.isSuccess && <>
        {feed.data.lastCheckedAt && <p className="text-sm text-[var(--lw-text-secondary)]">
          {p6Text("lexorder.p6.watch.last_checked")}{" "}
          <time dateTime={feed.data.lastCheckedAt}>{formatP6Date(feed.data.lastCheckedAt)}</time>
        </p>}
        <P6Notes notes={feed.data.notes} />
        <MatterFeedEvents events={feed.data.events} />
      </>}
    </CardContent>
  </Card>;
}
