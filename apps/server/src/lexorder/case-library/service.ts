import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { CaseDocumentSchema, CaseIndexSchema } from "../schema.js";
import type { CaseDocument, CaseIndexEntry, CaseSearchQuerySchema, CaseSearchResult } from "@legalwork/types/lexorder-case-library";
import type { z } from "zod";
import { ApiError } from "../../errors.js";
import type { ServerConfig } from "../../types.js";
import { statuteNameKey } from "../statute-catalog.js";
import { searchCaseText } from "./search-index.js";
import { installedLawData } from "../law-data/packs.js";
import { textMatch, withPack } from "../law-data/indexes.js";
import { lawDataSource } from "../statute-sources/registry.js";
import { getStatuteSourceStatus, installedSourcePath } from "../statute-sources/service.js";

type Config = Pick<ServerConfig, "configPath">;
/** `pack` is an installed release pack (SQLite); without one the older JSON import is used. */
type Loaded = { stamp: string; cases: CaseIndexEntry[]; byId: Map<string, CaseIndexEntry>; text: Map<CaseIndexEntry, string>; pack?: string };
const loaded = new Map<string, Promise<Loaded>>();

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

/** The in-memory index holds metadata and holdings only; full text stays on disk until a case is opened. */
async function library(config: Config): Promise<Loaded | null> {
  const [pack] = await installedLawData(config, "cases");
  if (pack) {
    const cached = loaded.get(pack.path);
    if (cached) return cached;
    const loading = withPack(pack.path, db => {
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
      return { stamp: pack.file, cases, byId: new Map(cases.map(item => [item.id, item])), text: new Map(), pack: pack.path };
    });
    loaded.set(pack.path, loading);
    loading.catch(() => loaded.delete(pack.path));
    return loading;
  }
  const status = await getStatuteSourceStatus(config, lawDataSource, "cases");
  if (!status.hasLibrary) return null;
  const root = installedSourcePath(config, lawDataSource, "cases");
  const stamp = `${status.importedAt}`;
  const cached = loaded.get(root);
  if (cached) {
    const value = await cached.catch(() => undefined);
    if (value?.stamp === stamp) return value;
  }
  const loading = (async (): Promise<Loaded> => {
    const index = CaseIndexSchema.parse(JSON.parse(await readFile(join(root, "index.json"), "utf8")));
    const text = new Map(index.cases.map(item => [item, [item.title, item.holding, item.keywords.join(" "), item.caseNo ?? "", item.court ?? "", item.refNo ?? "", item.cause ?? ""]
      .join("\n").normalize("NFKC").toLowerCase()] as const));
    return { stamp, cases: index.cases, byId: new Map(index.cases.map(item => [item.id, item])), text };
  })();
  loaded.set(root, loading);
  try { return await loading; }
  catch (error) { loaded.delete(root); throw error; }
}

function summary(item: CaseIndexEntry) {
  const { file: _file, sha256: _sha, ...rest } = item;
  return rest;
}

const missing = () => new ApiError(404, "lexorder_case_library_missing", "案例库尚未下载。请在设置的“案例库”中下载。");

export async function searchCases(config: Config, query: z.output<typeof CaseSearchQuerySchema>): Promise<CaseSearchResult> {
  const data = await library(config);
  if (!data) throw missing();
  const terms = (query.q ?? "").normalize("NFKC").toLowerCase().split(/\s+/u).filter(Boolean);
  const law = query.law ? lawKey(query.law) : undefined;
  const article = query.article ? articleKey(query.article) : undefined;
  // Full paragraph text when the library has its index; older imports search the in-memory summary text.
  const fullText = !terms.length ? null : data.pack ? await withPack(data.pack, db => {
    const match = textMatch(terms, "case_fts", "t.id", "t.text");
    return new Set(db.all(`select case_id from case_text t where ${match.sql}`, match.values).map(row => String(row.case_id)));
  }) : await searchCaseText(installedSourcePath(config, lawDataSource, "cases"), terms);
  const base = data.cases.filter(item =>
    (!query.subCategory || item.subCategory === query.subCategory)
    && (!query.kind || item.kind === query.kind)
    && (!query.court || (item.court ?? "").includes(query.court))
    && (!query.region || (item.region ?? "").includes(query.region))
    && (!query.year || (item.judgeDate ?? "").startsWith(String(query.year)))
    && (!law || item.relatedStatutes.some(statute => lawKey(statute.law).includes(law)
      && (!article || statute.articles.some(value => articleKey(value) === article))))
    && (fullText ? fullText.has(item.id) : terms.every(term => data.text.get(item)?.includes(term))));
  const counts = new Map<string, number>();
  for (const item of base) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  const matches = query.category ? base.filter(item => item.category === query.category) : base;
  // Guiding cases first, then the most recent judgments.
  matches.sort((a, b) => Number(b.isGuiding) - Number(a.isGuiding) || (b.judgeDate ?? "").localeCompare(a.judgeDate ?? ""));
  return {
    total: matches.length, offset: query.offset,
    items: matches.slice(query.offset, query.offset + query.limit).map(summary),
    facets: { categories: [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count) },
  };
}

export async function readCase(config: Config, id: string): Promise<CaseDocument> {
  const data = await library(config);
  if (!data) throw missing();
  const entry = data.byId.get(id);
  if (!entry) throw new ApiError(404, "lexorder_case_not_found", "找不到这篇案例。", { id });
  const pack = data.pack;
  if (pack) {
    const paragraphs = await withPack(pack, db => db.all("select kind, number, text from case_paragraphs where case_id = ? order by seq", [id])
      .map(row => ({ kind: row.kind === "h2" ? "h2" as const : "body" as const, number: row.number === null ? null : Number(row.number), text: String(row.text) })));
    const { file: _file, ...rest } = entry;
    return { ...rest, paragraphs };
  }
  const root = installedSourcePath(config, lawDataSource, "cases");
  const document = CaseDocumentSchema.parse(JSON.parse(await readFile(join(root, ...entry.file.split("/")), "utf8")));
  return { ...document, relatedStatutes: document.relatedStatutes.length ? document.relatedStatutes : entry.relatedStatutes };
}
