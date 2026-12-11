import { MAINLAND_JURISDICTION } from "../mainland.js";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DOMParser, type Element } from "@xmldom/xmldom";
import { unzipSync } from "fflate";
import { z } from "zod";
import type { CiteCheckCitation } from "@legalwork/types/lexorder-cite-check";
import { jurisdictionProvider } from "../jurisdiction-provider.js";

const MAX_DOCX_XML_BYTES = 16 * 1024 * 1024;
const MAX_DOCX_TEXT = 2_000_000;
const MAX_QUOTE_LENGTH = 64_000;
const WORD_NAMESPACES = new Set([
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  "http://purl.oclc.org/ooxml/wordprocessingml/main",
]);
const MARKUP_COMPATIBILITY = "http://schemas.openxmlformats.org/markup-compatibility/2006";

type StatuteCitation = Extract<CiteCheckCitation, { kind: "statute" }>;
type Paragraph = {
  text: string;
  number: number;
  section: number;
  page?: number;
  part?: "footnotes" | "endnotes";
};
type Provision = Pick<StatuteCitation, "article" | "articleSuffix" | "paragraph" | "item">;
type LocatedProvision = Provision & { start: number; end: number };

const citationRule = z.object({
  id: z.string(), pattern: z.string(), normalize: z.string(),
  normalizers: z.array(z.object({ pattern: z.string(), replacement: z.string() })).default([]),
});

function jsPattern(pattern: string): string {
  const source = pattern.startsWith("(?x)") ? pattern.slice(4).replace(/\s/gu, "") : pattern;
  return source.replaceAll("(?P<", "(?<")
    .replaceAll("[\\p{Han}&&[^号]]", "(?:(?!号)\\p{Script=Han})");
}

export async function loadCitationGrammar(directory?: string) {
  const { parse: parseToml } = await import("smol-toml");
  const root = directory ?? jurisdictionProvider.resourcePath(await jurisdictionProvider.forSelection([MAINLAND_JURISDICTION]), "profile");
  const [citationText, docketText] = await Promise.all([
    readFile(join(root, "citation.toml"), "utf8"), readFile(join(root, "case-number.toml"), "utf8"),
  ]);
  const citation = z.object({ rules: z.array(citationRule), extract: z.object({ statute: z.object({
    legacy_rule_id: z.string(), quote_pattern: z.string(), bare_titles: z.array(z.string()), reference_pattern: z.string(),
  }) }) }).parse(parseToml(citationText));
  const docket = z.object({
    legacy_rule_id: z.string(), candidate_pattern: z.string(), brackets: z.array(z.tuple([z.string(), z.string()])),
    legacy_input_template: z.string(), serial_marker: z.string(), allow_serial_leading_zeros: z.boolean(),
    suffix_prefix: z.string(), suffix_labels: z.array(z.string()), suffix_exceptions: z.array(z.string()),
  }).parse(parseToml(docketText));
  const statute = citation.extract.statute;
  const byId = new Map(citation.rules.map(rule => [rule.id, rule]));
  const statuteRule = byId.get(statute.legacy_rule_id);
  const docketRule = byId.get(docket.legacy_rule_id);
  const guidingRule = byId.get("cn-guiding-case");
  if (!statuteRule || !docketRule || !guidingRule) throw new Error("大陆法域核引规则缺少必要的规则标识。");
  return {
    bareTitles: statute.bare_titles,
    bookTitle: jsPattern(statute.quote_pattern),
    relative: jsPattern(statute.reference_pattern),
    titleNormalizers: statuteRule.normalizers.map(rule => ({ regex: new RegExp(jsPattern(rule.pattern), "u"), replacement: rule.replacement })),
    docket: {
      ...docket,
      pattern: new RegExp(jsPattern(docketRule.pattern), "gu"),
      completePattern: new RegExp(`^(?:${jsPattern(docketRule.pattern)})$`, "u"),
      candidatePattern: new RegExp(jsPattern(docket.candidate_pattern), "gu"),
      normalize: docketRule.normalize,
    },
    guiding: { pattern: new RegExp(jsPattern(guidingRule.pattern), "gu"), normalize: guidingRule.normalize },
  };
}

export type CitationGrammar = Awaited<ReturnType<typeof loadCitationGrammar>>;

export class CiteCheckExtractError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "CiteCheckExtractError";
  }
}

function plainParagraphs(text: string): Paragraph[] {
  let page = 1;
  const paginated = text.includes("\f");
  const chunks = text.split(/(\f)|\r\n|\r|\n/u);
  const paragraphs: Paragraph[] = [];
  for (const chunk of chunks) {
    if (chunk === "\f") page++;
    else if (chunk !== undefined) {
      paragraphs.push({ text: chunk, number: paragraphs.length + 1, section: 0, page: paginated ? page : undefined });
    }
  }
  return paragraphs;
}

function parseWordXml(bytes: Uint8Array, rootName: string): { root: Element; ns: string } {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le"
    : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  const xml = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new CiteCheckExtractError("Word 文档含有不支持的 XML 声明。");
  const root = new DOMParser({ onError: (level, message) => {
    if (level !== "warning") throw new Error(message);
  } }).parseFromString(xml, "application/xml").documentElement;
  if (!root?.namespaceURI || !WORD_NAMESPACES.has(root.namespaceURI) || root.localName !== rootName) {
    throw new CiteCheckExtractError("Word 文档正文或注释结构无法读取。");
  }
  return { root, ns: root.namespaceURI };
}

function wordParagraphs(root: Element, ns: string): string[] {
  // Walk visible paragraphs, including table cells. Added/moved-to revisions
  // count as visible, while deleted and moved-from text do not.
  const paragraphs: string[][] = [];
  const pending: Array<{ element: Element; lines?: string[] }> = [{ element: root }];
  while (pending.length) {
    const node = pending.pop();
    if (!node) break;
    const { element } = node;
    let lines = node.lines;
    if (element.namespaceURI === ns) {
      switch (element.localName) {
        case "del":
        case "moveFrom":
          continue;
        case "p":
          lines = [];
          paragraphs.push(lines);
          break;
        case "t":
          lines?.push(element.textContent ?? "");
          continue;
        case "tab":
          lines?.push("\t");
          continue;
        case "br":
        case "cr":
          lines?.push("\n");
          continue;
        case "noBreakHyphen":
          lines?.push("\u2011");
          continue;
      }
    }
    const children = Array.from(element.children);
    if (element.namespaceURI === MARKUP_COMPATIBILITY && element.localName === "AlternateContent") {
      const branch = children.find(child => child.localName === "Choice") ?? children.find(child => child.localName === "Fallback");
      if (branch) pending.push({ element: branch, lines });
    } else {
      for (const child of children.reverse()) pending.push({ element: child, lines });
    }
  }
  return paragraphs.map(parts => parts.join(""));
}

function docxParagraphs(bytes: Uint8Array): Paragraph[] {
  try {
    let expanded = 0;
    const parts = unzipSync(bytes, { filter: entry => {
      if (!/^word\/(document|footnotes|endnotes)\.xml$/u.test(entry.name)) return false;
      expanded += entry.originalSize;
      if (expanded > MAX_DOCX_XML_BYTES) throw new CiteCheckExtractError("Word 正文和脚注、尾注解压后须在 16 MiB 以内。");
      return true;
    } });
    const document = parts["word/document.xml"];
    if (!document) throw new CiteCheckExtractError("Word 文档缺少正文，请选择 DOCX 文件。");
    const { root, ns } = parseWordXml(document, "document");
    const body = Array.from(root.children).find(element => element.namespaceURI === ns && element.localName === "body");
    if (!body) throw new CiteCheckExtractError("Word 文档缺少正文，请选择 DOCX 文件。");
    const paragraphs: Paragraph[] = [];
    let length = 0;
    let section = 0;
    function append(texts: string[], part?: Paragraph["part"]) {
      for (const text of texts) {
        length += text.length + 1;
        if (length > MAX_DOCX_TEXT) throw new CiteCheckExtractError("Word 正文和脚注、尾注须在 200 万字符以内。");
        paragraphs.push({ text, number: paragraphs.length + 1, section, part });
      }
      section++;
    }
    append(wordParagraphs(body, ns));
    const noteParts: NonNullable<Paragraph["part"]>[] = ["footnotes", "endnotes"];
    for (const part of noteParts) {
      const noteBytes = parts[`word/${part}.xml`];
      if (!noteBytes) continue;
      const notes = parseWordXml(noteBytes, part);
      for (const note of Array.from(notes.root.children)) {
        if (note.namespaceURI !== notes.ns || note.localName !== part.slice(0, -1)) continue;
        const type = note.getAttributeNS(notes.ns, "type");
        if (type && type !== "normal") continue;
        append(wordParagraphs(note, notes.ns), part);
      }
    }
    return paragraphs;
  } catch (error) {
    if (error instanceof CiteCheckExtractError) throw error;
    throw new CiteCheckExtractError("Word 文档无法读取，请选择有效的 DOCX 文件。", { cause: error });
  }
}

const DIGITS = "0-9０-９〇○零一二两三四五六七八九壹贰叁肆伍陆柒捌玖";
const NUMBER = `[${DIGITS}十百千万拾佰仟廿卅卌]{1,12}`;
const CHINESE_DIGITS = "〇一二三四五六七八九";
const FORMAL_DIGITS = "零壹贰叁肆伍陆柒捌玖";
function digit(character: string): number | undefined {
  if (character === "○") return 0;
  if (character === "两") return 2;
  const small = CHINESE_DIGITS.indexOf(character);
  if (small >= 0) return small;
  const formal = FORMAL_DIGITS.indexOf(character);
  if (formal >= 0) return formal;
  return /^\d$/u.test(character) ? Number(character) : undefined;
}

function legalNumber(raw: string): number | undefined {
  const normalized = raw.normalize("NFKC").replace(/廿/gu, "二十").replace(/卅/gu, "三十").replace(/卌/gu, "四十");
  const sections = normalized.split("万");
  if (sections.length > 1) {
    if (sections.length !== 2) return undefined;
    const high = legalNumber(sections[0]);
    const low = sections[1] ? legalNumber(sections[1]) : 0;
    return high && high < 10_000 && low !== undefined && low < 10_000 ? high * 10_000 + low : undefined;
  }
  const digits = [...normalized].map(digit);
  if (digits.every(value => value !== undefined)) {
    const value = Number(digits.join(""));
    return value > 0 ? value : undefined;
  }
  let sum = 0;
  let pending: number | undefined;
  let previousUnit = 10_000;
  for (const character of normalized) {
    const value = digit(character);
    if (value !== undefined) {
      if (pending) return undefined;
      pending = value;
      continue;
    }
    const unit = /[千仟]/u.test(character) ? 1000 : /[百佰]/u.test(character) ? 100 : 10;
    if (unit >= previousUnit || pending === 0 || (pending === undefined && (sum > 0 || unit !== 10))) return undefined;
    sum += (pending ?? 1) * unit;
    pending = undefined;
    previousUnit = unit;
  }
  return sum + (pending ?? 0) || undefined;
}

const LIST_JOIN = String.raw`\s*(?:[、，,]|以及|及|和|与|或)\s*`;
const separator = new RegExp(LIST_JOIN, "yu");
const leadingSpace = /\s*/yu;
const numberPrefix = String.raw`(?:第\s*)?`;
const itemNumber = String.raw`(?:[（(]\s*${NUMBER}\s*[）)]|${NUMBER})`;
function unitPattern(unit: "条" | "款" | "项"): RegExp {
  const token = numberPrefix + (unit === "项" ? itemNumber : NUMBER);
  const suffix = unit === "条" ? String.raw`(?:\s*之\s*(?<suffix>${NUMBER}))?` : "";
  return new RegExp(String.raw`(?<numbers>${token}(?:${LIST_JOIN}${token})*)\s*${unit}${suffix}`, "yu");
}
const articlePattern = unitPattern("条");
const paragraphPattern = unitPattern("款");
const itemPattern = unitPattern("项");
const numberToken = new RegExp(String.raw`${numberPrefix}[（(]?\s*(?<value>${NUMBER})\s*[）)]?`, "gu");

function matchAt(pattern: RegExp, text: string, start: number): RegExpExecArray | null {
  pattern.lastIndex = start;
  return pattern.exec(text);
}

function readUnits(pattern: RegExp, text: string, index: number) {
  const start = index + (matchAt(leadingSpace, text, index)?.[0].length ?? 0);
  const match = matchAt(pattern, text, start);
  if (!match?.groups) return [];
  const tokens = [...match.groups.numbers.matchAll(numberToken)];
  return tokens.flatMap((token, tokenIndex) => {
    const value = legalNumber(token.groups?.value ?? "");
    if (!value) return [];
    const tokenStart = start + (token.index ?? 0);
    const isLast = tokenIndex === tokens.length - 1;
    return [{ value, start: tokenStart,
      end: isLast ? start + match[0].length : tokenStart + token[0].trimEnd().length,
      suffix: isLast && match.groups?.suffix ? legalNumber(match.groups.suffix) : undefined }];
  });
}

function readSubdivisions(text: string, initial: LocatedProvision): LocatedProvision[] {
  const found: LocatedProvision[] = [];
  let current = initial;
  let cursor = current.end;
  let continued = false;
  for (;;) {
    const paragraphs = readUnits(paragraphPattern, text, cursor);
    const items = paragraphs.length ? [] : readUnits(itemPattern, text, cursor);
    if (paragraphs.length) {
      const provisions = paragraphs.map(({ value, start, end }, index) => ({
        ...current, paragraph: value, item: undefined, start: !continued && !index ? current.start : start, end,
      }));
      found.push(...provisions.slice(0, -1));
      current = provisions[provisions.length - 1];
    } else if (items.length) {
      const provisions = items.map(({ value, start, end }, index) => ({
        ...current, item: value, start: !continued && !index ? current.start : start, end,
      }));
      found.push(...provisions.slice(0, -1));
      current = provisions[provisions.length - 1];
    } else {
      return [...found, current];
    }
    const join = matchAt(separator, text, current.end);
    if (join && (readUnits(paragraphPattern, text, current.end + join[0].length).length ||
      readUnits(itemPattern, text, current.end + join[0].length).length)) {
      found.push(current);
      cursor = current.end + join[0].length;
      continued = true;
    } else {
      cursor = current.end;
      continued = false;
      if (items.length) return [...found, current];
    }
  }
}

function readArticles(text: string, start: number, prefixStart: number): LocatedProvision[] {
  const found: LocatedProvision[] = [];
  let cursor = start;
  for (;;) {
    const articles = readUnits(articlePattern, text, cursor);
    if (!articles.length) return found;
    const provisions = articles.map(({ value, start, end, suffix }, index) => ({
      article: value, articleSuffix: suffix, start: !found.length && !index ? prefixStart : start, end,
    }));
    found.push(...provisions.slice(0, -1), ...readSubdivisions(text, provisions[provisions.length - 1]));
    const end = found[found.length - 1].end;
    const join = matchAt(separator, text, end);
    if (!join) return found;
    cursor = end + join[0].length;
  }
}

// Bare short names supplement the catalog so recognizable references to laws
// that have yet to be collected still appear in the report.
const BARE_LAWS = [
  "民法典", "民法通则", "刑法", "刑事诉讼法", "民事诉讼法", "行政诉讼法", "行政处罚法", "行政许可法",
  "行政强制法", "行政复议法", "劳动法", "劳动合同法", "劳动争议调解仲裁法", "公司法", "合伙企业法",
  "企业破产法", "合同法", "物权法", "担保法", "侵权责任法", "婚姻法", "继承法", "保险法", "票据法",
  "海商法", "证券法", "信托法", "消费者权益保护法", "产品质量法", "食品安全法", "著作权法", "商标法",
  "专利法", "反不正当竞争法", "反垄断法", "土地管理法", "城市房地产管理法", "农村土地承包法", "建筑法",
  "招标投标法", "个人信息保护法", "数据安全法", "网络安全法", "国家赔偿法", "人民调解法", "仲裁法",
  "道路交通安全法", "诉讼费用交纳办法", "民诉法解释", "证据规定",
];
const SHORT_LAWS = new Map([
  ["民诉法", "中华人民共和国民事诉讼法"], ["刑诉法", "中华人民共和国刑事诉讼法"],
  ["行诉法", "中华人民共和国行政诉讼法"], ["破产法", "中华人民共和国企业破产法"],
  ["担保制度解释", "最高人民法院关于适用《中华人民共和国民法典》有关担保制度的解释"],
  ["民事诉讼法解释", "民诉法解释"], ["民诉解释", "民诉法解释"],
  ["民事证据规定", "证据规定"], ["民事诉讼证据规定", "证据规定"],
]);

const BOOK_TITLE = String.raw`《(?:[^《》\r\n]|《[^《》\r\n]{1,120}》){2,160}》|〈[^〈〉\r\n]{2,160}〉`;
const LAW_ENDING = String.raw`(?:法典?|条例|解释|规则|章程|规定|规程|办法|细则|决定|通知|意见)`;
const lawEnding = new RegExp(String.raw`${LAW_ENDING}(?:[（(](?:[一二三四五六七八九十0-9]+|试行|暂行)[）)])?$`, "u");
const qualifier = /\s*[（(]([^）)\r\n]{1,80})[）)]/yu;
const documentNumber = /(?:法[释发办委]|高检发)[〔\[]\s*[0-9０-９]{4}\s*[〕\]]\s*[0-9０-９]+\s*号/u;
const dateEdition = /(?<year>[0-9]{4})(?:年|[-./])\s*(?<month>[0-9]{1,2})(?:月|[-./])\s*(?<day>[0-9]{1,2})日?\s*(?:起\s*)?(?:施行|实施|公布|修正|修订)(?!前)/u;
const yearEdition = /(?<year>[0-9]{4})\s*(?:年\s*)?(?:修正案|修订版|修正(?!案)|修订(?!版)|版|公布|施行)(?!前)/u;

function edition(text: string): string | undefined {
  const normalized = text.normalize("NFKC");
  const date = dateEdition.exec(normalized)?.groups;
  if (date) return `${date.year}-${date.month.padStart(2, "0")}-${date.day.padStart(2, "0")}`;
  return yearEdition.exec(normalized)?.groups?.year;
}

function lawPatterns(lawNames: readonly string[], grammar: CitationGrammar) {
  const known = new Set([...grammar.bareTitles, ...BARE_LAWS, ...SHORT_LAWS.keys(),
    ...lawNames.map(name => name.trim().replace(/^[《〈]([\s\S]+)[》〉]$/u, "$1"))]);
  const escaped = [...known].filter(Boolean).sort((a, b) => b.length - a.length)
    .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const officialName = String.raw`中华人民共和国[\p{Script=Han}]{0,80}?${LAW_ENDING}(?=\s*(?:第|[（(]|${NUMBER}))`;
  return { known, prefix: new RegExp(`${grammar.bookTitle}|${BOOK_TITLE}|同法|该法|${grammar.relative}|${officialName}|${escaped.join("|")}`, "gu") };
}

const QUOTE_END = new Map([["“", "”"], ["‘", "’"], ["「", "」"], ["『", "』"], ['"', '"']]);
const quoteLead = /\s*(?:(?:(?:之|的)?规定|载明|明确(?:规定)?|原文)\s*(?:为|如下)?\s*[:：,，]?|[:：,，])?\s*/yu;

function followingQuote(paragraphs: Paragraph[], index: number, start: number) {
  const first = paragraphs[index];
  const lead = matchAt(quoteLead, first.text, start)?.[0] ?? "";
  let cursor = start + lead.length;
  if (cursor === first.text.length && /[:：]/u.test(lead) && paragraphs[index + 1]?.section === first.section) {
    index++;
    cursor = paragraphs[index].text.search(/\S/u);
    if (cursor < 0) return undefined;
  }
  const closingMark = QUOTE_END.get(paragraphs[index].text[cursor]);
  if (!closingMark) return undefined;
  cursor++;
  const segments: string[] = [];
  let length = 0;
  for (let i = index; paragraphs[i]?.section === first.section; i++) {
    const text = paragraphs[i].text;
    const end = text.indexOf(closingMark, cursor);
    const segment = text.slice(cursor, end < 0 ? undefined : end);
    length += segment.length + 1;
    if (length > MAX_QUOTE_LENGTH) return undefined;
    segments.push(segment);
    if (end >= 0) {
      const quote = segments.join("\n").trim();
      // After a bare comma a short quoted phrase is a party or a term, not the article's wording.
      if (/^\s*[,，]\s*$/u.test(lead) && quote.length < 12) return undefined;
      return quote ? { quote, index: i, end: end + 1 } : undefined;
    }
    cursor = 0;
  }
  return undefined;
}

function precedingQuote(text: string, start: number) {
  const connector = /(?:[（(]\s*(?:参见|见)\s*|[—–]{1,2}\s*)$/u.exec(text.slice(Math.max(0, start - 24), start));
  if (!connector) return undefined;
  let end = start - connector[0].length - 1;
  while (end >= 0 && /\s/u.test(text[end])) end--;
  for (const [opening, closing] of QUOTE_END) {
    if (text[end] !== closing) continue;
    const begin = text.lastIndexOf(opening, end - 1);
    if (begin >= 0 && end - begin <= MAX_QUOTE_LENGTH) {
      const quote = text.slice(begin + 1, end).trim();
      return quote ? { quote, start: begin } : undefined;
    }
  }
  return undefined;
}

const COURT = String.raw`(?:最高法|[京津沪渝冀晋内辽吉黑苏浙皖闽赣鲁豫鄂湘粤桂琼川贵云藏陕甘青宁新军兵])(?:\s*[0-9０-９]){0,6}`;
const CASE_SERIAL = String.raw`[0-9０-９]{1,12}\s*号`;
// Court and type codes follow the SPC standards (法〔2015〕137号 and later
// amendments). Specialty prefixes occur in published dockets, e.g. 最高法知民终.
const CASE_KIND = [
  "刑(?:辖|初|终|监|申|抗|再|没|核|医[解复监]?|止[调核]?|更[监备]?|他|教[解复监]?)",
  "民(?:辖[终监]?|初|终|监|申|抗|再|撤|特监?|催|督监?|破|算|他|保[令更复])",
  "行(?:辖终?|初|终|监|申|抗|再|审复?|他|赔[初终监申抗再他]|保复?)",
  "赔(?:辖终?|他|确监)|法赔|委赔[监提再]?|司救[刑民行赔执访他]",
  "认[台港澳复他]|(?:请[台港澳]|[台港澳]请)[送调]|[请助]移[管赃]|协他|[协请]外[认送调移引]",
  "司惩复?|财保|证保|执[恢保异复监协他]?|破[申终监]?|清[申终监]?|强清",
].join("|");
const MODERN_CASE = String.raw`${COURT}\s*(?:知|海)?(?:${CASE_KIND})\s*${CASE_SERIAL}`;
const LEGACY_KIND = String.raw`[\p{Script=Han}A-Za-z0-9０-９（()）-]{0,18}(?:刑|民|经|商|行|审|赔|执|破|清|知|海)[\p{Script=Han}]{0,6}`;
const LEGACY_CASE = String.raw`${LEGACY_KIND}\s*字\s*第?\s*${CASE_SERIAL}`;
const casePattern = new RegExp(String.raw`[（(]\s*(?<year>[${DIGITS}]{4})\s*[）)]\s*(?<body>${MODERN_CASE}|${LEGACY_CASE})`, "gu");
const guidingExtension = /指导(?:性)?案例\s*第?\s*(?<number>[0-9０-９]+)\s*号/gu;
const suffixNumber = new RegExp(String.raw`\s*${NUMBER}`, "yu");

function caseCitations(paragraph: Paragraph, grammar: CitationGrammar): CiteCheckCitation[] {
  const { text } = paragraph;
  const rows = new Map<number, CiteCheckCitation>();
  const { docket, guiding } = grammar;
  function add(match: RegExpMatchArray, caseType: "docket" | "guiding", number: string, matchLength = match[0].length) {
    const start = match.index ?? 0;
    let end = start + matchLength;
    if (caseType === "docket") {
      const suffixStart = end + (matchAt(leadingSpace, text, end)?.[0].length ?? 0);
      if (text.startsWith(docket.suffix_prefix, suffixStart) && !docket.suffix_exceptions.some(word => text.startsWith(word, suffixStart))) {
        const suffix = matchAt(suffixNumber, text, suffixStart + docket.suffix_prefix.length);
        const label = suffix?.[0].trim();
        if (suffix && label && (docket.suffix_labels.includes(label) || legalNumber(label))) {
          number += docket.suffix_prefix + label.normalize("NFKC");
          end = suffix.index + suffix[0].length;
        }
      }
    }
    const existing = rows.get(start);
    if (existing && existing.location.end >= end) return;
    rows.set(start, { kind: "case_number", caseType, caseNumber: number, raw: text.slice(start, end), location: location(paragraph, start, end) });
  }

  function applyNormalization(template: string, groups: Record<string, string>) {
    return template.replace(/\$\{(\w+)\}/gu, (_match, field: string) => groups[field] ?? "").normalize("NFKC")
      .replace(/\(/gu, "（").replace(/\)/gu, "）");
  }
  for (const match of text.matchAll(docket.pattern)) {
    if (match.groups) add(match, "docket", applyNormalization(docket.normalize, match.groups));
  }
  for (const match of text.matchAll(docket.candidatePattern)) {
    if (!match.groups) continue;
    const { open, close, year, codes, serial, marker } = match.groups;
    if (!year || !serial || marker !== docket.serial_marker) continue;
    if ((open || close) && !docket.brackets.some(brackets => brackets[0] === open && brackets[1] === close)) continue;
    const normalizedYear = year.normalize("NFKC");
    const normalizedSerial = serial.normalize("NFKC");
    if (!/^\d{4}$/u.test(normalizedYear) || !/^\d+$/u.test(normalizedSerial) ||
      (!docket.allow_serial_leading_zeros && /^0\d/u.test(normalizedSerial))) continue;
    const input = docket.legacy_input_template.replace("{year}", normalizedYear)
      .replace("{codes}", codes.normalize("NFKC").replace(/\s/gu, "")).replace("{serial}", normalizedSerial);
    const normalized = docket.completePattern.exec(input)?.groups;
    if (normalized) {
      const markerEnd = match[0].lastIndexOf(marker) + marker.length;
      add(match, "docket", applyNormalization(docket.normalize, normalized), markerEnd);
    }
  }
  for (const match of text.matchAll(casePattern)) {
    if (!match.groups) continue;
    const year = [...match.groups.year.normalize("NFKC")].map(digit).join("");
    const body = match.groups.body.normalize("NFKC").replace(/\s/gu, "");
    add(match, "docket", `（${year}）${body}`);
  }
  for (const pattern of [guiding.pattern, guidingExtension]) {
    for (const match of text.matchAll(pattern)) {
      if (match.groups) add(match, "guiding", applyNormalization(guiding.normalize, match.groups));
    }
  }
  return [...rows.values()];
}

function location(paragraph: Paragraph, start: number, end: number) {
  return { paragraph: paragraph.number, page: paragraph.page, part: paragraph.part, start, end };
}

export function readCitationParagraphs(input: { text: string } | { docx: Uint8Array }): Paragraph[] {
  return "text" in input ? plainParagraphs(input.text) : docxParagraphs(input.docx);
}

export function extractCitations(
  input: { text: string } | { docx: Uint8Array }, lawNames: readonly string[], grammar: CitationGrammar,
  paragraphs: Paragraph[] = readCitationParagraphs(input),
): CiteCheckCitation[] {
  const { known, prefix } = lawPatterns(lawNames, grammar);
  const citations: CiteCheckCitation[] = [];
  let last: StatuteCitation | undefined;
  let quotedThrough: ReturnType<typeof followingQuote>;
  for (const [index, paragraph] of paragraphs.entries()) {
    if (paragraph.section !== paragraphs[index - 1]?.section) last = undefined;
    const { text } = paragraph;
    const rows: CiteCheckCitation[] = [];
    prefix.lastIndex = quotedThrough?.index === index ? quotedThrough.end : 0;
    if (!quotedThrough || quotedThrough.index <= index) {
      for (let anchor = prefix.exec(text); anchor; anchor = prefix.exec(text)) {
        const start = anchor.index;
        let cursor = prefix.lastIndex;
        const token = anchor[0];
        let law = token;
        let version: string | undefined;
        let relative: StatuteCitation["relative"];
        let provisions: LocatedProvision[];
        if (token === "前款") {
          law = last?.law ?? "";
          version = last?.edition;
          relative = "previous_paragraph";
          const item = readUnits(itemPattern, text, cursor);
          provisions = (item.length ? item : [{ value: undefined, start, end: cursor }]).map((part, itemIndex) => ({
            article: last?.article, articleSuffix: last?.articleSuffix,
            paragraph: last?.paragraph && last.paragraph > 1 ? last.paragraph - 1 : undefined,
            item: part.value, start: itemIndex ? part.start : start, end: part.end,
          }));
        } else if (token === "该条") {
          law = last?.law ?? "";
          version = last?.edition;
          relative = "same_article";
          provisions = readSubdivisions(text, { article: last?.article, articleSuffix: last?.articleSuffix, start, end: cursor });
        } else {
          if (token === "同法" || token === "该法" || token === "本法") {
            law = last?.law ?? "";
            version = last?.edition;
            relative = "same_law";
          } else if (/^[《〈]/u.test(token)) {
            law = token.slice(1, -1).trim();
            const embedded = /\s*[（(]([^）)]{1,80})[）)]$/u.exec(law);
            if (embedded && (edition(embedded[1]) || documentNumber.test(embedded[1]))) {
              version = edition(embedded[1]);
              law = law.slice(0, embedded.index).trimEnd();
            }
            if (!known.has(law) && !lawEnding.test(law)) continue;
          }
          if (law && !relative) {
            const title = `《${law}》`;
            const normalized = grammar.titleNormalizers.reduce((value, rule) => value.replace(rule.regex, rule.replacement), title);
            law = normalized === title ? SHORT_LAWS.get(law) ?? law : normalized.slice(1, -1);
          }
          const qualified = matchAt(qualifier, text, cursor);
          if (qualified && (edition(qualified[1]) || documentNumber.test(qualified[1]))) {
            version = edition(qualified[1]) ?? version;
            cursor += qualified[0].length;
          }
          provisions = readArticles(text, cursor, start);
        }
        if (!provisions.length) continue;
        const end = provisions[provisions.length - 1].end;
        const following = provisions.length === 1 ? followingQuote(paragraphs, index, end) : undefined;
        const preceding = !following && provisions.length === 1 ? precedingQuote(text, start) : undefined;
        if (preceding) {
          for (let i = rows.length - 1; i >= 0 && rows[i].location.start > preceding.start; i--) {
            const row = rows[i];
            if (row.kind === "statute" && row.relative === "previous_paragraph") rows.splice(i, 1);
          }
        }
        const quote = following?.quote ?? preceding?.quote;
        for (const provision of provisions) {
          const { start, end, ...reference } = provision;
          const citation: StatuteCitation = { kind: "statute", raw: text.slice(start, end), location: location(paragraph, start, end),
            law: law || undefined, edition: version, relative, quote, ...reference };
          rows.push(citation);
          if (law && relative !== "previous_paragraph") last = citation;
        }
        if (following) quotedThrough = following;
        prefix.lastIndex = following ? (following.index > index ? text.length : following.end) : end;
      }
    }
    rows.push(...caseCitations(paragraph, grammar));
    citations.push(...rows.sort((a, b) => a.location.start - b.location.start));
  }
  return citations;
}
