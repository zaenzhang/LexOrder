import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RegionalResourceCatalogSchema } from "@legalwork/types/lexorder-resource-catalog";
import { caseJurisdictions } from "@legalwork/types/lexorder-multi-jurisdiction";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { useJurisdictionOrder } from "./use-jurisdiction-order";
import { usePersonalLegalPreference } from "./personal-preferences-client";
import { deadlineLegalContextKey } from "./deadlines/deadline-client";

export async function getRegionalResourceCatalog(
  client: LegalworkServerClient, jurisdictions: readonly string[], all: boolean, signal?: AbortSignal,
) {
  const search = new URLSearchParams({ jurisdictions: jurisdictions.join(",") });
  if (all) search.set("all", "1");
  return RegionalResourceCatalogSchema.parse(await client.lexorder("/resource-catalog?" + search, { signal }));
}

/** An existing matter never falls back to the personal region, including explicit null. */
export function useResourceCatalog(
  client: LegalworkServerClient, workspaceId: string | null | undefined, selection: string, enabled = true,
) {
  const cache = useQueryClient();
  const matter = useJurisdictionOrder(client, workspaceId);
  const preference = usePersonalLegalPreference(workspaceId ? null : client);
  const recommended = workspaceId
    ? matter.context ? caseJurisdictions(matter.context) : []
    : preference.data?.forum ? [preference.data.forum] : [];
  const jurisdictions = selection === "recommended" || selection === "all" ? recommended : [selection];
  const scopeReady = workspaceId ? !matter.isPending && !matter.error : !preference.isPending && !preference.error;
  const query = useQuery({
    queryKey: ["lexorder-resource-catalog", client.baseUrl, client.credentialScope, workspaceId ?? null,
      jurisdictions.join(","), selection === "all"],
    queryFn: ({ signal }) => getRegionalResourceCatalog(client, jurisdictions, selection === "all", signal),
    enabled: enabled && scopeReady,
  });
  return {
    query, recommended, scopeError: workspaceId ? matter.error : preference.error,
    scopePending: workspaceId ? matter.isPending : preference.isPending,
    refresh: async () => {
      if (workspaceId) await cache.invalidateQueries({ queryKey: deadlineLegalContextKey(client, workspaceId) });
      else await preference.refetch();
      if (scopeReady) await query.refetch();
    },
  };
}
