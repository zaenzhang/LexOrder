import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Plus } from "lucide-react";
import { caseJurisdictions } from "@legalwork/types/lexorder-multi-jurisdiction";
import type { ResearchNotesSeed } from "@legalwork/types/lexorder-research-notes";
import { researchNoteKinds } from "@legalwork/types/lexorder-research-notes";
import type { WikiPage, WikiVault } from "@legalwork/types/wiki";
import { openDesktopUrl } from "@/app/lib/desktop";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { useLocale } from "@/i18n/use-locale";
import { MarkdownBlock } from "@/components/markdown/markdown";
import { CaseLibraryDialog } from "../case-library-dialog";
import { useJurisdictionProfile } from "../jurisdiction-profile-client";
import { LegalResourcesDialog } from "../legal-resources-dialog";
import { getRegionalResourceCatalog } from "../resource-catalog-client";
import { StatuteSearchDialog } from "../statute-search-dialog";
import { useJurisdictionOrder } from "../use-jurisdiction-order";
import { ResearchNoteDialog, type ResearchNoteDraft } from "./research-note-dialog";
import { useResearchAreasByJurisdiction, useResearchNotesSeed } from "./research-notes-client";
import {
  ALL_JURISDICTIONS, noteInJurisdiction, researchAreas, researchJurisdictionChoice, researchJurisdictionOptions,
  researchKindBody, researchKindHint, researchKindLabel, researchNotes, type ResearchNote,
} from "./research-notes-model";

type SeedPage = ResearchNotesSeed["pages"][number];
const sourceText = { matter: "research_notes.source_matter", personal: "research_notes.source_personal", organization: "research_notes.source_organization" };

/**
 * The home of the research wiki. It is the same page for every jurisdiction; the jurisdiction chosen beside the
 * title decides the four things that differ: where to search, what the areas are called, the method pages and
 * which notes are listed. It starts on the matter's forum inside a matter and on the practice region elsewhere;
 * with neither set, or when they cannot be read, it lists every jurisdiction. `onOpenNew` opens a new note where
 * it can be written.
 */
export function ResearchNotesHome({ client, wiki, pages, workspaceId, onOpen, onOpenNew }: {
  client: LegalworkServerClient; wiki: WikiVault; pages: readonly WikiPage[]; workspaceId: string;
  onOpen: (path: string) => void; onOpenNew: (path: string, title: string) => void;
}) {
  const locale = useLocale();
  const matterId = wiki.workspaceId === workspaceId ? null : workspaceId;
  const suggested = useJurisdictionProfile(client, { workspaceId: matterId });
  const matter = useJurisdictionOrder(client, matterId);
  const [picked, setPicked] = useState<string | null>(null);
  const [area, setArea] = useState("");
  const [draft, setDraft] = useState<ResearchNoteDraft | null>(null);
  const [reading, setReading] = useState<SeedPage | null>(null);
  const reader = useRef<HTMLDivElement>(null);
  const jurisdiction = picked ?? (suggested.isError || suggested.data?.source === "product" ? ALL_JURISDICTIONS : suggested.data?.jurisdiction) ?? null;
  const single = jurisdiction && jurisdiction !== ALL_JURISDICTIONS ? jurisdiction : null;
  const seed = useResearchNotesSeed(client, single);
  const catalog = useQuery({
    queryKey: ["lexorder-resource-catalog", client.baseUrl, client.credentialScope, "research-notes", single],
    enabled: single !== null,
    queryFn: ({ signal }) => getRegionalResourceCatalog(client, { jurisdictions: single ? [single] : [], all: false }, signal),
  });
  const notes = useMemo(() => researchNotes(pages), [pages]);
  const options = useMemo(() => researchJurisdictionOptions(notes, locale), [notes, locale]);
  const areas = researchAreas(seed.data);
  const listed = jurisdiction ? notes.filter(note => noteInJurisdiction(note, jurisdiction)) : [];
  // Across jurisdictions each note's area keeps its own jurisdiction's name.
  const areasOf = useResearchAreasByJurisdiction(client, single ? [] : listed.flatMap(note => note.jurisdictions.slice(0, 1)));
  const areaLabel = (note: ResearchNote, id: string) => (single ? areas : areasOf(note.jurisdictions[0])).find(item => item.id === id)?.label ?? id;
  // Area names belong to one jurisdiction, so the area filter shows only when one is chosen.
  const usedAreas = single ? areas.filter(item => listed.some(note => note.areas.includes(item.id))) : [];
  const shown = listed.filter(note => !area || note.areas.includes(area));
  const also = matter.context ? caseJurisdictions(matter.context).filter(code => code !== jurisdiction) : [];
  const source = picked === null && jurisdiction !== ALL_JURISDICTIONS && suggested.data?.source;
  const draftPack = seed.data?.status === "draft";
  const tools = seed.data?.tools ?? [], sources = catalog.data?.sources ?? [];
  const start = (note: Omit<ResearchNoteDraft, "jurisdiction">) => setDraft({ ...note, ...(single ? { jurisdiction: single } : {}) });
  const heading = "text-sm font-medium";
  return <div className="mx-auto w-full max-w-[760px] space-y-8 px-6 py-8">
    <header className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{t("research_notes.title")}</h1>
        <Select value={jurisdiction ?? ""} items={options} onValueChange={value => { if (value) { setPicked(value); setArea(""); } }}>
          <SelectTrigger aria-label={t("research_notes.jurisdiction")} className="w-auto min-w-44"><SelectValue /></SelectTrigger>
          <SelectContent>{options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
        </Select>
        {(source === "matter" || source === "personal" || source === "organization") && <span className="text-xs text-muted-foreground">{t(sourceText[source])}</span>}
      </div>
      {also.length > 0 && <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{t("research_notes.also_in_matter")}</span>
        {also.map(code => <Button key={code} type="button" size="xs" variant="outline" onClick={() => { setPicked(code); setArea(""); }}>{researchJurisdictionChoice(code, locale)}</Button>)}
      </div>}
      <p className="text-sm text-muted-foreground">{t("research_notes.purpose")}</p>
      <Button type="button" disabled={!wiki.writable} onClick={() => start({ title: "", kind: "issue", body: researchKindBody("issue") })}><Plus />{t("research_notes.new_note")}</Button>
    </header>

    <section className="space-y-3" aria-label={t("research_notes.search_heading")}>
      <h2 className={heading}>{t("research_notes.search_heading")}</h2>
      <div className="flex flex-wrap gap-2">
        {tools.includes("statute-search") && <StatuteSearchDialog client={client} />}
        {tools.includes("case-library") && <CaseLibraryDialog client={client} />}
        {sources.slice(0, 4).map(item => <Button key={item.id} type="button" size="sm" variant="outline"
          onClick={() => void openDesktopUrl(item.url).catch(() => toast.error(t("lexorder.research_sources_open_error")))}>{item.name}<ExternalLink /></Button>)}
        <LegalResourcesDialog client={client} entry={"research-notes:" + workspaceId} workspaceId={matterId} jurisdiction={single} />
      </div>
      {single && seed.isSuccess && catalog.isSuccess && !tools.length && !sources.length && <p className="text-sm text-muted-foreground">{t("research_notes.no_sources")}</p>}
    </section>

    <section className="space-y-3" aria-label={t("research_notes.notes_heading")}>
      <h2 className={heading}>{t("research_notes.notes_heading")}</h2>
      {usedAreas.length > 1 && <div className="flex flex-wrap gap-1.5">
        {[{ id: "", label: t("research_notes.all_areas") }, ...usedAreas].map(item => <Button key={item.id} type="button" size="xs"
          variant={area === item.id ? "secondary" : "ghost"} aria-pressed={area === item.id} onClick={() => setArea(item.id)}>{item.label}</Button>)}
      </div>}
      {jurisdiction && !shown.length && <p className="text-sm text-muted-foreground">{t("research_notes.empty")}</p>}
      <ul className="divide-y divide-border rounded-lg border border-border empty:hidden">{shown.map(note => <li key={note.page.path}>
        <button type="button" className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-muted" onClick={() => onOpen(note.page.path)}>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{note.page.title}</span>
          <span className="text-xs text-muted-foreground">{[
            ...(single ? [] : note.jurisdictions.map(code => researchJurisdictionChoice(code, locale))),
            ...note.areas.slice(0, 1).map(id => areaLabel(note, id)),
            ...(note.lawAsOf ? [t("research_notes.law_as_of", { date: note.lawAsOf })] : []),
          ].join(" · ")}</span>
        </button>
      </li>)}</ul>
    </section>

    <section className="space-y-3" aria-label={t("research_notes.methods_heading")}>
      <h2 className={heading}>{t("research_notes.methods_heading")}</h2>
      {seed.isError && <p role="alert" className="text-sm text-muted-foreground">{t("research_notes.seed_failed")}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {(seed.data?.pages ?? []).map(page => <button key={page.id} type="button" className="rounded-lg border border-border px-4 py-3 text-left hover:bg-muted" onClick={() => setReading(page)}>
          <span className="flex items-center gap-2 text-sm font-medium">{page.title}<Badge variant="outline">{t(page.kind === "method" ? "research_notes.method" : "research_notes.template")}</Badge>
            {draftPack && <Badge variant="outline" className="text-muted-foreground">{t("research_notes.draft")}</Badge>}</span>
          {page.summary && <span className="mt-1 block text-xs text-muted-foreground">{page.summary}</span>}
        </button>)}
        {researchNoteKinds.map(kind => <button key={kind} type="button" disabled={!wiki.writable} className="rounded-lg border border-border px-4 py-3 text-left hover:bg-muted disabled:opacity-60"
          onClick={() => start({ title: "", kind, body: researchKindBody(kind) })}>
          <span className="flex items-center gap-2 text-sm font-medium">{researchKindLabel(kind)}<Badge variant="outline">{t("research_notes.template")}</Badge></span>
          <span className="mt-1 block text-xs text-muted-foreground">{researchKindHint(kind)}</span>
        </button>)}
      </div>
    </section>

    {reading && <Dialog open onOpenChange={open => { if (!open) setReading(null); }}>
      <DialogContent className="flex max-h-[88dvh] min-h-0 flex-col sm:max-w-2xl" initialFocus={reader}>
        <DialogHeader><DialogTitle>{reading.title}</DialogTitle>{reading.summary && <DialogDescription>{reading.summary}</DialogDescription>}</DialogHeader>
        {draftPack && seed.data?.notes && <p className="text-xs text-muted-foreground">{t("research_notes.draft")} · {seed.data.notes}</p>}
        <div ref={reader} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none"><MarkdownBlock text={reading.content.replace(/^# .*\r?\n/, "")} /></div>
        {reading.kind === "template" && <DialogFooter>
          <Button type="button" disabled={!wiki.writable} onClick={() => { start({ title: "", kind: reading.knowledgeType ?? "issue", body: reading.content }); setReading(null); }}>{t("research_notes.use_template")}</Button>
        </DialogFooter>}
      </DialogContent>
    </Dialog>}
    {draft && <ResearchNoteDialog client={client} wikiId={wiki.id} workspaceId={matterId} heading={t("research_notes.new_note")} draft={draft}
      onClose={() => setDraft(null)} onSaved={note => { setDraft(null); onOpenNew(note.path, note.title); }} />}
  </div>;
}
