import { z } from "zod";
import { LegalContextSchema } from "./lexorder-legal-context.js";

export const JurisdictionPurposeSchema = z.enum(["reference", "procedure", "governing-law", "citation"]);
export type JurisdictionPurpose = z.infer<typeof JurisdictionPurposeSchema>;
export const JurisdictionResourceSnapshotSchema = z.object({
  version: z.literal(1),
  registryVersion: z.string(),
  registrySha256: z.string().regex(/^[a-f0-9]{64}$/),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
  purpose: JurisdictionPurposeSchema,
  workspaceId: z.string().nullable(),
  context: LegalContextSchema.pick({
    forum: true, forumDetails: true, governingLaw: true, comparative: true, asOf: true,
  }).nullable(),
  contextUpdatedAt: z.string().nullable(),
  jurisdictions: z.array(z.string()),
  profiles: z.array(z.object({
    jurisdiction: z.string(),
    family: z.string().nullable(),
    defaultLanguage: z.string().nullable(),
    engineProfileId: z.string().nullable(),
    deadlineSkill: z.string().nullable(),
    timeZone: z.string().nullable(),
    resourceKinds: z.array(z.string()),
  })),
});
export type JurisdictionResourceSnapshot = z.infer<typeof JurisdictionResourceSnapshotSchema>;

const capability = z.enum(["verified", "documented", "unverified", "unavailable", "login-required"]);
export const RegionalResearchSourceSchema = z.object({
  id: z.string(), name: z.string(), jurisdictions: z.array(z.string()),
  category: z.enum(["official-free", "official-login", "commercial"]),
  region: z.string().optional(), url: z.url(), requiresLogin: z.boolean(),
  providerId: z.string().optional(), verifiedOn: z.string(),
  capabilities: z.object({ open: capability, search: capability, fullText: capability }),
  notes: z.string(),
});
export const RegionalResourceCatalogSchema = z.object({
  resourceScope: JurisdictionResourceSnapshotSchema.optional(),
  selection: z.object({ jurisdictions: z.array(z.string()), all: z.boolean() }),
  versions: z.object({ mainlandSources: z.string(), researchProvidersCheckedAt: z.string() }),
  sources: z.array(RegionalResearchSourceSchema),
  statutes: z.array(z.object({
    id: z.string(), title: z.string(), jurisdiction: z.string(), versionId: z.string(),
    effectiveFrom: z.string(), sourceUrl: z.url(), articleCount: z.number().int().nonnegative(),
  })),
  templates: z.array(z.object({
    id: z.string(), title: z.string(), kind: z.string(), jurisdiction: z.string(),
  })),
  styles: z.array(z.object({ id: z.string(), name: z.string(), jurisdiction: z.string() })),
  citations: z.array(z.object({
    jurisdiction: z.string(), level: z.enum(["original-text", "format-only", "unavailable"]),
    profileId: z.string().nullable(), version: z.string().nullable(), ruleCount: z.number().int().nonnegative(),
  })),
  gaps: z.array(z.string()),
});
export type RegionalResearchSource = z.infer<typeof RegionalResearchSourceSchema>;
export type RegionalResourceCatalog = z.infer<typeof RegionalResourceCatalogSchema>;
