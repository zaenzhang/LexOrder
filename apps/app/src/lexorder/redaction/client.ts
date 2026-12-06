import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type {
  RedactionApplyRequest,
  RedactionOptions,
  RedactionPreview,
  RedactionPreviewRequest,
  RedactionRestoreRequest,
  RedactionResult,
} from "@legalwork/types/lexorder-redaction";

function redactionPath(workspaceId: string): string {
  return "/workspaces/" + encodeURIComponent(workspaceId) + "/redaction";
}

export function redactionQueryKey(client: LegalworkServerClient, workspaceId: string, sessionId?: string) {
  return ["lexorder-redaction", client.baseUrl, client.credentialScope, workspaceId, sessionId ?? ""];
}

export function getRedactionOptions(client: LegalworkServerClient, workspaceId: string, sessionId?: string, signal?: AbortSignal) {
  const query = sessionId ? "?sessionId=" + encodeURIComponent(sessionId) : "";
  return client.lexorder<RedactionOptions>(redactionPath(workspaceId) + "/options" + query, { signal });
}

export function previewRedaction(client: LegalworkServerClient, workspaceId: string, body: RedactionPreviewRequest, signal?: AbortSignal) {
  return client.lexorder<RedactionPreview>(redactionPath(workspaceId) + "/preview", { method: "POST", body, signal });
}

export function applyRedaction(client: LegalworkServerClient, workspaceId: string, body: RedactionApplyRequest, signal?: AbortSignal) {
  return client.lexorder<RedactionResult>(redactionPath(workspaceId) + "/apply", { method: "POST", body, signal });
}

export function restoreRedaction(client: LegalworkServerClient, workspaceId: string, body: RedactionRestoreRequest, signal?: AbortSignal) {
  return client.lexorder<RedactionResult>(redactionPath(workspaceId) + "/restore", { method: "POST", body, signal });
}
