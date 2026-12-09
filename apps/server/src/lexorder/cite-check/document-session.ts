import { z } from "zod";
import { createEngineClient, workspaceEngineLocation } from "../../engine-client.js";
import type { ServerConfig, WorkspaceInfo } from "../../types.js";

export const CitationDocumentSessionInputSchema = z.strictObject({ title: z.string().trim().min(1).max(200) });

/** A document check uses a normal project chat, created without navigating away from the document. */
export async function createCitationDocumentSession(config: ServerConfig, workspace: WorkspaceInfo, title: string) {
  const session = await createEngineClient(config, workspace).session.create({ title, location: workspaceEngineLocation(workspace) });
  return { sessionId: session.id };
}
