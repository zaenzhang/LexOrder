/** @jsxImportSource react */
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronRight, RefreshCw } from "lucide-react";
import type { TrialPracticeReference, TrialPracticeStep, TrialPracticeStepId } from "@legalwork/types/lexorder-trial-practice";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getTrialPractice, trialPracticeKey } from "./client";
import { practiceStatusTitle, practiceStepTitle, practiceText } from "./copy";

export type TrialPracticeProps = {
  client: LegalworkServerClient; workspaceId: string; open: boolean; onOpenChange: (open: boolean) => void;
  onStartStep: (step: TrialPracticeStep) => void | Promise<void>;
  onOpenResult: (reference: TrialPracticeReference) => void | Promise<void>;
};

function ReferenceDetails({ reference }: { reference: TrialPracticeReference }) {
  return <dl className="space-y-1 break-all text-xs text-muted-foreground">
    {reference.kind === "file" && <><div><dt className="inline">{practiceText("file")}: </dt><dd className="inline">{reference.path}</dd></div>
      {reference.sha256 && <div><dt className="inline">{practiceText("version")}: </dt><dd className="inline font-mono">{reference.sha256}</dd></div>}
      {reference.exportId && <div><dt className="inline">{practiceText("receipt")}: </dt><dd className="inline">{reference.exportId}</dd></div>}</>}
    {reference.kind === "cite-report" && <>{reference.documentPath && <div><dt className="inline">{practiceText("document")}: </dt><dd className="inline">{reference.documentPath}</dd></div>}
      <div><dt className="inline">{practiceText("version")}: </dt><dd className="inline font-mono">{reference.inputSha256}</dd></div>
      <div><dt className="inline">{practiceText("session")}: </dt><dd className="inline">{reference.sessionId}</dd></div>
      <div><dt className="inline">{practiceText("report")}: </dt><dd className="inline">{reference.reportId}</dd></div></>}
    {reference.kind === "sms" && <div><dt className="inline">{practiceText("sms")}: </dt><dd className="inline">{reference.smsId}{reference.candidateId ? ` · ${reference.candidateId}` : ""}</dd></div>}
    {reference.kind === "calendar" && <><div><dt className="inline">{practiceText("calendar")}: </dt><dd className="inline">{reference.itemId} · {reference.date} · {reference.timeZone}</dd></div>
      <div><dt className="inline">{practiceText("sms")}: </dt><dd className="inline">{reference.smsId} · {reference.candidateId}</dd></div></>}
  </dl>;
}

export function TrialPractice(props: TrialPracticeProps) {
  const query = useQuery({ queryKey: trialPracticeKey(props.client, props.workspaceId), enabled: props.open,
    queryFn: ({ signal }) => getTrialPractice(props.client, props.workspaceId, signal), staleTime: 0, retry: false });
  const [actionError, setActionError] = useState<string | null>(null);
  const generation = useRef(0);
  useEffect(() => { setActionError(null); return () => { generation.current++; }; }, [props.client, props.workspaceId]);
  const invoke = async (action: () => void | Promise<void>) => {
    const current = ++generation.current;
    setActionError(null);
    props.onOpenChange(false);
    try { await action(); }
    catch (error) {
      if (current !== generation.current) return;
      setActionError(error instanceof Error ? error.message : practiceText("actionFailure"));
      props.onOpenChange(true);
    }
  };
  const renderStep = (id: TrialPracticeStepId, index: number) => {
    const step = query.data?.steps.find(item => item.id === id);
    if (!step) return null;
    return <article key={step.id} className="space-y-3 rounded-xl border border-border p-4" aria-label={practiceStepTitle(id)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-medium">{step.status === "done" ? <CheckCircle2 className="size-4 shrink-0" aria-hidden /> : <span className="text-muted-foreground" aria-hidden>{index}</span>}{practiceStepTitle(id)}</h3>
        <Badge variant="secondary" className="whitespace-normal">{practiceStatusTitle(step.status)}</Badge>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{step.message}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => void invoke(() => props.onStartStep(step))}>{practiceText(step.status === "done" ? "again" : step.status === "needs-review" ? "continue" : "start")}</Button>
        {step.results.map((reference, position) => <Button key={JSON.stringify([reference.kind, position, reference])} size="sm" variant="ghost" className="h-auto min-h-8 max-w-full whitespace-normal text-left" aria-label={`${practiceText("result")}：${reference.label}`} onClick={() => void invoke(() => props.onOpenResult(reference))}>{reference.label}</Button>)}
      </div>
      <Collapsible>
        <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground [&[data-panel-open]>svg]:rotate-90"><ChevronRight className="size-3.5 transition-transform" aria-hidden />{practiceText("details")}</CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 pt-3">
          {step.sourceFiles.map(source => <div key={source.path} className="space-y-1">
            <Button size="sm" variant="link" className="h-auto max-w-full whitespace-normal p-0 text-left" disabled={!source.available} onClick={() => void invoke(() => props.onOpenResult({ kind: "file", label: source.label, path: source.path }))}>{source.label}</Button>
            {!source.available && <span className="ml-2 text-xs text-muted-foreground">{practiceText("missing")}</span>}
            <p className="break-all font-mono text-xs text-muted-foreground">{source.path}</p>
          </div>)}
          {step.results.map((reference, position) => <ReferenceDetails key={position} reference={reference} />)}
        </CollapsibleContent>
      </Collapsible>
    </article>;
  };
  return <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-4 sm:max-w-2xl">
      <DialogHeader className="pr-6"><DialogTitle>{practiceText("title")}{query.data ? ` · ${query.data.name}` : ""}</DialogTitle><DialogDescription>{practiceText("description")}</DialogDescription></DialogHeader>
      <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain pr-1">
        {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
        {query.isPending && <p role="status" className="text-sm text-muted-foreground">{practiceText("loading")}</p>}
        {query.isError && <p role="alert" className="text-sm text-destructive">{query.error instanceof Error ? query.error.message : practiceText("failure")}</p>}
        {query.data && <>
          <section className="space-y-3" aria-label={practiceText("materials")}><h2 className="text-sm font-semibold">{practiceText("materials")}</h2><p className="text-xs text-muted-foreground">{practiceText("independent")}</p>{renderStep("evidence", 1)}{renderStep("draft", 2)}{renderStep("cite", 3)}</section>
          <section className="space-y-3" aria-label={practiceText("service")}><h2 className="text-sm font-semibold">{practiceText("service")}</h2>{renderStep("sms", 4)}{renderStep("deadline", 5)}</section>
          {query.data.notes.map((note, index) => <p key={index} className="text-xs leading-relaxed text-muted-foreground">{note}</p>)}
          <p className="break-all text-xs text-muted-foreground">{practiceText("checked")}: <time dateTime={query.data.checkedAt}>{query.data.checkedAt}</time></p>
        </>}
      </div>
      <DialogFooter><Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className={query.isFetching ? "animate-spin" : ""} aria-hidden />{practiceText("refresh")}</Button><DialogClose render={<Button size="sm" />}>{practiceText("close")}</DialogClose></DialogFooter>
    </DialogContent>
  </Dialog>;
}
