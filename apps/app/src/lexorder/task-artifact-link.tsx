import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { TaskRunArtifactInput } from "@legalwork/types/task-runs";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";

/** Linking failure must not discard an output or run the native action again. */
export function useTaskArtifactLink({ client, workspaceId, sessionId }: { client: LegalworkServerClient; workspaceId: string; sessionId?: string }) {
  const queries = useQueryClient();
  const [failures, setFailures] = useState<Record<string, { input: TaskRunArtifactInput; message: string }>>({});
  const [pending, setPending] = useState<string[]>([]);
  const recordArtifact = async (input: TaskRunArtifactInput) => {
    if (!sessionId) return;
    const key = JSON.stringify(input);
    setPending(current => [...current, key]);
    try {
      await client.recordTaskRunArtifact(workspaceId, sessionId, input);
      setFailures(current => { const next = { ...current }; delete next[key]; return next; });
      void queries.invalidateQueries({ queryKey: ["task-runs"] });
      void queries.invalidateQueries({ queryKey: ["task-run-session"] });
    } catch (failure) {
      setFailures(current => ({ ...current, [key]: { input, message: failure instanceof Error ? failure.message : "未能关联到本次任务。" } }));
    } finally { setPending(current => current.filter(value => value !== key)); }
  };
  return {
    recordArtifact,
    status: Object.entries(failures).length > 0 ? <div role="status" className="space-y-2 rounded-xl border border-border p-3 text-sm">
      <p>结果已保存，尚未关联到本次任务。可重试关联。</p>
      {Object.entries(failures).map(([key, failure]) => <div key={key} className="flex min-w-0 flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 wrap-anywhere text-xs text-muted-foreground">{failure.input.path ?? failure.input.reportId} · {failure.message}</p>
        <Button type="button" variant="outline" size="sm" disabled={pending.includes(key)} onClick={() => void recordArtifact(failure.input)}>重试关联</Button>
      </div>)}
    </div> : null,
  };
}
