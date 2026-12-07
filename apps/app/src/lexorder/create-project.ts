import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { CreateProjectInput } from "@/react-app/domains/workspace/create-project-modal";
import { initializeCreatedProjectLegalContext } from "./legal-context-client";
import { resolveWorkspaceListSelectedId } from "@/app/lib/desktop";

type CreatedProjectList = Awaited<ReturnType<LegalworkServerClient["createLocalWorkspace"]>>;
export type PendingCreatedProject = { connection: string; list: CreatedProjectList } | null;

export class ProjectLegalContextPendingError extends Error {
  constructor(readonly workspaceId: string, cause: unknown) {
    super("The project is saved; retry to finish its legal context.", { cause });
  }
}

/** Keep the successful creation receipt while retrying the independently saved legal context. */
export async function createProjectWithLegalContext(
  client: LegalworkServerClient, input: CreateProjectInput, pending: { current: PendingCreatedProject },
) {
  const connection = JSON.stringify([client.baseUrl, client.credentialScope]);
  const { legalContext, ...createInput } = input;
  const retained = pending.current?.connection === connection ? pending.current : null;
  const list = retained?.list ?? await client.createLocalWorkspace({ ...createInput, preset: "starter" });
  pending.current = { connection, list };
  const id = resolveWorkspaceListSelectedId(list);
  if (!id || !list.workspaces.some(workspace => workspace.id === id)) throw new Error("Created project is missing from the response.");
  try { await initializeCreatedProjectLegalContext(client, id, legalContext); }
  catch (error) { throw new ProjectLegalContextPendingError(id, error); }
  pending.current = null;
  return list;
}
