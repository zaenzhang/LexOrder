import { closeAssistantProactivityStore } from "./assistant-proactivity-store.js";
import { stopNativeLinkSync } from "./back-office/native-links.js";
import { closeBackOfficeStore } from "./back-office/store.js";
import { stopBackOfficeSync } from "./back-office/sync.js";
import { closeCalendarStore } from "./calendar/store.js";
import { closeCloudPluginConfig } from "./cloud-plugins.js";
import { closeEigenweltConnection } from "./eigenwelt-connection-store.js";
import { closeFirmHubRuntime } from "./firm-hub.js";
import { closeMirrorStore } from "./legal-storage/mirror-engine.js";
import { closeLegalworkWorkspaceConfig } from "./legalwork-workspace-config-store.js";
import { closeOrgPolicyRuntime } from "./org-policy.js";
import { stopProjectSyncBackground } from "./project-sync.js";
import { closeProjectSyncStore } from "./project-sync-store.js";
import { closeRuntimeOpencodeConfig } from "./runtime-opencode-config-store.js";
import { stopTaskSync } from "./task-sync.js";
import { closeTaskStore } from "./task-store.js";
import type { ServerConfig } from "./types.js";

/**
 * Final profile shutdown. Stop its listeners, request handlers and owned workers
 * first; no caller may retain a store for use after this boundary. Cached owners
 * are closed only when already opened for this profile, then evicted for restart.
 * Call before restoring runtime path environment variables or deleting files.
 */
export async function closeRuntimeProfileStorage(config: ServerConfig): Promise<void> {
  await Promise.all([stopTaskSync(config), stopProjectSyncBackground(config), closeFirmHubRuntime(config)]);
  await closeOrgPolicyRuntime(config);
  await stopBackOfficeSync(config);
  await stopNativeLinkSync(config);
  await closeAssistantProactivityStore(config);
  await closeCalendarStore(config);
  await closeMirrorStore(config);
  await closeTaskStore(config);
  await closeProjectSyncStore(config);
  await closeBackOfficeStore(config);
  await closeCloudPluginConfig(config);
  await closeLegalworkWorkspaceConfig(config);
  await closeEigenweltConnection(config);
  await closeRuntimeOpencodeConfig(config);
}
