import { MAINLAND_JURISDICTION } from "./mainland.js";
import { z } from "zod";
import { ApiError } from "../errors.js";
import { readJson } from "./json-store.js";
import { jurisdictionProvider } from "./jurisdiction-provider.js";

const scope = z.enum(["national", "provincial"]);
const kind = z.enum(["legislation", "cases", "justice-administration", "lawyers-association", "commercial-database", "government"]);
const capability = z.enum(["verified", "documented", "unverified", "unavailable", "login-required"]);
const url = z.url({ protocol: /^https?$/ });

const source = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().min(1),
  category: z.enum(["official-free", "official-login", "commercial"]),
  scope,
  kind,
  region: z.string().min(1).optional(),
  url,
  requiresLogin: z.boolean(),
  verifiedOn: z.iso.date(),
  status: z.literal("draft"),
  capabilities: z.object({ open: capability, search: capability, fullText: capability }),
  evidenceUrls: z.array(url).min(1),
  notes: z.string().min(1),
});

const registry = z.object({
  schemaVersion: z.literal(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  jurisdiction: z.literal(MAINLAND_JURISDICTION),
  jurisdictionProfileVersion: z.string().min(1),
  verifiedOn: z.iso.date(),
  status: z.literal("draft"),
  provenance: z.object({
    inheritedManifest: z.string().min(1),
    inheritedSourceVersion: z.string().min(1),
    sourceUrl: url,
  }),
  notes: z.string().min(1),
  sources: z.array(source).min(1),
});

export const ResearchSourcesFilterSchema = z.strictObject({
  scope: scope.optional(),
  kind: kind.optional(),
  region: z.string().trim().min(1).max(40).optional(),
  query: z.string().trim().min(1).max(120).optional(),
});

export type LexorderResearchSource = z.infer<typeof source>;
export type LexorderResearchSourceRegistry = z.infer<typeof registry>;

export async function readLexorderResearchSources(
  filter: z.infer<typeof ResearchSourcesFilterSchema> = {},
  path?: string,
): Promise<LexorderResearchSourceRegistry> {
  let catalog: LexorderResearchSourceRegistry;
  try {
    const file = path ?? jurisdictionProvider.resourcePath(await jurisdictionProvider.forSelection([MAINLAND_JURISDICTION]), "researchSources");
    catalog = registry.parse(await readJson(file));
  } catch {
    throw new ApiError(500, "lexorder_research_sources", "随包国内检索来源登记表无法读取。");
  }

  const query = filter.query?.toLowerCase();
  return {
    ...catalog,
    sources: catalog.sources.filter(entry =>
      (!filter.scope || entry.scope === filter.scope) &&
      (!filter.kind || entry.kind === filter.kind) &&
      (!filter.region || entry.region === filter.region) &&
      (!query || `${entry.name} ${entry.id} ${entry.region ?? ""}`.toLowerCase().includes(query)),
    ),
  };
}
