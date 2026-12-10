import { announceSyncChange } from "../../app-sync-events.js";
import type { ServerConfig } from "../../types.js";

const clears = new Set<() => void>();

/** Registers a cache of law data (statute text, case indexes, practice files) to drop when installed data changes. */
export function onLawDataChange(clear: () => void): void {
  clears.add(clear);
}

/** After a pack was installed, updated or removed: drop every registered cache and tell the app windows to re-read. */
export function lawDataChanged(config: ServerConfig): void {
  for (const clear of clears) clear();
  announceSyncChange(config, "lawData");
}
