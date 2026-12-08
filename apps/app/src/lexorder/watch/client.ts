import type { LegalworkServerClient } from "@/app/lib/legalwork-server";

export type MatterFeedEvent = {
  id: string;
  workspaceId: string | null;
  kind: "deadline" | "sms" | "service" | "calendar" | "external" | "legal-context";
  title: string;
  occurredAt: string;
  detail?: string;
  status: "draft";
  basis: string[];
  sourceLinks: string[];
  notes: string[];
};

export type MatterFeedResponse = {
  events: MatterFeedEvent[];
  lastCheckedAt: string | null;
  notes: string[];
};

export function getMatterFeed(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return client.lexorder<MatterFeedResponse>("/workspaces/" + encodeURIComponent(workspaceId) + "/watch/feed", { signal });
}
