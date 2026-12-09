import { useQuery } from "@tanstack/react-query";
import { JurisdictionProfileViewSchema } from "@legalwork/types/lexorder-jurisdiction-profile";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";

/** The server decides the effective jurisdiction: matter forum, then practice region, firm default, cn-mainland. */
export function useJurisdictionProfile(
  client: LegalworkServerClient | null, scope: { workspaceId?: string | null; jurisdiction?: string | null } = {},
) {
  const { workspaceId, jurisdiction } = scope;
  return useQuery({
    queryKey: ["lexorder-jurisdiction-profile", client?.baseUrl, client?.credentialScope, workspaceId ?? null, jurisdiction ?? null],
    enabled: client !== null,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!client) throw new Error("No server connection");
      const path = workspaceId ? "/workspaces/" + encodeURIComponent(workspaceId) + "/jurisdiction-profile"
        : "/jurisdiction-profile" + (jurisdiction ? "?jurisdiction=" + encodeURIComponent(jurisdiction) : "");
      return JurisdictionProfileViewSchema.parse(await client.lexorder(path, { signal }));
    },
  });
}
