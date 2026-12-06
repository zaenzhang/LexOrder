import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { toast } from "@/components/ui/sonner";
import { t } from "@/i18n";
import { LegalContextViewSchema, type LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { MatterFactsSchema, type MatterFactsPatch } from "@legalwork/types/lexorder-matter";
import { useDefaultLegalContext } from "./default-legal-context-store";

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

export async function saveCreatedProjectJurisdiction(client: LegalworkServerClient, workspaceId: string, forum: LegalJurisdiction | null = useDefaultLegalContext.getState().forum) {
  try {
    await putLegalContext(client, workspaceId, forum);
  } catch {
    toast.error(t("lexorder.created_jurisdiction_error"));
  }
}

export async function getMatterFacts(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return MatterFactsSchema.parse(await client.lexorder(casePath(workspaceId) + "/matter-facts", { signal }));
}

export async function putMatterFacts(client: LegalworkServerClient, workspaceId: string, body: MatterFactsPatch) {
  return MatterFactsSchema.parse(await client.lexorder(casePath(workspaceId) + "/matter-facts", { method: "PUT", body }));
}
