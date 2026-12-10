import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Blocks, Download, RefreshCw, Workflow } from "lucide-react";
import { LexorderSkillCatalogSchema, LexorderSkillCatalogEntrySchema, type LexorderContentScope, type LexorderSkillCatalogEntry } from "@legalwork/types/lexorder-content-catalog";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MarkdownBlock } from "@/components/markdown/markdown";
import { currentLocale, t } from "@/i18n";
import { onSyncPoke } from "@/react-app/kernel/sync-events";
import { IntegrationLibraryRow } from "@/react-app/domains/settings/pages/integration-library";
import { readWorkflowDocument } from "@/react-app/domains/settings/state/workflow-document";
import { matchesContentApplicability, skillContentApplicability } from "@legalwork/types/content-applicability";
import { ContentApplicabilityNote } from "./library-applicability";
import { useContentApplicabilityItems, useContentLibraryApplicability } from "./library-applicability-context";
import { localizedBundledContent } from "./content-catalog-labels";
import type { SkillCard } from "@/app/types";

/** Only the same tracked, unmodified package version is already represented by its native row. */
export function isInstalledCatalogOriginal(item: LexorderSkillCatalogEntry, installed: readonly Pick<SkillCard, "name" | "contentDigest">[]): boolean {
  return item.state === "installed" && item.installedDigest === item.version && item.contentDigest !== undefined
    && installed.some(skill => skill.name === item.installedName && skill.contentDigest === item.contentDigest);
}

const copy = {
  zh: {
    available: "未选装", installed: "已选装", "update-available": "有新版", modified: "已编辑或删除，保留原副本", legacy: "库中已有，保留原内容",
    install: "选装", update: "升级未改动的副本", original: "随包原件 · 只读", installing: "正在选装…",
    global: "选装到本机共享库，供各项目使用。", project: "选装到本项目。",
    loadError: "无法读取随包内容。", preservation: "已编辑或删除的副本保留原样。请从原库条目管理、导出或移除。",
  },
  en: {
    available: "Not installed", installed: "Installed", "update-available": "Update available", modified: "Edited or deleted; copy retained", legacy: "Existing library item retained",
    install: "Install", update: "Update unchanged copy", original: "Bundled original · Read only", installing: "Installing…",
    global: "Install in this computer's shared library for all projects.", project: "Install in this project.",
    loadError: "Could not read the bundled catalog.", preservation: "Edited or deleted copies are retained. Manage, export or remove the existing library item.",
  },
  de: {
    available: "Nicht installiert", installed: "Installiert", "update-available": "Update verfügbar", modified: "Bearbeitet oder gelöscht; Kopie bleibt", legacy: "Vorhandener Bibliothekseintrag bleibt",
    install: "Installieren", update: "Unveränderte Kopie aktualisieren", original: "Mitgeliefertes Original · Schreibgeschützt", installing: "Wird installiert…",
    global: "In der gemeinsamen Bibliothek dieses Computers für alle Projekte installieren.", project: "In diesem Projekt installieren.",
    loadError: "Der mitgelieferte Katalog konnte nicht gelesen werden.", preservation: "Bearbeitete oder gelöschte Kopien bleiben erhalten. Den bestehenden Bibliothekseintrag verwalten, exportieren oder entfernen.",
  },
};

export function LexorderContentCatalog({ client, workspaceId, kind, scope, query = "", busy, canInstall, nativeRevision, onInstalled, installed = [] }: {
  client: LegalworkServerClient; workspaceId: string; kind: "skill" | "workflow"; scope: LexorderContentScope;
  query?: string; busy: boolean; canInstall: boolean; nativeRevision: string | number;
  onInstalled: () => void | Promise<void>;
  installed?: readonly Pick<SkillCard, "name" | "contentDigest">[];
}) {
  const c = copy[currentLocale()];
  const applicability = useContentLibraryApplicability();
  const cache = useQueryClient();
  const path = `/workspaces/${encodeURIComponent(workspaceId)}/skill-catalog`;
  const queryKey = ["lexorder-skill-catalog", client.baseUrl, client.credentialScope, workspaceId, scope];
  const catalog = useQuery({ queryKey, queryFn: async ({ signal }) => LexorderSkillCatalogSchema.parse(await client.lexorder(`${path}?scope=${scope}`, { signal })) });
  const [selectedName, setSelectedName] = useState<string | null>(null);
  useEffect(() => { void cache.invalidateQueries({ queryKey: ["lexorder-skill-catalog", client.baseUrl, client.credentialScope, workspaceId] }); }, [cache, client.baseUrl, client.credentialScope, workspaceId, nativeRevision]);
  useEffect(() => onSyncPoke(poke => { if (poke.hub || poke.reload || poke.resync) void cache.invalidateQueries({ queryKey: ["lexorder-skill-catalog", client.baseUrl, client.credentialScope, workspaceId] }); }), [cache, client.baseUrl, client.credentialScope, workspaceId]);
  const install = useMutation({
    mutationFn: async (item: LexorderSkillCatalogEntry) => {
      const result = await client.lexorder(`${path}/${encodeURIComponent(item.name)}/install`, { method: "POST", body: { scope, expectedVersion: item.version, expectedInstalledDigest: item.installedDigest } });
      return LexorderSkillCatalogEntrySchema.parse(typeof result === "object" && result !== null && "item" in result ? result.item : null);
    },
    onSuccess: async () => { await onInstalled(); await cache.invalidateQueries({ queryKey }); await cache.invalidateQueries({ queryKey: ["intake-workflow-library"] }); },
  });
  const search = query.trim().toLowerCase();
  const searched = (catalog.data?.items ?? []).filter(item => {
    const localized = localizedBundledContent(item);
    return item.kind === kind && !isInstalledCatalogOriginal(item, installed) && (!search || `${item.name} ${item.title} ${item.description} ${localized?.title ?? ""} ${localized?.description ?? ""}`.toLowerCase().includes(search));
  });
  useContentApplicabilityItems(searched.map(skillContentApplicability));
  const items = searched.filter(item => matchesContentApplicability(skillContentApplicability(item), applicability?.filter ?? "all"));
  const selected = catalog.data?.items.find(item => item.name === selectedName);
  const Icon = kind === "workflow" ? Workflow : Blocks;
  if (catalog.isPending) return <p role="status" className="py-3 text-xs text-muted-foreground">{t("common.loading")}</p>;
  if (catalog.isError) return <div role="alert" className="flex items-center gap-2 py-3 text-sm text-destructive">{c.loadError}<Button variant="outline" size="sm" disabled={catalog.isFetching} onClick={() => void catalog.refetch()}><RefreshCw />{t("common.refresh")}</Button></div>;
  if (!items.length && !selected) return null;
  return <>
    {items.map(item => <IntegrationLibraryRow key={item.name} name={localizedBundledContent(item)?.title ?? item.title} description={localizedBundledContent(item)?.description ?? item.description} source={c[item.state]} note={<ContentApplicabilityNote value={skillContentApplicability(item)} />}
      icon={<span className="grid size-9 shrink-0 place-items-center rounded-xl border border-border"><Icon className="size-4 text-muted-foreground" /></span>}
      busy={busy || install.isPending} onOpen={() => { install.reset(); setSelectedName(item.name); }} />)}
    <Dialog open={selected !== undefined} onOpenChange={open => { if (!open && !install.isPending) setSelectedName(null); }}>
      <DialogContent className="flex max-h-[88dvh] min-h-0 flex-col sm:max-w-2xl">
        <DialogHeader><DialogTitle>{selected ? localizedBundledContent(selected)?.title ?? selected.title : ""}</DialogTitle><DialogDescription>{c.original} · {selected ? c[selected.state] : ""}</DialogDescription></DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><MarkdownBlock text={selected ? readWorkflowDocument(selected.content).body : ""} /></div>
        <p className="text-xs text-muted-foreground">{scope === "global" ? c.global : c.project}</p>
        {selected?.state === "modified" || selected?.state === "legacy" ? <p className="text-xs text-muted-foreground">{c.preservation}</p> : null}
        {install.isError ? <p role="alert" className="text-sm text-destructive">{install.error.message}</p> : null}
        <DialogFooter>
          <Button variant="outline" disabled={install.isPending} onClick={() => setSelectedName(null)}>{t("common.close")}</Button>
          {selected?.state === "available" || selected?.state === "update-available" ? <Button disabled={busy || !canInstall || install.isPending} aria-busy={install.isPending} onClick={() => install.mutate(selected)}><Download />{install.isPending ? c.installing : selected.state === "update-available" ? c.update : c.install}</Button> : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
