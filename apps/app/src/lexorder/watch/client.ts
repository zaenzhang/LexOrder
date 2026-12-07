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

export type TodayEntry = {
  id: string;
  workspaceId: string | null;
  workspaceName: string;
  title: string;
  date: string | null;
  sourceId?: string;
  dedupeKey?: string;
  candidateKind?: "hearing" | "deadline";
  status?: "draft";
  basis?: string[];
  sourceLinks?: string[];
  notes: string[];
};

export type TodayResponse = {
  today: string;
  through: string;
  registeredDeadlines: TodayEntry[];
  taskDates: TodayEntry[];
  candidates: TodayEntry[];
  events: MatterFeedEvent[];
  notes: string[];
};

export function getMatterFeed(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) {
  return client.lexorder<MatterFeedResponse>("/workspaces/" + encodeURIComponent(workspaceId) + "/watch/feed", { signal });
}

export function getToday(client: LegalworkServerClient, signal?: AbortSignal) {
  return client.lexorder<TodayResponse>("/watch/today", { signal });
}
