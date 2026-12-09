import { StatuteSourceBadge } from "../statute-source-badge";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CiteCheckRow } from "@legalwork/types/lexorder-cite-check";
import {
  CITE_WORKBENCH_MAX_NOTE,
  type CiteCheckLawyerMark,
  type CiteCheckMarkRevision,
  type CiteCheckMarkStatus,
  type CiteCheckMarkValue,
} from "../../../../../packages/types/src/lexorder-cite-workbench";
import { workbenchText as text } from "./workbench-copy";
import { referenceTitle, workbenchLocation } from "./workbench-reader";

const statuses: CiteCheckMarkStatus[] = ["confirmed", "needs_change", "uncertain"];
const displayTime = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
const paragraphClass = "whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed";

export function markLabel(status: CiteCheckMarkStatus | null): string {
  return text(status ?? "unmarked");
}

export function CitationSummary({ row }: { row: CiteCheckRow }) {
  const { citation, verification } = row;
  if (citation.kind === "case_number") return <span className="text-xs text-muted-foreground">
    {text(citation.caseType === "guiding" ? "guiding_case" : "case_number")} · {text("case_unverified")}
  </span>;
  return <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
    <span>{text(verification.lawStatus === "found" ? "law_found" :
      verification.lawStatus === "unresolved" ? "law_unresolved" : verification.lawStatus)}</span>
    <span>{text(verification.articleStatus === "found" ? "article_found" :
      verification.articleStatus === "unresolved" ? "article_unresolved" : verification.articleStatus)}</span>
    <span className={verification.quote.status === "differs" ? "font-medium text-destructive" : undefined}>
      {text(verification.quote.status)}
    </span>
  </div>;
}

export function WorkbenchCitation({ row, original, saved, value, revisions, dirty, saving, busy, failure,
  onLocate, onStatus, onNote, onSave, onRetry }: {
  row: CiteCheckRow;
  original: string | undefined;
  saved: CiteCheckLawyerMark | undefined;
  value: CiteCheckMarkValue;
  revisions: CiteCheckMarkRevision[];
  dirty: boolean;
  saving: boolean;
  busy: boolean;
  failure: { message: string; stale: boolean } | undefined;
  onLocate: () => void;
  onStatus: (status: CiteCheckMarkStatus | null) => void;
  onNote: (note: string) => void;
  onSave: () => void;
  onRetry: () => void;
}) {
  const noteId = useId();
  const { citation, verification } = row;
  const { version, quote } = verification;
  const originalQuote = citation.kind === "statute" ? citation.quote : undefined;
  return <section className="min-w-0 space-y-4 rounded-[var(--lw-radius-xl)] border border-border bg-background p-4 [overflow-wrap:anywhere]" aria-label={referenceTitle(row)}>
    <header className="space-y-2">
      <h3 className="break-words font-medium">{referenceTitle(row)}</h3>
      <p className="text-xs text-muted-foreground">{workbenchLocation(citation.location)}</p>
      <CitationSummary row={row} />
      <Button type="button" size="xs" variant="outline" onClick={onLocate}>{text("locate")}</Button>
    </header>
    {verification.notes.length > 0 && <ul className="list-disc space-y-1 ps-4 text-xs text-muted-foreground">
      {verification.notes.map((note, index) => <li key={index}>{note}</li>)}
    </ul>}
    {originalQuote && <section className="space-y-1">
      <h4 className="text-xs font-medium">{text("original")}</h4>
      <blockquote className={paragraphClass}>{originalQuote}</blockquote>
    </section>}
    <section className="space-y-1">
      <h4 className="text-xs font-medium">{text(original === undefined && quote.expected !== undefined ? "expected_fragment" : "expected")}</h4>
      {original !== undefined || quote.expected !== undefined
        ? <div tabIndex={0} role="region" aria-label={text("expected")}
            className="max-h-64 overflow-y-auto rounded-[var(--lw-radius-lg)] bg-muted/40 p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
            <blockquote className={paragraphClass}>{original ?? quote.expected}</blockquote>
          </div>
        : <p className="text-xs text-muted-foreground">{text("expected_unavailable")}</p>}
    </section>
    {!!quote.differences?.length && <details className="space-y-2 text-xs">
      <summary className="cursor-pointer font-medium">{text("difference")}</summary>
      {quote.differences.map((difference, index) => <dl key={index} className="space-y-1 border-s-2 border-destructive/40 ps-2">
        <dt>{text("expected_fragment")}</dt><dd className={paragraphClass}>{difference.expected || "—"}</dd>
        <dt>{text("original")}</dt><dd className={paragraphClass}>{difference.actual || "—"}</dd>
      </dl>)}
    </details>}
    {version ? <details className="space-y-2 text-xs">
      <summary className="cursor-pointer font-medium">{text("version")} · {text(version.status)}</summary>
      <p>{version.title}</p>
      <p>{text("version_as_of", { status: text(version.asOfStatus) })}</p>
      <p>{text("effective_from", { date: version.effectiveFrom })}
        {version.effectiveTo && ` · ${text("effective_to", { date: version.effectiveTo })}`}</p>
      {version.draft && <p>{text("draft")}</p>}
      {/^https?:\/\//i.test(version.sourceUrl) && <a className="underline underline-offset-2" href={version.sourceUrl} target="_blank" rel="noreferrer">
        {text("official_source")} <StatuteSourceBadge kind={version.sourceKind} effectiveFromBasis={version.effectiveFromBasis} officialValidity={version.officialValidity} />
      </a>}
    </details> : citation.kind === "statute" && <p className="text-xs text-muted-foreground">{text("version_unknown")}</p>}
    <p className="text-xs text-muted-foreground">{text("relevance")}</p>
    <div className="space-y-3 border-t border-border pt-3" aria-busy={saving}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-medium">{text("lawyer_mark")}</h4>
        <Badge variant="outline">{markLabel(saved?.status ?? null)}</Badge>
      </div>
      <div role="group" className="flex flex-wrap gap-2" aria-label={text("lawyer_mark")}>
        {statuses.map(status => <Button key={status} type="button" size="sm" variant="choice" aria-pressed={value.status === status}
          disabled={busy} onClick={() => onStatus(status)}>{text(status)}</Button>)}
        {value.status !== null && <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={() => onStatus(null)}>{text("clear_mark")}</Button>}
      </div>
      <div className="space-y-2">
        <Label htmlFor={noteId}>{text("note")}</Label>
        <Textarea id={noteId} rows={3} className="max-h-52 resize-y" value={value.note} maxLength={CITE_WORKBENCH_MAX_NOTE}
          placeholder={text("note_placeholder")} disabled={busy} onChange={event => onNote(event.target.value)} onBlur={onSave}
          aria-describedby={noteId + "-hint"} />
        <p id={noteId + "-hint"} className="text-xs text-muted-foreground">{text("note_hint")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="xs" variant="outline" disabled={busy || (!dirty && !failure)} onClick={onSave}>{text("save_note")}</Button>
        <span role="status" className="text-xs text-muted-foreground">{saving ? text("saving") : dirty ? text("dirty") : saved ? text("saved") : ""}</span>
      </div>
      {failure && <div role="alert" className="space-y-2 text-xs text-destructive">
        <p>{failure.message}</p>
        <Button type="button" size="xs" variant="outline" disabled={busy || saving} onClick={onRetry}>
          {text(failure.stale ? "retry_latest" : "retry")}
        </Button>
      </div>}
    </div>
    <details className="space-y-2 text-xs">
      <summary className="cursor-pointer font-medium">{text("revisions", { count: revisions.length })}</summary>
      {revisions.length === 0 ? <p className="text-muted-foreground">{text("no_revisions")}</p> :
        <ol tabIndex={0} aria-label={text("revisions", { count: revisions.length })}
          className="max-h-64 space-y-3 overflow-y-auto rounded-[var(--lw-radius-sm)] outline-none focus-visible:ring-2 focus-visible:ring-ring/40" reversed>
          {revisions.slice().reverse().map(revision => <li key={revision.id} className="space-y-1 border-s-2 border-border ps-2">
            <p><time dateTime={revision.at}>{displayTime.format(new Date(revision.at))}</time> · {text(revision.actor === "lawyer" ? "actor_lawyer" : "actor_assistant")}</p>
            <p>{markLabel(revision.before.status)} → {markLabel(revision.after.status)}</p>
            {revision.before.note !== revision.after.note && <dl className="space-y-1">
              <dt className="text-muted-foreground">{text("prior")}</dt><dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{revision.before.note || text("no_note")}</dd>
              <dt className="text-muted-foreground">{text("after")}</dt><dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{revision.after.note || text("no_note")}</dd>
            </dl>}
          </li>)}
        </ol>}
    </details>
  </section>;
}
