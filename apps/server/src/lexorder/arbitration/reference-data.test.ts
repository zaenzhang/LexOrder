import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ArbitrationInstitutionCatalogSchema,
  ArbitrationInstitutionFilterSchema,
  ReferenceQuerySchema,
  readArbitrationInstitutions,
  readChineseLegalGlossary,
} from "./reference-data.js";

type Catalog = ReturnType<typeof ArbitrationInstitutionCatalogSchema.parse>;
type Institution = Catalog["institutions"][number];
const checkedOn = "2026-03-01";
const originalResources = Object.getOwnPropertyDescriptor(process, "resourcesPath");
let root: string;

function institution(id: string, kind: Institution["kind"]): Institution {
  const legalBasis = [{ instrument: "Synthetic instrument", articles: ["Synthetic article 1"], url: "https://example.invalid/basis" }];
  return {
    id, kind, name: `Synthetic institution ${id}`, aliases: [`Alias-${id}`], entryType: "institution",
    region: { province: "Synthetic province", city: id === "a" ? "Synthetic north" : "Synthetic south" },
    status: "draft", checkedOn, websiteUrl: `https://example.invalid/${id}`, legalBasis, notes: ["Synthetic data only"],
    rules: [{
      id: `rule-${id}`, title: "Synthetic rule", scope: "Synthetic scope", status: "draft",
      url: `https://example.invalid/${id}/rules`, sourceKind: "institution", adoptedOn: null, effectiveFrom: null,
      versionLabel: "Synthetic version", checkedOn, currentVersionVerified: false,
      legalBasis, notes: ["Synthetic version evidence is pending"],
    }],
  };
}

function catalog(): Catalog {
  return {
    schemaVersion: 1, status: "draft", jurisdiction: "cn-mainland", checkedOn,
    notes: ["Synthetic test catalog"],
    institutions: [institution("a", "commercial"), institution("b", "labor-personnel")],
  };
}

const glossary = `schema_version = 1
profile_version = "synthetic-v1"
status = "draft"
disclaimer = "Synthetic data only"
translation_policy = "Synthetic translation"
source_policy = "Synthetic source"

[[terms]]
id = "term-a"
original = "合成术语甲"
original_language = "zh-Hans"
zh = "合成术语甲"
en = "Synthetic original A"
source_url = "https://example.invalid/original"
source_locator = "Synthetic original locator"
source_version = "synthetic-v1"
verified_on = "2026-03-01"
translation_status = "author-translation"
review_status = "pending-lawyer-review"

[[terms]]
id = "term-b"
original = "合成术语乙"
original_language = "zh-Hans"
zh = "合成术语乙"
en = "Synthetic original B"
source_url = "https://example.invalid/b"
source_locator = "Synthetic locator B"
source_version = "synthetic-v1"
verified_on = "2026-03-01"
translation_status = "author-translation"
review_status = "pending-lawyer-review"
`;

function review(termId = "term-a") {
  return `
[[term_reviews]]
term_id = "${termId}"
status = "draft"
checked_on = "2026-03-02"
result = "locator-qualified"
source_instrument = "Synthetic reviewed instrument"
source_url = "https://example.invalid/reviewed"
source_locator = "Synthetic reviewed locator"
en = "Synthetic reviewed translation"
notes = ["Synthetic review qualification"]
`;
}

function glossaryPath() {
  return join(root, "lexorder", "law-data", "cn-mainland", "profile", "glossary.toml");
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lexorder-arbitration-reference-"));
  await mkdir(join(root, "lexorder", "law-data", "cn-mainland", "statutes"), { recursive: true });
  await mkdir(join(root, "lexorder", "law-data", "cn-mainland", "profile"), { recursive: true });
  // Select an entirely synthetic resource bundle through the existing packaged-resource path.
  await writeFile(join(root, "lexorder", "law-data", "cn-mainland", "statutes", "index.json"), "{}");
  await writeFile(join(root, "lexorder", "law-data", "cn-mainland", "arbitration-institutions.json"), JSON.stringify(catalog()));
  await writeFile(glossaryPath(), glossary + review());
  await mkdir(join(root, "lexorder", "jurisdictions"), { recursive: true });
  await writeFile(join(root, "lexorder", "jurisdictions", "index.json"), JSON.stringify({
    schemaVersion: 1, version: "synthetic", profiles: [{ jurisdiction: "cn-mainland", resources: { profile: "law-data/cn-mainland/profile" } }],
  }));
  Object.defineProperty(process, "resourcesPath", { configurable: true, value: root });
});

afterEach(async () => {
  if (originalResources) Object.defineProperty(process, "resourcesPath", originalResources);
  else Reflect.deleteProperty(process, "resourcesPath");
  if (root) await rm(root, { recursive: true, force: true });
});

test("P11ARB: institution reads preserve draft provenance and filter aliases, regions and kind", async () => {
  const all = await readArbitrationInstitutions({ query: "   " });
  expect(all.total).toBe(2);
  expect(all.institutions).toHaveLength(2);
  expect(all).toMatchObject({ status: "draft", jurisdiction: "cn-mainland", checkedOn });
  const alias = await readArbitrationInstitutions({ query: "  ALIAS-A  ", kind: "commercial" });
  expect(alias.total).toBe(2);
  expect(alias.institutions.map(item => item.id)).toEqual(["a"]);
  expect(alias.institutions[0]?.rules[0]).toMatchObject({
    currentVersionVerified: false, status: "draft", notes: ["Synthetic version evidence is pending"],
  });
  expect((await readArbitrationInstitutions({ query: "SOUTH" })).institutions.map(item => item.id)).toEqual(["b"]);
  expect((await readArbitrationInstitutions({ query: "Alias-a", kind: "labor-personnel" })).institutions).toEqual([]);
  expect((await readArbitrationInstitutions({ query: "not-in-synthetic-catalog" })).institutions).toEqual([]);
});

test("P11ARB: duplicate institution and global rule IDs identify the conflicting entry", () => {
  const duplicateInstitution = catalog();
  duplicateInstitution.institutions[1].id = "a";
  const institutionResult = ArbitrationInstitutionCatalogSchema.safeParse(duplicateInstitution);
  expect(institutionResult.success).toBe(false);
  if (!institutionResult.success) expect(institutionResult.error.issues.map(issue => issue.path)).toContainEqual(["institutions", 1, "id"]);

  const duplicateRule = catalog();
  duplicateRule.institutions[1].rules[0].id = "rule-a";
  const ruleResult = ArbitrationInstitutionCatalogSchema.safeParse(duplicateRule);
  expect(ruleResult.success).toBe(false);
  if (!ruleResult.success) expect(ruleResult.error.issues.map(issue => issue.path)).toContainEqual(["institutions", 1, "rules", 0, "id"]);
});

test("P11ARB: unverified rule versions require evidence notes, while verified rules may omit them", () => {
  const data = catalog();
  data.institutions[0].rules[0].notes = [];
  const result = ArbitrationInstitutionCatalogSchema.safeParse(data);
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues.map(issue => issue.path)).toContainEqual(["institutions", 0, "rules", 0, "notes"]);
  data.institutions[0].rules[0].currentVersionVerified = true;
  expect(ArbitrationInstitutionCatalogSchema.safeParse(data).success).toBe(true);
});

test("P11ARB: queries enforce trimmed 200-character and strict-key boundaries", () => {
  expect(ReferenceQuerySchema.parse({ query: "  Synthetic  " })).toEqual({ query: "Synthetic" });
  expect(ReferenceQuerySchema.safeParse({ query: "x".repeat(200) }).success).toBe(true);
  expect(ReferenceQuerySchema.safeParse({ query: "x".repeat(201) }).success).toBe(false);
  expect(ReferenceQuerySchema.safeParse({ query: "x", workspaceId: "synthetic-case" }).success).toBe(false);
  expect(ArbitrationInstitutionFilterSchema.safeParse({ kind: "court" }).success).toBe(false);
  expect(ArbitrationInstitutionCatalogSchema.safeParse({ ...catalog(), institutions: [] }).success).toBe(false);
});

test("P11ARB: malformed, schema-invalid and missing catalogs reject instead of inventing institutions", async () => {
  const path = join(root, "lexorder", "law-data", "cn-mainland", "arbitration-institutions.json");
  await writeFile(path, "{broken-synthetic-json");
  await expect(readArbitrationInstitutions()).rejects.toThrow();
  await writeFile(path, JSON.stringify({ ...catalog(), institutions: [] }));
  await expect(readArbitrationInstitutions()).rejects.toThrow();
  await rm(path);
  await expect(readArbitrationInstitutions()).rejects.toThrow();
});

test("P11ARB: glossary reviews retain original locators and translations while updating displayed evidence", async () => {
  const result = await readChineseLegalGlossary();
  expect(result).toMatchObject({ status: "draft", total: 2, reviewedExisting: 1, profileVersion: "synthetic-v1" });
  expect(result.terms[0]).toMatchObject({
    id: "term-a", en: "Synthetic reviewed translation", original_en: "Synthetic original A",
    source_locator: "Synthetic reviewed locator", original_source_locator: "Synthetic original locator",
    source_url: "https://example.invalid/reviewed", source_instrument: "Synthetic reviewed instrument",
    status: "draft", review_status: "pending-lawyer-review",
    review: { result: "locator-qualified", notes: ["Synthetic review qualification"] },
  });
  expect(result.terms[1]).toMatchObject({ id: "term-b", en: "Synthetic original B", original_en: "Synthetic original B", review: null });
  const filtered = await readChineseLegalGlossary({ query: " REVIEWED TRANSLATION " });
  expect(filtered.total).toBe(2);
  expect(filtered.terms.map(term => term.id)).toEqual(["term-a"]);
  expect((await readChineseLegalGlossary({ query: "合成术语乙" })).terms.map(term => term.id)).toEqual(["term-b"]);
  expect((await readChineseLegalGlossary({ query: "missing-synthetic-term" })).terms).toEqual([]);
});

test("P11ARB: duplicate and dangling glossary reviews cannot silently overwrite source evidence", async () => {
  await writeFile(glossaryPath(), glossary + review() + review());
  await expect(readChineseLegalGlossary()).rejects.toThrow("复核记录必须唯一且指向已有术语");
  await writeFile(glossaryPath(), glossary + review("missing-synthetic-term"));
  await expect(readChineseLegalGlossary()).rejects.toThrow("复核记录必须唯一且指向已有术语");
  await writeFile(glossaryPath(), glossary.replace('id = "term-b"', 'id = "term-a"'));
  await expect(readChineseLegalGlossary()).rejects.toThrow("术语编号重复");
});

test("P11ARB: concurrent catalog readers keep their filters and returned object mutations separate", async () => {
  const [commercial, labor] = await Promise.all([
    readArbitrationInstitutions({ kind: "commercial" }),
    readArbitrationInstitutions({ kind: "labor-personnel" }),
  ]);
  expect(commercial.institutions.map(item => item.id)).toEqual(["a"]);
  expect(labor.institutions.map(item => item.id)).toEqual(["b"]);
  commercial.institutions[0].name = "Mutated synthetic display";
  expect((await readArbitrationInstitutions({ kind: "commercial" })).institutions[0]?.name).toBe("Synthetic institution a");
  expect(labor.institutions[0]?.name).toBe("Synthetic institution b");
});
