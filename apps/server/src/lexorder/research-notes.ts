import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { ResearchNoteKindSchema, ResearchNotesSeedSchema } from "./schema.js";
import type { ResearchNotesSeed } from "@legalwork/types/lexorder-research-notes";
import { ApiError } from "../errors.js";
import { jurisdictionProvider } from "./jurisdiction-provider.js";
import { normalizeJurisdictionCode } from "./multi-jurisdiction-schema.js";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const manifestSchema = z.object({
  schemaVersion: z.literal(1),
  status: z.string().optional(),
  notes: z.string().optional(),
  tools: z.array(slug).default([]),
  areas: z.array(z.object({ id: slug, label: z.string().min(1) })).default([]),
  pages: z.array(z.object({
    id: slug, kind: z.enum(["method", "template"]), title: z.string().min(1), summary: z.string().default(""),
    knowledgeType: ResearchNoteKindSchema.optional(),
    file: z.string().regex(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.md$/),
  })).default([]),
});

const absent = (error: unknown) => error instanceof Error && "code" in error && error.code === "ENOENT";

/**
 * Area names, method pages and note templates of one jurisdiction, from `research-wiki/` in its practice pack.
 * No registered folder, or a pack without the folder's manifest, gives empty lists; research notes work without them.
 * A manifest that lists a page the pack lacks is a broken pack and fails, so it is not mistaken for no pack.
 */
export async function researchNotesSeed(jurisdiction: string): Promise<ResearchNotesSeed> {
  const code = normalizeJurisdictionCode(jurisdiction);
  const empty = { jurisdiction: code, tools: [], areas: [], pages: [] };
  const [resource] = jurisdictionProvider.resources(await jurisdictionProvider.forSelection([code]), "researchWiki");
  if (!resource) return empty;
  const text = await readFile(join(resource.path, "manifest.json"), "utf8").catch(error => { if (absent(error)) return null; throw error; });
  if (text === null) return empty;
  try {
    const { status, notes, tools, areas, pages: listed } = manifestSchema.parse(JSON.parse(text));
    const pages = await Promise.all(listed.map(async ({ file, ...page }) =>
      ({ ...page, content: await readFile(join(resource.path, file), "utf8") })));
    return ResearchNotesSeedSchema.parse({ jurisdiction: code, status, notes, tools, areas, pages });
  } catch (error) {
    throw new ApiError(500, "lexorder_research_notes_seed", "The research notes data of this jurisdiction cannot be read. Update the practice data in Settings.", {
      detail: error instanceof Error ? error.message : String(error),
    });
  }
}
