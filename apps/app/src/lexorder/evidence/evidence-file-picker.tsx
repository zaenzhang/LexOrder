import { useEffect, useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw } from "lucide-react";
import type { LegalworkServerClient, LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import { DocumentIcon } from "@/react-app/design-system/document-icon";
import { FolderIcon } from "@/react-app/design-system/folder-icon";

export function EvidenceFilePicker({ client, workspaceId, existingPaths, onAdd, close, active = true }: {
  client: LegalworkServerClient;
  workspaceId: string;
  existingPaths: string[];
  onAdd: (entries: LegalworkWorkspaceDirectoryEntry[]) => void;
  close: () => void;
  active?: boolean;
}) {
  const [path, setPath] = useState(""), [search, setSearch] = useState("");
  const [selected, setSelected] = useState<LegalworkWorkspaceDirectoryEntry[]>([]);
  const id = useId();
  const cache = useQueryClient();
  const queryKey = ["lexorder-evidence-files", client.baseUrl, workspaceId, path, client.credentialScope];
  const listing = useQuery({
    queryKey,
    queryFn: () => client.listWorkspaceDirectory(workspaceId, path),
    enabled: active,
  });
  useEffect(() => { if (!active) void cache.cancelQueries({ queryKey, exact: true }); }, [active, client.baseUrl, client.credentialScope, workspaceId, path, cache]);
  const entries = (listing.data?.entries ?? []).filter(entry => !entry.name.startsWith(".")
    && (entry.kind === "dir" || /\.(pdf|jpe?g|png)$/i.test(entry.name))
    && entry.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(b.kind === "dir") - Number(a.kind === "dir") || a.name.localeCompare(b.name));
  return <Dialog open={active} onOpenChange={open => { if (active && !open) close(); }}>
    <DialogContent keepMounted initialFocus={active ? undefined : false} finalFocus={active ? undefined : false} className="max-h-[calc(100dvh-3rem)] gap-4 overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{t("lexorder.evidence.choose_files")}</DialogTitle>
        <DialogDescription>{t("lexorder.evidence.choose_description")}</DialogDescription>
      </DialogHeader>
      <div className="flex min-w-0 items-center gap-2">
        <Button type="button" variant="ghost" size="icon-sm" disabled={!path} aria-label={t("calendar.parent_folder")}
          onClick={() => { setPath(path.split("/").slice(0, -1).join("/")); setSearch(""); }}><ArrowLeft /></Button>
        <span className="min-w-0 flex-1 truncate text-sm" title={path}>{path || t("workspace_files.files")}</span>
        <Button type="button" variant="ghost" size="icon-sm" disabled={listing.isFetching} aria-label={t("common.refresh")}
          onClick={() => void listing.refetch()}><RefreshCw /></Button>
      </div>
      <Input value={search} aria-label={t("calendar.search_files")} placeholder={t("calendar.search_files")}
        onChange={event => setSearch(event.target.value)} />
      <div className="max-h-72 min-h-32 overflow-y-auto" aria-busy={listing.isFetching}>
        {listing.isPending ? <p role="status" className="p-3 text-sm text-muted-foreground">{t("common.loading")}</p>
          : listing.error ? <div role="alert" className="space-y-1 break-all p-3 text-sm text-destructive">
              <p>{t("workspace_files.load_failed")}</p><p>{listing.error.message}</p>
            </div>
            : !entries.length ? <p role="status" className="p-3 text-sm text-muted-foreground">{t(search ? "lexorder.evidence.no_matching_files" : "lexorder.evidence.no_files")}</p>
              : <ul>{entries.map((entry, index) => <li key={entry.path}>
                {entry.kind === "dir" ? <Button type="button" variant="ghost" className="w-full justify-start"
                  onClick={() => { setPath(entry.path); setSearch(""); }}>
                  <FolderIcon empty={entry.empty === true} className="size-4" /><span className="truncate">{entry.name}</span>
                </Button> : <Label className="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-accent" htmlFor={`${id}-${index}`}>
                  <Checkbox id={`${id}-${index}`} disabled={existingPaths.includes(entry.path)}
                    checked={existingPaths.includes(entry.path) || selected.some(item => item.path === entry.path)}
                    onCheckedChange={checked => setSelected(current => checked ? [...current, entry] : current.filter(item => item.path !== entry.path))} />
                  <DocumentIcon kind={/\.pdf$/i.test(entry.name) ? "pdf" : "image"} className="size-4" />
                  <span className="min-w-0 flex-1 truncate" title={entry.path}>{entry.name}</span>
                  {existingPaths.includes(entry.path) && <span className="shrink-0 text-xs text-muted-foreground">{t("lexorder.evidence.already_added")}</span>}
                </Label>}
              </li>)}</ul>}
      </div>
      {listing.data?.truncated && <p className="text-xs text-muted-foreground">{t("lexorder.evidence.files_truncated")}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={close}>{t("common.cancel")}</Button>
        <Button type="button" disabled={!active || !selected.length} onClick={() => { if (active) { onAdd(selected); close(); } }}>
          {t("lexorder.evidence.add_selected", { count: selected.length })}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
