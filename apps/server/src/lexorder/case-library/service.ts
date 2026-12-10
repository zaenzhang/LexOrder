import type { CaseDocument, CaseIndexEntry, CaseSearchQuerySchema, CaseSearchResult } from "@legalwork/types/lexorder-case-library";
import type { z } from "zod";
import { ApiError } from "../../errors.js";
import type { ServerConfig } from "../../types.js";
import { statuteNameKey } from "../statute-catalog.js";
import { installedLawData } from "../law-data/packs.js";
import { textMatch, withPack } from "../law-data/indexes.js";
import { onLawDataChange } from "../law-data/changes.js";

type Config = Pick<ServerConfig, "configPath">;
/** `pack` is a cases pack (SQLite) of the law-data release; `folded` holds each case's ranked fields in search form. */
export type CaseLibrary = { cases: CaseIndexEntry[]; byId: Map<string, CaseIndexEntry>; folded: Map<string, string[]>; pack: string };
const loaded = new Map<string, Promise<CaseLibrary>>();
onLawDataChange(() => loaded.clear());

const digits: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const units: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };

/** "第577条", "577" and "第五百七十七条" all become 577; labels such as 条之一 keep their text. */
export function articleKey(article: string): string {
  const text = article.normalize("NFKC").replace(/\s/gu, "");
  if (text.includes("之")) return text;
  const arabic = /^第?(\d+)条?$/u.exec(text);
  if (arabic) return String(Number(arabic[1]));
  const chinese = /^第?([零〇一二两三四五六七八九十百千]+)条?$/u.exec(text);
  if (!chinese) return text;
  let total = 0, current = 0;
  for (const char of chinese[1]) {
    if (char in digits) current = digits[char];
    else { total += (current || 1) * units[char]; current = 0; }
  }
  return String(total + current);
}

const lawKey = (law: string) => statuteNameKey(law).replace(/[（(].*?[）)]$/u, "");
const fold = (text: string) => text.normalize("NFKC").toLowerCase();
/** Points a word adds when it appears in a case's title, holding, keywords or cause (the order of `CaseLibrary.folded`). */
const fieldWeights = [3, 2, 2, 1];

/** The in-memory index holds metadata and holdings only; full text stays on disk until a case is opened. */
export function loadCaseLibrary(path: string): Promise<CaseLibrary> {
  return withPack(path, db => {
    const related = new Map<string, Map<string, string[]>>();
    for (const row of db.all("select case_id, law, article from case_statutes order by rowid")) {
      const laws = related.get(String(row.case_id)) ?? new Map<string, string[]>();
      laws.set(String(row.law), [...laws.get(String(row.law)) ?? [], String(row.article)]);
      related.set(String(row.case_id), laws);
    }
    const optional = (value: unknown) => typeof value === "string" && value ? value : null;
    const cases = db.all(`select id, title, kind, is_guiding, ref_no, court, case_no, cause, judge_date, entry_date, category, sub_category,
      region, instance, keywords, holding, char_count from cases`).map((row): CaseIndexEntry => ({
      id: String(row.id), title: String(row.title), kind: optional(row.kind) ?? "案例", isGuiding: Boolean(row.is_guiding),
      refNo: optional(row.ref_no), court: optional(row.court), caseNo: optional(row.case_no), cause: optional(row.cause),
      judgeDate: optional(row.judge_date), entryDate: optional(row.entry_date), category: optional(row.category) ?? "其他",
      subCategory: optional(row.sub_category), region: optional(row.region), instance: optional(row.instance),
      keywords: String(row.keywords ?? "").split("、").filter(Boolean), holding: String(row.holding ?? ""),
      relatedStatutes: [...related.get(String(row.id)) ?? []].map(([law, articles]) => ({ law, articles })),
      charCount: Number(row.char_count) || undefined, file: `${String(row.id)}.json`,
    }));
    const folded = new Map(cases.map(item => [item.id, [item.title, item.holding, item.keywords.join("、"), item.cause ?? ""].map(fold)]));
    return { cases, byId: new Map(cases.map(item => [item.id, item])), folded, pack: path };
  });
}

async function library(config: Config): Promise<CaseLibrary | null> {
  const [pack] = await installedLawData(config, "cases");
  if (!pack) return null;
  const cached = loaded.get(pack.path);
  if (cached) return cached;
  const loading = loadCaseLibrary(pack.path);
  loaded.set(pack.path, loading);
  loading.catch(() => loaded.delete(pack.path));
  return loading;
}

function summary(item: CaseIndexEntry) {
  const { file: _file, sha256: _sha, ...rest } = item;
  return rest;
}

const missing = () => new ApiError(404, "lexorder_case_library_missing", "案例库尚未安装。请在 设置 → 法规库 的“律迹数据包”中安装“案例”。");

export async function searchCases(config: Config, query: z.output<typeof CaseSearchQuerySchema>): Promise<CaseSearchResult> {
  const data = await library(config);
  if (!data) throw missing();
  return searchCaseLibrary(data, query);
}

/**
 * Search one loaded library; the evaluation script calls this with a pack that is not installed. Each word is looked up in the
 * full text on its own. Cases matching more words come first, then those with the words in their title, holding, keywords or
 * cause, then guiding cases and newer judgments. Every word must match unless `partial` is set: with two or more words, cases
 * matching at least half of them follow the full matches, marked `partial`.
 */
export async function searchCaseLibrary(data: CaseLibrary, query: z.output<typeof CaseSearchQuerySchema>): Promise<CaseSearchResult> {
  const words = [...new Set((query.q ?? "").toLowerCase().split(/\s+/u).filter(Boolean))];
  const law = query.law ? lawKey(query.law) : undefined;
  const article = query.article ? articleKey(query.article) : undefined;
  const needed = query.partial && words.length >= 2 ? Math.ceil(words.length / 2) : words.length;
  // Each word is looked up on its own, words the full-text index covers (three or more characters) first; later words only
  // among the cases that can still reach `needed`. Case numbers print brackets full-width, so a word is also tried that way.
  const matched = new Map<string, number>();
  if (words.length) await withPack(data.pack, db => [...words].sort((a, b) => Number(b.length >= 3) - Number(a.length >= 3))
    .forEach((word, step) => {
      const forms = [...new Set([word, fold(word), fold(word).replace(/\(/gu, "（").replace(/\)/gu, "）")])]
        .map(form => textMatch([form], "case_fts", "t.id", "t.text"));
      const left = words.length - step;
      const viable = left < needed ? JSON.stringify([...matched].filter(([, count]) => count + left >= needed).map(([id]) => id)) : null;
      const rows = db.all(`select case_id from case_text t where (${forms.map(form => form.sql).join(" or ")})${
        viable ? " and t.case_id in (select value from json_each(?))" : ""}`, [...forms.flatMap(form => form.values), ...viable ? [viable] : []]);
      for (const row of rows) matched.set(String(row.case_id), (matched.get(String(row.case_id)) ?? 0) + 1);
    }));
  const folded = words.map(fold);
  const base = data.cases.flatMap(item => {
    if ((query.subCategory && item.subCategory !== query.subCategory)
      || (query.kind && item.kind !== query.kind)
      || (query.court && !(item.court ?? "").includes(query.court))
      || (query.region && !(item.region ?? "").includes(query.region))
      || (query.year && !(item.judgeDate ?? "").startsWith(String(query.year)))
      || (law && !item.relatedStatutes.some(statute => lawKey(statute.law).includes(law)
        && (!article || statute.articles.some(value => articleKey(value) === article))))) return [];
    const count = matched.get(item.id) ?? 0;
    if (count < needed) return [];
    const fields = data.folded.get(item.id) ?? [];
    const points = folded.reduce((total, word) => total + fields.reduce((sum, field, index) => field.includes(word) ? sum + fieldWeights[index] : sum, 0), 0);
    return [{ item, count, points }];
  });
  const counts = new Map<string, number>();
  for (const { item } of base) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  const matches = query.category ? base.filter(({ item }) => item.category === query.category) : base;
  matches.sort((a, b) => b.count - a.count || b.points - a.points || Number(b.item.isGuiding) - Number(a.item.isGuiding)
    || (b.item.judgeDate ?? "").localeCompare(a.item.judgeDate ?? ""));
  return {
    total: matches.length, offset: query.offset,
    items: matches.slice(query.offset, query.offset + query.limit)
      .map(({ item, count }) => count < words.length ? { ...summary(item), partial: true } : summary(item)),
    facets: { categories: [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count) },
  };
}

export async function readCase(config: Config, id: string): Promise<CaseDocument> {
  const data = await library(config);
  if (!data) throw missing();
  const entry = data.byId.get(id);
  if (!entry) throw new ApiError(404, "lexorder_case_not_found", "找不到这篇案例。", { id });
  const paragraphs = await withPack(data.pack, db => db.all("select kind, number, text from case_paragraphs where case_id = ? order by seq", [id])
    .map(row => ({ kind: row.kind === "h2" ? "h2" as const : "body" as const, number: row.number === null ? null : Number(row.number), text: String(row.text) })));
  const { file: _file, ...rest } = entry;
  return { ...rest, paragraphs };
}
