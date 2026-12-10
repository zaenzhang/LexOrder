import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LawDataPack, LawDataView } from "@legalwork/types/lexorder-law-data";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { t } from "@/i18n";

const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);

/** Release packs of the lexorder-law-data repository: national statutes, cases, reference tables and one pack per province. */
export function LawDataSection({ client }: { client: LegalworkServerClient }) {
  const queryClient = useQueryClient();
  const queryKey = ["lexorder-law-data", client.baseUrl];
  const query = useQuery({
    queryKey, queryFn: ({ signal }) => client.lexorder<LawDataView>("/law-data", { signal }),
    refetchInterval: current => Object.values(current.state.data?.jobs ?? {}).some(job => ["downloading", "verifying", "indexing"].includes(job.phase)) ? 700 : false,
  });
  const action = useMutation({
    mutationFn: (operation: { path: string; method: "POST" | "PUT" | "DELETE"; body?: unknown }) =>
      client.lexorder<LawDataView>(operation.path, { method: operation.method, body: operation.body ?? {}, timeoutMs: 60_000 }),
    onSuccess: value => {
      queryClient.setQueryData(queryKey, value);
      void queryClient.invalidateQueries({ queryKey: ["lexorder-cases"] });
    },
  });
  const view = query.data;
  const catalog = view?.catalog;
  const pending = action.isPending || query.isPending;
  const packs = catalog?.packs ?? [];
  const locals = packs.filter(pack => pack.regionCode);
  // Practice packs come with the installer; they are listed first so a newer release can be picked up.
  const main = [...(catalog?.practice ?? []), ...packs.filter(pack => !pack.regionCode)];
  const suggested = locals.filter(pack => view?.suggested.includes(pack.id) && !view.installed.some(item => item.id === pack.id));
  const row = (pack: LawDataPack, local = false) => {
    const installed = view?.installed.find(item => item.id === pack.id);
    const job = view?.jobs[pack.id];
    const busy = job && ["downloading", "verifying", "indexing"].includes(job.phase);
    const regions = view?.regions ?? [];
    return <li key={pack.id} className="space-y-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{local ? pack.region : pack.title}</span>
        <span className="text-xs text-muted-foreground">{t("lexorder.law_data.size", { size: megabytes(pack.size) })}</span>
        {view?.suggested.includes(pack.id) && <Badge variant="secondary">{t("lexorder.law_data.suggested")}</Badge>}
        {installed && <Badge variant="outline">{t(installed.version === pack.version ? "lexorder.law_data.installed" : "lexorder.law_data.outdated",
          { version: installed.version })}</Badge>}
      </div>
      {busy ? <div className="space-y-1" role="status">
        <Progress aria-label={t(`lexorder.law_data.phase.${job.phase}`)} value={job.phase === "downloading" ? job.downloadedBytes / job.totalBytes * 100 : null} />
        <div className="flex items-center gap-2 text-xs">
          {t(`lexorder.law_data.phase.${job.phase}`)}
          <Button type="button" size="xs" variant="ghost" disabled={pending}
            onClick={() => action.mutate({ path: `/law-data/packs/${pack.id}/cancel`, method: "POST" })}>{t("common.cancel")}</Button>
        </div>
      </div> : <div className="flex flex-wrap items-center gap-2">
        {(!installed || installed.version !== pack.version) && <Button type="button" size="sm" disabled={pending}
          onClick={() => action.mutate({ path: `/law-data/packs/${pack.id}/install`, method: "POST" })}>
          {t(installed ? "lexorder.law_data.update" : "lexorder.law_data.install")}</Button>}
        {installed && !installed.bundled && <Button type="button" size="sm" variant="outline" disabled={pending}
          onClick={() => action.mutate({ path: `/law-data/packs/${pack.id}`, method: "DELETE" })}>{t("common.delete")}</Button>}
        {local && pack.regionCode && <label className="flex items-center gap-2 text-xs">
          <Checkbox checked={regions.includes(pack.regionCode)} disabled={pending} onCheckedChange={checked => action.mutate({
            path: "/law-data/settings", method: "PUT",
            body: { regions: checked ? [...regions, pack.regionCode] : regions.filter(code => code !== pack.regionCode) },
          })} />{t("lexorder.law_data.usual_region")}</label>}
      </div>}
      {job?.phase === "error" && <p role="alert" className="text-xs text-destructive">{job.error}</p>}
      {job?.phase === "cancelled" && <p role="status" className="text-xs">{t("lexorder.statutes_source_cancelled")}</p>}
    </li>;
  };
  return <section className="space-y-3 rounded-lg border p-4" aria-busy={pending}>
    <h3 className="text-sm font-medium">{t("lexorder.law_data.title")}</h3>
    <p className="text-sm text-muted-foreground">{t("lexorder.law_data.description")}</p>
    {query.isPending && <p role="status">{t("common.loading")}</p>}
    {query.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
      <span>{t("lexorder.law_data.load_failed")}</span>
      <Button type="button" size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("common.refresh")}</Button>
    </div>}
    {view && <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {catalog ? t("lexorder.law_data.catalog_version", { version: catalog.version }) : t("lexorder.law_data.no_catalog")}
        <Button type="button" size="sm" variant="secondary" disabled={pending}
          onClick={() => action.mutate({ path: "/law-data/catalog", method: "POST" })}>{t("lexorder.law_data.check")}</Button>
      </div>
      {view.catalogError && <p role="alert" className="text-sm text-destructive">{view.catalogError}</p>}
      {main.length > 0 && <ul className="space-y-2">{main.map(pack => row(pack))}</ul>}
      {locals.length > 0 && <details className="space-y-2" open={suggested.length > 0}>
        <summary className="cursor-pointer text-sm">{t("lexorder.law_data.local", { count: locals.length })}</summary>
        <p className="text-xs text-muted-foreground">{t("lexorder.law_data.local_description")}</p>
        {suggested.length > 0 && <Button type="button" size="sm" disabled={pending} onClick={() => {
          for (const pack of suggested) action.mutate({ path: `/law-data/packs/${pack.id}/install`, method: "POST" });
        }}>{t("lexorder.law_data.install_suggested", { count: suggested.length })}</Button>}
        <ul className="grid gap-2 sm:grid-cols-2">{locals.map(pack => row(pack, true))}</ul>
      </details>}
    </>}
    {action.isError && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
  </section>;
}
