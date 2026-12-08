import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { TaskRun, TaskRunFile } from "@legalwork/types/task-runs";
import type { LegalworkServerClient, LegalworkTask, LegalworkTaskSessionLink } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { formatTaskDateTime } from "./task-format";

export const taskRunQueryKey = (client: LegalworkServerClient, workspaceId: string, taskId: string) => ["task-runs", client.baseUrl, client.credentialScope, workspaceId, taskId];

export function TaskRunFiles({ run, onOpen, task }: { run: TaskRun; onOpen: (run: TaskRun, file: TaskRunFile) => Promise<void>; task?: LegalworkTask }) {
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  const materials = run.inputs.filter(file => file.attachmentId !== null), workflow = run.inputs.filter(file => file.attachmentId === null);
  const list = (files: TaskRunFile[], workflowFiles = false) => <ul className="mt-1 space-y-1">{files.map(file => <li key={file.id} className="min-w-0 rounded border border-border px-2 py-1.5">
        <Button size="sm" variant="link" className="h-auto max-w-full justify-start whitespace-normal p-0 text-start text-xs [overflow-wrap:anywhere]" disabled={busy !== null} onClick={async () => {
          setBusy(file.id); setError(null);
          try { await onOpen(run, file); } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
          finally { setBusy(null); }
        }}>{workflowFiles ? file.path?.split("/workflow/").at(-1) : file.filename}</Button>
        <p className="break-all text-muted-foreground">{t("tasks.run_version")}: {file.revision?.slice(0, 16) ?? file.sha256.slice(0, 16)} · {file.sha256.slice(0, 12)}</p>
        {file.reportId && <p className="break-all text-muted-foreground">{t("tasks.run_report_id")}: {file.reportId}</p>}
        {task && file.kind === "input" && file.attachmentId && !task.attachments.some(attachment => attachment.id === file.attachmentId) && <p className="text-muted-foreground">{t("tasks.run_source_removed")}</p>}
      </li>)}</ul>;
  return <div className="space-y-3 text-xs">
    <div><p className="font-medium text-foreground">{t("tasks.run_inputs")} · {materials.length}</p>{materials.length ? list(materials) : <p className="py-1 text-muted-foreground">{t("tasks.attachments_empty")}</p>}</div>
    {run.workflowName && <details><summary className="cursor-pointer font-medium text-foreground">{t("tasks.run_workflow_inputs")} · {workflow.length}</summary>
      {run.workflowSnapshot ? <><p className="mt-1 break-all text-muted-foreground">{t("tasks.run_version")}: {run.workflowSnapshot.sha256}</p>{list(workflow, true)}</> : <p className="py-1 text-muted-foreground">{t("tasks.run_workflow_missing")}</p>}
    </details>}
    <div><p className="font-medium text-foreground">{t("tasks.run_outputs")} · {run.outputs.length}</p>{run.outputs.length ? list(run.outputs) : <p className="py-1 text-muted-foreground">{t("tasks.run_no_outputs")}</p>}</div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </div>;
}

export function TaskRunHistory({ client, workspaceId, task, onOpenSession, onOpenFile, onRecover, scope = "project" }: {
  client: LegalworkServerClient; workspaceId: string; task: LegalworkTask;
  onOpenSession?: (link: LegalworkTaskSessionLink) => void;
  onOpenFile: (run: TaskRun, file: TaskRunFile) => Promise<void>;
  onRecover?: (run: TaskRun) => Promise<void>;
  scope?: "project" | "global";
}) {
  const query = useQuery({ queryKey: [...taskRunQueryKey(client, workspaceId, task.id), scope], queryFn: () => scope === "global" ? client.listGlobalTaskRuns(task.id) : client.listTaskRuns(workspaceId, task.id), refetchOnWindowFocus: true });
  const [recovering, setRecovering] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  const runs = query.data?.runs ?? [];
  return <details className="border-t border-border py-4">
    <summary className="cursor-pointer text-sm font-medium">{t("tasks.run_history")} · {runs.length}</summary>
    {query.isError && <p role="alert" className="pt-2 text-xs text-destructive">{query.error instanceof Error ? query.error.message : t("tasks.load_failed")}</p>}
    {task.sessions.some(link => link.kind !== "created" && !runs.some(run => run.sessionId === link.sessionId)) && <p className="pt-2 text-xs text-muted-foreground">{t("tasks.run_legacy_missing")}</p>}
    <div className="space-y-4 pt-3">{runs.map(run => <article key={run.id} className="space-y-3 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><p className="text-sm font-medium [overflow-wrap:anywhere]">{run.task.title}</p><time className="text-xs text-muted-foreground" dateTime={run.createdAt}>{formatTaskDateTime(run.createdAt)}</time>
          <p className="text-xs text-muted-foreground">{t(run.sessionId ? "tasks.run_session_created" : "tasks.run_session_pending")} · {t(run.dispatchStatus === "draft" ? "tasks.run_dispatch_draft" : run.dispatchStatus === "sent" ? "tasks.run_dispatch_sent" : "tasks.run_dispatch_pending")}</p>
        </div>
        {run.sessionId && onOpenSession && <Button variant="outline" size="sm" onClick={() => onOpenSession({ sessionId: run.sessionId ?? "", workspaceId: run.workspaceId, workflowName: run.workflowName, kind: run.workflowName ? "workflow" : "session", startedAt: run.createdAt })}>{t("tasks.open_local_run")}</Button>}
      </div>
      {run.task.description && <p className="whitespace-pre-wrap text-xs [overflow-wrap:anywhere]">{run.task.description}</p>}
      {run.error && <p role="status" className="text-xs text-muted-foreground">{run.error}</p>}
      {onRecover && (!run.sessionId || run.workflowName && run.dispatchStatus !== "sent") && <Button size="sm" variant="outline" disabled={recovering !== null} onClick={async () => {
        setRecovering(run.id); setError(null);
        try { await onRecover(run); await query.refetch(); } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
        finally { setRecovering(null); }
      }}>{t("tasks.run_recover")}</Button>}
      <TaskRunFiles run={run} task={task} onOpen={onOpenFile} />
    </article>)}</div>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </details>;
}
