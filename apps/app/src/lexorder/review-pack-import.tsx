import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LexorderReviewPackListSchema, LexorderReviewPackSchema } from "@legalwork/types/lexorder-review-pack";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { currentLocale, t } from "@/i18n";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useState } from "react";
import { BookOpen } from "lucide-react";
import type { ReviewLibraryEntry } from "@legalwork/types/reviews";
import { matchesContentApplicability, resolveContentApplicability } from "@legalwork/types/content-applicability";
import { ContentApplicabilityNote } from "./library-applicability";
import { useContentApplicabilityItems, useContentLibraryApplicability } from "./library-applicability-context";
import { IntegrationEmptyState, IntegrationLibraryRow } from "@/react-app/domains/settings/pages/integration-library";

const copy = {
  zh: { preview: "查看随包原件", original: "随包问题集 · 只读 · 草稿", add: "添加到问题库", restore: "重新添加此项", update: "导入新版副本", personal: "使用个人副本", edited: "个人副本已编辑，保留原内容", removed: "已从个人库删除", preservation: "随包原件需先添加到个人问题库后使用。保留你的修改及删除选择；新版另存为副本，原审阅引用保留。" },
  en: { preview: "View bundled original", original: "Bundled prompt set · Read only · Draft", add: "Add to prompt library", restore: "Add this item again", update: "Import new version as copy", personal: "Use personal copy", edited: "Personal copy edited; content retained", removed: "Removed from personal library", preservation: "Add a bundled original to your personal prompt library before using it. Your edits and deletions are respected. New versions are separate copies; existing review references remain valid." },
  de: { preview: "Mitgeliefertes Original ansehen", original: "Mitgelieferter Fragensatz · Schreibgeschützt · Entwurf", add: "Zur Fragenbibliothek hinzufügen", restore: "Diesen Eintrag erneut hinzufügen", update: "Neue Version als Kopie importieren", personal: "Persönliche Kopie verwenden", edited: "Persönliche Kopie bearbeitet; Inhalt bleibt", removed: "Aus persönlicher Bibliothek entfernt", preservation: "Ein mitgeliefertes Original zuerst zur persönlichen Bibliothek hinzufügen. Eigene Änderungen und Löschungen werden beachtet. Neue Versionen sind separate Kopien; bestehende Verweise bleiben gültig." },
};
export const reviewPackText = (key: keyof typeof copy.zh) => copy[currentLocale()][key];
export const reviewPackInstallHint = () => ({ zh: "需先在问题库中添加个人副本", en: "Add a personal copy in the prompt library first", de: "Zuerst eine persönliche Kopie in der Fragenbibliothek hinzufügen" })[currentLocale()];

export function useReviewPackActions(client: LegalworkServerClient, workspaceId: string) {
  const cache = useQueryClient();
  const path = `/workspaces/${encodeURIComponent(workspaceId)}/review-packs`;
  const key = ["lexorder-review-packs", client.baseUrl, client.credentialScope, workspaceId];
  const query = useQuery({ queryKey: key, queryFn: async ({ signal }) => LexorderReviewPackListSchema.parse(await client.lexorder(path, { signal })) });
  const install = useMutation({
    mutationFn: async (packId: string) => LexorderReviewPackListSchema.parse(await client.lexorder(`${path}/import`, { method: "POST", body: { packId } })),
    onSuccess: async data => { cache.setQueryData(key, data); await cache.invalidateQueries({ queryKey: ["review-library"] }); },
  });
  const pack = (id: string) => query.data?.packs.find(item => item.id === id);
  const useCopy = async (id: string) => {
    const current = pack(id);
    if (current?.installedLibraryId && current.installedVersion === current.version && current.state !== "removed") return current.installedLibraryId;
    const result = await install.mutateAsync(id);
    return result.packs.find(item => item.id === id)?.installedLibraryId ?? null;
  };
  const label = (id: string) => {
    const current = pack(id);
    return reviewPackText(current?.state === "removed" ? "restore" : current?.installedVersion === current?.version && current?.installedLibraryId ? "personal" : current?.installedVersion ? "update" : "add");
  };
  return { query, install, pack, useCopy, label };
}

export function BundledReviewCatalog({ client, workspaceId, entries, query, onInstalled, active = true, focusNestedDialogs = false }: { client: LegalworkServerClient; workspaceId: string; entries: readonly ReviewLibraryEntry[]; query: string; onInstalled: (id: string) => void | Promise<void>; active?: boolean; focusNestedDialogs?: boolean }) {
  const packs = useReviewPackActions(client, workspaceId);
  const [selected, setSelected] = useState<ReviewLibraryEntry | null>(null);
  const applicability = useContentLibraryApplicability();
  const search = query.trim().toLocaleLowerCase();
  const searched = entries.filter(entry => entry.source === "bundled" && `${entry.name} ${entry.description} ${entry.columns.map(column => `${column.label} ${column.question}`).join(" ")}`.toLocaleLowerCase().includes(search));
  useContentApplicabilityItems(searched.map(resolveContentApplicability));
  const items = searched.filter(entry => matchesContentApplicability(resolveContentApplicability(entry), applicability?.filter ?? "all"));
  const useSelected = async () => {
    if (!active || !selected?.bundledPack) return;
    try { const id = await packs.useCopy(selected.bundledPack.id); if (id) { setSelected(null); await onInstalled(id); } }
    catch { /* The mutation error is shown below. */ }
  };
  return <>
    {items.map(entry => <IntegrationLibraryRow key={entry.id} name={entry.name} description={entry.description} source={`${entry.bundledPack?.version ?? ""} · ${t("lexorder.review_pack_draft")}`} note={<ContentApplicabilityNote value={resolveContentApplicability(entry)} />} icon={<BookOpen className="size-5 shrink-0 text-muted-foreground" />} onOpen={() => setSelected(entry)} />)}
    {!items.length ? <IntegrationEmptyState icon={BookOpen} title={t("review.library_empty")} /> : null}
    {packs.query.error || packs.install.error ? <p role="alert" className="text-sm text-destructive">{packs.query.error?.message ?? packs.install.error?.message}</p> : null}
    {packs.query.isError ? <Button variant="outline" size="sm" disabled={packs.query.isFetching} onClick={() => void packs.query.refetch()}>{t("common.refresh")}</Button> : null}
    <ReviewPackPreview active={active} focusNestedDialogs={focusNestedDialogs} client={client} workspaceId={workspaceId} packId={selected?.bundledPack?.id ?? null} onClose={() => setSelected(null)} onUse={() => void useSelected()} useLabel={selected?.bundledPack ? packs.label(selected.bundledPack.id) : undefined} busy={packs.install.isPending} useDisabled={packs.query.isPending || packs.query.isError} error={packs.query.error ?? packs.install.error} />
  </>;
}

export function ReviewPackPreview({ client, workspaceId, packId, onClose, onUse, useLabel, busy, useDisabled, error, active = true, focusNestedDialogs = false }: { client: LegalworkServerClient; workspaceId: string; packId: string | null; onClose: () => void; onUse?: () => void; useLabel?: string; busy?: boolean; useDisabled?: boolean; error?: Error | null; active?: boolean; focusNestedDialogs?: boolean }) {
  const path = `/workspaces/${encodeURIComponent(workspaceId)}/review-packs`;
  const preview = useQuery({ queryKey: ["lexorder-review-pack-original", client.baseUrl, client.credentialScope, workspaceId, packId], enabled: packId !== null,
    queryFn: async ({ signal }) => LexorderReviewPackSchema.parse(await client.lexorder(`${path}/${encodeURIComponent(packId ?? "")}`, { signal })) });
  return <Dialog open={active && packId !== null} onOpenChange={open => { if (active && !open && !busy) onClose(); }}>
    {packId !== null && <DialogContent keepMounted focusNestedDialogs={focusNestedDialogs} finalFocus={active ? undefined : false} className="flex max-h-[88dvh] min-h-0 flex-col sm:max-w-2xl">
      <DialogHeader><DialogTitle>{preview.data?.title ?? reviewPackText("preview")}</DialogTitle><DialogDescription>{reviewPackText("original")}</DialogDescription></DialogHeader>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto text-sm">
        {preview.isPending ? <p role="status">{t("review.loading")}</p> : preview.isError ? <div role="alert"><p>{t("lexorder.review_pack_load_error")}</p><Button variant="outline" size="sm" onClick={() => void preview.refetch()}>{t("common.refresh")}</Button></div> : preview.data ? <>
          <p className="text-muted-foreground">{preview.data.description}</p>
          <p className="text-xs text-muted-foreground">{preview.data.jurisdiction} · {preview.data.jurisdictionVersion} · {preview.data.status}</p>
          <ol className="list-decimal space-y-4 ps-5">{preview.data.columns.map(column => <li key={column.key} className="space-y-1"><p className="font-medium">{column.title}</p><p>{column.question}</p><p className="text-xs text-muted-foreground">{column.options.join(" / ")}</p>{column.citations.map((citation, index) => <p key={index} className="text-xs text-muted-foreground"><a href={citation.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{citation.law} {citation.article}</a> · {citation.version ?? citation.effectiveDate ?? citation.retrievedDate}</p>)}</li>)}</ol>
          {preview.data.reviewHistory.map((review, index) => <p key={index} className="text-xs text-muted-foreground">{review.date} · {review.status} · {review.notes}</p>)}
        </> : null}
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error.message}</p> : null}
      <DialogFooter><Button variant="outline" disabled={busy} onClick={onClose}>{t("common.close")}</Button>{onUse ? <Button disabled={busy || useDisabled || !preview.data} onClick={onUse}>{useLabel}</Button> : null}</DialogFooter>
    </DialogContent>}
  </Dialog>;
}
