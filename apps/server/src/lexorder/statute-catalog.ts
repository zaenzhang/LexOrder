import { join } from "node:path";
import { z } from "zod";
import { ApiError } from "../errors.js";
import { readJson } from "./json-store.js";
import { statuteIndex, statuteFile } from "./statute-schema.js";
import { packStatutes, readPackStatute } from "./law-data/statutes.js";

const catalogEntry = statuteIndex.shape.statutes.element.partial({ publisher: true, profileVersion: true });
const catalogIndex = statuteIndex.extend({ statutes: z.array(catalogEntry) });
const catalogFile = statuteFile.partial({ publisher: true, profileVersion: true });
export type StatuteIndexEntry = z.infer<typeof catalogEntry>;
export type CatalogStatute = z.infer<typeof catalogFile>;
export const statuteAliases: Readonly<Record<string, readonly string[]>> = {
  "cn-civil-procedure-law-2023": ["民诉法"],
  "cn-civil-procedure-interpretation-2022": ["民事诉讼法解释", "民诉解释"],
  "cn-civil-evidence-provisions-2019": ["民事证据规定", "民事诉讼证据规定"],
};

export function statuteNameKey(title: string): string {
  return title.normalize("NFKC").replace(/[\s《》〈〉<>]/gu, "").replace(/^中华人民共和国/u, "");
}

/** Versions of one statute share a name and a region; a national statute has no region. */
export const statuteVersionKey = (entry: { title: string; region?: string }) => `${statuteNameKey(entry.title)}\0${entry.region ?? ""}`;

/** Bundled directories come first, so an identical law/publication keeps its bundled text. A root may also be an installed .sqlite pack. */
export async function loadStatuteCatalog(directories: readonly string[]) {
  const entries: StatuteIndexEntry[] = [];
  const locations = new Map<StatuteIndexEntry, string>();
  const seen = new Map<string, string>();
  for (const directory of new Set(directories)) {
    // A release pack (.sqlite) lists its versions directly; its rows were checked when the pack was installed.
    const index = directory.endsWith(".sqlite") ? { statutes: (await packStatutes(directory)).map(entry => ({ ...entry })) }
      : catalogIndex.parse(await readJson(join(directory, "index.json")));
    const ids = new Set<string>();
    for (const entry of index.statutes) {
      if (ids.has(entry.id) || (entry.effectiveTo && entry.effectiveTo <= entry.effectiveFrom)) {
        throw new ApiError(500, "lexorder_statute_index", "法规索引含有重复版本或无效施行区间。");
      }
      ids.add(entry.id);
      const key = `${statuteVersionKey(entry)}\0${entry.publishedOn}`;
      if (seen.has(key) && seen.get(key) !== directory) continue;
      seen.set(key, directory);
      entries.push(entry);
      locations.set(entry, directory);
    }
  }
  // Versions without a recorded end date end where the next version of the same statute begins.
  const byTitle = new Map<string, StatuteIndexEntry[]>();
  for (const entry of entries) {
    const key = statuteVersionKey(entry);
    const versions = byTitle.get(key) ?? [];
    versions.push(entry);
    byTitle.set(key, versions);
  }
  for (const versions of byTitle.values()) {
    versions.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.publishedOn.localeCompare(b.publishedOn));
    for (let index = 0; index < versions.length - 1; index += 1) {
      const entry = versions[index];
      const next = versions.slice(index + 1).find(item => item.effectiveFrom > entry.effectiveFrom);
      if (!entry.effectiveTo && next) entry.effectiveTo = next.effectiveFrom;
    }
  }
  const loaded = new Map<StatuteIndexEntry, Promise<CatalogStatute>>();
  return {
    entries,
    readVersion(entry: StatuteIndexEntry) {
      const previous = loaded.get(entry);
      if (previous) return previous;
      const reading = (async () => {
        const directory = locations.get(entry);
        if (!directory) throw new ApiError(500, "lexorder_statute_file", "法规版本未登记。");
        if (directory.endsWith(".sqlite")) return { ...await readPackStatute(directory, entry), effectiveTo: entry.effectiveTo };
        const corrupt = new ApiError(500, "lexorder_statute_file", "法规文件无法读取，或与索引记录不一致。");
        const value = await readJson(join(directory, entry.file)).then(file => catalogFile.parse(file)).catch(() => { throw corrupt; });
        if (value.id !== entry.id || value.title !== entry.title || value.versionId !== entry.versionId || value.publishedOn !== entry.publishedOn
          || value.effectiveFrom !== entry.effectiveFrom || (value.effectiveTo && value.effectiveTo !== entry.effectiveTo)
          || value.sourceUrl !== entry.sourceUrl || value.status !== entry.status || value.validity !== entry.validity
          || value.articles.length !== entry.articleCount) {
          throw corrupt;
        }
        return { ...value, effectiveTo: entry.effectiveTo };
      })();
      loaded.set(entry, reading);
      return reading;
    },
  };
}
