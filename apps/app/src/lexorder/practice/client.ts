import { z } from "zod";
import type { TrialPracticeProgress } from "@legalwork/types/lexorder-trial-practice";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";

const ReferenceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("file"), label: z.string(), path: z.string(), sha256: z.string().optional(), exportId: z.string().optional() }),
  z.object({ kind: z.literal("cite-report"), label: z.string(), sessionId: z.string(), reportId: z.string(), documentPath: z.string().optional(), inputSha256: z.string() }),
  z.object({ kind: z.literal("sms"), label: z.string(), smsId: z.string(), candidateId: z.string().optional() }),
  z.object({ kind: z.literal("calendar"), label: z.string(), itemId: z.string(), smsId: z.string(), candidateId: z.string(), date: z.string(), timeZone: z.string() }),
]);
const ProgressSchema = z.object({
  workspaceId: z.string().min(1), name: z.string(), synthetic: z.literal(true), checkedAt: z.string(), notes: z.array(z.string()),
  steps: z.array(z.object({
    id: z.enum(["evidence", "draft", "cite", "sms", "deadline"]),
    status: z.enum(["not-started", "done", "needs-review", "unavailable"]), message: z.string(),
    sourceFiles: z.array(z.object({ path: z.string(), label: z.string(), available: z.boolean() })),
    results: z.array(ReferenceSchema), smsText: z.string().optional(),
  })).length(5).refine(steps => new Set(steps.map(step => step.id)).size === 5, "Duplicate practice steps"),
}) satisfies z.ZodType<TrialPracticeProgress>;

export function trialPracticeKey(client: LegalworkServerClient, workspaceId: string) {
  return ["lexorder-trial-practice", client.baseUrl, client.credentialScope, workspaceId];
}

export async function getTrialPractice(client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal): Promise<TrialPracticeProgress> {
  const parsed = ProgressSchema.safeParse(await client.lexorder(`/workspaces/${encodeURIComponent(workspaceId)}/trial-progress`, { signal }));
  if (!parsed.success) throw new Error("演练进度无法核对，请刷新或重新打开原案件。");
  const progress = parsed.data;
  if (progress.workspaceId !== workspaceId) throw new Error("演练进度不属于当前案件，请重开原案件后重试。");
  return progress;
}
