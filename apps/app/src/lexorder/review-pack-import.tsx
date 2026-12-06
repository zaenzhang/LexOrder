import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LexorderReviewPackListSchema } from "@legalwork/types/lexorder-review-pack";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export function ReviewPackImport({ client, workspaceId }: { client: LegalworkServerClient; workspaceId: string }) {
  const cache = useQueryClient();
  const path = `/workspaces/${encodeURIComponent(workspaceId)}/review-packs`;
  const queryKey = ["lexorder-review-packs", client.baseUrl, workspaceId];
  const catalog = useQuery({
    queryKey,
    queryFn: async ({ signal }) => LexorderReviewPackListSchema.parse(await client.lexorder(path, { signal })),
  });
  const install = useMutation({
    mutationFn: async () => LexorderReviewPackListSchema.parse(await client.lexorder(`${path}/import`, { method: "POST", body: {} })),
    onSuccess: data => { cache.setQueryData(queryKey, data); },
    onSettled: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["review-library"] }),
        cache.invalidateQueries({ queryKey: ["lexorder-review-packs", client.baseUrl] }),
      ]);
    },
  });

  return <section aria-label={t("lexorder.review_pack_title")} aria-busy={catalog.isFetching || install.isPending} className="mb-4 min-w-0 shrink-0 space-y-3 rounded-[var(--lw-radius-lg)] border border-border p-3">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="outline" disabled={install.isPending} onClick={() => install.mutate()}>
        {t(install.isPending ? "lexorder.review_pack_importing" : "lexorder.review_pack_import")}
      </Button>
      <span className="text-xs text-muted-foreground">{t("lexorder.review_pack_draft")}</span>
    </div>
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
      </li>)}
    </ul>}
  </section>;
}
