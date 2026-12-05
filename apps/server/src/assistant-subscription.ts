import type { ServerConfig } from "./types.js";

// The Assistant needs no subscription in this build. The gates stay as no-ops so
// upstream call sites merge cleanly.
export async function assistantSubscriptionAvailable(_config: ServerConfig) {
  return true;
}

export async function requireAssistantSubscription(_config: ServerConfig) {}

export async function requireAssistantWorkspaceSubscription(_config: ServerConfig, _workspaceId: string) {}

export function assistantRouteRequiresSubscription(_method: string, _path: string) {
  return false;
}
