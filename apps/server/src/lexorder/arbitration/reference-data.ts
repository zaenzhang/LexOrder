import { MAINLAND_JURISDICTION } from "../mainland.js";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse as parseToml } from "smol-toml";
import { z } from "zod";
import { LegalJurisdictionSchema } from "@legalwork/types/lexorder-legal-context";
import { practiceData } from "../resources.js";
import { jurisdictionProvider } from "../jurisdiction-provider.js";

const basisSchema = z.object({ instrument: z.string().min(1), articles: z.array(z.string()).min(1), url: z.url() });
const institutionKind = z.enum(["commercial", "labor-personnel"]);
const institutionRuleSchema = z.object({
  id: z.string().min(1), title: z.string().min(1), scope: z.string(), status: z.literal("draft"),
  url: z.url(), sourceKind: z.enum(["institution", "government-reprint"]),
  adoptedOn: z.iso.date().nullable(), effectiveFrom: z.iso.date().nullable(),
  versionLabel: z.string(), checkedOn: z.iso.date(), currentVersionVerified: z.boolean(),
  legalBasis: z.array(basisSchema).min(1), notes: z.array(z.string()),
});

export const ArbitrationInstitutionCatalogSchema = z.object({
  schemaVersion: z.literal(1), status: z.literal("draft"), jurisdiction: z.literal(MAINLAND_JURISDICTION),
  checkedOn: z.iso.date(), notes: z.array(z.string()),
  institutions: z.array(z.object({
    id: z.string().min(1), name: z.string().min(1), aliases: z.array(z.string()), kind: institutionKind,
    entryType: z.enum(["institution", "guidance"]),
    region: z.object({ province: z.string().nullable(), city: z.string().nullable() }),
    status: z.literal("draft"), checkedOn: z.iso.date(), websiteUrl: z.url(),
    rules: z.array(institutionRuleSchema).min(1), legalBasis: z.array(basisSchema).min(1), notes: z.array(z.string()),
  })).min(1),
}).superRefine((catalog, ctx) => {
  const ids = new Set<string>();
  const ruleIds = new Set<string>();
  catalog.institutions.forEach((institution, index) => {
    if (ids.has(institution.id)) ctx.addIssue({ code: "custom", path: ["institutions", index, "id"], message: "机构编号重复。" });
    ids.add(institution.id);
    institution.rules.forEach((rule, ruleIndex) => {
      if (ruleIds.has(rule.id)) ctx.addIssue({ code: "custom", path: ["institutions", index, "rules", ruleIndex, "id"], message: "规则编号重复。" });
      ruleIds.add(rule.id);
      if (!rule.currentVersionVerified && rule.notes.length === 0) {
        ctx.addIssue({ code: "custom", path: ["institutions", index, "rules", ruleIndex, "notes"], message: "待核规则须说明缺失的版本证据。" });
      }
    });
  });
});

export const ReferenceQuerySchema = z.strictObject({ query: z.string().trim().max(200).optional() });
export const ArbitrationInstitutionFilterSchema = ReferenceQuerySchema.extend({
  kind: institutionKind.optional(),
  /** The matter's forum. A jurisdiction without a directory gets an empty list; omitted reads mainland China's. */
  jurisdiction: LegalJurisdictionSchema.optional(),
});

/** Bundled reference data only: reading it never contacts an institution or transmits matter data. */
export async function readArbitrationInstitutions(filter: z.infer<typeof ArbitrationInstitutionFilterSchema> = {}) {
  const { query, kind, jurisdiction } = ArbitrationInstitutionFilterSchema.parse(filter);
  const text = await readFile(join(practiceData(jurisdiction ?? MAINLAND_JURISDICTION), "arbitration-institutions.json"), "utf8").catch(error => {
    // Only a forum asked for by name may lack a directory; the default one is part of the installation.
    if (jurisdiction && error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  });
  if (text === null) return { total: 0, institutions: [] };
  const catalog = ArbitrationInstitutionCatalogSchema.parse(JSON.parse(text));
  const needle = query?.toLocaleLowerCase("zh-CN");
  return {
    ...catalog,
    total: catalog.institutions.length,
    institutions: catalog.institutions.filter(item => (!kind || item.kind === kind) && (!needle ||
      [item.name, ...item.aliases, item.region.province, item.region.city].some(value => value?.toLocaleLowerCase("zh-CN").includes(needle)))),
  };
}

const termSchema = z.object({
  id: z.string().min(1), original: z.string(), original_language: z.literal("zh-Hans"),
  zh: z.string().min(1), en: z.string().min(1), source_url: z.url(), source_locator: z.string().min(1),
  source_version: z.string().min(1), verified_on: z.iso.date(), translation_status: z.literal("author-translation"),
  review_status: z.literal("pending-lawyer-review"), status: z.literal("draft").optional(),
  source_instrument: z.string().optional(), domain: z.string().optional(), notes: z.array(z.string()).optional(),
});
const termReviewSchema = z.object({
  term_id: z.string(), status: z.literal("draft"), checked_on: z.iso.date(),
  result: z.enum(["source-confirmed", "locator-qualified", "working-label-qualified"]),
  source_instrument: z.string().min(1), source_url: z.url(), source_locator: z.string().min(1),
  en: z.string().optional(), notes: z.array(z.string()).min(1),
});
const glossarySchema = z.object({
  schema_version: z.literal(1), profile_version: z.string(), status: z.literal("draft"),
  disclaimer: z.string(), translation_policy: z.string(), source_policy: z.string(),
  terms: z.array(termSchema), term_reviews: z.array(termReviewSchema).default([]),
}).superRefine((glossary, ctx) => {
  const ids = new Set(glossary.terms.map(term => term.id));
  if (ids.size !== glossary.terms.length) ctx.addIssue({ code: "custom", path: ["terms"], message: "术语编号重复。" });
  const reviewed = new Set<string>();
  glossary.term_reviews.forEach((review, index) => {
    if (!ids.has(review.term_id) || reviewed.has(review.term_id)) {
      ctx.addIssue({ code: "custom", path: ["term_reviews", index, "term_id"], message: "复核记录必须唯一且指向已有术语。" });
    }
    reviewed.add(review.term_id);
  });
});

/** Apply append-only locator reviews while retaining the original source locator for traceability. */
export async function readChineseLegalGlossary(filter: z.infer<typeof ReferenceQuerySchema> = {}) {
  const { query } = ReferenceQuerySchema.parse(filter);
  const scope = await jurisdictionProvider.forSelection([MAINLAND_JURISDICTION]);
  const glossary = glossarySchema.parse(parseToml(await readFile(
    join(jurisdictionProvider.resourcePath(scope, "profile"), "glossary.toml"), "utf8",
  )));
  const reviews = new Map(glossary.term_reviews.map(review => [review.term_id, review]));
  const terms = glossary.terms.map(term => {
    const review = reviews.get(term.id);
    return {
      ...term, status: glossary.status,
      en: review?.en ?? term.en,
      source_url: review?.source_url ?? term.source_url,
      source_locator: review?.source_locator ?? term.source_locator,
      source_instrument: review?.source_instrument ?? term.source_instrument,
      original_source_locator: term.source_locator, original_en: term.en,
      review: review ?? null,
    };
  });
  const needle = query?.toLocaleLowerCase("zh-CN");
  return {
    status: glossary.status, profileVersion: glossary.profile_version,
    disclaimer: glossary.disclaimer, translationPolicy: glossary.translation_policy,
    total: terms.length, reviewedExisting: glossary.term_reviews.length,
    terms: terms.filter(term => !needle || [term.zh, term.en, term.source_instrument].some(value => value?.toLocaleLowerCase("zh-CN").includes(needle))),
  };
}
