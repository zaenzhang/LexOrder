import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { calendarClientScope } from "@/react-app/domains/calendar/calendar-cache";
import { queryOptions } from "@tanstack/react-query";
import { CaseDatesSchema, DateCandidateSchema, RegisterDeadlineResultSchema } from "@legalwork/types/lexorder-dates";
import { z } from "zod";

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

const RecalculateDeadlineResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("calculated"), candidate: DateCandidateSchema, warnings: z.array(z.string()) }),
  z.object({ status: z.enum(["needs_information", "rule_not_found", "resources_unavailable"]), message: z.string(), missingFacts: z.array(z.string()) }),
]);

export async function recalculateDeadlineCandidate(client: LegalworkServerClient, workspaceId: string, candidateId: string, facts: { ruleId: string; triggerDate: string }) {
  const result = RecalculateDeadlineResultSchema.parse(await client.lexorder(`${deadlinePath(workspaceId)}/${encodeURIComponent(candidateId)}/recalculate`, { method: "POST", body: facts }));
  if (result.status === "calculated" && (result.candidate.workspaceId !== workspaceId || result.candidate.id !== candidateId)) {
    throw new Error("期限复核结果未对应当前案件候选，请重新读取后核对。");
  }
  return result;
}

export async function getDeadlineRules(client: LegalworkServerClient, signal?: AbortSignal) {
  return z.object({ rules: z.array(z.object({ id: z.string(), name: z.string() })) }).parse(await client.lexorder("/deadline/rules", { signal }));
}

export function deadlineLegalContextKey(client: LegalworkServerClient, workspaceId: string) {
  return ["lexorder-legal-context", ...calendarClientScope(client), workspaceId];
}
