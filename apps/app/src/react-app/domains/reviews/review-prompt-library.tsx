import { type ContentJurisdictionFilter } from "@legalwork/types/content-applicability";
import { useContentLibraryApplicability, useContentApplicabilityItems } from "@/lexorder/library-applicability-context";
import { useJurisdictionOrder } from "@/lexorder/use-jurisdiction-order";
import { BundledReviewCatalog, reviewPackText } from "@/lexorder/review-pack-import";
import { ContentDiscoveryDialog, contentDiscoveryText } from "@/lexorder/content-discovery-dialog";
import { ContentApplicabilityFilter, ContentApplicabilityNote } from "@/lexorder/library-applicability";
import { classifyReviewLibrary, reviewEntryScope, reviewPromptScopes, reviewScopeText, reviewSourceLabel } from "./review-applicability";
import { useLocale } from "@/i18n/use-locale";
import { ContentLanguageNote } from "@/lexorder/content-language-note";
import { resolveContentLocale } from "@/lexorder/content-locale";

import { reviewColumnLabel } from "./review-labels";
import { useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Layers, List, Copy, Download, MoreHorizontal, Pencil, Plus, Search, Share2, Trash2 } from "lucide-react";
import { reviewLibraryKind, type ReviewLibraryEntry } from "@legalwork/types/reviews";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "../../design-system/surface";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmModal } from "@/react-app/design-system/modals/confirm-modal";
import { t } from "@/i18n";
import { ReviewError, ReviewSelect } from "./review-ui";
import { HubTabs } from "../settings/segmented-tabs";
import { ReviewLibraryEditor } from "./review-library-editor";
import { IntegrationAddMenu, IntegrationLibraryActions, IntegrationSearch, useIntegrationLibraryLayout } from "../settings/pages/integration-library";

/** Where a saved prompt or set comes from, as its column says. */

type Editor = { kind: "prompt" | "set"; entry?: ReviewLibraryEntry; initialColumnKey?: string };
export function ReviewPromptLibrary({ client, workspaceId, onShareSet, teamLibrary, onStartCreate }: {
  client: LegalworkServerClient; workspaceId: string;
  teamLibrary?: ReactNode;
  onStartCreate?: () => void;
  /** Share one of the user's own sets with the firm (Team); single prompts are not shared. */
  onShareSet?: (entry: ReviewLibraryEntry) => void;
}) {
const interfaceLanguage = useLocale();
const { contentLanguage: language } = resolveContentLocale("builtin-review", { interfaceLanguage });
  const queryClient = useQueryClient();
  const jurisdictions = useJurisdictionOrder(client, workspaceId);
  const layout = useIntegrationLibraryLayout();
  const query = useQuery({ queryKey: ["review-library", client.baseUrl, client.credentialScope, workspaceId, language], queryFn: () => client.reviewLibrary(workspaceId, language) });
  const [discovery, setDiscovery] = useState<"bundled" | "team" | null>(null);
  const addTrigger = useRef<HTMLButtonElement>(null);
  const parentScope = useContentLibraryApplicability();
  const [localScope, setLocalScope] = useState<ContentJurisdictionFilter>("all");
  const scope = parentScope?.filter ?? localScope;
  const [view, setView] = useState<"sets" | "prompts">("sets");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("all");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ReviewLibraryEntry | null>(null);
  const remove = useMutation({ mutationFn: (id: string) => client.removeReviewLibrary(workspaceId, id), onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: ["review-library"] }); setRemoveTarget(null);
  } });
  const entries = (query.data?.entries ?? []).filter(entry => {
    if (!layout) return source === "all" || entry.source === source;
    return !layout.source || layout.source === "all" || (layout.source === "team" ? entry.source === "firm" : entry.source === "personal");
  });
  const classified = classifyReviewLibrary(entries, search, scope);
  const filterItems = view === "sets" ? classified.searchedSets.map(reviewEntryScope) : classified.searchedPrompts.map(reviewPromptScopes);
  useContentApplicabilityItems(filterItems);
  const sets = jurisdictions.order(classified.sets, entry => reviewEntryScope(entry).codes);
  const prompts = jurisdictions.order(classified.prompts, item => reviewPromptScopes(item).flatMap(value => value.codes));
  const addButton = <IntegrationAddMenu triggerRef={addTrigger} size={layout ? "sm" : "default"} actions={[
    { label: t(view === "sets" ? "review.new_set" : "review.new_prompt"), icon: Plus, onClick: () => { onStartCreate?.(); setEditor({ kind: view === "sets" ? "set" : "prompt" }); } },
    { label: contentDiscoveryText("bundled"), icon: Download, onClick: () => setDiscovery("bundled") },
    ...(teamLibrary ? [{ label: contentDiscoveryText("team"), icon: Share2, onClick: () => setDiscovery("team") }] : []),
  ]} />;
  const edit = (entry: ReviewLibraryEntry, initialColumnKey?: string) => setEditor({ entry, kind: reviewLibraryKind(entry), initialColumnKey });
  const actions = (entry: ReviewLibraryEntry, initialColumnKey?: string) => <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("workflows.actions", { name: entry.name })} onClick={event => event.stopPropagation()} />}><MoreHorizontal className="size-4" /></DropdownMenuTrigger>
    <DropdownMenuContent align="end"><DropdownMenuItem onClick={event => { event.stopPropagation(); edit(entry, initialColumnKey); }}>{entry.source === "personal" ? <Pencil /> : <Copy />}{entry.source === "bundled" ? reviewPackText("preview") : t(entry.source === "personal" ? "common.edit" : "review.customize_copy")}</DropdownMenuItem>
      {onShareSet && initialColumnKey === undefined && entry.source === "personal" && reviewLibraryKind(entry) === "set" && <DropdownMenuItem onClick={event => { event.stopPropagation(); onShareSet(entry); }}><Share2 />{t("workflows.share")}</DropdownMenuItem>}
      {entry.source === "personal" && <DropdownMenuItem variant="destructive" onClick={event => { event.stopPropagation(); setRemoveTarget(entry); }}><Trash2 />{t(reviewLibraryKind(entry) === "set" ? "review.delete_set" : "review.delete_prompt")}</DropdownMenuItem>}
    </DropdownMenuContent>
  </DropdownMenu>;
  return <section className="@container/library flex min-h-0 w-full flex-1 flex-col overflow-hidden" aria-label={t("review.prompts_title")}>
    {layout ? <><IntegrationLibraryActions>{addButton}</IntegrationLibraryActions><IntegrationSearch toolbar value={search} onChange={setSearch} label={t("review.search_library")} /></> : <SectionHeading title={t("review.prompts_title")} description={t("review.prompts_body")} className="mb-5 shrink-0 flex-wrap" action={addButton} />}
    <div className="mb-4 flex shrink-0 flex-wrap items-center gap-3">
      <HubTabs label={t("review.library")} value={view} onChange={setView} items={[
        { id: "sets", label: `${t("review.sets")} (${classified.sets.length})`, icon: Layers },
        { id: "prompts", label: `${t("review.all_prompts")} (${classified.prompts.length})`, icon: List },
      ]} />
      {!layout ? <div className="flex w-full min-w-0 items-center gap-2 @min-[800px]/library:ml-auto @min-[800px]/library:w-auto @min-[800px]/library:flex-1 @min-[800px]/library:max-w-lg">
        <div className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input className="h-9 pl-9" aria-label={t("review.search_library")} placeholder={t("review.search_library")} value={search} onChange={event => setSearch(event.target.value)} /></div>
        <div className="w-40 shrink-0"><ReviewSelect value={source} onChange={setSource} label={t("review.library_source")} options={[{ value: "all", label: t("review.all") }, ...(["builtin", "bundled", "firm", "personal"] satisfies ReviewLibraryEntry["source"][]).map(value => ({ value, label: reviewSourceLabel(value) }))]} /></div>
      </div> : null}
    </div>
    {!parentScope && <div className="mb-4 shrink-0"><ContentApplicabilityFilter value={scope} onChange={setLocalScope} items={filterItems} /></div>}
    <p className="mb-3 text-xs text-muted-foreground">{reviewScopeText("boundary")} {reviewPackText("preservation")}</p>
    {!layout ? <p className="mb-4 text-xs text-muted-foreground">{t(view === "sets" ? "review.sets_body" : "review.all_prompts_body")}</p> : null}
    <ReviewError error={query.error || remove.error} />
    {query.isError && <div className="my-2 shrink-0"><Button type="button" size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("common.refresh")}</Button></div>}
    <div className="min-h-0 flex-1 space-y-1 overflow-auto overscroll-contain">
    <div className="overflow-auto rounded-xl border">
      <Table><TableHeader><TableRow className="bg-muted/20 hover:bg-muted/20"><TableHead className="pl-4">{t(view === "sets" ? "review.set_name_short" : "review.prompt_name")}</TableHead><TableHead>{t(view === "sets" ? "review.prompts" : "review.kind")}</TableHead><TableHead>{t("review.library_source")}</TableHead><TableHead className="w-12" /></TableRow></TableHeader>
        <TableBody>
          {view === "sets" ? sets.map(entry => <TableRow key={entry.id} className="cursor-pointer" onClick={() => edit(entry)}>
            <TableCell className="max-w-md whitespace-normal py-4 pl-4"><button className="text-left font-medium" onClick={event => { event.stopPropagation(); edit(entry); }}>{entry.name}</button>{entry.source === "builtin" && <ContentLanguageNote contentLanguage={entry.language} className="block" />}<p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{entry.description}</p></TableCell>
            <TableCell className="text-xs text-muted-foreground"><span className="block">{t("review.prompt_count", { count: entry.columns.length })}</span><ContentApplicabilityNote value={reviewEntryScope(entry)} /></TableCell>
            <TableCell className="text-xs text-muted-foreground">{reviewSourceLabel(entry.source)}{entry.bundledPack && <p>{entry.bundledPack.version} · {t("lexorder.review_pack_draft")}</p>}</TableCell><TableCell>{actions(entry)}</TableCell>
          </TableRow>) : prompts.map(item => <TableRow key={item.id} className="cursor-pointer" onClick={() => edit(item.entry, item.column.key)}>
            <TableCell className="max-w-md whitespace-normal py-4 pl-4"><button className="text-left font-medium" onClick={event => { event.stopPropagation(); edit(item.entry, item.column.key); }}>{item.column.label}</button>{item.entry.source === "builtin" && <ContentLanguageNote contentLanguage={item.entry.language} className="block" />}<p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.column.question}</p>{!!item.sets.length && <p className="mt-1 text-xs text-muted-foreground">{t("review.in_sets", { names: item.sets.map(set => set.name).join(", ") })}</p>}</TableCell>
            <TableCell className="text-xs text-muted-foreground"><p>{reviewColumnLabel(item.column.kind)}</p><ContentApplicabilityNote value={reviewPromptScopes(item)} /></TableCell>
            <TableCell className="text-xs text-muted-foreground">{reviewSourceLabel(item.entry.source)}{item.entry.bundledPack && <p>{item.entry.bundledPack.version} · {t("lexorder.review_pack_draft")}</p>}</TableCell><TableCell>{actions(item.entry, item.column.key)}</TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
      {!query.isError && (query.isPending || (view === "sets" ? !sets.length : !prompts.length)) && <div role="status" className="flex flex-col items-center gap-3 p-10 text-center text-sm text-muted-foreground"><BookOpen aria-hidden="true" className="size-5" /><p>{t(query.isPending ? "review.loading" : "review.library_empty")}</p></div>}
    </div>
    </div>
    {editor && <ReviewLibraryEditor client={client} workspaceId={workspaceId} {...editor} onClose={() => setEditor(null)} />}
    {discovery ? <ContentDiscoveryDialog title={contentDiscoveryText(discovery)} searchLabel={t("review.search_library")} returnFocus={addTrigger} onClose={() => setDiscovery(null)}>{catalogSearch => discovery === "team" ? teamLibrary : <BundledReviewCatalog client={client} workspaceId={workspaceId} entries={query.data?.entries ?? []} query={catalogSearch} onInstalled={async () => { await query.refetch(); setDiscovery(null); }} />}</ContentDiscoveryDialog> : null}
    <ConfirmModal open={!!removeTarget} title={t(removeTarget && reviewLibraryKind(removeTarget) === "set" ? "review.delete_set" : "review.delete_prompt")} message={t("review.delete_library_body", { name: removeTarget?.name ?? "" })} confirmLabel={t("review.remove")} cancelLabel={t("review.cancel")} confirmButtonVariant="destructive" onCancel={() => setRemoveTarget(null)} onConfirm={() => { if (removeTarget && !remove.isPending) remove.mutate(removeTarget.id); }} />
  </section>;
}
