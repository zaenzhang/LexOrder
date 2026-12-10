import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CiteCheckCitation } from "@legalwork/types/lexorder-cite-check";
import type { ServerConfig } from "../../types.js";
import { lookupStatute, writeStatuteSettings } from "../statute-library.js";
import { loadCiteCheckLibrary, verifyCitation, type CiteCheckLibrary } from "./verify.js";

type LawCitation = Extract<CiteCheckCitation, { kind: "statute" }>;
type Statute = Awaited<ReturnType<CiteCheckLibrary["readVersion"]>>;
type Article = Statute["articles"][number];

const bundledDirectory = fileURLToPath(new URL("../../../resources/lexorder/law-data/cn-mainland/statutes/", import.meta.url));
const asOf = "2026-12-07";
const laborQuote = "企业停薪留职人员、未达到法定退休年龄的内退人员、下岗待岗人员以及企业经营性停产放长假人员，因与新的用人单位发生用工争议而提起诉讼的，人民法院应当按劳动关系处理。";
const repealedQuote = "用人单位与其招用的已经依法享受养老保险待遇或领取退休金的人员发生用工争议而提起诉讼的，人民法院应当按劳务关系处理。";
const repeal = {
  number: 1,
  effectiveTo: "2025-09-01",
  basis: "《最高人民法院关于审理劳动争议案件适用法律问题的解释（二）》第二十一条",
  sourceUrl: "https://www.court.gov.cn/zixun/xiangqing/472691.html",
};
let temporaryRoot: string;

beforeEach(async () => {
  temporaryRoot = await mkdtemp(join(tmpdir(), "lexorder-statutes-"));
});

afterEach(async () => {
  await rm(temporaryRoot, { recursive: true, force: true });
});

function citation(overrides: Partial<LawCitation> = {}): LawCitation {
  return {
    kind: "statute", law: "劳动争议解释（一）", article: 32, paragraph: 2,
    quote: laborQuote, raw: "第三十二条第二款", location: { paragraph: 1, start: 0, end: 8 },
    ...overrides,
  };
}

function article(overrides: Partial<Article> = {}): Article {
  return {
    number: 32, label: "第三十二条", text: "第三十二条原第一款正文。\n原第二款正文。",
    versionId: "fixture-article", ...overrides,
  };
}

function version(articles: Article[], overrides: Partial<Statute> = {}): Statute {
  return {
    schemaVersion: 1, id: "fixture-current", title: "劳动争议解释（一）",
    shortName: "劳动争议解释（一）", citationTitle: "《劳动争议解释（一）》",
    sourceUrl: "https://example.test/statute", publishedOn: "2020-12-29",
    effectiveFrom: "2025-09-01", versionId: "fixture-current-version",
    status: "draft", validity: "current", articles, ...overrides,
  };
}

async function fixtureLibrary(versions: Statute[]): Promise<CiteCheckLibrary> {
  const statutes = versions.map(({ articles, ...metadata }) => ({
    ...metadata, file: `${metadata.id}.json`, articleCount: articles.length,
  }));
  await writeFile(join(temporaryRoot, "index.json"), JSON.stringify({
    schemaVersion: 1, jurisdiction: "cn-mainland", statutes,
  }));
  for (const entry of versions) {
    await writeFile(join(temporaryRoot, `${entry.id}.json`), JSON.stringify(entry));
  }
  return loadCiteCheckLibrary(temporaryRoot);
}

test("the bundled labor interpretation resolves original paragraph two and retains draft status", async () => {
  const result = await verifyCitation(citation(), await loadCiteCheckLibrary(bundledDirectory), asOf);
  expect(result.lawStatus).toBe("found");
  expect(result.articleStatus).toBe("found");
  expect(result.quote).toEqual({ status: "matches", expected: laborQuote });
  expect(result.provisionText).toContain(laborQuote);
  expect(result.version).toMatchObject({ draft: true, status: "current", effectiveFrom: "2025-09-01" });
  expect(result.notes).toContain("所选汇编的第1个现存正文款对应原第2款，引用仍使用原款号。");
});

for (const quote of [repealedQuote, laborQuote, undefined]) {
  test(`the bundled repealed first paragraph is explained with ${quote === undefined ? "no quotation" : quote === laborQuote ? "a misnumbered quotation" : "its old quotation"}`, async () => {
    const result = await verifyCitation(citation({ paragraph: 1, quote }), await loadCiteCheckLibrary(bundledDirectory), asOf);
    expect(result.lawStatus).toBe("found");
    expect(result.articleStatus).toBe("found");
    expect(result.quote.status).toBe(quote === undefined ? "not_quoted" : "unavailable");
    expect(result.notes.join("\n")).toContain("所引原第1款自2025-09-01起废止");
    expect(result.notes.join("\n")).toContain(repeal.basis);
    expect(result.notes.join("\n")).toContain(repeal.sourceUrl);
  });
}

test("whole-article comparison still matches only the current bundled text", async () => {
  const library = await loadCiteCheckLibrary(bundledDirectory);
  const current = await verifyCitation(citation({ paragraph: undefined }), library, asOf);
  expect(current.quote).toEqual({ status: "matches", expected: laborQuote });
  expect(current.notes).toEqual([]);
  const old = await verifyCitation(citation({ paragraph: undefined, quote: repealedQuote }), library, asOf);
  expect(old.quote.status).toBe("differs");
});

test("a unique historical match keeps the selected compilation's repeal note", async () => {
  const current = version([article({
    text: `第三十二条${laborQuote}`,
    paragraphMapping: [{ textParagraph: 1, originalParagraph: 2 }],
    repealedParagraphs: [repeal],
  })]);
  const historical = version([article({ text: `第三十二条${repealedQuote}\n${laborQuote}` })], {
    id: "fixture-historical", versionId: "fixture-historical-version",
    effectiveFrom: "2021-01-01", effectiveTo: "2025-09-01", validity: "historical",
  });
  const result = await verifyCitation(citation({ paragraph: 1, quote: repealedQuote }), await fixtureLibrary([current, historical]), asOf);
  expect(result.quote).toEqual({ status: "matches", expected: repealedQuote });
  expect(result.version).toMatchObject({ id: historical.versionId, status: "historical", asOfStatus: "historical" });
  expect(result.notes.join("\n")).toContain("与库内另一版本的相应条文一致");
  expect(result.notes.join("\n")).toContain("所引原第1款自2025-09-01起废止");
});

test("legacy articles without mappings still resolve paragraphs and enumerated items", async () => {
  const library = await fixtureLibrary([version([article({
    text: "第三十二条原第一款正文。\n原第二款正文：\n（一）第一项文字。\n（二）第二项文字。",
  })])]);
  const paragraph = await verifyCitation(citation({ quote: "原第二款正文：" }), library, asOf);
  expect(paragraph.quote.status).toBe("matches");
  const item = await verifyCitation(citation({ item: 2, quote: "第二项文字。" }), library, asOf);
  expect(item.quote.status).toBe("matches");
  const itemOnly = await verifyCitation(citation({ paragraph: undefined, item: 1, quote: "第一项文字。" }), library, asOf);
  expect(itemOnly.quote.status).toBe("matches");
});

test("mapped paragraphs keep enumerated items within their original parent paragraph", async () => {
  const library = await fixtureLibrary([version([article({
    text: "第三十二条现存正文：\n（一）第一项文字。\n（二）第二项文字。",
    paragraphMapping: [{ textParagraph: 1, originalParagraph: 2 }], repealedParagraphs: [repeal],
  })])]);
  const result = await verifyCitation(citation({ item: 2, quote: "第二项文字。" }), library, asOf);
  expect(result.quote).toEqual({ status: "matches", expected: "第二项文字。" });
  expect(result.notes).toContain("所选汇编的第1个现存正文款对应原第2款，引用仍使用原款号。");
});

test("a missing original paragraph never falls back to its physical position", async () => {
  const library = await fixtureLibrary([version([article({
    text: "第三十二条现存正文。", paragraphMapping: [{ textParagraph: 1, originalParagraph: 2 }],
  })])]);
  const result = await verifyCitation(citation({ paragraph: 1, quote: "现存正文。" }), library, asOf);
  expect(result.quote.status).toBe("unavailable");
  expect(result.notes).toContain("库内条文找不到所引款号。");
});

test("a partial repeal without a mapping does not guess the surviving paragraph number", async () => {
  const library = await fixtureLibrary([version([article({ repealedParagraphs: [repeal] })])]);
  const result = await verifyCitation(citation({ quote: "原第二款正文。" }), library, asOf);
  expect(result.quote.status).toBe("unavailable");
  expect(result.notes).toContain("库内条文含部分废止记录，但缺少现存正文与原款号的映射，无法可靠定位所引款号。");
});

const invalidMappings: { name: string; mapping: NonNullable<Article["paragraphMapping"]>; repealedParagraphs?: Article["repealedParagraphs"] }[] = [
  { name: "incomplete", mapping: [{ textParagraph: 1, originalParagraph: 1 }] },
  { name: "duplicate text paragraph", mapping: [{ textParagraph: 1, originalParagraph: 1 }, { textParagraph: 1, originalParagraph: 2 }] },
  { name: "duplicate original paragraph", mapping: [{ textParagraph: 1, originalParagraph: 2 }, { textParagraph: 2, originalParagraph: 2 }] },
  { name: "out-of-range text paragraph", mapping: [{ textParagraph: 1, originalParagraph: 1 }, { textParagraph: 3, originalParagraph: 2 }] },
  { name: "repeal conflict", mapping: [{ textParagraph: 1, originalParagraph: 1 }, { textParagraph: 2, originalParagraph: 2 }], repealedParagraphs: [repeal] },
];

for (const invalid of invalidMappings) {
  test(`an ${invalid.name} mapping makes paragraph comparison unavailable`, async () => {
    const library = await fixtureLibrary([version([article({
      paragraphMapping: invalid.mapping, repealedParagraphs: invalid.repealedParagraphs,
    })])]);
    const result = await verifyCitation(citation({ quote: "原第二款正文。" }), library, asOf);
    expect(result.articleStatus).toBe("found");
    expect(result.quote.status).toBe("unavailable");
    expect(result.notes).toContain("库内条文的原款号映射不完整、重复或与废止款冲突，无法可靠定位所引款项。");
  });
}

test("duplicate repeal records make paragraph comparison unavailable", async () => {
  const library = await fixtureLibrary([version([article({ repealedParagraphs: [repeal, repeal] })])]);
  const result = await verifyCitation(citation({ quote: "原第二款正文。" }), library, asOf);
  expect(result.quote.status).toBe("unavailable");
  expect(result.notes).toContain("库内条文的废止款记录重复，无法可靠定位所引款项。");
});

test("general statute lookup preserves bundled draft, consolidation and paragraph metadata", async () => {
  const config: ServerConfig = {
    host: "127.0.0.1", port: 0, token: "test", hostToken: "test", configPath: join(temporaryRoot, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [], authorizedRoots: [], readOnly: false,
    startedAt: 0, tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false,
  };
  await writeStatuteSettings(config, { directory: bundledDirectory });
  const result = await lookupStatute(config, { law: "劳动争议解释（一）", article: 32 });
  expect(result.status).toBe("found");
  if (result.status !== "found") throw new Error(result.status);
  expect(result.statute).toMatchObject({
    status: "draft", versionKind: "consolidated", consolidatedAsOf: "2025-09-01",
    publishedOn: "2020-12-29", originalPublishedOn: "2020-12-29", originalEffectiveFrom: "2021-01-01",
    consolidationBasisPublishedOn: "2025-07-31", consolidationBasisSourceUrl: repeal.sourceUrl,
  });
  expect(result.statute.notes?.length).toBeGreaterThan(0);
  expect(result.article.status).toBe("draft");
  expect(result.article.notes?.length).toBeGreaterThan(0);
  expect(result.article.paragraphMapping).toEqual([{ textParagraph: 1, originalParagraph: 2 }]);
  expect(result.article.repealedParagraphs).toEqual([repeal]);
  expect(result.article.text).toContain(laborQuote);
  expect(result.article.text).not.toContain(repealedQuote);
});

test("texts taking effect on the same day resolve to the latest published one; equal publication dates stay ambiguous", async () => {
  const earlier = version([article({ text: "第三十二条旧文。" })], { id: "fixture-earlier", versionId: "fixture-earlier-version", publishedOn: "2025-07-01" });
  const later = version([article({ text: "第三十二条新文。" })], { id: "fixture-later", versionId: "fixture-later-version", publishedOn: "2025-08-01" });
  const result = await verifyCitation(citation({ paragraph: undefined, quote: "新文" }), await fixtureLibrary([earlier, later]), asOf);
  expect(result.version?.id).toBe(later.versionId);
  expect(result.quote.status).toBe("matches");
  expect(result.notes.join("\n")).not.toContain("重叠");

  const twin = version([article()], { id: "fixture-twin", versionId: "fixture-twin-version", publishedOn: "2025-08-01" });
  const ambiguous = await verifyCitation(citation(), await fixtureLibrary([later, twin]), asOf);
  expect(ambiguous.version).toBeUndefined();
  expect(ambiguous.notes).toContain("库内多个版本的施行区间重叠，请核对版本。");

  // The same name in another region is a different statute, not a later text of this one.
  const elsewhere = version([article({ text: "第三十二条别处文。" })], { id: "fixture-elsewhere", versionId: "fixture-elsewhere-version",
    publishedOn: "2025-09-01", region: "虚构市" });
  const regions = await verifyCitation(citation({ paragraph: undefined, quote: "别处文" }), await fixtureLibrary([later, elsewhere]), asOf);
  expect(regions.version).toBeUndefined();
  expect(regions.notes).toContain("库内多个版本的施行区间重叠，请核对版本。");
});

test("a later text carrying the original commencement date is not used for a date before it was published", async () => {
  const original = version([article({ text: "第三十二条原文。" })], { id: "fixture-original", versionId: "fixture-original-version",
    publishedOn: "1999-01-01", effectiveFrom: "1999-01-01", effectiveTo: "2005-06-01", effectiveToBasis: "next-version" });
  const consolidated = version([article({ text: "第三十二条汇编文。" })], { id: "fixture-consolidated", versionId: "fixture-consolidated-version",
    publishedOn: "2005-06-01", effectiveFrom: "1999-01-01", effectiveFromBasis: "inherited" });
  const library = await fixtureLibrary([original, consolidated]);
  const then = await verifyCitation(citation({ paragraph: undefined, quote: "原文" }), library, "2000-06-01", asOf);
  expect(then.version?.id).toBe(original.versionId);
  expect(then.quote.status).toBe("matches");
  const now = await verifyCitation(citation({ paragraph: undefined, quote: "汇编文" }), library, asOf);
  expect(now.version?.id).toBe(consolidated.versionId);
});

test("a repealed version names its repeal; an inherited date is explained and not reported as stated", async () => {
  const repealed = version([article()], {
    title: "虚构旧星港法", shortName: "虚构旧星港法", citationTitle: "《虚构旧星港法》", effectiveFrom: "2001-01-01", effectiveTo: "2021-01-01",
    effectiveToBasis: "repeal", repealedBy: "《虚构星港法》第九十九条", validity: "historical",
  });
  const result = await verifyCitation(citation({ law: "虚构旧星港法", quote: undefined }), await fixtureLibrary([repealed]), "2020-06-01", asOf);
  expect(result.version).toMatchObject({ effectiveTo: "2021-01-01", asOfStatus: "current", status: "historical" });
  expect(result.notes).toContain("《虚构旧星港法》已于 2021-01-01 废止（《虚构星港法》第九十九条）。");

  const inherited = version([article()], { title: "虚构港务条例", shortName: "虚构港务条例", citationTitle: "《虚构港务条例》",
    publishedOn: "2017-11-04", effectiveFrom: "1999-01-01", effectiveFromBasis: "inherited" });
  const later = await verifyCitation(citation({ law: "虚构港务条例", quote: undefined }), await fixtureLibrary([inherited]), asOf);
  expect(later.version?.effectiveFromBasis).toBeUndefined();
  expect(later.notes).toContain("此为 2017-11-04 公布的文本，施行日期沿用原法，更早时点的条文可能不同。");
});

test("the Civil Code fallback applies only to a repealed law without a recorded end date", async () => {
  const contract = (overrides: Partial<Statute>) => version([article()], { title: "中华人民共和国合同法", shortName: "合同法",
    citationTitle: "《中华人民共和国合同法》", publishedOn: "1999-03-15", effectiveFrom: "1999-10-01", ...overrides });
  const fallback = await verifyCitation(citation({ law: "合同法", quote: undefined }), await fixtureLibrary([contract({})]), asOf);
  expect(fallback.notes.join("\n")).toContain("依据《中华人民共和国民法典》第一千二百六十条");
  const recorded = await verifyCitation(citation({ law: "合同法", quote: undefined }), await fixtureLibrary([contract({
    effectiveTo: "2021-01-01", repealedBy: "《中华人民共和国民法典》第一千二百六十条", validity: "historical" })]), asOf);
  expect(recorded.notes).toContain("《中华人民共和国合同法》已于 2021-01-01 废止（《中华人民共和国民法典》第一千二百六十条）。");
  expect(recorded.notes.join("\n")).not.toContain("此后发生的事实");
});
