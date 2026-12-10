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
});
const PendingDatesSchema = z.object({
  items: z.array(PendingDateSchema), count: z.number(), ignored: z.number(), unavailable: z.array(z.string()),
});
export type PendingDate = z.infer<typeof PendingDateSchema>;
export type PendingDateAction = "add" | "ignore" | "undo" | "keep";

/** Under the "calendar" key so every calendar refresh also refreshes this list. */
export function pendingDatesQuery(client: LegalworkServerClient, workspaceId?: string) {
  return queryOptions({
    queryKey: ["calendar", ...calendarClientScope(client), workspaceId ?? "all", "pending-dates"],
    queryFn: async ({ signal }) => PendingDatesSchema.parse(await client.lexorder(
      workspaceId ? `/workspaces/${encodeURIComponent(workspaceId)}/pending-dates` : "/pending-dates", { signal })),
  });
}

export async function actOnPendingDate(client: LegalworkServerClient, item: PendingDate, action: PendingDateAction) {
  return PendingDatesSchema.parse(await client.lexorder(`/workspaces/${encodeURIComponent(item.workspaceId)}/pending-dates`, {
    method: "POST", body: { key: item.key, action },
  }));
}
