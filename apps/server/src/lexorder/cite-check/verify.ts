import { z } from "zod";
import type { CiteCheckCitation, CiteCheckVerification } from "@legalwork/types/lexorder-cite-check";
import { ApiError } from "../../errors.js";
import { jurisdictionProvider } from "../jurisdiction-provider.js";

import { loadStatuteCatalog, statuteAliases, statuteNameKey, statuteVersionKey, type StatuteIndexEntry, type CatalogStatute } from "../statute-catalog.js";
import { inheritedEffectiveNote, repealNote, unstatedEffectiveNote, type statuteArticle } from "../statute-schema.js";

type IndexEntry = StatuteIndexEntry;
type Statute = CatalogStatute;
type Article = z.infer<typeof statuteArticle>;
type LawCitation = Extract<CiteCheckCitation, { kind: "statute" }>;
type Version = NonNullable<CiteCheckVerification["version"]>;
type Quote = CiteCheckVerification["quote"];

export interface CiteCheckLibrary {
  lawNames: readonly string[];
  versionsFor: (law: string) => readonly IndexEntry[];
  readVersion: (entry: IndexEntry) => Promise<Statute>;
}

export const noOriginalTextLibrary: CiteCheckLibrary = {
  lawNames: [],
  versionsFor: () => [],
  readVersion: async () => { throw libraryError("本次核引范围没有原文库。"); },
};

const lawKey = statuteNameKey;

function libraryError(message: string): ApiError {
  return new ApiError(500, "lexorder_cite_check_library", message);
}

export async function loadCiteCheckLibrary(directory?: string | readonly string[]): Promise<CiteCheckLibrary> {
  const roots = typeof directory === "string" ? [directory] : directory ?? jurisdictionProvider.resources(
    await jurisdictionProvider.forSelection([], true), "statutes").map(item => item.path);
  const catalog = await loadStatuteCatalog(roots);
  const byName = new Map<string, IndexEntry[]>();
  const names = new Set<string>();
  for (const entry of catalog.entries) {
    for (const name of [entry.id, entry.title, entry.shortName, entry.citationTitle, ...(entry.aliases ?? []), ...(statuteAliases[entry.id] ?? [])]) {
      const key = lawKey(name);
      if (!key) continue;
      // Local regulations are cited with 《》 anyway; keeping their 25,000 titles out keeps the extraction pattern small.
      if (name !== entry.id && !entry.region) names.add(name);
      const versions = byName.get(key) ?? [];
      if (!versions.includes(entry)) versions.push(entry);
      byName.set(key, versions);
    }
  }
  return { lawNames: [...names], versionsFor: law => byName.get(lawKey(law)) ?? [], readVersion: catalog.readVersion };
}

function statusOnDate(entry: IndexEntry, date: string): Version["status"] {
  if (date < entry.effectiveFrom) return "not_yet_effective";
  if (entry.effectiveTo) return date >= entry.effectiveTo ? "historical" : "current";
  return entry.validity === "historical" ? "unknown" : "current";
}

/** The nine laws that Article 1260 of the Civil Code repealed on its commencement. A fallback for data that records no end date for them. */
const CIVIL_CODE_REPEALED = /^中华人民共和国(?:婚姻法|继承法|民法通则|收养法|担保法|合同法|物权法|侵权责任法|民法总则)$/u;
const CIVIL_CODE_COMMENCED = "2021-01-01";
const repealedByCivilCode = (entry: IndexEntry) => !entry.effectiveTo && CIVIL_CODE_REPEALED.test(entry.title);

/** Community data records no repeal, so its open-ended versions are not reported as in force. */
function reportedStatus(entry: IndexEntry, date: string): Version["status"] {
  if (repealedByCivilCode(entry) && date >= CIVIL_CODE_COMMENCED) return "historical";
  const status = statusOnDate(entry, date);
  return status === "current" && entry.status === "community" && !entry.effectiveTo ? "unknown" : status;
}

function selectVersion(
  entries: readonly IndexEntry[],
  citation: LawCitation,
  asOf: string,
  notes: string[],
): IndexEntry | undefined {
  if (citation.edition) {
    const edition = citation.edition;
    const published = entries.filter(entry => entry.publishedOn.startsWith(edition));
    const matches = published.length ? published : entries.filter(entry => entry.effectiveFrom.startsWith(edition));
    if (matches.length === 1) return matches[0];
    notes.push(matches.length ? "所引版本对应多个已收录版本，请核对具体公布或施行日期。" : "法规库未收录文中指定的版本。");
    return;
  }

  const effective = entries.filter(entry => statusOnDate(entry, asOf) === "current");
  if (effective.length === 1) return effective[0];
  // Overlaps are resolved only between versions of one statute; same-named texts of different regions stay ambiguous.
  if (effective.length > 1 && effective.every(entry => statuteVersionKey(entry) === statuteVersionKey(effective[0]))) {
    // A text published after the date was not the text in force then, even when it carries an earlier commencement date.
    const published = effective.filter(entry => entry.publishedOn <= asOf);
    const candidates = published.length ? published : effective;
    if (candidates.length === 1) return candidates[0];
    // Texts taking effect on the same day: the latest published one is in force.
    const [latest, next] = [...candidates].sort((a, b) => b.publishedOn.localeCompare(a.publishedOn));
    if (candidates.every(entry => entry.effectiveFrom === latest.effectiveFrom) && latest.publishedOn !== next.publishedOn) return latest;
  }
  if (effective.length > 1) {
    notes.push("库内多个版本的施行区间重叠，请核对版本。");
    return;
  }

  const ordered = [...entries].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom) || b.publishedOn.localeCompare(a.publishedOn));
  const previous = ordered.find(entry => entry.effectiveFrom <= asOf);
  if (previous && ordered.some(entry => entry.effectiveFrom > asOf)) {
    notes.push("库内已收录版本的施行区间未覆盖核对日期。");
    return;
  }
  notes.push(previous
    ? "核对日期已超出库内收录的施行区间，以下为截至该日期最近一次施行的收录版本。"
    : "核对日期早于库内收录的施行区间，以下为最早施行的收录版本。");
  return previous ?? ordered.at(-1);
}

const chineseDigits = new Map([..."零一二三四五六七八九"].map((char, index) => [char, index]));
const chineseUnits = new Map([["十", 10], ["百", 100], ["千", 1000]]);
const numericLabel = "[0-9〇零一二三四五六七八九十百千两]+";
const suffixPattern = new RegExp(`^第${numericLabel}条之(${numericLabel})$`, "u");
const itemPattern = new RegExp(`^\\((${numericLabel})\\)`, "u");
const subitemPattern = /^\d+(?:\.(?!\d)|、|\))/u;

function ordinal(value: string): number | undefined {
  const label = value.normalize("NFKC").replace(/〇/gu, "零").replace(/两/gu, "二");
  if (/^\d+$/u.test(label)) return Number(label);
  if (!/[十百千]/u.test(label)) {
    const digits = [...label].map(char => chineseDigits.get(char));
    return digits.includes(undefined) ? undefined : Number(digits.join(""));
  }
  let total = 0;
  let digit: number | undefined;
  for (const char of label) {
    const unit = chineseUnits.get(char);
    if (unit) {
      total += (digit ?? 1) * unit;
      digit = undefined;
    } else {
      digit = chineseDigits.get(char);
      if (digit === undefined) return;
    }
  }
  return total + (digit ?? 0);
}

function findArticle(version: Statute, citation: LawCitation): Article | undefined {
  return version.articles.find(article => {
    if (article.number !== citation.article) return false;
    const label = article.label.normalize("NFKC").replace(/\s/gu, "");
    const suffix = suffixPattern.exec(label);
    return suffix ? ordinal(suffix[1]) === citation.articleSuffix : citation.articleSuffix === undefined;
  });
}

function articleScope(article: Article, citation: LawCitation, notes: string[]): string | undefined {
  if (citation.relative === "previous_paragraph" && citation.paragraph === undefined) {
    notes.push("“前款”缺少可确定的款号，请结合上下文核对。");
    return;
  }
  if (citation.paragraph === undefined && citation.item === undefined) return article.text.trim();
  const body = article.text.trim();
  const bodyWithoutLabel = body.startsWith(article.label) ? body.slice(article.label.length).trimStart() : body;

  // Separate top-level paragraphs while keeping an enumerated list within its parent paragraph.
  const paragraphs: { lines: string[]; items: Map<number, string[]> }[] = [];
  let activeItem: string[] | undefined;
  for (const line of bodyWithoutLabel.split(/\r?\n/u).map(part => part.trim()).filter(Boolean)) {
    const normalized = line.normalize("NFKC");
    const item = itemPattern.exec(normalized);
    const nested = activeItem && subitemPattern.test(normalized);
    let paragraph = paragraphs.at(-1);
    if (!paragraph || (!item && !nested)) {
      paragraph = { lines: [], items: new Map() };
      paragraphs.push(paragraph);
      activeItem = undefined;
    }
    paragraph.lines.push(line);
    if (item) {
      const number = ordinal(item[1]);
      activeItem = [line];
      if (number !== undefined) paragraph.items.set(number, activeItem);
    } else {
      activeItem?.push(line);
    }
  }

  const mapping = article.paragraphMapping;
  const repealedParagraphs = article.repealedParagraphs ?? [];
  if (new Set(repealedParagraphs.map(part => part.number)).size !== repealedParagraphs.length) {
    notes.push("库内条文的废止款记录重复，无法可靠定位所引款项。");
    return;
  }
  if (mapping) {
    const textNumbers = new Set(mapping.map(part => part.textParagraph));
    const originalNumbers = new Set(mapping.map(part => part.originalParagraph));
    const invalid = mapping.length !== paragraphs.length
      || textNumbers.size !== mapping.length
      || originalNumbers.size !== mapping.length
      || mapping.some(part => part.textParagraph > paragraphs.length
        || repealedParagraphs.some(repealed => repealed.number === part.originalParagraph));
    if (invalid) {
      notes.push("库内条文的原款号映射不完整、重复或与废止款冲突，无法可靠定位所引款项。");
      return;
    }
  }

  if (citation.paragraph !== undefined) {
    const repealed = repealedParagraphs.find(part => part.number === citation.paragraph);
    if (repealed) {
      notes.push(`所引原第${repealed.number}款自${repealed.effectiveTo}起废止，所选汇编不收录该款；核对更早事实须使用相应历史版本。依据：${repealed.basis}；${repealed.sourceUrl}`);
      return;
    }
    if (repealedParagraphs.length > 0 && !mapping) {
      notes.push("库内条文含部分废止记录，但缺少现存正文与原款号的映射，无法可靠定位所引款号。");
      return;
    }
  }

  let textParagraphNumber = citation.paragraph;
  if (mapping && citation.paragraph !== undefined) {
    textParagraphNumber = mapping.find(part => part.originalParagraph === citation.paragraph)?.textParagraph;
  }
  const paragraph = textParagraphNumber === undefined ? undefined : paragraphs[textParagraphNumber - 1];
  if (citation.paragraph !== undefined && !paragraph) {
    notes.push("库内条文找不到所引款号。");
    return;
  }
  if (mapping && citation.paragraph !== undefined && textParagraphNumber !== undefined
    && textParagraphNumber !== citation.paragraph) {
    notes.push(`所选汇编的第${textParagraphNumber}个现存正文款对应原第${citation.paragraph}款，引用仍使用原款号。`);
  }
  if (citation.item === undefined) {
    if (!paragraph) return;
    const prefix = citation.paragraph === 1 ? body.slice(0, body.length - bodyWithoutLabel.length) : "";
    return prefix + paragraph.lines.join("\n");
  }

  const itemNumber = citation.item;
  const items = (paragraph ? [paragraph] : paragraphs).flatMap(part => {
    const item = part.items.get(itemNumber);
    return item === undefined ? [] : [item.join("\n")];
  });
  if (items.length === 1) return items[0];
  notes.push(items.length ? "所引项号在库内条文中重复出现，请核对款号。" : "库内条文找不到所引项号。");
}

type NormalizedText = {
  raw: string;
  characters: string[];
  offsets: { start: number; end: number }[];
};

function normalize(text: string): NormalizedText {
  const characters: string[] = [];
  const offsets: NormalizedText["offsets"] = [];
  for (const match of text.matchAll(/.\p{Mark}*/gsu)) {
    const chunk = match[0];
    for (const character of chunk.normalize("NFKC").replace(/\s/gu, "")) {
      characters.push(character);
      offsets.push({ start: match.index, end: match.index + chunk.length });
    }
  }
  return { raw: text, characters, offsets };
}

function excerpt(text: NormalizedText, start: number, end: number): string {
  return end > start ? text.raw.slice(text.offsets[start].start, text.offsets[end - 1].end) : "";
}

function exactQuote(source: NormalizedText, quoted: NormalizedText): string | undefined {
  const body = source.characters.join("");
  const position = body.indexOf(quoted.characters.join(""));
  if (position === -1) return;
  const start = [...body.slice(0, position)].length;
  return excerpt(source, start, start + quoted.characters.length);
}

type Difference = { expected: string; actual: string };

function closestExcerpt(source: NormalizedText, quoted: NormalizedText): { expected: string; differences: Difference[] } {
  const expected = source.characters;
  const actual = quoted.characters;
  const columns = expected.length + 1;
  const cells = columns * (actual.length + 1);
  const whole = { expected: source.raw, differences: [{ expected: source.raw, actual: quoted.raw }] };
  if (cells > 1_000_000) return whole;

  // A local edit alignment permits free source text on either side of a partial quotation.
  const diagonal = 1;
  const insertActual = 2;
  const deleteExpected = 3;
  const trace = new Uint8Array(cells);
  let previous = new Uint32Array(columns);
  let current = new Uint32Array(columns);
  let previousOrigin = Uint32Array.from(previous, (_, column) => column);
  let currentOrigin = new Uint32Array(columns);
  for (let row = 1; row <= actual.length; row += 1) {
    current[0] = row;
    trace[row * columns] = insertActual;
    for (let column = 1; column < columns; column += 1) {
      const substitution = previous[column - 1] + Number(actual[row - 1] !== expected[column - 1]);
      const insertion = previous[column] + 1;
      const deletion = current[column - 1] + 1;
      const best = Math.min(substitution, insertion, deletion);
      current[column] = best;
      if (best === substitution) {
        trace[row * columns + column] = diagonal;
        currentOrigin[column] = previousOrigin[column - 1];
      } else if (best === insertion) {
        trace[row * columns + column] = insertActual;
        currentOrigin[column] = previousOrigin[column];
      } else {
        trace[row * columns + column] = deleteExpected;
        currentOrigin[column] = currentOrigin[column - 1];
      }
    }
    [previous, current] = [current, previous];
    [previousOrigin, currentOrigin] = [currentOrigin, previousOrigin];
  }

  let column = 0;
  let lengthDifference = actual.length;
  for (let candidate = 1; candidate < columns; candidate += 1) {
    const difference = Math.abs(candidate - previousOrigin[candidate] - actual.length);
    if (previous[candidate] < previous[column] || (previous[candidate] === previous[column] && difference < lengthDifference)) {
      column = candidate;
      lengthDifference = difference;
    }
  }
  const end = column;
  let row = actual.length;
  let equal = 0;
  const differences: Difference[] = [];
  let changeEnd: { row: number; column: number } | undefined;

  function endChange() {
    if (!changeEnd) return;
    differences.push({
      expected: excerpt(source, column, changeEnd.column),
      actual: excerpt(quoted, row, changeEnd.row),
    });
    changeEnd = undefined;
  }

  while (row > 0) {
    const move = trace[row * columns + column];
    if (move === diagonal && actual[row - 1] === expected[column - 1]) {
      endChange();
      equal += 1;
    } else {
      changeEnd ??= { row, column };
    }
    if (move !== deleteExpected) row -= 1;
    if (move !== insertActual) column -= 1;
  }
  endChange();
  if (equal * 2 < actual.length) return whole;
  return { expected: excerpt(source, column, end), differences: differences.reverse() };
}

function quoteResult(quoted: NormalizedText | undefined, scope: string | undefined): Quote {
  if (!quoted) return { status: "not_quoted" };
  if (!scope) return { status: "unavailable" };
  if (!/[\p{Letter}\p{Number}]/u.test(quoted.characters.join(""))) return { status: "unavailable" };

  const source = normalize(scope);
  const exact = exactQuote(source, quoted);
  return exact === undefined
    ? { status: "differs", ...closestExcerpt(source, quoted) }
    : { status: "matches", expected: exact };
}

/** Use the same quotation rules for archived research sources and statute checks. */
export function compareCiteSourceQuote(quotation: string | undefined, source: string | undefined): Quote {
  return quoteResult(quotation ? normalize(quotation) : undefined, source);
}

export async function verifyCitation(
  citation: CiteCheckCitation,
  library: CiteCheckLibrary,
  asOf: string,
  today = asOf,
): Promise<CiteCheckVerification> {
  const result: CiteCheckVerification = {
    lawStatus: "unresolved",
    articleStatus: "unresolved",
    quote: { status: "not_quoted" },
    relevance: "待律师判断",
    notes: [],
  };
  if (citation.kind === "case_number") {
    return {
      ...result,
      lawStatus: "not_applicable",
      articleStatus: "not_applicable",
      quote: { status: "not_applicable" },
      notes: [citation.caseType === "guiding" ? "已识别指导案例编号，案例及原文待核实。" : "已识别案号格式，案件是否存在及裁判内容待核实。"],
    };
  }

  const quoted = citation.quote === undefined ? undefined : normalize(citation.quote);
  result.quote = quoteResult(quoted, undefined);
  if (!citation.law) {
    result.notes.push("无法从上下文确定所引法规。");
    return result;
  }

  const entries = library.versionsFor(citation.law);
  if (!entries.length) {
    result.lawStatus = "law_not_found";
    return result;
  }
  if (new Set(entries.map(entry => lawKey(entry.title))).size > 1) {
    result.notes.push("法规简称对应多部法规，请核对全称。");
    return result;
  }
  result.lawStatus = "found";
  const selected = selectVersion(entries, citation, asOf, result.notes);
  if (!selected) return result;

  const version = await library.readVersion(selected);
  let entry = selected;
  const unnumbered = version.structure === "unnumbered";
  let article = unnumbered ? undefined : findArticle(version, citation);
  let scopeNotes: string[] = [];
  const scope = unnumbered ? version.paragraphs?.join(" ") : article ? articleScope(article, citation, scopeNotes) : undefined;
  result.quote = quoteResult(quoted, scope);
  if (scope && !unnumbered) result.provisionText = scope;
  if (unnumbered) scopeNotes.push("该文件没有条号（如批复、决定、通知），已按全文核对引文。");

  if (!unnumbered && !citation.edition && quoted && /[\p{Letter}\p{Number}]/u.test(quoted.characters.join(""))
    && citation.article !== undefined && result.quote.status !== "matches") {
    const otherMatches = [];
    for (const candidate of entries) {
      if (candidate.id === selected.id) continue;
      const candidateArticle = findArticle(await library.readVersion(candidate), citation);
      if (!candidateArticle) continue;
      const candidateNotes: string[] = [];
      const candidateScope = articleScope(candidateArticle, citation, candidateNotes);
      if (!candidateScope) continue;
      const expected = exactQuote(normalize(candidateScope), quoted);
      if (expected !== undefined) {
        otherMatches.push({ entry: candidate, article: candidateArticle, notes: candidateNotes, expected });
      }
    }
    if (otherMatches.length === 1) {
      const match = otherMatches[0];
      entry = match.entry;
      article = match.article;
      scopeNotes = [...scopeNotes, ...match.notes];
      result.quote = { status: "matches", expected: match.expected };
      result.notes.push("引文与所选日期版本的相应条文未能匹配，与库内另一版本的相应条文一致。");
    } else if (otherMatches.length > 1) {
      result.notes.push("其他多个版本包含相同引文，请核对实际引用的版本。");
    }
  }

  // A bundled index may leave out what its file records about the version's dates.
  const facts = entry === selected ? version : await library.readVersion(entry);
  const fromBasis = facts.effectiveFromBasis ?? entry.effectiveFromBasis, repealedBy = facts.repealedBy || entry.repealedBy;
  result.version = {
    id: entry.versionId,
    title: entry.title,
    sourceUrl: entry.sourceUrl,
    publisher: entry.publisher,
    publishedOn: entry.publishedOn,
    effectiveFrom: entry.effectiveFrom,
    // The report records only stated and publication dates; an inherited date is explained in the notes.
    effectiveFromBasis: fromBasis === "inherited" ? undefined : fromBasis,
    effectiveTo: entry.effectiveTo ?? (repealedByCivilCode(entry) ? CIVIL_CODE_COMMENCED : undefined),
    status: reportedStatus(entry, today),
    asOfStatus: reportedStatus(entry, asOf),
    draft: entry.status === "draft",
    sourceKind: entry.status === "verified" ? "verified" : entry.sourceId || entry.status === "community" ? "community" : "bundled",
    sourceCommit: entry.sourceCommit ?? undefined,
    officialValidity: entry.officialValidity,
  };
  result.notes.push(...scopeNotes);
  if (repealedBy && entry.effectiveTo) result.notes.push(`《${entry.title}》${repealNote(entry.effectiveTo, repealedBy, today)}`);
  if (repealedByCivilCode(entry)) result.notes.push(`《${entry.title}》已自2021年1月1日起废止，依据《中华人民共和国民法典》第一千二百六十条；此后发生的事实请改引《民法典》的相应条文。`);
  if (fromBasis === "publication") result.notes.push(unstatedEffectiveNote);
  if (fromBasis === "inherited") result.notes.push(inheritedEffectiveNote(entry.publishedOn));
  if (unnumbered) result.articleStatus = "not_applicable";
  else if (citation.article !== undefined) result.articleStatus = article ? "found" : "article_not_found";
  return result;
}
