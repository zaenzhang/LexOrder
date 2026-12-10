import { t } from "@/i18n";
import { useSearchParams } from "react-router-dom";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CaseLibraryDialog } from "./case-library-dialog";
import { useJurisdictionProfile } from "./jurisdiction-profile-client";
import { useResearchNotesSeed } from "./research-notes/research-notes-client";
import { ResearchSourcesSection } from "./research-sources-section";
import { StatuteLibrarySection } from "./statute-library-section";
import { StatuteSearchDialog } from "./statute-search-dialog";
import { lexorderSettingsCopy } from "./settings-copy";

/**
 * The URL retains the open resource list while a research connection is managed. A page that has chosen a jurisdiction,
 * like the research notes home, passes it, so the list starts on that jurisdiction instead of the matter's or region's.
 */
export function LegalResourcesDialog({ client, entry, workspaceId, jurisdiction }: {
  client: LegalworkServerClient; entry: string; workspaceId?: string | null; jurisdiction?: string | null;
}) {
  const [params, setParams] = useSearchParams();
  const open = params.get("legalResources") === entry;
  const title = lexorderSettingsCopy().resources;
  // Statute lookup and the case library are offered where the region's data pack brings them: the matter's forum, else the practice region.
  const profile = useJurisdictionProfile(open && !jurisdiction ? client : null, { workspaceId });
  const tools = useResearchNotesSeed(open ? client : null, jurisdiction ?? profile.data?.jurisdiction ?? null).data?.tools ?? [];
  return <Dialog open={open} onOpenChange={next => setParams(previous => {
    const updated = new URLSearchParams(previous);
    if (next) updated.set("legalResources", entry);
    else {
      updated.delete("legalResources");
      updated.delete("legalResourceScope");
      updated.delete("legalResourceSearch");
    }
    return updated;
  }, { replace: !next })}>
    <DialogTrigger render={<Button type="button" variant="outline" size="sm">{title}</Button>} />
    <DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-3xl">
      <DialogHeader><DialogTitle>{title}</DialogTitle>
        <DialogDescription>{t("lexorder.legal_resources_description")}</DialogDescription>
      </DialogHeader>
      {open && <div className="space-y-6">
        {(tools.includes("statute-search") || tools.includes("case-library")) && <div className="flex flex-wrap items-center gap-2 rounded-lg border p-4">
          <p className="me-auto text-sm">{t("lexorder.cases.entry")}</p>
          {tools.includes("statute-search") && <StatuteSearchDialog client={client} />}
          {tools.includes("case-library") && <CaseLibraryDialog client={client} />}
        </div>}
        <ResearchSourcesSection client={client} workspaceId={workspaceId} defaultScope={jurisdiction ?? undefined} />
        <details className="space-y-4 rounded-lg border p-4">
          <summary className="cursor-pointer text-sm font-medium">{t("lexorder.legal_resources_advanced")}</summary>
          <p className="mt-3 text-sm text-muted-foreground">{t("lexorder.statutes_source_usage")}</p>
          <StatuteLibrarySection client={client} />
        </details>
      </div>}
    </DialogContent>
  </Dialog>;
}
