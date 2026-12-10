import { useQuery } from "@tanstack/react-query";
import { ResearchNotesSeedSchema } from "@legalwork/types/lexorder-research-notes";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { ALL_JURISDICTIONS } from "./research-notes-model";

/** Area names, method pages and templates the jurisdiction's practice pack brings; empty lists when it brings none. */
export function useResearchNotesSeed(client: LegalworkServerClient | null, jurisdiction: string | null) {
  return useQuery({
    queryKey: ["lexorder-research-notes", client?.baseUrl, jurisdiction],
    enabled: client !== null && jurisdiction !== null && jurisdiction !== ALL_JURISDICTIONS,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      if (!client || !jurisdiction) throw new Error("No server connection");
      return ResearchNotesSeedSchema.parse(await client.lexorder("/research-notes?jurisdiction=" + encodeURIComponent(jurisdiction), { signal }));
    },
  });
}

/** The user's own research notes wiki; the same list the wiki pane keeps. */
export function useResearchNotesWiki(client: LegalworkServerClient | null) {
  const list = useQuery({
    queryKey: ["wikis", client?.baseUrl], enabled: client !== null, staleTime: 30_000,
    queryFn: async () => { if (!client) throw new Error("No server connection"); return client.listWikis(); },
  });
  return list.data?.items.find(wiki => wiki.purpose === "legal-research" && !wiki.sync) ?? null;
}
