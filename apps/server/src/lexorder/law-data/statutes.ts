import type { StatuteIndexEntry, CatalogStatute } from "../statute-catalog.js";
import { textMatch, withPack } from "./indexes.js";
import { onLawDataChange } from "./changes.js";

const isoDate = /^\d{4}-\d{2}-\d{2}$/u;
const officialValidity = ["有效", "已修改", "已废止", "尚未生效"] as const;
type OfficialValidity = (typeof officialValidity)[number];
const validityOf: Record<OfficialValidity, StatuteIndexEntry["validity"]> = {
  有效: "current", 已修改: "historical", 已废止: "historical", 尚未生效: "not_yet_effective",
};
const isOfficialValidity = (value: unknown): value is OfficialValidity => officialValidity.some(item => item === value);
const text = (value: unknown) => typeof value === "string" && value ? value : undefined;

const cache = new Map<string, Promise<StatuteIndexEntry[]>>();
onLawDataChange(() => cache.clear());

const effectiveToBases = ["source", "curated", "repeal", "next-version"] as const;
const isEffectiveToBasis = (value: unknown): value is (typeof effectiveToBases)[number] => effectiveToBases.some(item => item === value);
/** Columns that older installed packs do not have; a missing one reads as null. */
const optionalColumns: Record<string, string> = {
  effective_to_basis: "effective_to_basis",
  repealed_by: "repealed_by",
  extra: `case when json_valid(extra) then json_extract(extra, '$.originalEffectiveFrom') end as original_effective_from,
    case when json_valid(extra) then json_extract(extra, '$.headingsSource.from') end as headings_from,
    case when json_valid(extra) then json_extract(extra, '$.headingsSource.basis') end as headings_basis`,
};

/** Every version in a statute pack as catalog entries. Rows without valid dates are left out. */
export function packStatutes(path: string): Promise<StatuteIndexEntry[]> {
  const cached = cache.get(path);
  if (cached) return cached;
  const loading = withPack(path, db => {
    const version = String(db.get("select value from meta where key = 'version'")?.value ?? "");
    const columns = new Set(db.all("pragma table_info(statutes)").map(row => String(row.name)));
    const optional = Object.entries(optionalColumns).flatMap(([column, sql]) => columns.has(column) ? [`, ${sql}`] : []).join("");
    return db.all(`select id, title, short_name, level, region, office, issuer, published_on, effective_from, effective_from_basis,
      effective_to, validity, structure, official_url, source_id, source_url, status, article_count${optional} from statutes`).flatMap(row => {
      const id = String(row.id), title = String(row.title), publishedOn = String(row.published_on);
      const stated = text(row.effective_from);
      const effectiveFrom = stated ?? publishedOn;
      const effectiveTo = text(row.effective_to);
      if (!isoDate.test(publishedOn) || !isoDate.test(effectiveFrom) || (effectiveTo && !isoDate.test(effectiveTo))) return [];
      const raw = isOfficialValidity(row.validity) ? row.validity : undefined;
      const ends = effectiveTo && effectiveTo > effectiveFrom ? effectiveTo : undefined;
      const originalEffectiveFrom = text(row.original_effective_from), repealedBy = text(row.repealed_by);
      const headings = { from: text(row.headings_from), basis: text(row.headings_basis) };
      const entry: StatuteIndexEntry = {
        id, title, shortName: text(row.short_name) ?? title, citationTitle: `《${title}》`,
        publisher: text(row.office) ?? text(row.issuer) ?? "", publishedOn, effectiveFrom,
        effectiveFromBasis: !stated || row.effective_from_basis === "publication" ? "publication"
          : row.effective_from_basis === "inherited" ? "inherited" : "stated",
        versionId: id, effectiveTo: ends,
        ...ends && isEffectiveToBasis(row.effective_to_basis) ? { effectiveToBasis: row.effective_to_basis } : {},
        ...ends && repealedBy ? { repealedBy } : {},
        ...originalEffectiveFrom && isoDate.test(originalEffectiveFrom) ? { originalEffectiveFrom } : {},
        ...headings.from && headings.basis ? { headingsSource: { from: headings.from, basis: headings.basis } } : {},
        validity: raw ? validityOf[raw] : undefined, officialValidity: raw, level: text(row.level), region: text(row.region),
        structure: row.structure === "unnumbered" ? "unnumbered" : "articles",
        sourceId: text(row.source_id), profileVersion: version, status: row.status === "draft" ? "draft" : "community",
        sourceUrl: text(row.official_url) ?? text(row.source_url) ?? "https://github.com/zaenzhang/lexorder-law-data",
        file: `${id}.json`, articleCount: Math.max(1, Number(row.article_count)),
      };
      return [entry];
    });
  });
  cache.set(path, loading);
  loading.catch(() => cache.delete(path));
  return loading;
}

/** One version's text. Documents without article numbers keep their paragraphs in `paragraphs`. */
export function readPackStatute(path: string, entry: StatuteIndexEntry): Promise<CatalogStatute> {
  return withPack(path, db => {
    const rows = db.all("select number, sub_number, label, chapter, text from articles where statute_id = ? order by seq", [entry.id]);
    const { file: _file, articleCount: _count, aliases: _aliases, ...metadata } = entry;
    if (entry.structure === "unnumbered") return { ...metadata, schemaVersion: 1, articles: [], paragraphs: rows.map(row => String(row.text)) };
    return { ...metadata, schemaVersion: 1, articles: rows.flatMap(row => {
      const number = Number(row.number);
      if (!Number.isInteger(number) || number < 1) return [];
      const sub = Number(row.sub_number), chapter = text(row.chapter);
      return [{ number, ...(sub > 0 ? { subNumber: sub } : {}), label: String(row.label ?? `第${number}条`), ...(chapter ? { chapter } : {}),
        text: String(row.text), versionId: entry.versionId }];
    }) };
  });
}

export type StatuteTextHit = { statuteId: string; title: string; label: string | null; text: string };

/** Articles (or paragraphs of unnumbered documents) containing every term, newest versions first. */
export function searchPackStatuteText(path: string, terms: readonly string[], limit: number, region = ""): Promise<StatuteTextHit[]> {
  return withPack(path, db => {
    const match = textMatch(terms, "articles_fts", "k.id", "a.text");
    return db.all(`select s.id, s.title, a.label, a.text from article_keys k join articles a using (statute_id, seq)
      join statutes s on s.id = k.statute_id where ${match.sql}
      and (? = '' or coalesce(s.region, '') = (case when ? = 'national' then '' else ? end))
      order by s.published_on desc limit ?`, [...match.values, region, region, region, limit])
      .map(row => ({ statuteId: String(row.id), title: String(row.title), label: text(row.label) ?? null, text: String(row.text) }));
  });
}
