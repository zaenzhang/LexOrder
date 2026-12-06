import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { LegalContextViewSchema } from "@legalwork/types/lexorder-legal-context";
import { LegalContextUpdateSchema, type LegalContextUpdate } from "@legalwork/types/lexorder-multi-jurisdiction";

/** Use the existing case endpoint, credentials and response contract. */
export async function putMultiJurisdictionContext(
  client: LegalworkServerClient,
  workspaceId: string,
  input: LegalContextUpdate,
) {
  const body = LegalContextUpdateSchema.parse(input);
  return LegalContextViewSchema.parse(await client.lexorder(
    "/workspaces/" + encodeURIComponent(workspaceId) + "/legal-context",
    { method: "PUT", body },
  ));
}
