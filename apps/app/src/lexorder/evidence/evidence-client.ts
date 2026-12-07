import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import {
  EvidenceCatalogDownloadSchema, EvidenceExportJobSchema, EvidenceListSchema, EvidenceViewSchema, type EvidenceListWrite,
} from "@legalwork/types/lexorder-evidence";

function evidencePath(workspaceId: string): string {
  return "/workspaces/" + encodeURIComponent(workspaceId) + "/evidence";
}

export function evidenceQueryKey(client: LegalworkServerClient, workspaceId: string) {
  return ["lexorder-evidence", client.baseUrl, workspaceId, client.credentialScope];
}

export async function getEvidence(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return EvidenceViewSchema.parse(await client.lexorder(evidencePath(workspaceId), { signal }));
}

export async function putEvidence(client: LegalworkServerClient, workspaceId: string, body: EvidenceListWrite) {
  return EvidenceListSchema.parse(await client.lexorder(evidencePath(workspaceId), { method: "PUT", body }));
}

export async function exportEvidence(client: LegalworkServerClient, workspaceId: string, revision: number) {
  return EvidenceExportJobSchema.parse(await client.lexorder(evidencePath(workspaceId) + "/export", {
    method: "POST", body: { revision },
  }));
}

export async function getLatestEvidenceExport(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return EvidenceExportJobSchema.nullable().parse(await client.lexorder(evidencePath(workspaceId) + "/export", { signal }));
}

export async function downloadEvidenceCatalog(
  client: LegalworkServerClient, workspaceId: string, format: "docx" | "xlsx", exportId: string,
) {
  const query = new URLSearchParams({ format, exportId });
  const file = EvidenceCatalogDownloadSchema.parse(await client.lexorder(evidencePath(workspaceId) + "/catalog?" + query));
  const bytes = Uint8Array.from(atob(file.base64), character => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: file.mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
  return file.warnings;
}
