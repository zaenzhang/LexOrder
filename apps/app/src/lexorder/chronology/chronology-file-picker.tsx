import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, FileText, Folder, RefreshCw } from "lucide-react";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cc, chronologyLocale } from "./copy";

export function ChronologyFilePicker({ client, workspaceId, selectedPaths, onSelect, close, title, description, active = true, maxSelection = 50, extensions = /\.(pdf|docx|txt|md|markdown|png|jpe?g|webp)$/iu }: {
  client: LegalworkServerClient;
  workspaceId: string;
  selectedPaths: string[];
  onSelect: (paths: string[]) => void;
  close: () => void;
  title?: string;
  description?: string;
  active?: boolean;
  maxSelection?: number;
  extensions?: RegExp;
}) {
  const [path, setPath] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(selectedPaths);
  const id = useId();
  const listing = useQuery({
    queryKey: ["lexorder-chronology-files", client.baseUrl, client.credentialScope, workspaceId, path],
    queryFn: () => client.listWorkspaceDirectory(workspaceId, path),
    enabled: active,
  });
  const entries = (listing.data?.entries ?? []).filter(entry => !entry.name.startsWith(".")
    && (entry.kind === "dir" || extensions.test(entry.name))
    && entry.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(b.kind === "dir") - Number(a.kind === "dir") || a.name.localeCompare(b.name, chronologyLocale()));
  return <Dialog open={active} onOpenChange={open => { if (active && !open) close(); }}>
    <DialogContent keepMounted finalFocus={active ? undefined : false} className="max-h-[calc(100dvh-3rem)] min-w-0 gap-4 overflow-y-auto sm:max-w-xl">
      <DialogHeader className="pe-9">
        <DialogTitle>{title ?? cc("picker")}</DialogTitle>
        <DialogDescription>{description ?? cc("pickerHelp", { max: maxSelection })}</DialogDescription>
      </DialogHeader>
      <div className="flex min-w-0 items-center gap-2">
        <Button type="button" variant="ghost" size="icon-sm" disabled={!path} aria-label={cc("back")}
          onClick={() => { setPath(path.split("/").slice(0, -1).join("/")); setSearch(""); }}><ArrowLeft /></Button>
        <span className="min-w-0 flex-1 truncate" title={path}>{path || cc("files")}</span>
        <Button type="button" variant="ghost" size="icon-sm" disabled={listing.isFetching} aria-label={cc("refreshFiles")}
          onClick={() => void listing.refetch()}><RefreshCw /></Button>
      </div>
      <Input value={search} aria-label={cc("searchFiles")} placeholder={cc("searchFiles")} onChange={event => setSearch(event.target.value)} />
      <div className="max-h-72 min-h-32 overflow-y-auto" aria-busy={listing.isFetching}>
        {listing.isPending ? <p role="status" className="p-3 text-muted-foreground">{cc("loading")}</p>
          : listing.error ? <p role="alert" className="wrap-anywhere p-3 text-destructive">{cc("error")}: {listing.error.message}</p>
            : !entries.length ? <p role="status" className="p-3 text-muted-foreground">{search ? cc("emptyFiles") : cc("emptyFolder")}</p>
              : <ul>{entries.map((entry, index) => <li key={entry.path}>
                {entry.kind === "dir" ? <Button type="button" variant="ghost" className="min-w-0 w-full justify-start"
                  onClick={() => { setPath(entry.path); setSearch(""); }}><Folder /><span className="min-w-0 truncate">{entry.name}</span></Button>
                  : <Label className="flex min-w-0 cursor-pointer items-center gap-3 rounded-[var(--lw-radius-lg)] px-3 py-2 hover:bg-muted" htmlFor={`${id}-${index}`}>
                    <Checkbox id={`${id}-${index}`} aria-label={entry.name} checked={selected.includes(entry.path)}
                      disabled={selected.length >= maxSelection && !selected.includes(entry.path)}
                      onCheckedChange={checked => setSelected(current => checked
                        ? [...new Set([...current, entry.path])] : current.filter(value => value !== entry.path))} />
                    <FileText className="size-4 shrink-0" /><span className="min-w-0 flex-1 truncate" title={entry.path}>{entry.name}</span>
                  </Label>}
              </li>)}</ul>}
      </div>
      {listing.data?.truncated && <p className="text-xs text-muted-foreground">{cc("truncated")}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={close}>{cc("cancel")}</Button>
        <Button type="button" onClick={() => { onSelect(selected); close(); }}>{cc("selected", { n: selected.length })}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
