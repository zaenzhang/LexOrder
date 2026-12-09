import { createHash } from "node:crypto";
import { z } from "zod";
import { statuteFile } from "../statute-schema.js";
import { lawrefbookSource } from "./registry.js";

type Statute = z.infer<typeof statuteFile>;
export type ParsedStatute = { statute: Statute; body: string; path: string };
/** Amendments and decisions number their items 一、二、 and are not article-structured statutes. */
export class NotArticleStructuredError extends Error {}

export function bodyVersion(body: string): string {
  return createHash("sha256").update(body).digest("hex");
}

const digits = new Map([..."零一二三四五六七八九"].map((digit, number) => [digit, number]));
const units = new Map([["十", 10], ["百", 100], ["千", 1_000], ["万", 10_000]]);

export function chineseOrdinal(value: string): number | undefined {
  const text = value.normalize("NFKC").replace(/〇/gu, "零").replace(/两/gu, "二");
  if (/^\d+$/u.test(text)) return Number(text) || undefined;
  if (!/[十百千万]/u.test(text)) {
    const numbers = [...text].map(digit => digits.get(digit));
    return numbers.includes(undefined) ? undefined : Number(numbers.join("")) || undefined;
  }
  let total = 0, section = 0, current = 0;
  for (const digit of text) {
    const unit = units.get(digit);
    if (unit === 10_000) {
      total += (section + current) * unit;
      section = 0;
      current = 0;
    } else if (unit) {
      section += (current || 1) * unit;
      current = 0;
    } else {
      const number = digits.get(digit);
      if (number === undefined) return;
      current = number;
    }
  }
  return total + section + current || undefined;
}

function isoDate(year: string, month: string, day: string): string | undefined {
  const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return z.iso.date().safeParse(date).success ? date : undefined;
}

function datesIn(text: string): { date: string; trailing: string }[] {
  const matches = [...text.matchAll(/(\d{4})[年/-](\d{1,2})[月/-](\d{1,2})日?/gu)];
  return matches.flatMap((match, index) => {
    const date = isoDate(match[1], match[2], match[3]);
    const start = match.index + match[0].length;
    const newline = text.indexOf("\n", start);
    const end = Math.min(matches[index + 1]?.index ?? text.length, newline < 0 ? text.length : newline);
    return date ? [{ date, trailing: text.slice(start, end) }] : [];
  });
}

const ordinal = "[0-9〇零一二三四五六七八九十百千万两]+";
const articleHeading = new RegExp(`^(第\\s*(${ordinal})\\s*条(?:\\s*之\\s*(${ordinal}))?)\\s*(.*)$`, "u");

export function parseStatuteMarkdown(path: string, markdown: string, commit: string | null): ParsedStatute {
  const normalized = markdown.replace(/\r\n?/gu, "\n").replace(/^\uFEFF/u, "");
  const marker = normalized.indexOf("<!-- INFO END -->");
  const header = marker >= 0 ? normalized.slice(0, marker) : normalized.split(/\n(?=第[^\n]*条)/u)[0];
  const body = (marker >= 0 ? normalized.slice(marker + "<!-- INFO END -->".length) : normalized.slice(header.length))
    .replace(/<!--[\s\S]*?-->/gu, "").trim();
  const title = /^#\s+(.+?)\s*$/mu.exec(header)?.[1].replace(/<!--.*?-->/gu, "").trim();
  if (!title) throw new Error("Missing statute title");
  const filenameDate = /[（(](\d{4})-(\d{2})-(\d{2})[)）]\.md$/u.exec(path);
  const headerDates = datesIn(header);
  const publicationDates = headerDates.filter(item => !/^(?:起)?\s*(?:施行|实施)/u.test(item.trailing.trim()));
  const publishedOn = filenameDate ? isoDate(filenameDate[1], filenameDate[2], filenameDate[3])
    : publicationDates.at(-1)?.date;
  if (!publishedOn) throw new Error("Missing publication date");
  const headerEffective = headerDates.filter(item => /施行|实施/u.test(item.trailing)).map(item => item.date);
  const bodyEffective = [...body.matchAll(/(?:自|从|于)\s*(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日\s*(?:起)?(?:施行|实施)/gu)]
    .flatMap(match => { const date = isoDate(match[1], match[2], match[3]); return date ? [date] : []; });
  const statedEffective = [...headerEffective, ...bodyEffective].filter(date => date >= publishedOn).sort().at(-1);
  const effectiveFrom = statedEffective ?? publishedOn;
  const effectiveFromBasis = statedEffective || /自公布之日起(?:施行|实施)/u.test(header + body) ? "stated" : "publication";
  const versionId = bodyVersion(body);
  const articles: Statute["articles"] = [];
  let active: { number: number; subNumber?: number; label: string; lines: string[] } | undefined;
  const finish = () => {
    if (!active) return;
    const text = active.lines.join("\n").trim();
    if (text) articles.push({ number: active.number, subNumber: active.subNumber, label: active.label,
      text, versionId, status: "community" });
    active = undefined;
  };
  for (const line of body.split("\n")) {
    const text = line.trim().replace(/^\*\*(.+?)\*\*/u, "$1");
    const heading = articleHeading.exec(text);
    if (heading) {
      finish();
      const number = chineseOrdinal(heading[2]);
      const subNumber = heading[3] ? chineseOrdinal(heading[3]) : undefined;
      if (!number || (heading[3] && !subNumber)) continue;
      active = { number, subNumber, label: heading[1].replace(/\s/gu, ""), lines: [text] };
    } else if (/^#{1,6}\s/u.test(text)) {
      finish();
    } else if (active && text) active.lines.push(text);
  }
  finish();
  if (!articles.length) throw new NotArticleStructuredError("No numbered statute articles found");
  const seen = new Set<string>();
  for (const article of articles) {
    const key = `${article.number}:${article.subNumber ?? 0}`;
    if (seen.has(key)) throw new Error(`Duplicate article ${article.label}`);
    seen.add(key);
  }
  const shortName = title.replace(/^中华人民共和国/u, "");
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return { path, body, statute: statuteFile.parse({
    schemaVersion: 1,
    id: `${lawrefbookSource.id}-${bodyVersion(title + publishedOn).slice(0, 24)}`,
    title, shortName, citationTitle: `《${title.replace(/[《》]/gu, char => char === "《" ? "〈" : "〉")}》`,
    publisher: "LawRefBook/Laws", publishedOn, effectiveFrom, versionId, profileVersion: "lawrefbook-markdown-1",
    sourceUrl: `${lawrefbookSource.repository}/blob/${commit ?? lawrefbookSource.branch}/${encoded}`,
    sourceId: lawrefbookSource.id, sourceCommit: commit, sourcePath: path, status: "community", articles, effectiveFromBasis,
  }) };
}

/** Civil Code books share a title/date and must become one law, rather than duplicate versions. */
export function mergeStatuteParts(parts: readonly ParsedStatute[]): Statute {
  if (parts.length === 1) return parts[0].statute;
  const ordered = [...parts].sort((a, b) => a.statute.articles[0].number - b.statute.articles[0].number || a.path.localeCompare(b.path));
  const first = ordered[0].statute;
  const articles = new Map<string, Statute["articles"][number]>();
  for (const part of ordered) {
    for (const article of part.statute.articles) {
      const key = `${article.number}:${article.subNumber ?? 0}`;
      const previous = articles.get(key);
      if (previous && previous.text !== article.text) throw new Error(`Conflicting article ${article.label} in split statute`);
      articles.set(key, article);
    }
  }
  const versionId = bodyVersion(ordered.map(part => part.body).join("\n\n"));
  return statuteFile.parse({ ...first, versionId,
    articles: [...articles.values()].sort((a, b) => a.number - b.number || (a.subNumber ?? 0) - (b.subNumber ?? 0))
      .map(article => ({ ...article, versionId })),
    notes: [...new Set(ordered.flatMap(part => part.statute.notes ?? [])),
      ...ordered.map(part => `${part.path}: ${part.statute.sourceUrl}`)],
  });
}
