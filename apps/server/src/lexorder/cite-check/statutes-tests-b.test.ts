import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CiteCheckCitation } from "@legalwork/types/lexorder-cite-check";
import { loadCiteCheckLibrary, verifyCitation, type CiteCheckLibrary } from "./verify.js";

type LawCitation = Extract<CiteCheckCitation, { kind: "statute" }>;
type Statute = Awaited<ReturnType<CiteCheckLibrary["readVersion"]>>;
type Article = Statute["articles"][number];

const second = "合成原第二款正文。";
const fourth = "合成原第四款正文。";
const seventh = "合成原第七款正文。";
const oldFirst = "合成已废止第一款正文。";
const asOf = "2027-01-01";
let temporaryRoot: string;

beforeEach(async () => {
  temporaryRoot = await mkdtemp(join(tmpdir(), "lexorder-tests-b-statutes-"));
});

afterEach(async () => {
  await rm(temporaryRoot, { recursive: true, force: true });
});

function citation(overrides: Partial<LawCitation> = {}): LawCitation {
  return {
    kind: "statute", law: "合成测试规则", article: 7, paragraph: 2,
    quote: second, raw: "《合成测试规则》第七条第二款",
    location: { paragraph: 1, start: 0, end: 17 }, ...overrides,
  };
}

function article(overrides: Partial<Article> = {}): Article {
  return {
    number: 7, label: "第七条", text: `第七条${second}\n${fourth}\n${seventh}`, versionId: "synthetic-article-current",
    // Deliberately unsorted: resolution must use the mapping fields, not positions.
    paragraphMapping: [
      { textParagraph: 3, originalParagraph: 7 },
      { textParagraph: 1, originalParagraph: 2 },
      { textParagraph: 2, originalParagraph: 4 },
    ],
    repealedParagraphs: [1, 3, 5, 6].map(number => ({
      number, effectiveTo: asOf, basis: "《合成修订决定》第一条（仅测试）", sourceUrl: "https://example.test/repeal",
    })),
    ...overrides,
  };
}

function version(articles: Article[], overrides: Partial<Statute> = {}): Statute {
  return {
    schemaVersion: 1, id: "synthetic-current", title: "合成测试规则", shortName: "合成测试规则",
    citationTitle: "《合成测试规则》", sourceUrl: "https://example.test/current",
    publishedOn: "2027-01-01", effectiveFrom: asOf, versionId: "synthetic-current-version",
    status: "draft", validity: "current", articles, ...overrides,
  };
}

function historicalVersion(overrides: Partial<Statute> = {}): Statute {
  return version([article({
    text: `第七条${oldFirst}\n${second}`, paragraphMapping: undefined, repealedParagraphs: undefined,
  })], {
    id: "synthetic-historical", versionId: "synthetic-historical-version",
    sourceUrl: "https://example.test/history", publishedOn: "2020-01-01",
    effectiveFrom: "2020-02-01", effectiveTo: asOf, validity: "historical", ...overrides,
  });
}

async function fixtureLibrary(versions: Statute[], name = "library"): Promise<CiteCheckLibrary> {
  const directory = join(temporaryRoot, name);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "index.json"), JSON.stringify({
    schemaVersion: 1, jurisdiction: "cn-mainland",
    statutes: versions.map(({ articles, ...metadata }) => ({
      ...metadata, file: `${metadata.id}.json`, articleCount: articles.length,
    })),
  }));
  for (const entry of versions) await writeFile(join(directory, `${entry.id}.json`), JSON.stringify(entry));
  return loadCiteCheckLibrary(directory);
}

for (const fixture of [
  { original: 2, physical: 1, quote: second },
  { original: 4, physical: 2, quote: fourth },
  { original: 7, physical: 3, quote: seventh },
]) {
  test(`TESTS-B: surviving original paragraph ${fixture.original} is preserved across multiple repeal gaps`, async () => {
    const result = await verifyCitation(citation({ paragraph: fixture.original, quote: fixture.quote }), await fixtureLibrary([version([article()])]), asOf);
    expect(result.articleStatus).toBe("found");
    expect(result.quote).toEqual({ status: "matches", expected: fixture.quote });
    expect(result.version).toMatchObject({ id: "synthetic-current-version", draft: true, asOfStatus: "current" });
    expect(result.notes).toContain(`所选汇编的第${fixture.physical}个现存正文款对应原第${fixture.original}款，引用仍使用原款号。`);
  });
}

for (const paragraph of [1, 3, 5, 6]) {
  test(`TESTS-B: repealed original paragraph ${paragraph} cannot borrow a physical surviving paragraph`, async () => {
    const result = await verifyCitation(citation({ paragraph }), await fixtureLibrary([version([article()])]), asOf);
    expect(result.articleStatus).toBe("found");
    expect(result.quote.status).toBe("unavailable");
    expect(result.notes.join("\n")).toContain(`所引原第${paragraph}款自${asOf}起废止`);
    expect(result.notes.join("\n")).toContain("https://example.test/repeal");
  });
}

function enumeratedArticle(): Article {
  return article({
    text: "第七条合成原第二款：\n（一）甲款第一项。\n（二）甲款第二项。\n合成原第四款：\n（一）乙款第一项。\n（二）乙款第二项。\n" + seventh,
  });
}

test("TESTS-B: repeated item numbers stay inside their mapped original parent paragraphs", async () => {
  const library = await fixtureLibrary([version([enumeratedArticle()])]);
  const first = await verifyCitation(citation({ paragraph: 2, item: 2, quote: "甲款第二项。" }), library, asOf);
  const secondParent = await verifyCitation(citation({ paragraph: 4, item: 2, quote: "乙款第二项。" }), library, asOf);
  const wrongParent = await verifyCitation(citation({ paragraph: 4, item: 2, quote: "甲款第二项。" }), library, asOf);
  expect(first.quote).toEqual({ status: "matches", expected: "甲款第二项。" });
  expect(secondParent.quote).toEqual({ status: "matches", expected: "乙款第二项。" });
  expect(wrongParent.quote.status).toBe("differs");
});

test("TESTS-B: an item-only reference remains ambiguous when two surviving paragraphs reuse its number", async () => {
  const result = await verifyCitation(citation({ paragraph: undefined, item: 2, quote: "甲款第二项。" }), await fixtureLibrary([version([enumeratedArticle()])]), asOf);
  expect(result.quote.status).toBe("unavailable");
  expect(result.notes).toContain("所引项号在库内条文中重复出现，请核对款号。");
});

test("TESTS-B: an absent original paragraph does not fall back to another surviving paragraph", async () => {
  const result = await verifyCitation(citation({ paragraph: 8, quote: seventh }), await fixtureLibrary([version([article()])]), asOf);
  expect(result.quote.status).toBe("unavailable");
  expect(result.notes).toContain("库内条文找不到所引款号。");
});

test("TESTS-B: article-level verification can match surviving text but cannot resurrect repealed text", async () => {
  const library = await fixtureLibrary([version([article()])]);
  const surviving = await verifyCitation(citation({ paragraph: undefined, quote: fourth }), library, asOf);
  const removed = await verifyCitation(citation({ paragraph: undefined, quote: oldFirst }), library, asOf);
  expect(surviving.quote).toEqual({ status: "matches", expected: fourth });
  expect(surviving.notes).toEqual([]);
  expect(removed.quote.status).toBe("differs");
});

test("TESTS-B: the day before repeal uses the historical original first paragraph", async () => {
  const historical = historicalVersion();
  const library = await fixtureLibrary([version([article()]), historical]);
  const result = await verifyCitation(citation({ paragraph: 1, quote: oldFirst }), library, "2026-12-31", asOf);
  expect(result.quote).toEqual({ status: "matches", expected: oldFirst });
  expect(result.version).toMatchObject({ id: historical.versionId, asOfStatus: "current", status: "historical", effectiveTo: asOf });
  expect(result.notes).toEqual([]);
});

test("TESTS-B: the repeal day selects the new compilation even when the citation has no quotation", async () => {
  const library = await fixtureLibrary([historicalVersion(), version([article()])]);
  const result = await verifyCitation(citation({ paragraph: 1, quote: undefined }), library, asOf);
  expect(result.version).toMatchObject({ id: "synthetic-current-version", status: "current", asOfStatus: "current" });
  expect(result.articleStatus).toBe("found");
  expect(result.quote.status).toBe("not_quoted");
  expect(result.notes.join("\n")).toContain(`所引原第1款自${asOf}起废止`);
});

test("TESTS-B: an explicit new edition cannot silently switch to a historical matching quotation", async () => {
  const library = await fixtureLibrary([historicalVersion(), version([article()])]);
  const result = await verifyCitation(citation({ edition: "2027", paragraph: 1, quote: oldFirst }), library, asOf);
  expect(result.version?.id).toBe("synthetic-current-version");
  expect(result.quote.status).toBe("unavailable");
  expect(result.notes.join("\n")).not.toContain("与库内另一版本的相应条文一致");
});

test("TESTS-B: multiple historical matches preserve ambiguity and the selected compilation's repeal note", async () => {
  const earlier = historicalVersion({
    id: "synthetic-earlier", versionId: "synthetic-earlier-version", publishedOn: "2015-01-01",
    effectiveFrom: "2015-02-01", effectiveTo: "2020-02-01",
  });
  const library = await fixtureLibrary([earlier, historicalVersion(), version([article()])]);
  const result = await verifyCitation(citation({ paragraph: 1, quote: oldFirst }), library, asOf);
  expect(result.version?.id).toBe("synthetic-current-version");
  expect(result.quote.status).toBe("unavailable");
  expect(result.notes).toContain("其他多个版本包含相同引文，请核对实际引用的版本。");
  expect(result.notes.join("\n")).toContain(`所引原第1款自${asOf}起废止`);
});

test("TESTS-B: separate library instances with identical version IDs cannot share cached article text", async () => {
  const a = await fixtureLibrary([version([article()])], "library-a");
  const bText = "另一合成库原第二款正文。";
  const b = await fixtureLibrary([version([article({ text: `第七条${bText}\n${fourth}\n${seventh}` })])], "library-b");
  const [aResult, bResult] = await Promise.all([
    verifyCitation(citation(), a, asOf),
    verifyCitation(citation({ quote: bText }), b, asOf),
  ]);
  expect(aResult.quote).toEqual({ status: "matches", expected: second });
  expect(bResult.quote).toEqual({ status: "matches", expected: bText });
  const crossLibrary = await verifyCitation(citation(), b, asOf);
  expect(crossLibrary.quote.status).toBe("differs");
});

test("TESTS-B: an inserted article keeps its own original-paragraph mapping", async () => {
  const inserted = article({ label: "第七条之一", text: `第七条之一插入条第二款正文。\n${fourth}\n${seventh}` });
  const library = await fixtureLibrary([version([article(), inserted])]);
  const ordinary = await verifyCitation(citation(), library, asOf);
  const suffixed = await verifyCitation(citation({ articleSuffix: 1, quote: "插入条第二款正文。" }), library, asOf);
  expect(ordinary.quote).toEqual({ status: "matches", expected: second });
  expect(suffixed.quote).toEqual({ status: "matches", expected: "插入条第二款正文。" });
  expect(suffixed.notes).toContain("所选汇编的第1个现存正文款对应原第2款，引用仍使用原款号。");
});

for (const fixture of [
  { name: "zero physical index", textParagraph: 0, originalParagraph: 2 },
  { name: "negative original number", textParagraph: 1, originalParagraph: -2 },
]) {
  test(`TESTS-B: a ${fixture.name} is a corrupt statute file rather than a missing citation`, async () => {
    const library = await fixtureLibrary([version([article({
      paragraphMapping: [{ textParagraph: fixture.textParagraph, originalParagraph: fixture.originalParagraph }],
    })])]);
    await expect(verifyCitation(citation(), library, asOf)).rejects.toThrow("法规文件无法读取，或与索引记录不一致");
  });
}

for (const state of ["invalid-json", "metadata-mismatch"]) {
  test(`TESTS-B: ${state} in a mapped version surfaces a library error`, async () => {
    const current = version([article()]);
    const library = await fixtureLibrary([current]);
    await writeFile(join(temporaryRoot, "library", `${current.id}.json`), state === "invalid-json"
      ? "{" : JSON.stringify({ ...current, versionId: "synthetic-unregistered-version" }));
    await expect(verifyCitation(citation(), library, asOf)).rejects.toThrow("法规文件无法读取，或与索引记录不一致");
  });
}
