import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import {
  EvidenceBundleMapSchema, EvidenceListSchema, EvidenceViewSchema, type EvidenceListWrite,
} from "@legalwork/types/lexorder-evidence";

function evidencePath(workspaceId: string): string {
  return "/workspaces/" + encodeURIComponent(workspaceId) + "/evidence";
}

export function evidenceQueryKey(client: LegalworkServerClient, workspaceId: string) {
  return ["lexorder-evidence", client.baseUrl, workspaceId];
}

export async function getEvidence(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return EvidenceViewSchema.parse(await client.lexorder(evidencePath(workspaceId), { signal }));
}

export async function putEvidence(client: LegalworkServerClient, workspaceId: string, body: EvidenceListWrite) {
  return EvidenceListSchema.parse(await client.lexorder(evidencePath(workspaceId), { method: "PUT", body }));
}

export async function exportEvidence(client: LegalworkServerClient, workspaceId: string, revision: number) {
  return EvidenceBundleMapSchema.parse(await client.lexorder(evidencePath(workspaceId) + "/export", {
    method: "POST", body: { revision },
  }));
}
