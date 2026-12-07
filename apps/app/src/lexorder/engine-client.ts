import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import type { LexorderEngineSettings, LexorderEngineStatus } from "@legalwork/types/lexorder-engine";

export const engineStatusQueryPrefix = (client: LegalworkServerClient) =>
  ["lexorder-engine-status", client.baseUrl, client.credentialScope];

export const engineStatusQueryKey = (client: LegalworkServerClient, workspaceId: string) =>
  [...engineStatusQueryPrefix(client), workspaceId];

const workspaceEnginePath = (workspaceId: string) =>
  "/workspaces/" + encodeURIComponent(workspaceId) + "/engine";

export const getEngineStatus = (client: LegalworkServerClient, workspaceId: string, signal?: AbortSignal) =>
  client.lexorder<LexorderEngineStatus>(workspaceEnginePath(workspaceId) + "/status", { signal });

export const saveEngineSettings = (client: LegalworkServerClient, enabled: boolean) =>
  client.lexorder<LexorderEngineSettings>("/engine/settings", { method: "PUT", body: { enabled }, timeoutMs: 180_000 });

export const rebuildEngineCase = (client: LegalworkServerClient, workspaceId: string) =>
  client.lexorder<LexorderEngineStatus>(workspaceEnginePath(workspaceId) + "/rebuild", { method: "POST", body: {} });