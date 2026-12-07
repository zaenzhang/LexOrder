import type { LegalworkServerClient } from "@/app/lib/legalwork-server";

/** Retry only the link to an existing run. Never create or resend the run. */
export async function saveTaskSessionAssociation(client: LegalworkServerClient, run: {
  relay: { workspaceId: string }; taskId: string; sessionId: string; projectId: string; workflowName: string | null;
}) {
  await client.recordTaskSession(run.relay.workspaceId, run.taskId, {
    sessionId: run.sessionId, workspaceId: run.projectId,
    kind: run.workflowName ? "workflow" : "session", workflowName: run.workflowName,
  });
}
