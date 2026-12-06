import { z } from "zod";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import {
  OaBindInputSchema,
  OaConflictSchema,
  OaConflictsResponseSchema,
  OaHistoryResponseSchema,
  OaMappingsResponseSchema,
  OaPushInputSchema,
  OaResolveInputSchema,
  OaSettingsInputSchema,
  OaSettingsViewSchema,
  OaSyncResultSchema,
  OaUnmatchedResponseSchema,
  type OaBindInput,
  type OaResolveInput,
  type OaSettingsInput,
} from "../../../../../packages/types/src/lexorder-oa";

export const oaQueryKey = (client: LegalworkServerClient) =>
  ["lexorder-oa", client.baseUrl, client.credentialScope];

export async function getOaSettings(client: LegalworkServerClient, signal?: AbortSignal) {
  return OaSettingsViewSchema.parse(await client.lexorder("/oa/settings", { signal }));
}

export async function saveOaSettings(client: LegalworkServerClient, input: OaSettingsInput) {
  return OaSettingsViewSchema.parse(await client.lexorder("/oa/settings", {
    method: "PUT", body: OaSettingsInputSchema.parse(input),
  }));
}

export async function listOaMappings(client: LegalworkServerClient, signal?: AbortSignal) {
  return OaMappingsResponseSchema.parse(await client.lexorder("/oa/mappings", { signal }));
}

export async function getOaHistory(client: LegalworkServerClient, signal?: AbortSignal) {
  return OaHistoryResponseSchema.parse(await client.lexorder("/oa/history", { signal }));
}

export async function getOaConflicts(client: LegalworkServerClient, signal?: AbortSignal) {
  return OaConflictsResponseSchema.parse(await client.lexorder("/oa/conflicts", { signal }));
}

export async function getOaUnmatched(client: LegalworkServerClient, signal?: AbortSignal) {
  return OaUnmatchedResponseSchema.parse(await client.lexorder("/oa/unmatched", { signal }));
}

export async function pushOaMatter(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return OaSyncResultSchema.parse(await client.lexorder("/oa/push", {
    method: "POST", body: OaPushInputSchema.parse({ workspaceId }), signal,
  }));
}

export async function pullOaMatters(client: LegalworkServerClient, signal?: AbortSignal) {
  return OaSyncResultSchema.parse(await client.lexorder("/oa/pull", { method: "POST", body: {}, signal }));
}

export async function resolveOaConflict(client: LegalworkServerClient, id: string, input: OaResolveInput, signal?: AbortSignal) {
  return z.strictObject({ conflict: OaConflictSchema }).parse(await client.lexorder(
    "/oa/conflicts/" + encodeURIComponent(id) + "/resolve",
    { method: "POST", body: OaResolveInputSchema.parse(input), signal },
  ));
}

export async function bindOaMatter(client: LegalworkServerClient, input: OaBindInput, signal?: AbortSignal) {
  return OaSyncResultSchema.parse(await client.lexorder("/oa/bind", {
    method: "POST", body: OaBindInputSchema.parse(input), signal,
  }));
}
