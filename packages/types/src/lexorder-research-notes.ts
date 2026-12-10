import { z } from "zod";

/** The kinds of research note; saved in a note's `knowledge_type` property. */
export const researchNoteKinds = ["issue", "case-note", "legislation-note", "comparison"] as const;
export const ResearchNoteKindSchema = z.enum(researchNoteKinds);
export type ResearchNoteKind = z.infer<typeof ResearchNoteKindSchema>;

/**
 * What research notes take from one jurisdiction's practice pack (`research-wiki/` in zaenzhang/lexorder-law-data).
 * A jurisdiction without it gets empty lists: the page is the same and uses the generic area names.
 */
export const ResearchNotesSeedSchema = z.object({
  jurisdiction: z.string().min(1),
  /** "draft" until a practising lawyer has checked the pages; `notes` says by whom and how they were compiled. */
  status: z.string().optional(),
  notes: z.string().optional(),
  /** Built-in search entries the jurisdiction has data for, e.g. "statute-search", "case-library". */
  tools: z.array(z.string()),
  /** Area names as the jurisdiction's practice calls them; ids follow researchLawAreas and may add to it. */
  areas: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) })),
  pages: z.array(z.object({
    id: z.string().min(1), kind: z.enum(["method", "template"]), title: z.string().min(1), summary: z.string(),
    knowledgeType: ResearchNoteKindSchema.optional(), content: z.string(),
  })),
});
export type ResearchNotesSeed = z.infer<typeof ResearchNotesSeedSchema>;
