import { createHash } from "node:crypto";
import { readFile, access } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { z } from "zod";
import { JurisdictionPracticeSchema } from "@legalwork/types/lexorder-jurisdiction-profile";
import { ApiError } from "../errors.js";
import { readLegalContext } from "./legal-context-store.js";
import { caseJurisdictions, normalizeJurisdictionCode } from "./multi-jurisdiction-schema.js";
import {
  JurisdictionResourceSnapshotSchema,
  type JurisdictionPurpose, type JurisdictionResourceSnapshot,
} from "./resource-catalog-schema.js";
import { lexorderResources, practiceData } from "./resources.js";
import type { LegalContext } from "./schema.js";
import type { ServerConfig } from "../types.js";
import { lexorderSettingsPath } from "./settings-path.js";
import { statuteSources } from "./statute-sources/registry.js";
import { installedLawData } from "./law-data/packs.js";
import { MAINLAND_JURISDICTION } from "./mainland.js";

const resourceKindSchema = z.enum([
  "profile", "statutes", "templates", "styles", "reviewPacks", "skills", "researchSources",
  "deadlineRules", "calendars", "courts", "causes", "regions", "invoiceTemplates", "citationProfiles",
  "researchWiki",
]);
export type JurisdictionResourceKind = z.infer<typeof resourceKindSchema>;
const relativeResourcePath = z.string().min(1).refine(value =>
  !value.includes("\\") && !value.includes(":") && !value.startsWith("/")
  && value.split("/").every(part => part.length > 0 && part !== "." && part !== ".."),
);
const profileSchema = z.strictObject({
  jurisdiction: z.string().min(1),
  family: z.enum(["civil-law", "common-law", "mixed", "supranational"]).optional(),
  defaultLanguage: z.string().min(1).optional(),
  engineProfileId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  deadlineSkill: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  citationAdapter: z.enum(["cn-statutes", "format-only"]).optional(),
  timeZone: z.string().min(1).optional(),
  practice: JurisdictionPracticeSchema.optional(),
  resources: z.partialRecord(resourceKindSchema, relativeResourcePath),
});
const registrySchema = z.strictObject({
  schemaVersion: z.literal(1), version: z.string().min(1), profiles: z.array(profileSchema),
}).superRefine((value, ctx) => {
  const seen = new Set<string>();
  for (const profile of value.profiles) {
    const code = normalizeJurisdictionCode(profile.jurisdiction);
    if (profile.jurisdiction !== code || seen.has(code)) ctx.addIssue({
      code: "custom", message: "Jurisdiction resource identifiers must be canonical and unique.",
    });
    seen.add(code);
  }
});
type Registry = z.infer<typeof registrySchema>;
type Profile = z.infer<typeof profileSchema>;
export type JurisdictionResolution = {
  root: string;
  context: LegalContext | null;
  workspaceId: string | null;
  purpose: JurisdictionPurpose;
  jurisdictions: string[];
  profiles: Profile[];
  registryVersion: string;
  registrySha256: string;
  revision: string;
  userStatutes?: { jurisdiction: string; path: string; sourceId: string }[];
};

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/** Instance resources may be shared; case state is resolved afresh for each operation. */
export class JurisdictionProvider {
  constructor(private readonly resourceRoot?: string) {}

  private async registry(): Promise<{ root: string; registry: Registry; registrySha256: string }> {
    const root = resolve(this.resourceRoot ?? lexorderResources());
    try {
      const bytes = await readFile(join(root, "jurisdictions", "index.json"), "utf8");
      return { root, registry: registrySchema.parse(JSON.parse(bytes)), registrySha256: digest(bytes) };
    } catch (error) {
      throw new ApiError(500, "lexorder_jurisdiction_registry", "法域资源目录无法读取，请检查完整安装的资源。", {
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private resolve(
    loaded: Awaited<ReturnType<JurisdictionProvider["registry"]>>,
    jurisdictions: readonly string[], purpose: JurisdictionPurpose,
    context: LegalContext | null, workspaceId: string | null,
  ): JurisdictionResolution {
    const codes = [...new Set(jurisdictions.map(normalizeJurisdictionCode))];
    const profiles = codes.flatMap(code => loaded.registry.profiles.filter(profile => profile.jurisdiction === code));
    const revision = digest(JSON.stringify([
      loaded.registrySha256, purpose, workspaceId, codes, context,
    ]));
    return { root: loaded.root, context, workspaceId, purpose, jurisdictions: codes, profiles,
      registryVersion: loaded.registry.version, registrySha256: loaded.registrySha256, revision };
  }

  /** Registered profiles, in registry order, for reading practice settings. */
  async profiles(): Promise<readonly Profile[]> {
    return (await this.registry()).registry.profiles;
  }

  async withUserStatutes<T extends JurisdictionResolution>(scope: T, config: Pick<ServerConfig, "configPath"> = {}): Promise<T> {
    const root = lexorderSettingsPath(config, "statutes");
    const userStatutes = await Promise.all(statuteSources.filter(source => scope.jurisdictions.includes(source.jurisdiction)).map(async source => {
      const path = join(root, source.id);
      try {
        await access(join(path, "index.json"));
        return [{ jurisdiction: source.jurisdiction, path, sourceId: source.id }];
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
        throw error;
      }
    }));
    // Release packs (national, then provinces) come before older JSON imports, so their versions win duplicates.
    const packs = scope.jurisdictions.includes(MAINLAND_JURISDICTION) ? (await installedLawData(config, "statutes"))
      .map(pack => ({ jurisdiction: MAINLAND_JURISDICTION, path: pack.path, sourceId: pack.id })) : [];
    return { ...scope, userStatutes: [...packs, ...userStatutes.flat()] };
  }

  async forSelection(jurisdictions: readonly string[], all = false, config?: Pick<ServerConfig, "configPath">): Promise<JurisdictionResolution> {
    const loaded = await this.registry();
    return this.withUserStatutes(this.resolve(loaded, all ? loaded.registry.profiles.map(profile => profile.jurisdiction) : jurisdictions,
      "reference", null, null), config);
  }

  async forContext(
    context: LegalContext, purpose: JurisdictionPurpose = "reference", workspaceId: string | null = null,
    config?: Pick<ServerConfig, "configPath">,
  ): Promise<JurisdictionResolution & { context: LegalContext }> {
    const jurisdictions = purpose === "procedure" ? context.forum ? [context.forum] : []
      : purpose === "governing-law" ? context.governingLaw : caseJurisdictions(context);
    return this.withUserStatutes({ ...this.resolve(await this.registry(), jurisdictions, purpose, context, workspaceId), context }, config);
  }

  async forWorkspace(
    workspace: { path: string; id?: string }, purpose: JurisdictionPurpose = "reference",
    config?: Pick<ServerConfig, "configPath">,
  ): Promise<JurisdictionResolution & { context: LegalContext }> {
    return this.forContext(await readLegalContext(workspace.path), purpose, workspace.id ?? null, config);
  }

  resources(scope: JurisdictionResolution, kind: JurisdictionResourceKind) {
    const bundled = scope.profiles.flatMap(profile => {
      const location = profile.resources[kind];
      if (!location) return [];
      // "law-data/<jurisdiction>/…" is that jurisdiction's practice pack, which a downloaded version may replace.
      const [, pack, inside] = /^law-data\/([^/]+)\/(.+)$/u.exec(location) ?? [];
      // A scope resolved against another root (a test fixture) keeps its own law-data folder.
      const root = !pack ? scope.root : scope.root === resolve(lexorderResources()) ? practiceData(pack) : resolve(scope.root, "law-data", pack);
      const path = resolve(root, inside ?? location), child = relative(root, path);
      if (!child || child.startsWith("..") || isAbsolute(child)) {
        throw new ApiError(500, "lexorder_jurisdiction_resource_path", "法域资源路径超出安装目录。");
      }
      return [{ jurisdiction: profile.jurisdiction, path }];
    });
    return [...bundled, ...(kind === "statutes" ? scope.userStatutes ?? [] : [])];
  }

  resourcePath(scope: JurisdictionResolution, kind: JurisdictionResourceKind): string {
    const paths = [...new Set(this.resources(scope, kind).map(resource => resource.path))];
    if (paths.length !== 1) throw new ApiError(422, "lexorder_jurisdiction_resource_unavailable",
      "本次法域没有唯一可用的此类资源，请核对案件资料及已安装的资源。", { kind, jurisdictions: scope.jurisdictions });
    return paths[0];
  }

  snapshot(scope: JurisdictionResolution): JurisdictionResourceSnapshot {
    return JurisdictionResourceSnapshotSchema.parse({
      version: 1, registryVersion: scope.registryVersion, registrySha256: scope.registrySha256,
      revision: scope.revision, purpose: scope.purpose, workspaceId: scope.workspaceId,
      context: scope.context, contextUpdatedAt: scope.context?.history.at(-1)?.at ?? null,
      jurisdictions: scope.jurisdictions,
      profiles: scope.profiles.map(profile => ({
        jurisdiction: profile.jurisdiction, family: profile.family ?? null,
        defaultLanguage: profile.defaultLanguage ?? null, engineProfileId: profile.engineProfileId ?? null,
        deadlineSkill: profile.deadlineSkill ?? null, timeZone: profile.timeZone ?? null,
        resourceKinds: Object.keys(profile.resources),
      })),
    });
  }
}

export const jurisdictionProvider = new JurisdictionProvider();
