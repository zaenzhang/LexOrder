import { useState, type ReactElement } from "react";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { useRequestPanelTab } from "@/react-app/domains/session/panel/panel-tab-destination";
import { wikiPanelTab } from "@/react-app/domains/wiki/wiki-tabs";
import { ResearchNoteDialog, type ResearchNoteDraft } from "./research-note-dialog";
import { useResearchNotesWiki } from "./research-notes-client";

/**
 * "Save to research notes" wherever a finding appears: under an answer, in the case library. The draft is built
 * when the form opens, so a streaming answer is taken as it then stands. Without a research wiki nothing renders.
 */
export function SaveResearchNote({ client, workspaceId, draft, children }: {
  client: LegalworkServerClient | null | undefined; workspaceId?: string | null; draft: () => ResearchNoteDraft;
  children: (open: () => void) => ReactElement;
}) {
  const wiki = useResearchNotesWiki(client ?? null);
  const openTab = useRequestPanelTab(workspaceId ? { kind: "workspace", workspaceId } : undefined);
  const [current, setCurrent] = useState<ResearchNoteDraft | null>(null);
  if (!client || !wiki?.writable) return null;
  return <>
    {children(() => setCurrent(draft()))}
    {current && <ResearchNoteDialog client={client} wikiId={wiki.id} workspaceId={workspaceId} heading={t("research_notes.save_action")} draft={current}
      onClose={() => setCurrent(null)} onSaved={note => {
        setCurrent(null);
        toast.success(t("research_notes.saved"), { action: { label: t("research_notes.open"),
          onClick: () => openTab(wikiPanelTab(client.baseUrl, wiki.id, { kind: "page", path: note.path }, note.title)) } });
      }} />}
  </>;
}
