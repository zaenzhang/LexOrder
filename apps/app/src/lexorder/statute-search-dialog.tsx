import { Fragment, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import type { StatuteResult } from "./case-library-dialog";
import { StatuteSourceBadge } from "./statute-source-badge";

type Hit = { statuteId: string; title: string; label: string | null; text: string };
type Summary = { id: string; title: string; level?: string; region?: string; publishedOn: string;
  officialValidity?: "有效" | "已修改" | "已废止" | "尚未生效"; status: "current" | "historical" | "not_yet_effective" };
/** When a version applies: `started` and `ended` are as of today; `basis` says in plain words where the dates come from. */
type Period = { from: string; fromBasis: "stated" | "publication" | "inherited"; started: boolean; basis?: string;
  to?: string; ending?: "replaced" | "repealed" | "ended"; ended?: boolean; repealedBy?: string };
type Version = { id: string; publishedOn: string; effectiveFrom: string; status: Summary["status"]; selected: boolean };
type StatuteText = { statute: Summary & { citationTitle: string; period: Period }; versions: Version[];
  sourceKind: "bundled" | "community" | "verified"; notes: string[]; articles: { label: string; text: string; headings?: string[] }[]; paragraphs: string[] };
type Found = { kind: "article"; result: StatuteResult } | { kind: "hits"; statutes: { total: number; items: Summary[] }; items: Hit[] };
type Reading = { id: string; label?: string | null };

/** "民法典 577" or "民法典第五百七十七条": a statute name followed by an article. */
const articleQuery = /^(.+?)\s*(第?[零〇一二三四五六七八九十百千\d]+条(?:之[一二三四五六七八九十\d]+)?|\d+)$/u;
/** A line such as 第三编　合同 or 第一章　一般规定 inside the text. */
const headingLine = /^第[零〇一二三四五六七八九十百]+(?:分编|[编章节])(?:[\s　]|$)/u;
const hasText = (result: StatuteResult) => result.status === "found" && result.article || result.status === "document" && result.paragraphs;
const listSize = 20;

async function find(client: LegalworkServerClient, query: string, region: string, signal: AbortSignal): Promise<Found> {
  const match = articleQuery.exec(query);
  if (match) {
    const article = /^\d+$/u.test(match[2]) ? Number(match[2]) : match[2];
    const result = await client.lexorder<StatuteResult>("/statutes/get", { method: "POST", body: { law: match[1].trim(), article }, signal });
    if (hasText(result)) return { kind: "article", result };
  }
  const [statutes, hits] = await Promise.all([
    client.lexorder<{ total: number; items: Summary[] }>("/statutes/list?" + new URLSearchParams({ q: query, region, limit: String(listSize) }), { signal }),
    client.lexorder<{ items: Hit[] }>("/statutes/search?" + new URLSearchParams({ q: query, region, limit: "30" }), { signal }),
  ]);
  return { kind: "hits", statutes, items: hits.items };
}

type Section = { headings: { title: string; depth: number }[]; indexes: number[] };
/** Runs of articles under the same 编/分编/章/节 path, each with the headings that begin there. */
function sectionsOf(items: { headings?: string[] }[]) {
  const sections: Section[] = [];
  items.forEach((item, index) => {
    const path = item.headings ?? [], previous = items[index - 1]?.headings ?? [];
    const changed = path.findIndex((title, depth) => title !== previous[depth]);
    if (index && changed < 0 && path.length === previous.length) sections.at(-1)?.indexes.push(index);
    else {
      const start = changed < 0 ? path.length : changed;
      sections.push({ headings: path.slice(start).map((title, offset) => ({ title, depth: start + offset })), indexes: [index] });
    }
  });
  return sections;
}

function statuteMeta(statute: Summary) {
  return [statute.level, statute.region, t(`lexorder.statute_search.status.${statute.status}`),
    t("lexorder.statute_search.published", { date: statute.publishedOn })].filter(Boolean).join(" · ");
}

/** One line such as "2018-10-26 施行 · 2024-07-01 起被新版本替代". */
function periodText(period: Period) {
  const key = (name: string) => `lexorder.statute_search.period.${name}`;
  const start = period.fromBasis === "publication" ? t(key("published_only"))
    : t(key(!period.started ? "starts" : period.fromBasis === "inherited" ? "inherited" : "from"), { date: period.from });
  if (!period.to || !period.ending) return start;
  const by = period.repealedBy ? t(key("by"), { by: period.repealedBy }) : "";
  return `${start} · ${t(key(period.ended ? period.ending : `${period.ending}_upcoming`), { date: period.to })}${by}`;
}

/** Versions are told apart by publication date, and by commencement where two share one. */
function versionLabel(version: Version, versions: Version[]) {
  const shared = versions.some(other => other !== version && other.publishedOn === version.publishedOn);
  return [t("lexorder.statute_search.published", { date: version.publishedOn }),
    shared && t("lexorder.statute_search.period.from", { date: version.effectiveFrom }),
    t(`lexorder.statute_search.status.${version.status}`)].filter(Boolean).join(" · ");
}

function ReadButton({ onClick }: { onClick: () => void }) {
  return <Button type="button" variant="outline" size="xs" onClick={onClick}>{t("lexorder.statute_search.read_whole")}</Button>;
}

/** Look up one article by statute name and number, search statute titles and text, and read a whole statute. */
export function StatuteSearchDialog({ client }: { client: LegalworkServerClient }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [reading, setReading] = useState<Reading | null>(null);
  const [region, setRegion] = useState("all");
  const regions = useQuery({ queryKey: ["lexorder-statute-regions", client.baseUrl], enabled: open,
    queryFn: ({ signal }) => client.lexorder<{ regions: string[] }>("/statutes/regions", { signal }) });
  const regionOptions = [{ value: "all", label: t("lexorder.statute_search.region_all") },
    { value: "national", label: t("lexorder.statute_search.region_national") },
    ...(regions.data?.regions ?? []).map(value => ({ value, label: value }))];
  const found = useQuery({ queryKey: ["lexorder-statute-search", client.baseUrl, query, region], enabled: open && query !== "",
    queryFn: ({ signal }) => find(client, query, region === "all" ? "" : region, signal) });
  const data = found.data;
  const articleStatute = data?.kind === "article" ? data.result.statute?.id : undefined;
  const groups = new Map<string, Hit[]>();
  if (data?.kind === "hits") for (const hit of data.items) groups.set(hit.statuteId, [...groups.get(hit.statuteId) ?? [], hit]);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" variant="outline" size="sm">{t("lexorder.statute_search.open")}</Button>} />
    <DialogContent className="flex max-h-[calc(100dvh-3rem)] flex-col sm:max-w-3xl">
      <DialogHeader><DialogTitle>{t("lexorder.statute_search.open")}</DialogTitle>
        <DialogDescription>{t("lexorder.statute_search.description")}</DialogDescription></DialogHeader>
      <form className="flex gap-2" onSubmit={event => { event.preventDefault(); setReading(null); setQuery(draft.trim()); }}>
        <Input autoFocus value={draft} onChange={event => setDraft(event.target.value)} placeholder={t("lexorder.statute_search.placeholder")}
          aria-label={t("lexorder.statute_search.open")} />
        {regionOptions.length > 2 && <Select value={region} items={regionOptions} onValueChange={value => {
          if (typeof value === "string") { setReading(null); setRegion(value); }
        }}>
          <SelectTrigger aria-label={t("lexorder.statute_search.region")} className="w-40 shrink-0"><SelectValue /></SelectTrigger>
          <SelectContent>{regionOptions.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
        </Select>}
        <Button type="submit" disabled={!draft.trim() || found.isFetching}>{t("lexorder.statute_search.submit")}</Button>
      </form>
      {reading ? <StatuteReader key={reading.id} client={client} reading={reading} onBack={() => setReading(null)} onOpen={setReading} />
        : <div className="min-h-0 flex-1 space-y-3 overflow-y-auto text-sm">
        {query !== "" && found.isPending && <p role="status">{t("common.loading")}</p>}
        {found.isError && <p role="alert" className="text-destructive">{found.error.message}</p>}
        {data?.kind === "article" && <article className="space-y-2">
          {/* The citation carries a version digest for the assistant; a reader has no use for it. */}
          <h4 className="font-medium">{data.result.citation?.replace(/[；;]\s*条文版本\s*[0-9a-f]{16,}/u, "") ?? data.result.statute?.title}</h4>
          {data.result.article ? <p className="whitespace-pre-wrap leading-relaxed">{data.result.article.text}</p>
            : data.result.paragraphs?.map((paragraph, index) => <p key={index} className="whitespace-pre-wrap leading-relaxed">{paragraph}</p>)}
          <p><StatuteSourceBadge kind={data.result.sourceKind} effectiveFromBasis={data.result.statute?.effectiveFromBasis}
            officialValidity={data.result.statute?.officialValidity} /></p>
          {data.result.notes?.map((note, index) => <p key={index} className="text-xs text-muted-foreground">{note}</p>)}
          {articleStatute && <ReadButton onClick={() => setReading({ id: articleStatute, label: data.result.article?.label })} />}
        </article>}
        {data?.kind === "hits" && data.statutes.items.length > 0 && <section className="space-y-2">
          <h4 className="font-medium">{t("lexorder.statute_search.statutes")}</h4>
          <ul className="space-y-2">{data.statutes.items.map(statute => <li key={statute.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <div className="min-w-0"><p className="font-medium">《{statute.title}》</p>
              <p className="text-xs text-muted-foreground">{statuteMeta(statute)}</p></div>
            <ReadButton onClick={() => setReading({ id: statute.id })} />
          </li>)}</ul>
          {data.statutes.total > listSize && <p className="text-xs text-muted-foreground">{t("lexorder.statute_search.more", { total: data.statutes.total, count: listSize })}</p>}
        </section>}
        {data?.kind === "hits" && groups.size > 0 && <section className="space-y-2">
          <h4 className="font-medium">{t("lexorder.statute_search.articles")}</h4>
          {[...groups].map(([statuteId, hits]) => <div key={statuteId} className="space-y-2 rounded-lg border p-3">
            <p className="font-medium">《{hits[0].title}》</p>
            <ul className="space-y-3">{hits.map((hit, index) => <li key={index} className="space-y-1">
              {hit.label && !hit.text.startsWith(hit.label) && <p className="font-medium">{hit.label}</p>}
              <p className="whitespace-pre-wrap leading-relaxed">{hit.text}</p>
              <ReadButton onClick={() => setReading({ id: statuteId, label: hit.label })} />
            </li>)}</ul>
          </div>)}
        </section>}
        {data?.kind === "hits" && !groups.size && !data.statutes.items.length && <div className="space-y-2 text-muted-foreground">
          <p>{t("lexorder.statute_search.empty")}</p>
          <Button variant="outline" size="sm" render={<Link to="/settings/statutes" onClick={() => setOpen(false)} />}>{t("lexorder.cases.go_settings")}</Button>
        </div>}
      </div>}
    </DialogContent>
  </Dialog>;
}

/** A whole statute with its period, its other versions, its contents, the opened article highlighted and a citation to copy. */
function StatuteReader({ client, reading, onBack, onOpen }: {
  client: LegalworkServerClient; reading: Reading; onBack: () => void; onOpen: (reading: Reading) => void;
}) {
  const read = useQuery({ queryKey: ["lexorder-statute-read", client.baseUrl, reading.id],
    queryFn: ({ signal }) => client.lexorder<StatuteText>("/statutes/read?" + new URLSearchParams({ id: reading.id }), { signal }) });
  const [chosen, setSelected] = useState(reading.label ?? null);
  const blocks = useRef<(HTMLElement | null)[]>([]);
  const data = read.data;
  const items: { label: string | null; text: string; headings?: string[] }[] = data ? data.articles.length ? data.articles : data.paragraphs.map(text => ({ label: null, text })) : [];
  // An article carried over from another version counts only if this version has it, so the citation never names a missing article.
  const selected = chosen !== null && items.some(item => item.label === chosen) ? chosen : null;
  const sections = sectionsOf(items);
  const grouped = sections.some(section => section.headings.length);
  const headingsAt = new Map(sections.map((section): [number, Section["headings"]] => [section.indexes[0], section.headings]));
  const headings = items.flatMap((item, index) => item.text.split("\n").map(line => line.trim())
    .filter(line => line.length <= 40 && headingLine.test(line)).map(title => ({ title, index })));
  const contents = headings.length ? headings : items.flatMap((item, index) => item.label ? [{ title: item.label, index }] : []);
  const entry = (title: string, index: number) => <Button type="button" variant="ghost" size="xs" className="w-full justify-start" onClick={() => {
    blocks.current[index]?.scrollIntoView({ block: "start" });
    if (!headings.length) setSelected(items[index].label);
  }}>{title}</Button>;
  useEffect(() => {
    if (!data || !reading.label) return;
    blocks.current[data.articles.findIndex(article => article.label === reading.label)]?.scrollIntoView({ block: "center" });
  }, [data, reading.label]);
  async function copy(citation: string) {
    try {
      await navigator.clipboard.writeText(citation);
      toast.success(t("lexorder.statute_search.copied", { citation }));
    } catch {
      toast.error(t("lexorder.statute_search.copy_failed"));
    }
  }
  return <div className="flex min-h-0 flex-1 flex-col gap-3 text-sm">
    <div className="space-y-1">
      <Button type="button" variant="ghost" size="sm" onClick={onBack}>{t("lexorder.statute_search.back")}</Button>
      {read.isPending && <p role="status">{t("common.loading")}</p>}
      {read.isError && <p role="alert" className="text-destructive">{read.error.message}</p>}
      {data && <>
        <h4 className="font-medium">{data.statute.citationTitle}</h4>
        <p className="text-xs text-muted-foreground">{statuteMeta(data.statute)}</p>
        <p className="text-xs text-muted-foreground" title={data.statute.period.basis}>{periodText(data.statute.period)}</p>
        <div className="flex flex-wrap items-center gap-2">
          {/* The period line already says when only a publication date is known. */}
          <StatuteSourceBadge kind={data.sourceKind} officialValidity={data.statute.officialValidity} />
          <Button type="button" variant="outline" size="xs" onClick={() => void copy(data.statute.citationTitle + (selected ?? ""))}>
            {t("lexorder.statute_search.copy_citation")}</Button>
          {data.versions.length > 1 && <span className="flex items-center gap-1 text-xs text-muted-foreground">
            {t("lexorder.statute_search.versions", { count: data.versions.length })}
            <Select value={data.versions.find(version => version.selected)?.id ?? null}
              items={data.versions.map(version => ({ value: version.id, label: versionLabel(version, data.versions) }))}
              onValueChange={value => { if (typeof value === "string") onOpen({ id: value, label: selected }); }}>
              <SelectTrigger size="sm" aria-label={t("lexorder.statute_search.versions", { count: data.versions.length })} className="text-xs">
                <SelectValue /></SelectTrigger>
              <SelectContent>{data.versions.map(version => <SelectItem key={version.id} value={version.id}>
                {versionLabel(version, data.versions)}</SelectItem>)}</SelectContent>
            </Select>
          </span>}
        </div>
        {data.notes.map((note, index) => <p key={index} className="text-xs text-muted-foreground">{note}</p>)}
      </>}
    </div>
    {data && <div className={cn("grid min-h-0 flex-1 gap-3", contents.length > 0 && "sm:grid-cols-[11rem_1fr]")}>
      {contents.length > 0 && <nav aria-label={t("lexorder.statute_search.contents")} className="max-h-32 overflow-y-auto border-b pb-2 sm:max-h-none sm:border-r sm:border-b-0 sm:pr-2">
        {grouped ? <ul>{sections.map(section => {
          const last = section.headings.at(-1);
          const articles = <ul>{section.indexes.map(index => <li key={index}>{entry(items[index].label ?? "", index)}</li>)}</ul>;
          return <li key={section.indexes[0]}>
            {section.headings.slice(0, -1).map(heading => <p key={heading.title} className="px-2 pt-2 text-xs font-medium"
              style={{ paddingLeft: `${heading.depth * 0.75 + 0.5}rem` }}>{heading.title}</p>)}
            {last ? <Collapsible defaultOpen={section.indexes.some(index => items[index].label === reading.label)}>
              <CollapsibleTrigger render={<Button type="button" variant="ghost" size="xs" className="h-auto w-full justify-start whitespace-normal text-left font-medium" />}
                style={{ paddingLeft: `${last.depth * 0.75 + 0.5}rem` }}>{last.title}</CollapsibleTrigger>
              <CollapsibleContent className="pl-3">{articles}</CollapsibleContent>
            </Collapsible> : articles}
          </li>;
        })}</ul> : <ul>{contents.map(item => <li key={item.index + item.title}>{entry(item.title, item.index)}</li>)}</ul>}
      </nav>}
      <div className="min-h-0 space-y-2 overflow-y-auto">
        {items.map((item, index) => <Fragment key={index}>
          {headingsAt.get(index)?.map(heading => <h5 key={heading.title} className="pt-2 text-center font-medium">{heading.title}</h5>)}
          <p ref={element => { blocks.current[index] = element; }}
            className={cn("whitespace-pre-wrap rounded-md p-1 leading-relaxed", item.label !== null && item.label === selected && "bg-primary/10 ring-1 ring-primary/40")}>
            {item.label && !item.text.startsWith(item.label) && <span className="font-medium">{item.label}　</span>}{item.text}
          </p>
        </Fragment>)}
      </div>
    </div>}
  </div>;
}
