import { z } from "zod";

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
