import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";
import type { StatuteResult } from "./case-library-dialog";
import { StatuteSourceBadge } from "./statute-source-badge";

type Hit = { statuteId: string; title: string; label: string | null; text: string };
type Found = { kind: "article"; result: StatuteResult } | { kind: "hits"; items: Hit[] };

/** "民法典 577" or "民法典第五百七十七条": a statute name followed by an article. */
const articleQuery = /^(.+?)\s*(第?[零〇一二三四五六七八九十百千\d]+条(?:之[一二三四五六七八九十\d]+)?|\d+)$/u;
const hasText = (result: StatuteResult) => result.status === "found" && result.article || result.status === "document" && result.paragraphs;

async function find(client: LegalworkServerClient, query: string, signal: AbortSignal): Promise<Found> {
  const match = articleQuery.exec(query);
  if (match) {
    const article = /^\d+$/u.test(match[2]) ? Number(match[2]) : match[2];
    const result = await client.lexorder<StatuteResult>("/statutes/get", { method: "POST", body: { law: match[1].trim(), article }, signal });
    if (hasText(result)) return { kind: "article", result };
  }
  const hits = await client.lexorder<{ items: Hit[] }>("/statutes/search?" + new URLSearchParams({ q: query, limit: "30" }), { signal });
  return { kind: "hits", items: hits.items };
}

/** Look up one article by statute name and number, or search the installed statute text by keyword. */
export function StatuteSearchDialog({ client }: { client: LegalworkServerClient }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const found = useQuery({ queryKey: ["lexorder-statute-search", client.baseUrl, query], enabled: open && query !== "",
    queryFn: ({ signal }) => find(client, query, signal) });
  const data = found.data;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" variant="outline" size="sm">{t("lexorder.statute_search.open")}</Button>} />
    <DialogContent className="flex max-h-[calc(100dvh-3rem)] flex-col sm:max-w-3xl">
      <DialogHeader><DialogTitle>{t("lexorder.statute_search.open")}</DialogTitle>
        <DialogDescription>{t("lexorder.statute_search.description")}</DialogDescription></DialogHeader>
      <form className="flex gap-2" onSubmit={event => { event.preventDefault(); setQuery(draft.trim()); }}>
        <Input autoFocus value={draft} onChange={event => setDraft(event.target.value)} placeholder={t("lexorder.statute_search.placeholder")}
          aria-label={t("lexorder.statute_search.open")} />
        <Button type="submit" disabled={!draft.trim() || found.isFetching}>{t("lexorder.statute_search.submit")}</Button>
      </form>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto text-sm">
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
        </article>}
        {data?.kind === "hits" && (data.items.length ? <ul className="space-y-3">
          {data.items.map((hit, index) => <li key={hit.statuteId + ":" + index} className="space-y-1 rounded-lg border p-3">
            <p className="font-medium">《{hit.title}》{hit.label}</p>
            <p className="whitespace-pre-wrap leading-relaxed">{hit.text}</p>
          </li>)}
        </ul> : <div className="space-y-2 text-muted-foreground">
          <p>{t("lexorder.statute_search.empty")}</p>
          <Button variant="outline" size="sm" render={<Link to="/settings/statutes" onClick={() => setOpen(false)} />}>{t("lexorder.cases.go_settings")}</Button>
        </div>)}
      </div>
    </DialogContent>
  </Dialog>;
}
