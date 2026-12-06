import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { calendarClientScope } from "@/react-app/domains/calendar/calendar-cache";
import { queryOptions } from "@tanstack/react-query";
import { CaseDatesSchema, RegisterDeadlineResultSchema } from "@legalwork/types/lexorder-dates";

function deadlinePath(workspaceId: string) {
  return `/workspace/${encodeURIComponent(workspaceId)}/deadline/candidates`;
}

export function caseDeadlineQuery(client: LegalworkServerClient, workspaceId: string) {
  return queryOptions({
    queryKey: ["calendar", ...calendarClientScope(client), workspaceId, "lexorder-deadlines"],
    queryFn: async ({ signal }) => CaseDatesSchema.parse(await client.lexorder(deadlinePath(workspaceId), { signal })),
  });
}

export async function registerDeadlineCandidate(client: LegalworkServerClient, workspaceId: string, candidateId: string) {
  const path = `${deadlinePath(workspaceId)}/${encodeURIComponent(candidateId)}/register`;
  return RegisterDeadlineResultSchema.parse(await client.lexorder(path, { method: "POST" }));
}

export function deadlineLegalContextKey(client: LegalworkServerClient, workspaceId: string) {
  return ["lexorder-legal-context", ...calendarClientScope(client), workspaceId];
}
