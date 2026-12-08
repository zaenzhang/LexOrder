import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadCitationProfiles, type CitationProfile } from "./multi-jurisdiction.js";

let resourcesRoot: string;

beforeEach(async () => {
  resourcesRoot = await mkdtemp(join(tmpdir(), "lexorder-citation-profiles-tests-a-"));
});

afterEach(async () => {
  await rm(resourcesRoot, { recursive: true, force: true });
});

function profile(jurisdiction = "DE"): CitationProfile {
  return {
    jurisdiction, profileId: `synthetic-${jurisdiction}`, version: "synthetic-v1", status: "draft", notes: "Synthetic profile",
    provenance: { repository: "synthetic/tests-a", path: "synthetic/citation.toml", blobSha: "a".repeat(40) },
    rules: [{
      id: "synthetic-case", kind: "case", pattern: "SYN-(?P<id>\\d+)", normalize: "SYN ${id}", status: "draft",
      basis: { name: "Synthetic manual", article: "Synthetic section", officialUrls: ["https://example.test/synthetic-rule"] },
      notes: "Synthetic rule",
    }],
  };
}

async function saveProfiles(profiles: unknown[]) {
  await writeFile(join(resourcesRoot, "citation-profiles.json"), JSON.stringify({ version: 1, status: "draft", profiles }));
}

async function expectProfileError() {
  await expect(loadCitationProfiles(join(resourcesRoot, "citation-profiles.json"))).rejects.toMatchObject({ status: 500, code: "lexorder_citation_profiles" });
}

test("valid draft profiles retain their rules and provenance", async () => {
  const profiles = [profile(), profile("FR")];
  await saveProfiles(profiles);
  expect(await loadCitationProfiles(join(resourcesRoot, "citation-profiles.json"))).toEqual(profiles);
});

test("duplicate jurisdictions are rejected after case and alias normalization", async () => {
  await saveProfiles([profile("DE"), profile(" de ")]);
  await expectProfileError();
});

for (const jurisdiction of ["cn-mainland", "CN", "cn-hk", "HK"]) {
  test(`a ${jurisdiction} profile cannot replace the mainland extractor or Hong Kong placeholder`, async () => {
    await saveProfiles([profile(jurisdiction)]);
    await expectProfileError();
  });
}

test("duplicate rule identifiers within one profile are rejected", async () => {
  const entry = profile();
  await saveProfiles([{ ...entry, rules: [...entry.rules, ...entry.rules] }]);
  await expectProfileError();
});

test("rules that match empty text are rejected before extraction", async () => {
  const entry = profile();
  await saveProfiles([{ ...entry, rules: entry.rules.map(rule => ({ ...rule, pattern: ".*" })) }]);
  await expectProfileError();
});

test("invalid regex syntax is wrapped as the resource-loading error", async () => {
  const entry = profile();
  await saveProfiles([{ ...entry, rules: entry.rules.map(rule => ({ ...rule, pattern: "(" })) }]);
  await expectProfileError();
});

test("a profile cannot silently promote its draft status to verified", async () => {
  await saveProfiles([{ ...profile(), status: "verified" }]);
  await expectProfileError();
});

test("invalid provenance is rejected instead of presenting it as a valid bundled profile", async () => {
  const entry = profile();
  await saveProfiles([{ ...entry, provenance: { ...entry.provenance, blobSha: "not-a-blob-sha" } }]);
  await expectProfileError();
});

test("a missing registry produces an explicit loading error rather than empty support", async () => {
  await expectProfileError();
});

test("malformed registry JSON produces the same explicit loading error", async () => {
  await writeFile(join(resourcesRoot, "citation-profiles.json"), "{synthetic-corruption");
  await expectProfileError();
});
