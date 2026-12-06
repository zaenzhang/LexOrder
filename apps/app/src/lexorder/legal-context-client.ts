import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { LegalContextViewSchema, type LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { MatterFactsSchema, type MatterFactsPatch } from "@legalwork/types/lexorder-matter";
import type { LexorderOrgDefaults } from "@legalwork/types/lexorder-org-defaults";
import { initializeCreatedMatterLegalContext } from "./org-defaults-client";

function casePath(workspaceId: string): string {
  return "/workspaces/" + encodeURIComponent(workspaceId);
}

export async function getLegalContext(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return LegalContextViewSchema.parse(await client.lexorder(casePath(workspaceId) + "/legal-context?include=calculations", { signal }));
}

export async function putLegalContext(client: LegalworkServerClient, workspaceId: string, forum: LegalJurisdiction | null) {
  return LegalContextViewSchema.parse(await client.lexorder(casePath(workspaceId) + "/legal-context", {
    method: "PUT", body: { forum },
  }));
}

export async function saveCreatedProjectJurisdiction(
  client: LegalworkServerClient,
  workspaceId: string,
  forum?: LegalJurisdiction | null,
  member?: LexorderOrgDefaults,
) {
  try {
    await initializeCreatedMatterLegalContext(client, workspaceId, {
      ...(forum === undefined ? {} : { explicit: { forum } }),
      ...(member === undefined ? {} : { member }),
    });
  } catch {
    // The project already exists. Surface the initialization failure without creating it twice.
    toast.error(t("lexorder.created_jurisdiction_error"));
  }
}

export async function getMatterFacts(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return MatterFactsSchema.parse(await client.lexorder(casePath(workspaceId) + "/matter-facts", { signal }));
}

export async function putMatterFacts(client: LegalworkServerClient, workspaceId: string, body: MatterFactsPatch) {
  return MatterFactsSchema.parse(await client.lexorder(casePath(workspaceId) + "/matter-facts", { method: "PUT", body }));
}
