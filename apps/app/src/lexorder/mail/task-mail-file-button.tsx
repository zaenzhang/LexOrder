import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FolderInput, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { LegalworkServerClient, LegalworkTask } from "@/app/lib/legalwork-server";
import { t } from "@/i18n";
import { importTaskMail } from "./client";

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : null;

/**
 * Whether the task carries the mail it came from: the team platform names the
 * original in the submission, and the attachment of that name and size is it.
 */
export function hasTaskMailOriginal(task: Pick<LegalworkTask, "attachments">, submission: unknown): boolean {
  const original = record(record(record(submission)?.rawPayload)?.original);
  if (!original || typeof original.filename !== "string" || typeof original.size !== "number") return false;
  return task.attachments.some(item => item.filename === original.filename && item.size === original.size);
}

/** Files an intake mail into the task's project, with its attachments and a chronology, as a mailbox import would. */
export function TaskMailFileButton(props: {
  client: LegalworkServerClient;
  task: LegalworkTask;
  submission: unknown;
  projectName: string | null;
}) {
  const queries = useQueryClient();
  const projectId = props.task.projectId ?? null;
  const file = useMutation({
    retry: false,
    mutationFn: (workspaceId: string) => importTaskMail(props.client, workspaceId, props.task.id),
    onSuccess: (_result, workspaceId) => {
      void queries.invalidateQueries({ queryKey: ["project-files", workspaceId] });
      void queries.invalidateQueries({ queryKey: ["workspace-files", workspaceId] });
      toast.success(props.projectName ? t("lexorder.task_mail.done", { project: props.projectName }) : t("lexorder.task_mail.done_plain"));
    },
    onError: (error) => {
      toast.error(t("lexorder.task_mail.failed"), { description: error instanceof Error ? error.message : undefined });
    },
  });
  if (!hasTaskMailOriginal(props.task, props.submission)) return null;

  const button = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-6 shrink-0 px-1.5 text-xs"
      disabled={!projectId || file.isPending}
      aria-busy={file.isPending}
      onClick={() => { if (projectId) file.mutate(projectId); }}
    >
      {file.isPending ? <Loader2 className="animate-spin" /> : <FolderInput />}
      {t("lexorder.task_mail.file")}
    </Button>
  );
  if (projectId) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>{button}</TooltipTrigger>
      <TooltipContent>{t("lexorder.task_mail.pick_project")}</TooltipContent>
    </Tooltip>
  );
}
