import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LexorderReviewPackListSchema, LexorderReviewPackSchema } from "@legalwork/types/lexorder-review-pack";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { currentLocale, t } from "@/i18n";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const copy = {
  zh: { preview: "查看随包原件", original: "随包问题集 · 只读", add: "添加到问题库", restore: "重新添加此项", update: "导入新版副本", edited: "个人副本已编辑，保留原内容", removed: "已从个人库删除", preservation: "已修改和已删除的个人副本保留原样。明确选择一项可重新添加；新版另存为副本，原审阅的引用保持有效。" },
  en: { preview: "View bundled original", original: "Bundled prompt set · Read only", add: "Add to prompt library", restore: "Add this item again", update: "Import new version as copy", edited: "Personal copy edited; content retained", removed: "Removed from personal library", preservation: "Edited and deleted personal copies are retained. Select an item to add it again. New versions are separate copies; existing review references remain valid." },
  de: { preview: "Mitgeliefertes Original ansehen", original: "Mitgelieferter Fragensatz · Schreibgeschützt", add: "Zur Fragenbibliothek hinzufügen", restore: "Diesen Eintrag erneut hinzufügen", update: "Neue Version als Kopie importieren", edited: "Persönliche Kopie bearbeitet; Inhalt bleibt", removed: "Aus persönlicher Bibliothek entfernt", preservation: "Bearbeitete und gelöschte Kopien bleiben erhalten. Einen Eintrag gezielt erneut hinzufügen. Neue Versionen sind separate Kopien; bestehende Verweise bleiben gültig." },
};

export function ReviewPackImport({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  const cache = useQueryClient();
  const c = copy[currentLocale()];
  const [previewId, setPreviewId] = useState<string | null>(null);
  const path = `/workspaces/${encodeURIComponent(workspaceId)}/review-packs`;
  const queryKey = ["lexorder-review-packs", client.baseUrl, client.credentialScope, workspaceId];
  const catalog = useQuery({
    queryKey,
    queryFn: async ({ signal }) => LexorderReviewPackListSchema.parse(await client.lexorder(path, { signal })),
  });
  const install = useMutation({
    mutationFn: async (packId?: string) => LexorderReviewPackListSchema.parse(await client.lexorder(`${path}/import`, { method: "POST", body: packId ? { packId } : {} })),
    onSuccess: data => { cache.setQueryData(queryKey, data); },
    onSettled: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["review-library"] }),
        cache.invalidateQueries({ queryKey: ["lexorder-review-packs", client.baseUrl] }),
      ]);
    },
  });
  const preview = useQuery({
    queryKey: ["lexorder-review-pack-original", client.baseUrl, client.credentialScope, workspaceId, previewId],
    enabled: previewId !== null,
    queryFn: async ({ signal }) => LexorderReviewPackSchema.parse(await client.lexorder(`${path}/${encodeURIComponent(previewId ?? "")}`, { signal })),
  });

  return <section aria-label={t("lexorder.review_pack_title")} aria-busy={catalog.isFetching || install.isPending} className="mb-4 min-w-0 shrink-0 space-y-3 rounded-[var(--lw-radius-lg)] border border-border p-3">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="outline" disabled={install.isPending} onClick={() => install.mutate(undefined)}>
        {t(install.isPending ? "lexorder.review_pack_importing" : "lexorder.review_pack_import")}
      </Button>
      <span className="text-xs text-muted-foreground">{t("lexorder.review_pack_draft")}</span>
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">{c.preservation}</p>
    {catalog.isPending && <p role="status" className="text-xs text-muted-foreground">{t("review.loading")}</p>}
    {catalog.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
      {t("lexorder.review_pack_load_error")}
      <Button type="button" size="sm" variant="outline" disabled={catalog.isFetching || install.isPending} onClick={() => void catalog.refetch()}>{t("common.refresh")}</Button>
    </div>}
    {install.isError && <p role="alert" className="text-sm text-destructive">{t("lexorder.review_pack_import_error")}</p>}
    {catalog.isSuccess && !catalog.data.packs.length && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.review_pack_empty")}</p>}
    {catalog.data && catalog.data.packs.length > 0 && <ul aria-live="polite" className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
      {catalog.data.packs.map(pack => <li key={pack.id} className="min-w-0 space-y-0.5 text-xs [overflow-wrap:anywhere]">
        <p className="font-medium">{pack.title}</p>
        <p className="text-muted-foreground">
          {pack.installedVersion
            ? t("lexorder.review_pack_installed_version", { version: pack.installedVersion })
            : t("lexorder.review_pack_not_installed")}
          {pack.installedVersion !== pack.version && <> · {t("lexorder.review_pack_bundled_version", { version: pack.version })}</>}
        </p>
        {pack.state === "edited" || pack.state === "removed" ? <p className="text-muted-foreground">{c[pack.state]}</p> : null}
        <div className="flex flex-wrap gap-1 pt-1">
          <Button size="sm" variant="ghost" onClick={() => setPreviewId(pack.id)}>{c.preview}</Button>
          {pack.state === "available" || pack.state === "removed" || pack.installedVersion !== pack.version ? <Button size="sm" variant="outline" disabled={install.isPending} onClick={() => install.mutate(pack.id)}>{pack.state === "removed" ? c.restore : pack.installedVersion ? c.update : c.add}</Button> : null}
        </div>
      </li>)}
    </ul>}
    <Dialog open={previewId !== null} onOpenChange={open => { if (!open) setPreviewId(null); }}>
      <DialogContent className="flex max-h-[88dvh] min-h-0 flex-col sm:max-w-2xl">
        <DialogHeader><DialogTitle>{preview.data?.title ?? c.preview}</DialogTitle><DialogDescription>{c.original}</DialogDescription></DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto text-sm">
          {preview.isPending ? <p role="status">{t("review.loading")}</p> : preview.isError ? <div role="alert"><p>{t("lexorder.review_pack_load_error")}</p><Button variant="outline" size="sm" onClick={() => void preview.refetch()}>{t("common.refresh")}</Button></div> : preview.data ? <>
            <p className="text-muted-foreground">{preview.data.description}</p>
            <ol className="list-decimal space-y-4 ps-5">{preview.data.columns.map(column => <li key={column.key} className="space-y-1"><p className="font-medium">{column.title}</p><p>{column.question}</p><p className="text-xs text-muted-foreground">{column.options.join(" / ")}</p>{column.citations.map((citation, index) => <p key={index} className="text-xs text-muted-foreground"><a href={citation.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{citation.law} {citation.article}</a> · {citation.version ?? citation.effectiveDate ?? citation.retrievedDate}</p>)}</li>)}</ol>
          </> : null}
        </div>
        <DialogFooter><Button variant="outline" onClick={() => setPreviewId(null)}>{t("common.close")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}
