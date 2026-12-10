import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import { JurisdictionActivationStateSchema, JurisdictionActivationViewSchema } from "./schema.js";
import type { JurisdictionActivationKind, JurisdictionActivationState, JurisdictionActivationToggle } from "@legalwork/types/lexorder-jurisdiction-profile";
import { DEADLINE_CODE } from "../calendar/calculator-code.js";
import { DEADLINE_SKILLS } from "../calendar/deadline-rules.js";
import { deadlineSkillInstructions, ensureDeadlineSkills } from "../calendar/skills.js";
import { ApiError } from "../errors.js";
import { withFileWriteLock } from "../file-write-lock.js";
import { readPluginFolder } from "../plugin-imports.js";
import type { ReviewLibraryEntry } from "../reviews/schema.js";
import type { Actor, ServerConfig } from "../types.js";
import { exists } from "../utils.js";
import { globalSkillsDir } from "../workspace-files.js";
import { effectiveJurisdiction } from "./effective-jurisdiction.js";
import { jurisdictionProvider } from "./jurisdiction-provider.js";
import { readJson, writeJson } from "./json-store.js";
import { importReviewPacks, listReviewPacks } from "./review-packs.js";
import { alignLawDataPacks } from "./law-data/packs.js";
import { MAINLAND_JURISDICTION } from "./mainland.js";
import { lexorderSettingsPath } from "./settings-path.js";
import { bundledSkillDirectories } from "./skills-install.js";

const RecordSchema = z.object({ state: JurisdictionActivationStateSchema, digest: z.string().optional() });
const LastRunSchema = z.object({ at: z.string(), jurisdiction: z.string(), error: z.string().nullable() });
const StoredSchema = z.object({
  version: z.literal(1),
  resources: z.record(z.string(), RecordSchema),
  lastRun: LastRunSchema.nullable(),
});
type Stored = z.infer<typeof StoredSchema>;
type Item = { kind: JurisdictionActivationKind; id: string; listed: boolean };

const kinds: readonly JurisdictionActivationKind[] = ["deadlineSkills", "skills", "reviewPacks"];
/** The skill library is one per machine, so the desktop owner's practice region decides it. */
const owner: Actor = { type: "host", scope: "owner" };
const statePath = (config: ServerConfig) => lexorderSettingsPath(config, "jurisdiction-activation.json");
const hiddenSkillDir = (config: ServerConfig, name: string) => join(lexorderSettingsPath(config, "hidden-skills"), name);
const skillDir = (name: string) => join(globalSkillsDir(), name);
const recordKey = (kind: JurisdictionActivationKind, id: string) => (kind === "reviewPacks" ? "reviewPack:" : "skill:") + id;
const reviewPackPrefix = "lexorder:";

async function readState(config: ServerConfig): Promise<Stored> {
  const raw = await readJson(statePath(config));
  return raw === undefined ? { version: 1, resources: {}, lastRun: null } : StoredSchema.parse(raw);
}

/** Every resource some profile lists, marked by whether the current one does. A skill is managed once. */
async function managedItems(jurisdiction: string): Promise<Item[]> {
  const profiles = await jurisdictionProvider.profiles();
  const current = profiles.find(profile => profile.jurisdiction === jurisdiction);
  const seen = new Set<string>();
  return kinds.flatMap(kind => [...new Set(profiles.flatMap(profile => profile.practice?.[kind] ?? []))].flatMap(id => {
    if (seen.has(recordKey(kind, id))) return [];
    seen.add(recordKey(kind, id));
    return [{ kind, id, listed: (current?.practice?.[kind] ?? []).includes(id) }];
  }));
}

function filesDigest(files: Iterable<readonly [string, Uint8Array | string]>): string {
  const hash = createHash("sha256");
  for (const [path, bytes] of [...files].sort(([a], [b]) => a.localeCompare(b))) hash.update(path + "\0").update(bytes).update("\0");
  return hash.digest("hex");
}

async function directoryDigest(root: string): Promise<string | null> {
  if (!await exists(root)) return null;
  return filesDigest([...await readPluginFolder(root)].map(([path, file]) => [path, file.bytes] as const));
}

/** The digest of what showSkill installs: the upstream generated deadline skill or the shipped folder. */
async function originalSkillDigest(name: string): Promise<string | null> {
  const deadline = DEADLINE_SKILLS.find(skill => skill.name === name);
  if (deadline) return filesDigest([["SKILL.md", deadlineSkillInstructions(deadline)], ["calculate.mjs", DEADLINE_CODE]]);
  const source = (await bundledSkillDirectories()).find(entry => entry.name === name);
  return source ? directoryDigest(source.directory) : null;
}

async function moveDirectory(from: string, to: string) {
  await rm(to, { recursive: true, force: true });
  await mkdir(dirname(to), { recursive: true });
  try { await rename(from, to); }
  catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "EXDEV") throw error;
    await cp(from, to, { recursive: true });
    await rm(from, { recursive: true, force: true });
  }
}

/** Restore a hidden copy, or install the shipped original. Discovery sees the folder only once it is complete. */
async function showSkill(config: ServerConfig, name: string) {
  const destination = skillDir(name);
  if (await exists(destination)) return;
  const hidden = hiddenSkillDir(config, name);
  if (await exists(hidden)) return moveDirectory(hidden, destination);
  await mkdir(globalSkillsDir(), { recursive: true });
  const staging = await mkdtemp(join(dirname(globalSkillsDir()), ".lexorder-skill-"));
  try {
    const folder = join(staging, name);
    const deadline = DEADLINE_SKILLS.find(skill => skill.name === name);
    if (deadline) {
      await mkdir(folder);
      await writeFile(join(folder, "calculate.mjs"), DEADLINE_CODE);
      await writeFile(join(folder, "SKILL.md"), deadlineSkillInstructions(deadline));
    } else {
      const source = (await bundledSkillDirectories()).find(entry => entry.name === name);
      if (!source) throw new ApiError(404, "lexorder_skill_not_found", `找不到随包技能 ${name}。`);
      await cp(source.directory, folder, { recursive: true });
    }
    await rename(folder, destination);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

/** A matter's forum decides its deadline rules, so a deadline skill the practice region hides is shown again when a matter needs it. */
export async function showDeadlineSkill(config: ServerConfig, name: string) {
  if (config.readOnly || !DEADLINE_SKILLS.some(skill => skill.name === name)) return;
  await withFileWriteLock(statePath(config), () => showSkill(config, name));
}

/** Hiding moves the folder out of the skill library; showing moves it back, edits included. */
async function hideSkill(config: ServerConfig, name: string) {
  if (await exists(skillDir(name))) await moveDirectory(skillDir(name), hiddenSkillDir(config, name));
}

type PackState = Awaited<ReturnType<typeof listReviewPacks>>["packs"][number]["state"];
const packInstalled = (state: PackState | undefined) => state !== undefined && state !== "available" && state !== "removed";

/**
 * Bring the skill library and review packs in line with the owner's effective jurisdiction.
 * Only resources recorded as auto-* are installed, hidden or shown; user choices and unrecorded resources stay as they are,
 * except an unrecorded skill identical to its shipped original, which is adopted as auto-enabled.
 * A failure is logged and kept for the settings page; it never fails the caller.
 */
export async function alignJurisdictionActivation(config: ServerConfig): Promise<void> {
  if (config.readOnly) return;
  const path = statePath(config);
  let jurisdiction = "";
  try {
    await withFileWriteLock(path, async () => {
      jurisdiction = (await effectiveJurisdiction(config, owner)).jurisdiction;
      const stored = await readState(config);
      const save = () => writeJson(path, stored);
      const set = async (kind: JurisdictionActivationKind, id: string, state: JurisdictionActivationState, digest?: string | null) => {
        stored.resources[recordKey(kind, id)] = { state, ...(digest ? { digest } : {}) };
        await save();
      };
      await ensureDeadlineSkills();
      const packs = new Map((await listReviewPacks(config)).packs.map(pack => [pack.id, pack.state]));
      for (const { kind, id, listed } of await managedItems(jurisdiction)) {
        const key = recordKey(kind, id);
        if (kind === "reviewPacks") {
          const state = packs.get(id);
          if (state === undefined) continue;
          let record = stored.resources[key]?.state;
          if (record === "auto-enabled" && state === "removed") await set(kind, id, record = "user-hidden");
          if (record?.startsWith("user-")) continue;
          if (listed && record === undefined && state === "available") {
            await importReviewPacks(config, { packId: id });
            await set(kind, id, "auto-enabled");
          } else if (listed && record === "auto-hidden") await set(kind, id, "auto-enabled");
          else if (!listed && record === "auto-enabled") await set(kind, id, "auto-hidden");
          continue;
        }
        const present = await exists(skillDir(id));
        // An unrecorded skill identical to its shipped original is managed as installed automatically; any difference keeps it the user's.
        if (!stored.resources[key] && present) {
          const digest = await directoryDigest(skillDir(id));
          if (digest !== null && digest === await originalSkillDigest(id)) await set(kind, id, "auto-enabled", digest);
        }
        const record = stored.resources[key];
        // A deleted, edited or manually reinstalled skill is the user's from then on.
        if (record?.state === "auto-enabled" && !present) { await set(kind, id, "user-hidden"); continue; }
        if (record?.state === "auto-enabled" && record.digest !== await directoryDigest(skillDir(id))) { await set(kind, id, "user-enabled"); continue; }
        if (record?.state === "auto-hidden" && present) { await set(kind, id, "user-enabled"); continue; }
        if (record?.state.startsWith("user-")) continue;
        if (listed && !present && (record === undefined || record.state === "auto-hidden")) {
          await showSkill(config, id);
          await set(kind, id, "auto-enabled", await directoryDigest(skillDir(id)));
        } else if (!listed && present && record?.state === "auto-enabled") {
          await hideSkill(config, id);
          await set(kind, id, "auto-hidden");
        }
      }
      stored.lastRun = { at: new Date().toISOString(), jurisdiction, error: null };
      await save();
    });
    // Mainland practice also installs the suggested provinces' local regulations once national statutes are there.
    if (jurisdiction === MAINLAND_JURISDICTION) await alignLawDataPacks(config);
  } catch (error) {
    console.warn("[lexorder] Jurisdiction resource alignment failed", error);
    const message = error instanceof Error ? error.message : String(error);
    await withFileWriteLock(path, async () => {
      const stored = await readState(config);
      stored.lastRun = { at: new Date().toISOString(), jurisdiction, error: message };
      await writeJson(path, stored);
    }).catch(saveError => console.warn("[lexorder] Jurisdiction alignment status not saved", saveError));
  }
}

export async function readJurisdictionActivation(config: ServerConfig) {
  const { jurisdiction } = await effectiveJurisdiction(config, owner);
  const [stored, items, packs] = await Promise.all([readState(config), managedItems(jurisdiction), listReviewPacks(config)]);
  const packStates = new Map(packs.packs.map(pack => [pack.id, pack.state]));
  return JurisdictionActivationViewSchema.parse({
    jurisdiction, lastRun: stored.lastRun, writable: !config.readOnly,
    items: await Promise.all(items.map(async item => {
      const state = stored.resources[recordKey(item.kind, item.id)]?.state ?? null;
      const visible = item.kind === "reviewPacks"
        ? packInstalled(packStates.get(item.id)) && !state?.endsWith("-hidden")
        : await exists(skillDir(item.id));
      return { ...item, visible, state };
    })),
  });
}

/** A choice made here is the user's: alignment leaves it alone from then on. */
export async function setJurisdictionActivation(config: ServerConfig, toggle: JurisdictionActivationToggle) {
  if (config.readOnly) throw new ApiError(403, "read_only", "服务器为只读，无法显示或隐藏地区内容。");
  const { jurisdiction } = await effectiveJurisdiction(config, owner);
  const item = (await managedItems(jurisdiction)).find(candidate =>
    recordKey(candidate.kind, candidate.id) === recordKey(toggle.kind, toggle.id));
  if (!item) throw new ApiError(404, "lexorder_activation_unknown", "找不到这项地区内容。");
  const path = statePath(config);
  await withFileWriteLock(path, async () => {
    const stored = await readState(config);
    if (item.kind === "reviewPacks") {
      const state = (await listReviewPacks(config)).packs.find(pack => pack.id === item.id)?.state;
      if (toggle.visible && !packInstalled(state)) await importReviewPacks(config, { packId: item.id });
    } else if (toggle.visible) await showSkill(config, item.id);
    else await hideSkill(config, item.id);
    stored.resources[recordKey(item.kind, item.id)] = { state: toggle.visible ? "user-enabled" : "user-hidden" };
    await writeJson(path, stored);
  });
  return readJurisdictionActivation(config);
}

/** Review packs hidden for this jurisdiction stay in the library and are only left out of its list. */
export async function reviewLibraryEntryVisible(config: ServerConfig): Promise<(entry: ReviewLibraryEntry) => boolean> {
  const hidden = new Set(Object.entries((await readState(config)).resources)
    .filter(([key, record]) => key.startsWith("reviewPack:") && record.state.endsWith("-hidden"))
    .map(([key]) => key.slice("reviewPack:".length)));
  return entry => !(entry.source === "personal" && entry.hubItemId?.startsWith(reviewPackPrefix)
    && hidden.has(entry.hubItemId.slice(reviewPackPrefix.length).split("@")[0] ?? ""));
}

/** An explicit import from the review pack page is the user's choice to show the pack. */
export async function recordReviewPackImport(config: ServerConfig, packId: string) {
  const path = statePath(config);
  await withFileWriteLock(path, async () => {
    const stored = await readState(config);
    if (!stored.resources[recordKey("reviewPacks", packId)]) return;
    stored.resources[recordKey("reviewPacks", packId)] = { state: "user-enabled" };
    await writeJson(path, stored);
  });
}
