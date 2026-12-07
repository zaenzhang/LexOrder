import { z } from "zod";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";

const TrialCaseSchema = z.object({ workspaceId: z.string().min(1), reused: z.boolean(), synthetic: z.literal(true) });

export async function openTrialCase(client: LegalworkServerClient) {
  return TrialCaseSchema.parse(await client.lexorder("/trial-case", { method: "POST", body: {} }));
}
