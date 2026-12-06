import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { ClaimEvidenceViewSchema, type ClaimEvidenceWrite } from "@legalwork/types/lexorder-claims";

function claimEvidencePath(workspaceId: string): string {
  return "/workspaces/" + encodeURIComponent(workspaceId) + "/claim-evidence";
}

export function claimEvidenceQueryKey(client: LegalworkServerClient, workspaceId: string) {
  return ["lexorder-claim-evidence", client.baseUrl, client.credentialScope, workspaceId];
}

export async function getClaimEvidence(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return ClaimEvidenceViewSchema.parse(await client.lexorder(claimEvidencePath(workspaceId), { signal }));
}

export async function putClaimEvidence(client: LegalworkServerClient, workspaceId: string, body: ClaimEvidenceWrite) {
  return ClaimEvidenceViewSchema.parse(await client.lexorder(claimEvidencePath(workspaceId), { method: "PUT", body }));
}
