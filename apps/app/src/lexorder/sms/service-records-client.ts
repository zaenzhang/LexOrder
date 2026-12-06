import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { ExpressTrackingResult, ServiceRecord, ServiceRecordInput, ServiceRecordPatch } from "../../../../../packages/types/src/lexorder-service";

function recordsPath(workspaceId: string): string {
  return "/workspaces/" + encodeURIComponent(workspaceId) + "/service-records";
}

export function getServiceRecords(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return client.lexorder<{ records: ServiceRecord[] }>(recordsPath(workspaceId), { signal });
}

export function saveServiceRecord(client: LegalworkServerClient, workspaceId: string, body: ServiceRecordInput) {
  return client.lexorder<{ record: ServiceRecord }>(recordsPath(workspaceId), { method: "POST", body });
}

export function updateServiceRecord(client: LegalworkServerClient, workspaceId: string, recordId: string, body: ServiceRecordPatch) {
  return client.lexorder<{ record: ServiceRecord }>(recordsPath(workspaceId) + "/" + encodeURIComponent(recordId), { method: "PUT", body });
}

export function getRecordTracking(client: LegalworkServerClient, workspaceId: string, recordId: string, phoneNumber?: string) {
  return client.lexorder<ExpressTrackingResult>(recordsPath(workspaceId) + "/" + encodeURIComponent(recordId) + "/track", {
    method: "POST", body: { phoneNumber },
  });
}
