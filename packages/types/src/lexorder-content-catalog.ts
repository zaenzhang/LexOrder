import { z } from "zod";
import { ContentApplicabilitySchema } from "./content-applicability.js";

export const LexorderContentScopeSchema = z.enum(["global", "project"]);
export const LexorderSkillCatalogEntrySchema = z.object({
  tags: z.array(z.string()).optional(),
  applicability: ContentApplicabilitySchema.optional(),
  contentDigest: z.string().optional(),
  name: z.string(), title: z.string(), description: z.string(),
  kind: z.enum(["skill", "workflow"]), version: z.string(),
  state: z.enum(["available", "installed", "update-available", "modified", "legacy"]),
  installedName: z.string().nullable(), installedDigest: z.string().nullable(), content: z.string(),
});
export const LexorderSkillCatalogSchema = z.object({ scope: LexorderContentScopeSchema, items: z.array(LexorderSkillCatalogEntrySchema) });
export const LexorderSkillInstallSchema = z.strictObject({
  scope: LexorderContentScopeSchema,
  expectedVersion: z.string().min(1).max(128), expectedInstalledDigest: z.string().max(128).nullable(),
});
export type LexorderContentScope = z.infer<typeof LexorderContentScopeSchema>;
export type LexorderSkillCatalogEntry = z.infer<typeof LexorderSkillCatalogEntrySchema>;
export type LexorderSkillCatalog = z.infer<typeof LexorderSkillCatalogSchema>;
export type LexorderSkillInstall = z.infer<typeof LexorderSkillInstallSchema>;
