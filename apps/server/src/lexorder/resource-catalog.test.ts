import { expect, test } from "bun:test";
import { RegionalResourceCatalogSchema } from "./resource-catalog-schema.js";
import { readRegionalResourceCatalog } from "./resource-catalog.js";

test("mainland resources are discoverable from bundled originals without installing assistant skills", async () => {
  const result = RegionalResourceCatalogSchema.parse(await readRegionalResourceCatalog({ jurisdictions: ["CN"] }));
  expect(result.selection).toEqual({ jurisdictions: ["cn-mainland"], all: false });
  expect(result.sources.some(source => source.id === "npc-laws")).toBe(true);
  expect(result.sources.some(source => source.id === "pkulaw")).toBe(true);
  expect(result.statutes.some(statute => statute.id === "cn-civil-code-2020" && statute.versionId.length > 10)).toBe(true);
  expect(result.templates.some(template => template.id === "civil-complaint-elements")).toBe(true);
  expect(result.styles.map(style => style.id)).toEqual(["court-common", "gbt9704"]);
  expect(result.citations).toContainEqual({
    jurisdiction: "cn-mainland", level: "original-text", profileId: "cn-mainland", version: "bundled", ruleCount: 0,
  });
});

test("Germany shows its actual login catalogue and format profile, with no claimed bundled text or forms", async () => {
  const result = await readRegionalResourceCatalog({ jurisdictions: ["DE"] });
  expect(result.sources.map(source => source.id)).toContain("beck-online");
  expect(result.sources.map(source => source.id)).toContain("juris");
  expect(result.sources.every(source => source.jurisdictions.includes("DE"))).toBe(true);
  expect(result.statutes).toEqual([]);
  expect(result.templates).toEqual([]);
  expect(result.styles).toEqual([]);
  expect(result.citations[0]?.level).toBe("format-only");
  expect(result.citations[0]?.version).toBe("0.1.2");
  expect(result.gaps.join(" ")).toContain("德国尚无随包法规原文库、文书模板或版式");
});

test("view all is a one-action projection and the next recommended query retains its actual scope", async () => {
  const all = await readRegionalResourceCatalog({ jurisdictions: ["DE"], all: true });
  expect(all.sources.some(source => source.id === "npc-laws")).toBe(true);
  expect(all.sources.some(source => source.id === "juris")).toBe(true);
  expect(all.templates.length).toBeGreaterThan(0);
  const recommended = await readRegionalResourceCatalog({ jurisdictions: ["DE"] });
  expect(recommended.selection.all).toBe(false);
  expect(recommended.templates).toEqual([]);
  expect(recommended.sources.some(source => source.id === "npc-laws")).toBe(false);
});

test("a German forum and mainland governing law retain separate citation coverage and originals", async () => {
  const result = await readRegionalResourceCatalog({ jurisdictions: ["cn-mainland", "DE", "cn-mainland"] });
  expect(result.selection.jurisdictions).toEqual(["cn-mainland", "DE"]);
  expect(result.citations.map(profile => profile.level)).toEqual(["original-text", "format-only"]);
  expect(result.statutes.length).toBeGreaterThan(0);
  expect(result.sources.some(source => source.id === "juris")).toBe(true);
  expect(result.sources[0]?.jurisdictions).toEqual(["cn-mainland"]);
  const germanLaw = await readRegionalResourceCatalog({ jurisdictions: ["DE", "cn-mainland"] });
  expect(germanLaw.sources[0]?.jurisdictions).toContain("DE");
});

test("unset and unsupported scopes do not silently become mainland China", async () => {
  for (const jurisdictions of [[], ["cn-hk"], ["UNSUPPORTED"]]) {
    const result = await readRegionalResourceCatalog({ jurisdictions });
    expect(result.templates).toEqual([]);
    expect(result.statutes).toEqual([]);
    expect(result.sources).toEqual([]);
    expect(result.citations.every(profile => profile.level === "unavailable")).toBe(true);
    expect(result.gaps.length).toBeGreaterThan(0);
  }
});
