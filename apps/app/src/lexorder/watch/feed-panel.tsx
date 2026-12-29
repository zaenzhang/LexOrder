import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CalendarItem } from "@legalwork/types/calendar";
import type { LegalContext } from "@legalwork/types/lexorder-legal-context";
import type { MatterFeedSource } from "@legalwork/types/lexorder-watch";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { useLocale } from "@/i18n/use-locale";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DeadlineDialog } from "@/react-app/domains/calendar/deadline-dialog";
import { caseToolOrigin, requestCaseTool, restoreCaseToolFocus, type CaseToolOrigin } from "../case-tools";
import { getLegalContext } from "../legal-context-client";
import { MultiJurisdictionEditor } from "../multi-jurisdiction-editor";
import { ServiceRecordsPanel } from "../sms/service-records-panel";
import { P6Error, P6Loading, P6Notes, p6QueryKey, P6SourceLink, p6Text } from "../p6-ui";
import { getMatterFeed, type MatterFeedEvent } from "./client";
import { feedCopy, feedExternalLinks, formatFeedTime, scopedFeedSource } from "./feed-source";

type Props = { client: LegalworkServerClient; workspaceId: string; projectId: string; projectName: string };
function MatterFeedEvents({ events, workspaceId, timeZone, opening, onOpen }: {
  events: readonly MatterFeedEvent[]; workspaceId: string; timeZone?: string | null; opening: boolean;
  onOpen(source: MatterFeedSource, triggerId: string, candidateId?: string): void;
}) {
  const c = feedCopy();
  const scoped = events.filter(event => event.workspaceId === workspaceId);
  if (!scoped.length) return <p className="text-sm text-[var(--lw-text-secondary)]">
    {p6Text("lexorder.p6.watch.feed_empty")}
  </p>;
  return <ol className="divide-y divide-[var(--lw-border)]">
    {scoped.map(event => {
      const source = scopedFeedSource(event, workspaceId);
      const links = feedExternalLinks(event.sourceLinks);
      const sourceId = "feed-source-" + encodeURIComponent(workspaceId + "/" + event.id);
      const label = source?.kind === "sms" ? c.sms : source?.kind === "calendar" ? c.calendar : source?.kind === "service" ? c.service : c.legal;
      return <li key={event.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Badge variant="outline">{p6Text(`lexorder.p6.watch.${event.kind}`)}</Badge>
          <h3 className="min-w-0 max-w-full break-words text-sm font-medium">{event.title}</h3>
          <time dateTime={event.occurredAt} className="text-xs text-[var(--lw-text-secondary)]">
            {formatFeedTime(event.occurredAt, timeZone)}
          </time>
        </div>
        {source?.kind === "calendar" ? <p className="text-sm text-[var(--lw-text-secondary)]">
          {source.previousStart && source.previousStart !== source.start && <>{formatFeedTime(source.previousStart, source.timeZone)} → </>}
          {source.start ? formatFeedTime(source.start, source.timeZone) : c.noTime}
        </p> : event.kind !== "calendar" && event.kind !== "deadline" && event.detail && <p className="break-words text-sm text-[var(--lw-text-secondary)]">{event.detail}</p>}
        <details className="text-sm">
          <summary className="cursor-pointer text-[var(--lw-text-secondary)]">{p6Text("lexorder.p6.sources")}</summary>
          <div className="mt-2 flex flex-wrap gap-2">
          {source ? <>
            <Button id={sourceId} type="button" variant="link" size="sm" className="h-auto px-0" disabled={opening} onClick={() => onOpen(source, sourceId)}>{label}</Button>
            {source.kind === "sms" && source.candidates.map(candidate => <Button key={candidate.id} id={sourceId + "-" + candidate.id}
              type="button" variant="link" size="sm" className="h-auto px-0" disabled={opening}
              onClick={() => onOpen(source, sourceId + "-" + candidate.id, candidate.id)}>{candidate.kind === "hearing" ? c.hearing : c.deadline}</Button>)}
          </> : event.kind !== "external" && <p className="text-xs text-muted-foreground">{event.source ? c.unavailable : c.legacy}</p>}
          {links.map(url => <P6SourceLink key={url} url={url} label={c.external} />)}
          {!source && event.kind === "external" && !links.length && <p className="text-xs text-muted-foreground">{c.legacy}</p>}
          </div>
        </details>
        <P6Notes notes={event.notes} />
      </li>;
    })}
  </ol>;
}

function ScopedMatterFeed({ client, workspaceId, projectId, projectName }: Props) {
  useLocale();
  const c = feedCopy();
  const mounted = useRef(true), origin = useRef<CaseToolOrigin | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [opening, setOpening] = useState(false), [sourceError, setSourceError] = useState(false);
  const [calendar, setCalendar] = useState<CalendarItem | null>(null);
  const [sourceView, setSourceView] = useState<{ kind: "service"; recordId: string } | { kind: "legal-context"; context: LegalContext } | null>(null);
  const feed = useQuery({
    queryKey: p6QueryKey(client, "feed", workspaceId),
    queryFn: ({ signal }) => getMatterFeed(client, workspaceId, signal),
    retry: false,
    refetchInterval: 60_000,
  });
  const closeSource = () => {
    setCalendar(null); setSourceView(null);
    if (origin.current) restoreCaseToolFocus(origin.current);
  };
  const openSource = async (source: MatterFeedSource, triggerId: string, candidateId?: string) => {
    if (opening || source.workspaceId !== workspaceId) return;
    origin.current = caseToolOrigin(triggerId); setSourceError(false);
    if (source.kind === "sms") {
      if (candidateId && !source.candidates.some(candidate => candidate.id === candidateId)) return;
      requestCaseTool("sms", { projectId, workspaceId, serverUrl: client.baseUrl, credentialScope: client.credentialScope,
        smsId: source.sourceId, candidateId }, origin.current);
      return;
    }
    if (source.kind === "service") { setSourceView({ kind: "service", recordId: source.recordId }); return; }
    setOpening(true);
    try {
      if (source.kind === "calendar") {
        const { item } = await client.calendarItem(workspaceId, source.calendarItemId);
        if (item.id !== source.calendarItemId || item.projectId !== workspaceId || item.deletedAt || !item.start) throw new Error("Unavailable calendar source");
        if (mounted.current) setCalendar(item);
      } else {
        const view = await getLegalContext(client, workspaceId);
        if (mounted.current) setSourceView({ kind: "legal-context", context: view.context });
      }
    } catch { if (mounted.current) setSourceError(true); }
    finally { if (mounted.current) setOpening(false); }
  };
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
          {/* The check ran on this computer: without a case time zone, show its own local time. */}
          <time dateTime={feed.data.lastCheckedAt}>{formatFeedTime(feed.data.lastCheckedAt, feed.data.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)}</time>
        </p>}
        <P6Notes notes={feed.data.notes} />
        {!feed.data.timeZone && <p className="text-xs text-muted-foreground">{c.sourceZone}</p>}
        <MatterFeedEvents events={feed.data.events} workspaceId={workspaceId} timeZone={feed.data.timeZone} opening={opening} onOpen={(...args) => void openSource(...args)} />
      </>}
    </CardContent>
    {opening && <p role="status" className="px-4 pb-4 text-sm">{c.opening}</p>}
    {sourceError && <p role="alert" className="px-4 pb-4 text-sm text-destructive">{c.unavailable}</p>}
    {calendar?.start && <DeadlineDialog key={calendar.id} client={client} workspaceId={workspaceId} projectId={projectId} projectName={projectName}
      item={calendar} day={calendar.start.slice(0, 10)} onClose={closeSource} onSaved={() => { closeSource(); void feed.refetch(); }} />}
    <Dialog open={sourceView !== null} onOpenChange={open => { if (!open) closeSource(); }}>
      <DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{sourceView?.kind === "service" ? c.service : c.legal}</DialogTitle></DialogHeader>
        {sourceView?.kind === "service" && <ServiceRecordsPanel client={client} workspaceId={workspaceId} initialRecordId={sourceView.recordId} />}
        {sourceView?.kind === "legal-context" && <MultiJurisdictionEditor client={client} workspaceId={workspaceId} initial={sourceView.context}
          onCancel={closeSource} onSaved={() => { closeSource(); void feed.refetch(); }} />}
      </DialogContent>
    </Dialog>
  </Card>;
}

export function MatterFeedPanel(props: Props) {
  return <ScopedMatterFeed key={JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId, props.projectId])} {...props} />;
}
