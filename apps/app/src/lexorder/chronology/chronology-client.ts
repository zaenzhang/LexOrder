import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import {
  ChronologyExportReceiptSchema, ChronologyViewSchema, type ChronologyExportInput,
  type ChronologyExtractInput, type ChronologyReviewInput,
  ChronologyMaterialSchema, type ChronologyCreateInput, type ChronologyStructureInput,
} from "@legalwork/types/lexorder-chronology";

export type ChronologyScope = { client: LegalworkServerClient; workspaceId: string };

function chronologyPath({ workspaceId }: ChronologyScope): string {
  return "/workspaces/" + encodeURIComponent(workspaceId) + "/chronology";
}

export function chronologyQueryKey({ client, workspaceId }: ChronologyScope) {
  return ["lexorder-chronology", client.baseUrl, client.credentialScope, workspaceId];
}

export async function getChronology(scope: ChronologyScope, signal?: AbortSignal) {
  return ChronologyViewSchema.parse(await scope.client.lexorder(chronologyPath(scope), { signal }));
}

export async function extractChronology(scope: ChronologyScope, body: ChronologyExtractInput, signal?: AbortSignal) {
  return ChronologyViewSchema.parse(await scope.client.lexorder(chronologyPath(scope) + "/extract", { method: "POST", body, signal }));
}

export async function reviewChronology(scope: ChronologyScope, eventId: string, body: ChronologyReviewInput) {
  return ChronologyViewSchema.parse(await scope.client.lexorder(chronologyPath(scope) + "/events/" + encodeURIComponent(eventId), { method: "PUT", body }));
}
export async function adoptClearChronology(scope: ChronologyScope, revision: number) {
  return ChronologyViewSchema.parse((await scope.client.lexorder<{ view: unknown }>(chronologyPath(scope) + "/events/adopt-clear", { method: "POST", body: { revision } })).view);
}
export async function createChronology(scope: ChronologyScope, body: ChronologyCreateInput) {
  return ChronologyViewSchema.parse(await scope.client.lexorder(chronologyPath(scope) + "/events", { method: "POST", body }));
}
export async function structureChronology(scope: ChronologyScope, body: ChronologyStructureInput) {
  return ChronologyViewSchema.parse(await scope.client.lexorder(chronologyPath(scope) + "/structure", { method: "POST", body }));
}
export async function readChronologyMaterial(scope: ChronologyScope, path: string, signal?: AbortSignal) {
  return ChronologyMaterialSchema.parse(await scope.client.lexorder(chronologyPath(scope) + "/material", { method: "POST", body: { path }, signal }));
}

export async function exportChronology(scope: ChronologyScope, body: ChronologyExportInput) {
  return ChronologyExportReceiptSchema.parse(await scope.client.lexorder(chronologyPath(scope) + "/export", { method: "POST", body }));
}

export async function verifyChronologyExport(scope: ChronologyScope, exportId: string) {
  return ChronologyExportReceiptSchema.parse(await scope.client.lexorder(chronologyPath(scope) + "/exports/" + encodeURIComponent(exportId)));
}
