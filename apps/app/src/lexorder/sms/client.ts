import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { ServiceMethod } from "../../../../../packages/types/src/lexorder-service";

export type ParsedCourtSms = {
  sourceId: string;
  rawText: string;
  platform: "12368" | "court-online-service" | "local-court-delivery" | "unknown";
  sender?: string;
  status: "draft";
  kind: "hearing" | "delivery" | "unknown";
  caseNumber?: string;
  caseNumbers: string[];
  court?: string;
  documentNames: string[];
  hearing?: { startsAt?: string; location?: string; isRescheduled: boolean; previousStartsAt?: string };
  delivery?: {
    method?: ServiceMethod;
    documentNames: string[];
    url?: string;
    pickupCode?: string;
    servedOn?: string;
    signedOn?: string;
  };
  periods: { text: string; days: number }[];
  needsAssistant: boolean;
  basis: string[];
  sourceLinks: string[];
  notes: string[];
};

export type SmsCandidate = {
  id: string;
  workspaceId: string;
  kind: "hearing" | "deadline";
  title: string;
  date: string | null;
  location?: string;
  sourceId: string;
  sourceIds: string[];
  dedupeKey: string;
  status: "draft";
  state: "pending" | "registered";
  calendarItemId?: string;
  reviewRequired: boolean;
  reviewReason: string | null;
  basis: string[];
  sourceLinks: string[];
  notes: string[];
  history: { date: string | null; location?: string; sourceId: string; changedAt: string }[];
};

export type SmsMessage = {
  sms: ParsedCourtSms;
  match: {
    kind: "matched" | "selection";
    workspaceId?: string;
    candidates: { workspaceId: string; name: string; caseNumber: string; court: string; exact: boolean }[];
    notes: string[];
  };
  workspaceId?: string;
  candidates: SmsCandidate[];
  receivedAt: string;
  notes: string[];
};

type InboxResponse = { messages: SmsMessage[] };

export function getSmsInbox(client: LegalworkServerClient, workspaceId?: string, signal?: AbortSignal) {
  const filter = workspaceId ? "?workspaceId=" + encodeURIComponent(workspaceId) : "";
  return client.lexorder<InboxResponse>("/sms/inbox" + filter, { signal });
}

/** `assignHere`: pasted inside the matter, so it is filed there without matching by case number. */
export function parseSms(client: LegalworkServerClient, text: string, workspaceId?: string, assignHere?: boolean) {
  return client.lexorder<InboxResponse>("/sms/parse", { method: "POST", body: { text, workspaceId, assignHere } });
}

export function assignSms(client: LegalworkServerClient, sourceId: string, workspaceId: string) {
  return client.lexorder<InboxResponse>("/sms/assign", { method: "POST", body: { sourceId, workspaceId } });
}

export function unassignSms(client: LegalworkServerClient, sourceId: string, workspaceId: string) {
  return client.lexorder<InboxResponse>("/sms/unassign", { method: "POST", body: { sourceId, workspaceId } });
}

export function registerSms(client: LegalworkServerClient, candidateId: string, workspaceId: string) {
  return client.lexorder<{ candidate: SmsCandidate; calendarItemId: string }>("/sms/register", {
    method: "POST", body: { candidateId, workspaceId },
  });
}

export function reviewSms(client: LegalworkServerClient, candidateId: string, workspaceId: string) {
  return client.lexorder<{ candidate: SmsCandidate }>("/sms/review", {
    method: "POST", body: { candidateId, workspaceId },
  });
}
