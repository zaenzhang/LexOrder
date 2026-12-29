import { Fragment, useState, type ReactElement } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { CaseDocument, CaseSearchResult } from "@legalwork/types/lexorder-case-library";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { t } from "@/i18n";
import type { ResearchNoteDraft } from "./research-notes/research-note-dialog";
import { SaveResearchNote } from "./research-notes/save-research-note";
import { StatuteSourceBadge } from "./statute-source-badge";

type Filters = { q: string; category: string; kind: string; court: string; year: string; law: string; article: string };
const emptyFilters: Filters = { q: "", category: "", kind: "", court: "", year: "", law: "", article: "" };
const pageSize = 20;
const kinds = ["指导性案例", "参考案例", "公报案例", "典型案例"] as const;
/** `jurisdiction` is whose law the installed cases are; notes saved from a case are filed under it. */
type Status = { hasLibrary: boolean; count: number; version: string | null; jurisdiction?: string | null };
export type StatuteResult = { status: string; message?: string; citation?: string; sourceKind?: "bundled" | "community" | "verified";
  statute?: { id?: string; title: string; effectiveFromBasis?: "stated" | "publication"; officialValidity?: "有效" | "已修改" | "已废止" | "尚未生效" };
  article?: { label: string; text: string }; paragraphs?: string[]; notes?: string[] };

/** With two or more words, cases matching at least half of them follow the full matches. */
function searchPath(filters: Filters, offset: number, limit = pageSize) {
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit), partial: "1" });
  for (const [key, value] of Object.entries(filters)) if (value.trim()) query.set(key, value.trim());
  return "/cases/search?" + query;
}

/** Library entry for downloaded cases: filters, results and a reader with links to the statute view. */
export function CaseLibraryDialog({ client, statute, trigger }: {
  client: LegalworkServerClient; statute?: { law: string; article: string }; trigger?: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={trigger ?? <Button type="button" variant="outline" size="sm">{t("lexorder.cases.open")}</Button>} />
    <DialogContent className="flex h-[calc(100dvh-3rem)] max-h-[calc(100dvh-3rem)] flex-col sm:max-w-6xl">
      <DialogHeader><DialogTitle>{t("lexorder.cases.title")}</DialogTitle>
        <DialogDescription>{t("lexorder.cases.description")}</DialogDescription></DialogHeader>
      {open && <CaseLibrary client={client} initial={statute} onNavigate={() => setOpen(false)} />}
    </DialogContent>
  </Dialog>;
}

const useCaseLibraryStatus = (client: LegalworkServerClient) => useQuery({ queryKey: ["lexorder-cases", client.baseUrl, "status"],
  queryFn: ({ signal }) => client.lexorder<Status>("/cases/status", { signal }) });

function CaseLibrary({ client, initial, onNavigate }: {
  client: LegalworkServerClient; initial?: { law: string; article: string }; onNavigate: () => void;
}) {
  const status = useCaseLibraryStatus(client);
  const [filters, setFilters] = useState({ ...emptyFilters, ...initial });
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const update = (patch: Partial<Filters>) => { setFilters(previous => ({ ...previous, ...patch })); setOffset(0); };
  const results = useQuery({ queryKey: ["lexorder-cases", client.baseUrl, "search", filters, offset], enabled: status.data?.hasLibrary === true,
    queryFn: ({ signal }) => client.lexorder<CaseSearchResult>(searchPath(filters, offset), { signal }), placeholderData: keepPreviousData });
  if (status.isPending) return <p role="status" className="text-sm">{t("common.loading")}</p>;
  if (status.isError) return <p role="alert" className="text-sm text-destructive">{status.error.message}</p>;
  if (!status.data.hasLibrary) return <Empty><EmptyHeader><EmptyTitle>{t("lexorder.cases.empty_title")}</EmptyTitle>
    <EmptyDescription>{t("lexorder.cases.empty_description")}</EmptyDescription></EmptyHeader>
    <EmptyContent><Button render={<Link to="/settings/statutes" onClick={onNavigate} />}>{t("lexorder.cases.go_settings")}</Button></EmptyContent></Empty>;
  const data = results.data;
  return <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[13rem_minmax(0,1fr)_minmax(0,1.4fr)]">
    <aside className="min-h-0 space-y-3 overflow-y-auto text-sm" aria-label={t("lexorder.cases.filters")}>
      <Input type="search" aria-label={t("lexorder.cases.search")} placeholder={t("lexorder.cases.search")} value={filters.q}
        onChange={event => update({ q: event.target.value })} />
      <nav className="space-y-1" aria-label={t("lexorder.cases.category")}>
        <Button type="button" size="sm" variant="choice" className="w-full justify-between" aria-pressed={!filters.category} onClick={() => update({ category: "" })}>
          {t("lexorder.cases.all")}</Button>
        {data?.facets.categories.map(item => <Button key={item.value} type="button" size="sm" variant="choice" className="w-full justify-between"
          aria-pressed={filters.category === item.value} onClick={() => update({ category: item.value })}>
          <span>{item.value}</span><span className="text-muted-foreground">{item.count}</span></Button>)}
      </nav>
      <Select value={filters.kind || "all"} onValueChange={value => update({ kind: value === "all" || value === null ? "" : value })}>
        <SelectTrigger aria-label={t("lexorder.cases.kind")} className="w-full"><SelectValue>
          {(value: string) => value === "all" ? t("lexorder.cases.all_kinds") : value}</SelectValue></SelectTrigger>
        <SelectContent><SelectItem value="all">{t("lexorder.cases.all_kinds")}</SelectItem>
          {kinds.map(kind => <SelectItem key={kind} value={kind}>{kind}</SelectItem>)}</SelectContent>
      </Select>
      <Input aria-label={t("lexorder.cases.court")} placeholder={t("lexorder.cases.court")} value={filters.court} onChange={event => update({ court: event.target.value })} />
      <Input aria-label={t("lexorder.cases.year")} placeholder={t("lexorder.cases.year")} inputMode="numeric" value={filters.year}
        onChange={event => update({ year: event.target.value.replace(/\D/gu, "").slice(0, 4) })} />
      {filters.law && <div className="space-y-1 rounded-md border p-2">
        <p>{t("lexorder.cases.citing", { law: filters.law, article: filters.article })}</p>
        <Button type="button" size="xs" variant="ghost" onClick={() => update({ law: "", article: "" })}>{t("lexorder.cases.clear_statute")}</Button>
      </div>}
      <p className="text-xs text-muted-foreground">{t("lexorder.cases.data_version", { count: status.data.count, version: status.data.version ?? "—" })}</p>
    </aside>
    <section className="min-h-0 overflow-y-auto" aria-label={t("lexorder.cases.results")} aria-busy={results.isFetching}>
      {results.isError && <p role="alert" className="text-sm text-destructive">{results.error.message}</p>}
      {data && <p role="status" className="mb-2 text-xs text-muted-foreground">{t("lexorder.cases.total", { count: data.total })}</p>}
      <ul className="space-y-2">{data?.items.map((item, index) => <Fragment key={item.id}>
        {item.partial && !data.items[index - 1]?.partial && <li className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
          {t("lexorder.cases.partial_matches")}<span aria-hidden className="h-px flex-1 bg-border" /></li>}
        <li><button type="button" aria-current={selected === item.id} onClick={() => setSelected(item.id)}
          className="w-full space-y-1 rounded-md border p-3 text-start text-sm hover:bg-muted/50 aria-[current=true]:border-primary">
          <span className="block font-medium">{item.isGuiding && <Badge variant="outline" className="me-1">{t("lexorder.cases.guiding")}</Badge>}{item.title}</span>
          <span className="block text-xs text-muted-foreground">{[item.court, item.caseNo, item.judgeDate].filter(Boolean).join(" · ")}</span>
          {item.holding && <span className="line-clamp-2 block text-xs">{item.holding}</span>}
          {item.keywords.length > 0 && <span className="block text-xs text-muted-foreground">{item.keywords.join("、")}</span>}
        </button></li>
      </Fragment>)}</ul>
      {data && data.total > pageSize && <div className="mt-3 flex items-center justify-between gap-2">
        <Button type="button" size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}>{t("lexorder.cases.previous")}</Button>
        <span className="text-xs text-muted-foreground">{Math.floor(offset / pageSize) + 1} / {Math.ceil(data.total / pageSize)}</span>
        <Button type="button" size="sm" variant="outline" disabled={offset + pageSize >= data.total} onClick={() => setOffset(offset + pageSize)}>{t("lexorder.cases.next")}</Button>
      </div>}
    </section>
    <section className="min-h-0 overflow-y-auto" aria-label={t("lexorder.cases.reader")}>
      {selected ? <CaseReader client={client} id={selected} onStatuteCases={(law, article) => { update({ law, article, category: "" }); setSelected(null); }} />
        : <p className="text-sm text-muted-foreground">{t("lexorder.cases.pick")}</p>}
    </section>
  </div>;
}

/**
 * A case as a case note: where it comes from, what it held and the provisions it applies. The full text stays in the
 * library. The note is about the library's law, whatever the user's own region, and the law as the court applied it.
 */
function caseResearchNote(item: CaseDocument, jurisdiction: string | null | undefined): ResearchNoteDraft {
  const statutes = item.relatedStatutes.flatMap(statute => statute.articles.map(article => `- ${statute.law} ${article}`));
  return { title: item.title, kind: "case-note", ...(jurisdiction ? { jurisdiction } : {}),
    ...(isoDate(item.judgeDate) ? { lawAsOf: isoDate(item.judgeDate) } : {}), body: [
    [item.kind, item.refNo, item.court, item.caseNo, item.judgeDate].filter(Boolean).join(" · "),
    ...(item.holding ? [`## ${t("lexorder.cases.holding")}`, item.holding] : []),
    ...(statutes.length ? [`## ${t("lexorder.cases.related_statutes")}`, statutes.join("\n")] : []),
  ].join("\n\n") };
}

function CaseReader({ client, id, onStatuteCases }: { client: LegalworkServerClient; id: string; onStatuteCases: (law: string, article: string) => void }) {
  const query = useQuery({ queryKey: ["lexorder-cases", client.baseUrl, "item", id],
    queryFn: ({ signal }) => client.lexorder<CaseDocument>("/cases/items/" + encodeURIComponent(id), { signal }) });
  const status = useCaseLibraryStatus(client);
  if (query.isPending) return <p role="status" className="text-sm">{t("common.loading")}</p>;
  if (query.isError) return <p role="alert" className="text-sm text-destructive">{query.error.message}</p>;
  const item = query.data;
  return <article className="space-y-4 text-sm leading-relaxed">
    <header className="space-y-1">
      <h3 className="text-base font-medium">{item.title}</h3>
      <p className="text-xs text-muted-foreground">{[item.kind, item.refNo, item.court, item.caseNo, item.judgeDate].filter(Boolean).join(" · ")}</p>
      <SaveResearchNote client={client} draft={() => caseResearchNote(item, status.data?.jurisdiction)}>
        {open => <Button type="button" size="xs" variant="outline" onClick={open}>{t("research_notes.save_action")}</Button>}
      </SaveResearchNote>
    </header>
    {item.holding && <section className="space-y-1 rounded-md bg-muted/40 p-3">
      <h4 className="text-xs font-medium">{t("lexorder.cases.holding")}</h4><p className="whitespace-pre-wrap">{item.holding}</p>
    </section>}
    {item.relatedStatutes.length > 0 && <section className="space-y-1">
      <h4 className="text-xs font-medium">{t("lexorder.cases.related_statutes")}</h4>
      <ul className="flex flex-wrap gap-1">{item.relatedStatutes.flatMap(statute => statute.articles.map(article =>
        <li key={statute.law + article}><StatuteView client={client} law={statute.law} article={article} asOf={isoDate(item.judgeDate)} onCases={onStatuteCases} /></li>))}</ul>
    </section>}
    {item.paragraphs.map((paragraph, index) => paragraph.kind === "h2"
      ? <h4 key={index} className="pt-2 font-medium">{paragraph.text}</h4>
      : <p key={index} className="whitespace-pre-wrap">{paragraph.number != null && <span className="me-2 text-xs text-muted-foreground">[{paragraph.number}]</span>}{paragraph.text}</p>)}
  </article>;
}

const isoDate = (value?: string | null) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;

/**
 * The statute view for one cited article: its text from the statute library and how many cases cite it. With `asOf` (the
 * judgment date) it shows the version in force then, and today's version when the library has none for that date.
 */
export function StatuteView({ client, law, article, asOf, onCases }: {
  client: LegalworkServerClient; law: string; article: string; asOf?: string; onCases?: (law: string, article: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const statute = useQuery({ queryKey: ["lexorder-statute-view", client.baseUrl, law, article, asOf], enabled: open,
    queryFn: async ({ signal }) => {
      const get = (body: { law: string; article: string; asOf?: string }) => client.lexorder<StatuteResult>("/statutes/get", { method: "POST", body, signal });
      const then = await get({ law, article, asOf });
      return !asOf || then.status === "found" || then.status === "document" ? then : get({ law, article });
    } });
  const related = useQuery({ queryKey: ["lexorder-cases", client.baseUrl, "related", law, article], enabled: open && Boolean(onCases),
    queryFn: ({ signal }) => client.lexorder<CaseSearchResult>(searchPath({ ...emptyFilters, law, article }, 0, 1), { signal }) });
  const result = statute.data;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" size="xs" variant="outline">{law} {article}</Button>} />
    <DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>{result?.citation ?? `${law} ${article}`}</DialogTitle>
        <DialogDescription>{result?.statute?.title ?? law}</DialogDescription></DialogHeader>
      {statute.isPending && <p role="status" className="text-sm">{t("common.loading")}</p>}
      {statute.isError && <p role="alert" className="text-sm text-destructive">{statute.error.message}</p>}
      {result && ((result.status === "found" && result.article) || (result.status === "document" && result.paragraphs) ? <div className="space-y-2 text-sm">
        {result.article ? <p className="whitespace-pre-wrap leading-relaxed">{result.article.text}</p>
          : result.paragraphs?.map((paragraph, index) => <p key={index} className="whitespace-pre-wrap leading-relaxed">{paragraph}</p>)}
        <p><StatuteSourceBadge kind={result.sourceKind} effectiveFromBasis={result.statute?.effectiveFromBasis}
          officialValidity={result.statute?.officialValidity} /></p>
        {result.notes?.map((note, index) => <p key={index} className="text-xs text-muted-foreground">{note}</p>)}
      </div> : <p className="text-sm text-muted-foreground">{result.message}</p>)}
      {onCases && related.data && related.data.total > 0 && <Button type="button" variant="link" className="px-0"
        onClick={() => { setOpen(false); onCases(law, article); }}>{t("lexorder.cases.related_count", { count: related.data.total })}</Button>}
    </DialogContent>
  </Dialog>;
}

/** "N related cases" for one statute; opens the case library filtered to it. Hidden until the library is downloaded. */
export function RelatedCasesLink({ client, law, article }: { client: LegalworkServerClient; law: string; article: string }) {
  const status = useCaseLibraryStatus(client);
  const related = useQuery({ queryKey: ["lexorder-cases", client.baseUrl, "related", law, article], enabled: status.data?.hasLibrary === true,
    queryFn: ({ signal }) => client.lexorder<CaseSearchResult>(searchPath({ ...emptyFilters, law, article }, 0, 1), { signal }) });
  if (!related.data?.total) return null;
  return <CaseLibraryDialog client={client} statute={{ law, article }}
    trigger={<Button type="button" variant="link" size="xs" className="px-0">{t("lexorder.cases.related_count", { count: related.data.total })}</Button>} />;
}
