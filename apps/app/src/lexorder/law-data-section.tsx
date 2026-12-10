import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LawDataPack, LawDataView } from "@legalwork/types/lexorder-law-data";
import { JURISDICTION_OPTIONS } from "@legalwork/types/lexorder-multi-jurisdiction";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { t } from "@/i18n";
import { useLocale } from "@/i18n/use-locale";
import { invalidateLawDataQueries, useSyncEventsLive } from "@/react-app/kernel/sync-events";
import { useJurisdictionProfile } from "./jurisdiction-profile-client";
import { researchJurisdictionName } from "./research-notes/research-notes-model";

const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);
const running = (phase: string) => ["downloading", "verifying", "indexing"].includes(phase);
/** The server's lawData sync event re-reads what shows law data; without a live line this page does it. */
const syncLive = (baseUrl: string) => {
  const sync = useSyncEventsLive.getState();
  return sync.live && sync.baseUrl === baseUrl;
};

/**
 * Release packs of the lexorder-law-data repository for one jurisdiction: its practice pack, statutes, cases,
 * reference tables and one pack per region. The page is the same for every jurisdiction; it starts on the practice
 * region (or the firm default) and follows it when that changes, and the picker beside the title shows another.
 */
export function LawDataSection({ client }: { client: LegalworkServerClient }) {
  const queryClient = useQueryClient();
  const locale = useLocale();
  const profile = useJurisdictionProfile(client);
  const [picked, setPicked] = useState<string | null>(null);
  const queryKey = ["lexorder-law-data", client.baseUrl];
  const query = useQuery({
    queryKey, queryFn: ({ signal }) => client.lexorder<LawDataView>("/law-data", { signal }),
    refetchInterval: current => Object.values(current.state.data?.jobs ?? {}).some(job => running(job.phase)) ? 700 : false,
  });
  const action = useMutation({
    mutationFn: (operation: { path: string; method: "POST" | "PUT" | "DELETE"; body?: unknown }) =>
      client.lexorder<LawDataView>(operation.path, { method: operation.method, body: operation.body ?? {}, timeoutMs: 60_000 }),
    onSuccess: (value, operation) => {
      queryClient.setQueryData(queryKey, value);
      if (operation.method === "DELETE" && !syncLive(client.baseUrl)) invalidateLawDataQueries(queryClient);
    },
  });
  const view = query.data;
  const runningJobs = useRef(new Set<string>());
  useEffect(() => {
    const jobs = Object.entries(view?.jobs ?? {});
    const finished = jobs.some(([id, job]) => job.phase === "done" && runningJobs.current.has(id));
    runningJobs.current = new Set(jobs.filter(([, job]) => running(job.phase)).map(([id]) => id));
    if (finished && !syncLive(client.baseUrl)) invalidateLawDataQueries(queryClient);
  }, [view, queryClient, client.baseUrl]);
  const catalog = view?.catalog;
  const pending = action.isPending || query.isPending;
  const jurisdiction = picked ?? profile.data?.jurisdiction ?? null;
  const inJurisdiction = (pack: LawDataPack) => (pack.jurisdiction ?? catalog?.jurisdiction) === jurisdiction;
  const covered = useMemo(() => new Set([...(catalog?.packs ?? []), ...(catalog?.practice ?? [])]
    .map(pack => pack.jurisdiction ?? catalog?.jurisdiction).filter(code => code !== undefined)), [catalog]);
  const options = useMemo(() => [...new Set([...JURISDICTION_OPTIONS.map(option => option.value), ...covered])]
    .map(code => ({ value: code, label: researchJurisdictionName(code, locale) })), [covered, locale]);
  const packs = (catalog?.packs ?? []).filter(inJurisdiction);
  const locals = packs.filter(pack => pack.regionCode);
  // Practice packs come with the installer; they are listed first so a newer release can be picked up.
  const main = [...(catalog?.practice ?? []).filter(inJurisdiction), ...packs.filter(pack => !pack.regionCode)];
  const suggested = locals.filter(pack => view?.suggested.includes(pack.id) && !view.installed.some(item => item.id === pack.id));
  const row = (pack: LawDataPack, local = false) => {
    const installed = view?.installed.find(item => item.id === pack.id);
    const update = view?.updates.some(item => item.id === pack.id);
    const job = view?.jobs[pack.id];
    const busy = job && running(job.phase);
    const regions = view?.regions ?? [];
    return <li key={pack.id} className="space-y-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{local ? pack.region : pack.title}</span>
        <span className="text-xs text-muted-foreground">{t("lexorder.law_data.size", { size: megabytes(pack.size) })}</span>
        {view?.suggested.includes(pack.id) && <Badge variant="secondary">{t("lexorder.law_data.suggested")}</Badge>}
        {installed && <Badge variant="outline">{t(update ? "lexorder.law_data.outdated" : "lexorder.law_data.installed", { version: installed.version })}</Badge>}
      </div>
      {busy ? <div className="space-y-1" role="status">
        <Progress aria-label={t(`lexorder.law_data.phase.${job.phase}`)} value={job.phase === "downloading" ? job.downloadedBytes / job.totalBytes * 100 : null} />
        <div className="flex items-center gap-2 text-xs">
          {t(`lexorder.law_data.phase.${job.phase}`)}
          <Button type="button" size="xs" variant="ghost" disabled={pending}
            onClick={() => action.mutate({ path: `/law-data/packs/${pack.id}/cancel`, method: "POST" })}>{t("common.cancel")}</Button>
        </div>
      </div> : <div className="flex flex-wrap items-center gap-2">
        {(!installed || update) && <Button type="button" size="sm" disabled={pending}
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
      {job?.phase === "done" && <p role="status" className="text-xs text-muted-foreground">{t("lexorder.law_data.updated_to", { version: job.version ?? "" })}</p>}
    </li>;
  };
  return <section className="space-y-3 rounded-lg border p-4" aria-busy={pending}>
    <div className="flex flex-wrap items-center gap-3">
      <h3 className="text-sm font-medium">{t("lexorder.law_data.title")}</h3>
      <Select value={jurisdiction ?? ""} items={options} onValueChange={value => { if (value) setPicked(value); }}>
        <SelectTrigger aria-label={t("research_notes.jurisdiction")} className="w-auto min-w-44"><SelectValue /></SelectTrigger>
        <SelectContent>{options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
      </Select>
    </div>
    <p className="text-sm text-muted-foreground">{t("lexorder.law_data.description")}</p>
    {query.isPending && <p role="status">{t("common.loading")}</p>}
    {query.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
      <span>{t("lexorder.law_data.load_failed")}</span>
      <Button type="button" size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("common.refresh")}</Button>
    </div>}
    {view && <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {catalog ? t("lexorder.law_data.catalog_version", { version: catalog.version }) : t("lexorder.law_data.no_catalog")}
        {catalog?.notesUrl && <a className="text-xs underline underline-offset-2" href={catalog.notesUrl} target="_blank" rel="noopener noreferrer">
          {t("lexorder.law_data.release_notes")}</a>}
        <Button type="button" size="sm" variant="secondary" disabled={pending}
          onClick={() => action.mutate({ path: "/law-data/catalog", method: "POST" })}>{t("lexorder.law_data.check")}</Button>
      </div>
      {view.catalogError && <p role="alert" className="text-sm text-destructive">{view.catalogError}</p>}
      {catalog && jurisdiction && !main.length && !locals.length && <p className="text-sm text-muted-foreground">{t("lexorder.law_data.none_for_jurisdiction")}</p>}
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
