import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { calendarClientScope } from "@/react-app/domains/calendar/calendar-cache";

const PendingDateSchema = z.object({
  key: z.string(), workspaceId: z.string(), workspaceName: z.string(),
  source: z.enum(["sms", "calculation", "chronology"]),
  kind: z.enum(["hearing", "evidence", "defence", "appeal", "fee", "review"]),
  title: z.string(), date: z.string().nullable(), quote: z.string(), note: z.string().nullable(),
  state: z.enum(["pending", "auto-added"]), canAdd: z.boolean(),
  /** Set on a row that states a period but not its start: the rules to pick from once the received date is known. */
  calc: z.object({
    options: z.array(z.object({ ruleId: z.string(), label: z.string(), amount: z.number().optional() })),
    hint: z.string().nullable(),
  }).nullable(),
});
const PendingDatesSchema = z.object({
  items: z.array(PendingDateSchema), count: z.number(), ignored: z.number(), unavailable: z.array(z.string()),
});
export type PendingDate = z.infer<typeof PendingDateSchema>;
export type PendingDateAction = "add" | "ignore" | "undo" | "keep" | "calculate" | "restore";
export type PendingDateCalculation = { receivedDate: string; ruleId: string; amount?: number };

/** Under the "calendar" key so every calendar refresh also refreshes this list. */
export function pendingDatesQuery(client: LegalworkServerClient, workspaceId?: string) {
  return queryOptions({
    queryKey: ["calendar", ...calendarClientScope(client), workspaceId ?? "all", "pending-dates"],
    queryFn: async ({ signal }) => PendingDatesSchema.parse(await client.lexorder(
      workspaceId ? `/workspaces/${encodeURIComponent(workspaceId)}/pending-dates` : "/pending-dates", { signal })),
  });
}

export async function actOnPendingDate(
  client: LegalworkServerClient, item: Pick<PendingDate, "key" | "workspaceId">, action: PendingDateAction, calculation?: PendingDateCalculation,
) {
  return PendingDatesSchema.parse(await client.lexorder(`/workspaces/${encodeURIComponent(item.workspaceId)}/pending-dates`, {
    method: "POST", body: { key: item.key, action, ...calculation },
  }));
}
