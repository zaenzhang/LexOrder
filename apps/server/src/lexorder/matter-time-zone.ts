import type { Actor, ServerConfig } from "../types.js";
import { effectiveJurisdictionProfile } from "./effective-jurisdiction.js";
import { DEFAULT_TIME_ZONE, isUsableTimeZone } from "./local-time.js";

/** The matter jurisdiction's time zone, or Beijing time when the jurisdiction does not name one. */
export async function matterTimeZone(config: ServerConfig, actor: Actor | undefined, workspace: { path: string }): Promise<string> {
  const { timeZone } = await effectiveJurisdictionProfile(config, actor, workspace);
  return timeZone && isUsableTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
}
