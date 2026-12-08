import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RegionalResourceCatalogSchema } from "@legalwork/types/lexorder-resource-catalog";
import { caseJurisdictions } from "@legalwork/types/lexorder-multi-jurisdiction";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { useJurisdictionOrder } from "./use-jurisdiction-order";
import { usePersonalLegalPreference } from "./personal-preferences-client";
import { deadlineLegalContextKey } from "./deadlines/deadline-client";

export async function getRegionalResourceCatalog(
  client: LegalworkServerClient, selection: { workspaceId: string } | { jurisdictions: readonly string[]; all: boolean }, signal?: AbortSignal,
) {
  let path: string;
  if ("workspaceId" in selection) {
    path = "/workspaces/" + encodeURIComponent(selection.workspaceId) + "/resource-catalog";
  } else {
    const search = new URLSearchParams({ jurisdictions: selection.jurisdictions.join(",") });
    if (selection.all) search.set("all", "1");
    path = "/resource-catalog?" + search;
  }
  return RegionalResourceCatalogSchema.parse(await client.lexorder(path, { signal }));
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
  const recommendedWorkspace = selection === "recommended" ? workspaceId : null;
  const scopeReady = workspaceId ? !matter.isPending && !matter.error : !preference.isPending && !preference.error;
  const query = useQuery({
    queryKey: ["lexorder-resource-catalog", client.baseUrl, client.credentialScope, workspaceId ?? null,
      jurisdictions.join(","), selection, recommendedWorkspace ? matter.context?.history.at(-1)?.at : null],
    queryFn: ({ signal }) => getRegionalResourceCatalog(client, recommendedWorkspace
      ? { workspaceId: recommendedWorkspace } : { jurisdictions, all: selection === "all" }, signal),
    enabled: enabled && scopeReady,
  });
  return {
    query, recommended: recommendedWorkspace && query.data ? query.data.selection.jurisdictions : recommended,
    scopeError: workspaceId ? matter.error : preference.error,
    scopePending: workspaceId ? matter.isPending : preference.isPending,
    refresh: async () => {
      if (workspaceId) await cache.invalidateQueries({ queryKey: deadlineLegalContextKey(client, workspaceId) });
      else await preference.refetch();
      if (scopeReady) await query.refetch();
    },
  };
}
