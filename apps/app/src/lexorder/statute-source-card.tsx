import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { t } from "@/i18n";

type SourceStatus = {
  phase: "idle" | "downloading" | "importing" | "ready" | "cancelled" | "error";
  downloadUrl: string; processed: number; total: number;
  importedStatutes: number; importedArticles: number; hasLibrary: boolean;
  commit: string | null; importedAt: string | null;
  failures: { path: string; reason: string }[]; skipped: { path: string; reason: string }[]; error: string | null;
};
const path = "/statutes/sources/lawrefbook";

export function StatuteSourceCard({ client }: { client: LegalworkServerClient }) {
  const queryClient = useQueryClient();
  const queryKey = ["lexorder-statute-source", client.baseUrl];
  const query = useQuery({ queryKey, queryFn: ({ signal }) => client.lexorder<SourceStatus>(path, { signal }),
    refetchInterval: query => ["downloading", "importing"].includes(query.state.data?.phase ?? "") ? 700 : false });
  const [url, setUrl] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const action = useMutation({
    mutationFn: async (operation: "download" | "cancel" | "delete" | File[]) => {
      if (Array.isArray(operation)) await client.importStatuteFiles(operation);
      else await client.lexorder(operation === "delete" ? path : `${path}/${operation}`, {
        method: operation === "delete" ? "DELETE" : "POST", body: operation === "download" ? { downloadUrl: (url ?? query.data?.downloadUrl)?.trim() } : {},
      });
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey }); },
  });
  const status = query.data;
  const busy = status?.phase === "downloading" || status?.phase === "importing";
  const pending = action.isPending || query.isPending;
  return <section className="space-y-3 rounded-lg border p-4" aria-busy={busy || pending}>
    <h3 className="text-sm font-medium">{t("lexorder.statutes_source_title")}</h3>
    <p className="text-sm text-muted-foreground">{t("lexorder.statutes_source_description")}</p>
    {query.isPending && <p role="status">{t("common.loading")}</p>}
    {query.isError && <p role="alert" className="text-sm text-destructive">{query.error.message}
      <Button variant="ghost" onClick={() => void query.refetch()}>{t("common.refresh")}</Button></p>}
    {status && <>
      {status.hasLibrary ? <p className="text-sm">{t("lexorder.statutes_source_imported", {
        laws: status.importedStatutes, articles: status.importedArticles,
        commit: status.commit?.slice(0, 7) ?? t("lexorder.statutes_source_unknown_version"),
        date: status.importedAt ? new Date(status.importedAt).toLocaleDateString() : "—",
      })}</p> : <p className="text-sm">{t("lexorder.statutes_source_bundled_count")}</p>}
      {busy ? <div className="space-y-2" role="status">
        <Progress aria-label={t("lexorder.statutes_source_progress", { count: status.processed, total: status.total })}
          value={status.total ? status.processed / status.total * 100 : null} />
        <p className="text-sm">{t("lexorder.statutes_source_progress", { count: status.processed, total: status.total })}</p>
        <Button type="button" variant="secondary" disabled={action.isPending} onClick={() => action.mutate("cancel")}>{t("common.cancel")}</Button>
      </div> : <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={pending} onClick={() => action.mutate("download")}>
          {t(status.hasLibrary ? "lexorder.statutes_source_update" : "lexorder.statutes_source_download")}</Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={() => fileInput.current?.click()}>{t("lexorder.statutes_source_import")}</Button>
        {status.hasLibrary && <Button type="button" variant="outline" disabled={pending} onClick={() => action.mutate("delete")}>{t("common.delete")}</Button>}
      </div>}
      <details className="space-y-2 text-sm">
        <summary className="cursor-pointer">{t("lexorder.statutes_source_address")}</summary>
        <Input aria-label={t("lexorder.statutes_source_address")} value={url ?? status.downloadUrl}
          onChange={event => setUrl(event.target.value)} disabled={busy} />
      </details>
      {!busy && <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => folderInput.current?.click()}>{t("lexorder.statutes_source_folder")}</Button>}
      <FileList label="lexorder.statutes_source_skipped" files={status.skipped} />
      <FileList label="lexorder.statutes_source_failures" files={status.failures} />
      {status.error && <p role="alert" className="text-sm text-destructive">{status.error}</p>}
      {status.phase === "cancelled" && <p role="status" className="text-sm">{t("lexorder.statutes_source_cancelled")}</p>}
    </>}
    {action.isError && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
    <input ref={fileInput} className="hidden" type="file" accept=".zip,application/zip" onChange={event => {
      const files = Array.from(event.target.files ?? []); event.target.value = "";
      if (files.length) action.mutate(files);
    }} />
    <input ref={element => { folderInput.current = element; element?.setAttribute("webkitdirectory", ""); }} className="hidden" type="file" multiple onChange={event => {
      const files = Array.from(event.target.files ?? []); event.target.value = "";
      if (files.length) action.mutate(files);
    }} />
  </section>;
}

function FileList({ label, files }: { label: string; files: { path: string; reason: string }[] }) {
  if (!files.length) return null;
  return <details className="text-sm">
    <summary className="cursor-pointer">{t(label, { count: files.length })}</summary>
    <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto break-all">{files.map((file, index) => <li key={index}>{file.path} · {file.reason}</li>)}</ul>
  </details>;
}
