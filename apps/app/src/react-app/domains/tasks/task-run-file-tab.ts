import type { TaskRun, TaskRunFile } from "@legalwork/types/task-runs";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { classifyOpenTarget } from "../session/artifacts/open-target";
import type { ArtifactPanelTab } from "../session/panel/panel-tab-store";

/** A read-only server reference, with no downloaded file or credential persisted. */
export function taskRunFileTab(client: Pick<LegalworkServerClient, "baseUrl" | "credentialScope">, run: TaskRun, file: TaskRunFile): ArtifactPanelTab {
  return { id: `task-run:${client.credentialScope}:${run.id}:${file.id}`, type: "artifact", label: file.filename,
    value: `task-run://${run.id}/${file.id}/${encodeURIComponent(file.filename)}`, preview: classifyOpenTarget(file.filename, "file"), size: file.size,
    taskRunSource: { serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId: run.workspaceId, runId: run.id, fileId: file.id } };
}
