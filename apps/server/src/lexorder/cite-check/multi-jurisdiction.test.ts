import { expect, test } from "bun:test";
import type { CiteCheckCitation } from "@legalwork/types/lexorder-cite-check";
import type { LegalContext } from "@legalwork/types/lexorder-legal-context";
import { ApiError } from "../../errors.js";
import {
  citationCoverage, extractMultiJurisdictionCitations, verifyJurisdictionCitation,
  type CitationParagraph, type CitationProfile, type JurisdictionCitation, type MultiJurisdictionExtraction,
} from "./multi-jurisdiction.js";
import type { CiteCheckLibrary } from "./verify.js";

function context(fields: Partial<LegalContext> = {}): LegalContext {
  return { version: 1, forum: null, governingLaw: ["DE"], comparative: [], asOf: null, history: [], ...fields };
}

function rule(fields: Partial<CitationProfile["rules"][number]> = {}): CitationProfile["rules"][number] {
  return {
    id: "synthetic-case", kind: "case", pattern: "SYN-(?P<id>\\d+)", normalize: "SYN ${id}", status: "draft",
    basis: { name: "Synthetic citation manual", article: "Synthetic section 1", officialUrls: ["https://example.test/synthetic-rule"] },
    notes: "合成引注规则，仅供测试", ...fields,
  };
}

function profile(jurisdiction: string, rules: CitationProfile["rules"] = [rule()]): CitationProfile {
  return {
    jurisdiction, profileId: `synthetic-${jurisdiction}`, version: "synthetic-v1", status: "draft", notes: "synthetic",
    rules, provenance: { repository: "synthetic/tests-a", path: "synthetic/citation.toml", blobSha: "a".repeat(40) },
  };
}

function paragraph(text: string, fields: Partial<CitationParagraph> = {}): CitationParagraph {
  return { text, number: 1, section: 0, ...fields };
}

function single(extraction: MultiJurisdictionExtraction): JurisdictionCitation {
  expect(extraction.citations).toHaveLength(1);
  const citation = extraction.citations[0];
  if (!citation) throw new Error("Expected a synthetic citation");
  return citation;
}

function untouchedLibrary(): CiteCheckLibrary {
  return {
    lawNames: [],
    versionsFor: () => { throw new Error("Foreign or ambiguous citations must not query the mainland library"); },
    readVersion: async () => { throw new Error("Foreign or ambiguous citations must not read mainland statute text"); },
  };
}

test("coverage uses the canonical union of laws, forum and comparisons while distinguishing unsupported and placeholder codes", () => {
  const selected = context({ forum: "cn-mainland", governingLaw: ["de", "GB-EW", "DE"], comparative: ["JP", "HK", "SYNTHETIC"] });
  const coverage = citationCoverage(selected, [profile("DE"), profile("GB-EW"), profile("FR")]);
  expect(coverage.status).toBe("draft");
  expect(coverage.selected).toEqual(["DE", "GB-EW", "cn-mainland", "JP", "cn-hk", "SYNTHETIC"]);
  expect(coverage.profiles.map(item => item.jurisdiction)).toEqual(["cn-mainland", "DE", "GB-EW"]);
  expect(coverage.unsupported).toEqual(["JP", "SYNTHETIC"]);
  expect(coverage.placeholders).toEqual(["cn-hk"]);
  expect(coverage.context).toEqual({ forum: selected.forum, governingLaw: selected.governingLaw, comparative: selected.comparative, asOf: null });
  expect(coverage.notes.join("\n")).toContain("语法命中不证明法律适用或现行有效");
  coverage.context.governingLaw.push("FR");
  coverage.context.comparative.push("SG");
  expect(selected.governingLaw).toEqual(["de", "GB-EW", "DE"]);
  expect(selected.comparative).toEqual(["JP", "HK", "SYNTHETIC"]);
});

test("an empty legal context has no active profiles and reports that jurisdiction selection is missing", () => {
  const extraction = extractMultiJurisdictionCitations([paragraph("SYN-1")], context({ governingLaw: [] }), [], [profile("DE")]);
  expect(extraction.citations).toEqual([]);
  expect(extraction.coverage).toMatchObject({ status: "draft", selected: [], profiles: [], unsupported: [], placeholders: [] });
  expect(extraction.coverage.notes.join("\n")).toContain("尚未设置法域");
});

test("a US state inherits federal citation syntax without adding federal governing law", () => {
  const selected = context({ governingLaw: ["US-CA"] });
  const profiles = [profile("US-CA", [rule({ pattern: "STATE-(?P<id>\\d+)" })]), profile("US-FED")];
  const extraction = extractMultiJurisdictionCitations([paragraph("SYN-42")], selected, [], profiles);
  expect(single(extraction).matches.map(match => match.jurisdiction)).toEqual(["US-FED"]);
  expect(extraction.coverage.selected).toEqual(["US-CA"]);
  expect(extraction.coverage.context.governingLaw).toEqual(["US-CA"]);
  expect(extraction.coverage.unsupported).toEqual([]);
  expect(extraction.coverage.notes.join("\n")).toContain("此继承不改变本案准据法");
  expect(selected.governingLaw).toEqual(["US-CA"]);
});

test("Hong Kong stays a placeholder and does not activate mainland citations", () => {
  const mainland: CiteCheckCitation = {
    kind: "case_number", caseNumber: "synthetic-mainland-1", raw: "SYN-1", location: { paragraph: 1, start: 0, end: 5 },
  };
  const extraction = extractMultiJurisdictionCitations([paragraph("SYN-1")], context({ forum: "cn-hk", governingLaw: [] }), [mainland], [profile("DE")]);
  expect(extraction.citations).toEqual([]);
  expect(extraction.coverage.placeholders).toEqual(["cn-hk"]);
  expect(extraction.coverage.unsupported).toEqual([]);
  expect(extraction.coverage.notes.join("\n")).toContain("未启用引注或期限规则");
});

test("foreign case patterns support named groups, normalization, source notes and exact locations", () => {
  const found = single(extractMultiJurisdictionCitations([
    paragraph("prefix SYN-42 suffix", { number: 4, page: 7, part: "footnotes" }),
  ], context(), [], [profile("DE")]));
  expect(found.status).toBe("identified");
  expect(found.citation).toEqual({
    kind: "case_number", raw: "SYN-42", caseNumber: "SYN 42",
    location: { paragraph: 4, page: 7, part: "footnotes", start: 7, end: 13 },
  });
  expect(found.matches).toHaveLength(1);
  expect(found.matches[0]).toMatchObject({ jurisdiction: "DE", profileId: "synthetic-DE", ruleId: "synthetic-case", normalized: "SYN 42" });
  expect(found.matches[0]?.notes.join("\n")).toContain("https://example.test/synthetic-rule");
});

test("statute patterns preserve the named law title while remaining draft matches", () => {
  const found = single(extractMultiJurisdictionCitations([paragraph("See §12 Synthetic Act")], context(), [], [
    profile("DE", [rule({ id: "synthetic-statute", kind: "statute", pattern: "§(?<section>\\d+) (?<title>Synthetic Act)", normalize: "${title} §${section}" })]),
  ]));
  expect(found.citation).toMatchObject({ kind: "statute", raw: "§12 Synthetic Act", law: "Synthetic Act", location: { start: 4, end: 21 } });
  expect(found.matches[0]?.normalized).toBe("Synthetic Act §12");
  expect(found.status).toBe("identified");
});

test("the same text is resolved independently for separate matter contexts and repeated calls", () => {
  const profiles = [profile("DE"), profile("FR")];
  const paragraphs = [paragraph("SYN-7")];
  const firstMatter = context({ governingLaw: ["DE"] });
  const secondMatter = context({ governingLaw: ["FR"] });
  const first = extractMultiJurisdictionCitations(paragraphs, firstMatter, [], profiles);
  const second = extractMultiJurisdictionCitations(paragraphs, secondMatter, [], profiles);
  expect(single(first).matches.map(match => match.jurisdiction)).toEqual(["DE"]);
  expect(single(second).matches.map(match => match.jurisdiction)).toEqual(["FR"]);
  expect(extractMultiJurisdictionCitations(paragraphs, firstMatter, [], profiles)).toEqual(first);
  expect(firstMatter.governingLaw).toEqual(["DE"]);
  expect(secondMatter.governingLaw).toEqual(["FR"]);
  expect(paragraphs).toEqual([paragraph("SYN-7")]);
});

test("overlapping profiles retain all interpretations and require lawyer review", () => {
  const found = single(extractMultiJurisdictionCitations([paragraph("SYN-42")], context({ comparative: ["FR"] }), [], [profile("DE"), profile("FR")]));
  expect(found.status).toBe("needs_review");
  expect(found.matches.map(match => match.jurisdiction)).toEqual(["DE", "FR"]);
  expect(found.citation.raw).toBe("SYN-42");
});

test("two overlapping rules within one profile are also ambiguous", () => {
  const found = single(extractMultiJurisdictionCitations([paragraph("SYN-42")], context(), [], [
    profile("DE", [rule(), rule({ id: "synthetic-alternate", normalize: "alternate ${id}" })]),
  ]));
  expect(found.status).toBe("needs_review");
  expect(found.matches.map(match => match.ruleId)).toEqual(["synthetic-case", "synthetic-alternate"]);
});

test("a later overlapping pattern extends the representative span rather than losing its suffix", () => {
  const found = single(extractMultiJurisdictionCitations([paragraph("SYN-12(a)")], context({ comparative: ["FR"] }), [], [
    profile("DE"), profile("FR", [rule({ pattern: "(?<id>12)\\(a\\)", normalize: "suffix ${id}(a)" })]),
  ]));
  expect(found.status).toBe("needs_review");
  expect(found.citation.raw).toBe("SYN-12(a)");
  expect(found.citation.location).toMatchObject({ start: 0, end: 9 });
  expect(found.matches).toHaveLength(2);
});

test("separate non-overlapping references and paragraph boundaries remain separate", () => {
  const extraction = extractMultiJurisdictionCitations([
    paragraph("SYN-1 SYN-2"), paragraph("SYN-3", { number: 2, section: 1, part: "footnotes" }),
    paragraph("SYN-4", { number: 3, section: 2, part: "endnotes" }),
  ], context(), [], [profile("DE")]);
  expect(extraction.citations.map(item => item.citation.raw)).toEqual(["SYN-1", "SYN-2", "SYN-3", "SYN-4"]);
  expect(extraction.citations.every(item => item.status === "identified" && item.matches.length === 1)).toBe(true);
  expect(extraction.citations.map(item => item.citation.location.part)).toEqual([undefined, undefined, "footnotes", "endnotes"]);
});

test("existing mainland extraction is reused only when mainland law or forum is selected", () => {
  const mainland: CiteCheckCitation = {
    kind: "statute", law: "合成法", article: 1, raw: "《合成法》第一条", location: { paragraph: 1, start: 0, end: 8 },
  };
  const selected = single(extractMultiJurisdictionCitations([], context({ comparative: ["cn-mainland"] }), [mainland], []));
  expect(selected.citation).toEqual(mainland);
  expect(selected.matches).toEqual([{ jurisdiction: "cn-mainland", profileId: "cn-mainland", ruleId: "existing-extractor", normalized: mainland.raw, notes: [] }]);
  expect(extractMultiJurisdictionCitations([], context(), [mainland], []).citations).toEqual([]);
});

test("exactly 10000 foreign candidates are accepted", () => {
  const text = Array.from({ length: 10_000 }, () => "SYN-1").join(" ");
  const extraction = extractMultiJurisdictionCitations([paragraph(text)], context(), [], [profile("DE")]);
  expect(extraction.citations).toHaveLength(10_000);
  expect(extraction.citations.at(-1)?.citation.location.end).toBe(text.length);
});

test("more than 10000 foreign candidates produces the bounded-extraction error", () => {
  const text = Array.from({ length: 10_001 }, () => "SYN-1").join(" ");
  let failure: unknown;
  try { extractMultiJurisdictionCitations([paragraph(text)], context(), [], [profile("DE")]); }
  catch (error) { failure = error; }
  expect(failure).toBeInstanceOf(ApiError);
  expect(failure).toMatchObject({ status: 413, code: "lexorder_cite_check_count" });
});

test("a foreign format match never claims text or validity verification and never queries the mainland library", async () => {
  const found = single(extractMultiJurisdictionCitations([paragraph("SYN-42")], context(), [], [profile("DE")]));
  const result = await verifyJurisdictionCitation(found, untouchedLibrary(), "2026-12-01", "2026-12-07");
  expect(result).toMatchObject({ lawStatus: "unresolved", articleStatus: "unresolved", quote: { status: "unavailable" }, relevance: "待律师判断" });
  expect(result.version).toBeUndefined();
  expect(result.notes.join("\n")).toContain("尚未核对原文、效力与适用性");
});

test("an ambiguous mainland and foreign overlap does not select the mainland verifier automatically", async () => {
  const mainland: CiteCheckCitation = { kind: "case_number", raw: "SYN-42", caseNumber: "synthetic-cn-42", location: { paragraph: 1, start: 0, end: 6 } };
  const found = single(extractMultiJurisdictionCitations([paragraph("SYN-42")], context({ forum: "cn-mainland" }), [mainland], [profile("DE")]));
  expect(found.status).toBe("needs_review");
  const result = await verifyJurisdictionCitation(found, untouchedLibrary(), "2026-12-01", "2026-12-07");
  expect(result).toMatchObject({ lawStatus: "unresolved", articleStatus: "unresolved", quote: { status: "unavailable" } });
  expect(result.notes.join("\n")).toContain("未自动选定法域");
});

test("an identified mainland citation delegates to the existing verifier with distinct as-of and current dates", async () => {
  const entry: ReturnType<CiteCheckLibrary["versionsFor"]>[number] = {
    id: "synthetic-law", title: "合成法", shortName: "合成法", citationTitle: "《合成法》", sourceUrl: "https://example.test/synthetic-law",
    publishedOn: "2020-01-01", effectiveFrom: "2020-02-01", effectiveTo: "2025-01-01", versionId: "synthetic-law-v1",
    status: "draft", validity: "historical", file: "synthetic-law.json", articleCount: 1,
  };
  const queried: string[] = [];
  const read: string[] = [];
  const library: CiteCheckLibrary = {
    lawNames: [entry.title],
    versionsFor: law => { queried.push(law); return [entry]; },
    readVersion: async value => {
      read.push(value.id);
      return { ...entry, schemaVersion: 1, articles: [{ number: 1, label: "第一条", text: "第一条合成条文正文。", versionId: "synthetic-article-v1" }] };
    },
  };
  const mainland: CiteCheckCitation = {
    kind: "statute", law: "合成法", article: 1, quote: "合成条文正文。", raw: "《合成法》第一条", location: { paragraph: 1, start: 0, end: 8 },
  };
  const found = single(extractMultiJurisdictionCitations([], context({ forum: "cn-mainland", governingLaw: [] }), [mainland], []));
  const result = await verifyJurisdictionCitation(found, library, "2024-12-01", "2026-12-07");
  expect(queried).toEqual(["合成法"]);
  expect(read).toEqual(["synthetic-law"]);
  expect(result).toMatchObject({
    lawStatus: "found", articleStatus: "found", quote: { status: "matches", expected: "合成条文正文。" },
    version: { id: "synthetic-law-v1", asOfStatus: "current", status: "historical", draft: true },
  });
});

test("mainland verification errors propagate instead of being recast as an unresolved foreign match", async () => {
  const citation: CiteCheckCitation = { kind: "statute", law: "合成法", article: 1, raw: "《合成法》第一条", location: { paragraph: 1, start: 0, end: 8 } };
  const found = single(extractMultiJurisdictionCitations([], context({ forum: "cn-mainland" }), [citation], []));
  const library: CiteCheckLibrary = {
    lawNames: ["合成法"], versionsFor: () => { throw new ApiError(503, "synthetic_library_unavailable", "Synthetic library unavailable"); },
    readVersion: async () => { throw new Error("Unreachable synthetic read"); },
  };
  await expect(verifyJurisdictionCitation(found, library, "2026-12-01", "2026-12-07"))
    .rejects.toMatchObject({ status: 503, code: "synthetic_library_unavailable" });
});
