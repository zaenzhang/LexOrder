import { useQuery } from "@tanstack/react-query";
import {
  LegalContextViewSchema,
} from "@legalwork/types/lexorder-legal-context";
import {
  LexorderOrgDefaultsViewSchema, NewMatterLegalContextInitializationSchema,
  type NewMatterLegalContextInitialization,
} from "@legalwork/types/lexorder-org-defaults";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";

/** Use the target worker's policy; the signed-in desktop may belong to another firm. */
export async function getLexorderOrgDefaults(client: LegalworkServerClient, signal?: AbortSignal) {
  return LexorderOrgDefaultsViewSchema.parse(await client.lexorder("/org-defaults", { signal }));
}

export function useLexorderOrgDefaults(client: LegalworkServerClient | null, enabled: boolean) {
  return useQuery({
    queryKey: ["lexorder-org-defaults", client?.baseUrl, client?.credentialScope],
    enabled: enabled && client !== null,
    queryFn: ({ signal }) => {
      if (!client) throw new Error("请先连接案件服务器。");
      return getLexorderOrgDefaults(client, signal);
    },
    staleTime: 0,
    retry: false,
  });
}

export async function initializeCreatedMatterLegalContext(
  client: LegalworkServerClient, workspaceId: string, input: NewMatterLegalContextInitialization,
) {
  const body = NewMatterLegalContextInitializationSchema.parse(input);
  return LegalContextViewSchema.parse(await client.lexorder(
    "/workspaces/" + encodeURIComponent(workspaceId) + "/legal-context/initialize",
    { method: "POST", body },
  ));
}
