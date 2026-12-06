import { z } from "zod";
import { CiteCheckReportSchema } from "./lexorder-cite-check.js";
import { LegalContextSchema } from "./lexorder-legal-context.js";

export const JurisdictionCitationCoverageSchema = z.object({
  status: z.literal("draft"),
  context: LegalContextSchema.pick({ forum: true, governingLaw: true, comparative: true, asOf: true }),
  selected: z.array(z.string()),
  profiles: z.array(z.object({ jurisdiction: z.string(), profileId: z.string(), version: z.string() })),
  unsupported: z.array(z.string()),
  placeholders: z.array(z.string()),
  notes: z.array(z.string()),
});
export type JurisdictionCitationCoverage = z.infer<typeof JurisdictionCitationCoverageSchema>;

// Old saved reports remain readable; a completed new run carries its exact coverage snapshot.
const coverage = { jurisdictionCoverage: JurisdictionCitationCoverageSchema.optional() };
export const MultiJurisdictionCiteCheckReportSchema = z.discriminatedUnion("status", [
  CiteCheckReportSchema.options[0].extend(coverage),
  CiteCheckReportSchema.options[1].extend(coverage),
  CiteCheckReportSchema.options[2].extend(coverage),
]);
export type MultiJurisdictionCiteCheckReport = z.infer<typeof MultiJurisdictionCiteCheckReportSchema>;

