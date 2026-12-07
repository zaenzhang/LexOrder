import type { WorkspaceInfo } from "../types.js";
import { readLegalContext } from "../lexorder/legal-context-store.js";
import { DEFAULT_CALENDAR_TIME_ZONE } from "./schema.js";

/** Only an omitted input uses the current matter context or the distribution default. */
export async function calendarDefaultTimeZone(workspace?: Pick<WorkspaceInfo, "path">): Promise<string> {
  if (!workspace) return DEFAULT_CALENDAR_TIME_ZONE;
  const { forum } = await readLegalContext(workspace.path);
  return forum === "cn-hk" ? "Asia/Hong_Kong" : DEFAULT_CALENDAR_TIME_ZONE;
}
