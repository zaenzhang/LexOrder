import { JurisdictionProfileViewSchema } from "./schema.js";
import type { JurisdictionPractice, JurisdictionProfileView } from "@legalwork/types/lexorder-jurisdiction-profile";
import type { Actor, ServerConfig } from "../types.js";
import { jurisdictionProvider } from "./jurisdiction-provider.js";
import { readLegalContext } from "./legal-context-store.js";
import { MAINLAND_JURISDICTION } from "./mainland.js";
import { readLexorderOrgDefaults } from "./org-defaults.js";
import { readPersonalLegalPreference } from "./personal-preferences.js";

type Source = JurisdictionProfileView["source"];

/**
 * The one place that decides which jurisdiction applies outside explicit user choices:
 * the matter's forum, then the member's practice region, then the firm default, then cn-mainland.
 */
export async function effectiveJurisdiction(
  config: ServerConfig, actor: Actor | undefined, workspace?: { path: string },
): Promise<{ jurisdiction: string; source: Source }> {
  const forum = workspace ? (await readLegalContext(workspace.path)).forum : null;
  if (forum) return { jurisdiction: forum, source: "matter" };
  const organization = (await readLexorderOrgDefaults(config)).context;
  const preference = await readPersonalLegalPreference(config, actor, organization);
  if (preference.forum) return { jurisdiction: preference.forum, source: preference.source };
  return { jurisdiction: MAINLAND_JURISDICTION, source: "product" };
}

type ListKey = Exclude<keyof JurisdictionPractice, "matterTemplate">;
const keys: readonly ListKey[] = [
  "reviewPacks", "deadlineSkills", "skills", "researchSources", "documentStyles", "homeStarters", "projectEntries",
];

/** The profile of one jurisdiction, plus what other profiles enable that it hides. */
export async function jurisdictionProfileView(jurisdiction: string, source: Source): Promise<JurisdictionProfileView> {
  const profiles = await jurisdictionProvider.profiles();
  const current = profiles.find(profile => profile.jurisdiction === jurisdiction);
  const practice = current?.practice ?? {};
  const hidden = Object.fromEntries(keys.flatMap(key => {
    const shown = new Set(practice[key]);
    const others = [...new Set(profiles.flatMap(profile => profile.practice?.[key] ?? []))]
      .filter(item => !shown.has(item));
    return others.length ? [[key, others]] : [];
  }));
  return JurisdictionProfileViewSchema.parse({
    jurisdiction, source, timeZone: current?.timeZone ?? null, practice, hidden,
  });
}

export async function effectiveJurisdictionProfile(config: ServerConfig, actor: Actor | undefined, workspace?: { path: string }) {
  const { jurisdiction, source } = await effectiveJurisdiction(config, actor, workspace);
  return jurisdictionProfileView(jurisdiction, source);
}
