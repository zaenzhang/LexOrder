import { createHash } from "node:crypto";
import { basename, join } from "node:path";
import { z } from "zod";
import { announceSyncChange } from "../app-sync-events.js";
import { ApiError } from "../errors.js";
import { withFileWriteLock } from "../file-write-lock.js";
import type { Actor, ServerConfig } from "../types.js";
import { readJson, writeJson } from "./json-store.js";
import {
  DEFAULT_LEGAL_JURISDICTION, type LexorderOrgDefaults,
} from "./org-defaults-schema.js";
import {
  PersonalLegalPreferenceUpdateSchema, PersonalLegalPreferenceViewSchema,
  type PersonalLegalPreferenceUpdate, type PersonalLegalPreferenceView,
} from "./personal-preferences-schema.js";
import { lexorderSettingsPath } from "./settings-path.js";

const StoredPreferenceSchema = z.strictObject({
  version: z.literal(1),
  forum: PersonalLegalPreferenceUpdateSchema.shape.forum,
  hasOwnForum: z.boolean(),
  revision: z.number().int().nonnegative().safe(),
});
type StoredPreference = z.infer<typeof StoredPreferenceSchema>;
const emptyPreference: StoredPreference = { version: 1, forum: null, hasOwnForum: false, revision: 0 };

/** The authenticated host owns this server profile, independent of rotating tokens. */
export function isLocalPreferenceOwner(actor: Actor | undefined): boolean {
  return actor?.type === "host" && actor.scope === "owner";
}

/**
 * Whose preference a request reads. The host owner keeps "local-owner"; a remote member is keyed by the
 * self-declared x-legalwork-client-id. That key is a convenience for a region preference, not a security boundary.
 */
export function preferenceKey(actor: Actor | undefined): string | null {
  if (isLocalPreferenceOwner(actor)) return "local-owner";
  const clientId = actor?.type === "remote" ? actor.clientId?.trim() : undefined;
  return clientId ? "member-" + createHash("sha256").update(clientId).digest("hex").slice(0, 32) : null;
}

/** Distinct configuration files in one directory must not share a personal setting. */
export function personalLegalPreferencePath(config: Pick<ServerConfig, "configPath">, key = "local-owner"): string {
  return join(lexorderSettingsPath(config, "personal-preferences"), basename(config.configPath || "default"), key + ".json");
}

async function readStoredPreference(config: Pick<ServerConfig, "configPath">, key: string): Promise<StoredPreference> {
  try {
    const stored = await readJson(personalLegalPreferencePath(config, key));
    return stored === undefined ? emptyPreference : StoredPreferenceSchema.parse(stored);
  } catch {
    throw new ApiError(503, "lexorder_personal_preferences_unavailable", "无法读取常用办案地区，请检查服务器设置存储后重试。");
  }
}

function preferenceView(
  config: Pick<ServerConfig, "readOnly">, actor: Actor | undefined,
  organization: LexorderOrgDefaults | null, stored: StoredPreference,
): PersonalLegalPreferenceView {
  const personal = preferenceKey(actor) !== null;
  const own = personal && stored.hasOwnForum;
  const organizationForum = organization?.forum;
  return PersonalLegalPreferenceViewSchema.parse({
    forum: own ? stored.forum : organizationForum === undefined ? DEFAULT_LEGAL_JURISDICTION : organizationForum,
    hasOwnForum: own,
    source: own ? "personal" : organizationForum === undefined ? "product" : "organization",
    revision: personal ? stored.revision : 0,
    writable: personal && !config.readOnly,
    reason: !personal
      ? "当前连接未提供可验证的个人身份，暂使用律所或发行默认；个人设置请在本机桌面中保存。"
      : config.readOnly ? "当前服务器为只读，无法保存常用办案地区。" : null,
  });
}

export async function readPersonalLegalPreference(
  config: ServerConfig, actor: Actor | undefined, organization: LexorderOrgDefaults | null,
): Promise<PersonalLegalPreferenceView> {
  // Each member reads only its own key; requests without one use the firm or product default.
  const key = preferenceKey(actor);
  const stored = key ? await readStoredPreference(config, key) : emptyPreference;
  return preferenceView(config, actor, organization, stored);
}

export async function writePersonalLegalPreference(
  config: ServerConfig, actor: Actor | undefined, input: PersonalLegalPreferenceUpdate,
  organization: LexorderOrgDefaults | null,
): Promise<PersonalLegalPreferenceView> {
  const key = preferenceKey(actor);
  if (!key) throw new ApiError(403, "lexorder_personal_identity_required",
    "当前连接未提供可验证的个人身份，无法保存个人常用办案地区。请在本机桌面中设置。");
  if (config.readOnly) throw new ApiError(403, "read_only", "当前服务器为只读，无法保存常用办案地区。");
  const choice = PersonalLegalPreferenceUpdateSchema.parse(input);
  return withFileWriteLock(personalLegalPreferencePath(config, key), async () => {
    const current = await readStoredPreference(config, key);
    if (choice.expectedRevision !== current.revision) throw new ApiError(409, "lexorder_personal_preferences_conflict",
      "常用办案地区已在另一窗口更新，请刷新后再保存。", { revision: current.revision });
    const forum = choice.hasOwnForum ? choice.forum : null;
    if (current.hasOwnForum === choice.hasOwnForum && current.forum === forum) return preferenceView(config, actor, organization, current);
    const saved = StoredPreferenceSchema.parse({ version: 1, forum, hasOwnForum: choice.hasOwnForum, revision: current.revision + 1 });
    try { await writeJson(personalLegalPreferencePath(config, key), saved); }
    catch { throw new ApiError(503, "lexorder_personal_preferences_save_failed", "常用办案地区未保存，请检查服务器设置存储后重试。"); }
    announceSyncChange(config, "policy");
    return preferenceView(config, actor, organization, saved);
  });
}
