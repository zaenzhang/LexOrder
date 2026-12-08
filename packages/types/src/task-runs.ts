import { z } from "zod";

const id = z.string().min(1).max(200);
export const TaskRunArtifactInputSchema = z.object({
  path: z.string().min(1).max(2048).optional(),
  kind: z.enum(["file", "report", "export", "calendar"]).default("file"),
  reportId: id.optional(),
  revision: z.string().max(200).optional(),
}).refine(value => Boolean(value.path || value.reportId), "Choose an existing file or report.");
export type TaskRunArtifactInput = z.infer<typeof TaskRunArtifactInputSchema>;

export const TaskRunFileSchema = z.object({
  id,
  attachmentId: id.nullable(),
  filename: z.string(),
  contentType: z.string(),
  size: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  path: z.string().nullable(),
  kind: z.enum(["input", "file", "report", "export", "calendar"]),
  reportId: id.nullable(),
  revision: z.string().nullable(),
  createdAt: z.string(),
  aliases: z.array(id).optional(),
  references: z.array(z.object({ kind: z.enum(["file", "report", "export", "calendar"]), reportId: id.nullable(), revision: z.string().nullable() })).optional(),
});
export type TaskRunFile = z.infer<typeof TaskRunFileSchema>;

export const TaskRunFileSourceSchema = z.object({ serverUrl: z.string().url(), credentialScope: z.string().min(1), workspaceId: id, runId: z.uuid(), fileId: id });
export type TaskRunFileSource = z.infer<typeof TaskRunFileSourceSchema>;

export const TaskRunSchema = z.object({
  id: z.uuid(), taskId: id, workspaceId: id,
  sessionId: id.nullable(), workflowName: z.string().nullable(),
  workflowSnapshot: z.object({ path: z.string(), sha256: z.string().regex(/^[a-f0-9]{64}$/), contextPath: z.string().optional() }).nullable().optional(),
  model: z.object({ providerID: id, modelID: id }).nullable(),
  createdAt: z.string(), updatedAt: z.string(),
  createdByUserId: z.string().nullable(), orgId: z.string().nullable(),
  task: z.object({ title: z.string(), description: z.string(), projectId: z.string().nullable(), updatedAt: z.string(), assignmentNote: z.string().nullable() }),
  inputs: z.array(TaskRunFileSchema), outputs: z.array(TaskRunFileSchema),
  sessionStatus: z.enum(["pending", "created", "failed"]),
  dispatchStatus: z.enum(["pending", "draft", "sent", "failed", "unknown"]),
  associationStatus: z.enum(["pending", "linked", "failed"]),
  error: z.string().nullable(),
});
export type TaskRun = z.infer<typeof TaskRunSchema>;

export const TaskRunCreateSchema = z.object({
  id: z.uuid(), workspaceId: id,
  workflowName: z.string().min(1).max(200).nullable(),
  model: z.object({ providerID: id, modelID: id }).nullable(),
});
export type TaskRunCreate = z.infer<typeof TaskRunCreateSchema>;

export const TaskRunUpdateSchema = z.object({
  sessionId: id.optional(),
  sessionStatus: z.enum(["created", "failed"]).optional(),
  dispatchStatus: z.enum(["draft", "sent", "failed", "unknown"]).optional(),
  error: z.string().max(2000).nullable().optional(),
});
export type TaskRunUpdate = z.infer<typeof TaskRunUpdateSchema>;

/** A stable native message id lets recovery inspect the actual inbox/history. */
export function taskRunMessageId(runId: string): string {
  return `msg_task_${runId.replaceAll("-", "")}`;
}

/** Fixed trusted launch text; task prose and sender filenames come from tools. */
export function taskRunPrompt(run: Pick<TaskRun, "id" | "taskId" | "workflowName" | "workflowSnapshot" | "inputs">): string {
  return [`Run the workflow skill ${JSON.stringify(run.workflowName)} for [task ${run.taskId} via legalwork_task_get].`,
    `This is task run ${run.id}. Read legalwork_task_get first; in this session it returns the frozen task and input versions for this run.`,
    ...(run.workflowSnapshot ? [`Read the saved workflow instructions at ${run.workflowSnapshot.path}. Follow that saved package, including its relative references and templates. Its package version is ${run.workflowSnapshot.sha256}. Do not substitute later library edits.`] : []),
    ...(run.workflowSnapshot?.contextPath ? [`Read the saved matter resource context at ${run.workflowSnapshot.contextPath}. Report a change in the current matter's legal context before executing a different jurisdiction's legal rules.`] : []),
    ...(run.inputs.some(file => file.attachmentId !== null) ? [`The matter input working copies are under .legalwork/tasks/${run.taskId}/runs/${run.id}/inputs/. Read the exact recorded paths returned by legalwork_task_get.`] : []),
    "Save actual deliverables in this project's reports/ folder and attach them with legalwork_task_attach. Use legalwork_task_record_artifact for an already generated file or report; retrying that association must not generate the deliverable again. Report unread materials and unresolved facts. Do not claim an output until it exists."].join("\n\n");
}
