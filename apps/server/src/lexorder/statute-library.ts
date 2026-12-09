import { MAINLAND_JURISDICTION } from "./mainland.js";
import { isAbsolute, join } from "node:path";
import { z } from "zod";
import type { ServerConfig } from "../types.js";
import { ApiError } from "../errors.js";
import { withFileWriteLock } from "../file-write-lock.js";
import { readJson, writeJson } from "./json-store.js";
import { lexorderSettingsPath } from "./settings-path.js";
import { jurisdictionProvider, type JurisdictionResolution } from "./jurisdiction-provider.js";

import { loadStatuteCatalog } from "./statute-catalog.js";
import { metadata, statuteIndex, unstatedEffectiveNote } from "./statute-schema.js";
import type { statuteArticle } from "./statute-schema.js";
import { loadCiteCheckLibrary } from "./cite-check/verify.js";

export const StatuteLookupSchema = z.strictObject({
  law: z.string().trim().min(1).max(500).describe("Use a full title or a short name such as 民法典 or 民诉法解释."),
  asOf: z.iso.date().optional(),
  article: z.union([z.int().positive(), z.string().trim().min(1).max(32)]).optional()
    .describe("For example, 577 or 第五百七十七条. Leave it out for a document without article numbers, such as a 批复 or 决定."),
});
export const StatuteVerifySchema = StatuteLookupSchema.extend({ quote: z.string().trim().min(1).max(64_000) });
export const StatuteSettingsSchema = z.strictObject({
  directory: z.string().trim().min(1).refine(isAbsolute, "输入服务端上的完整目录路径。").nullable(),
});

export async function readStatuteSettings(config: ServerConfig) {
  const saved = await readJson(lexorderSettingsPath(config, "statutes.json"));
  return saved === undefined ? { directory: null } : StatuteSettingsSchema.parse(saved);
}

export async function writeStatuteSettings(config: ServerConfig, settings: z.infer<typeof StatuteSettingsSchema>) {
  if (settings.directory) await readIndex(settings.directory, true);
  const path = lexorderSettingsPath(config, "statutes.json");
  return withFileWriteLock(path, async () => {
    await writeJson(path, settings);
    return settings;
  });
}

async function readIndex(directory: string, external: boolean) {
  try {
    return statuteIndex.parse(await readJson(join(directory, "index.json")));
  } catch {
    throw new ApiError(external ? 400 : 500, "lexorder_statute_index",
      external ? "法规目录须包含有效的 index.json。" : "随包法规库的索引无法读取。");
  }
}

/** Discovery reads the bundled index without altering the user's external query library. */
export async function readBundledStatuteIndex(directory?: string) {
  const path = directory ?? jurisdictionProvider.resources(await jurisdictionProvider.forSelection([MAINLAND_JURISDICTION]), "statutes")[0].path;
  return readIndex(path, false);
}

type LookupResult =
  | { status: "unavailable"; message: string; law: string; jurisdictions: string[] }
  | { status: "law_not_found"; message: string; law: string }
  | { status: "article_not_found"; message: string; law: string; article: string | number }
  | { status: "found"; statute: z.infer<typeof metadata>; article: z.infer<typeof statuteArticle>; citation: string; sourceKind: SourceKind; notes: string[] }
  | { status: "document"; statute: z.infer<typeof metadata>; paragraphs: string[]; citation: string; sourceKind: SourceKind; notes: string[] };
type SourceKind = "bundled" | "community" | "verified";

/** Notes that make a superseded or not yet effective version obvious to the reader. */
function versionNotes(statute: Pick<z.infer<typeof metadata>, "officialValidity" | "effectiveFromBasis">): string[] {
  return [
    ...statute.officialValidity && statute.officialValidity !== "有效" ? [`数据源标注该版本“${statute.officialValidity}”，请确认是否仍应引用。`] : [],
    ...statute.effectiveFromBasis === "publication" ? [unstatedEffectiveNote] : [],
  ];
}

export async function lookupStatute(
  config: ServerConfig, { law, article, asOf }: z.infer<typeof StatuteLookupSchema>, scope?: JurisdictionResolution,
): Promise<LookupResult> {
  const resolved = scope ? await jurisdictionProvider.withUserStatutes(scope, config) : await jurisdictionProvider.forSelection([], true, config);
  const libraries = jurisdictionProvider.resources(resolved, "statutes");
  if (!libraries.length) return { status: "unavailable", law, jurisdictions: resolved.jurisdictions,
    message: "当前法域尚无已安装的法规原文库，请选择已授权的检索来源核对。" };
  const { directory } = await readStatuteSettings(config);
  const paths = [...libraries.map(item => item.path), ...(directory ? [directory] : [])];
  const library = await loadCiteCheckLibrary(paths);
  const timeZone = resolved.profiles.find(profile => profile.timeZone)?.timeZone;
  const date = asOf ?? resolved.context?.asOf ?? new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  const versions = library.versionsFor(law).filter(entry => entry.effectiveFrom <= date && (!entry.effectiveTo || date < entry.effectiveTo));
  const selected = [...versions].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom) || b.publishedOn.localeCompare(a.publishedOn))[0];
  if (!selected) return { status: "law_not_found", message: "法规库未收录该日期的版本", law };
  const statute = await library.readVersion(selected);
  const sourceKind: SourceKind = statute.status === "verified" ? "verified" : statute.sourceId || statute.status === "community" ? "community" : "bundled";
  const dates = statute.effectiveFromBasis === "publication"
    ? statute.publishedOn + " 公布，施行日期未在数据源标明" : statute.effectiveFrom + " 施行";
  if (statute.structure === "unnumbered") {
    return { status: "document", statute: metadata.parse(statute), paragraphs: statute.paragraphs ?? [], sourceKind,
      citation: `${statute.citationTitle}（${dates}；无条号文件）`, notes: versionNotes(statute) };
  }
  if (article === undefined) return { status: "article_not_found", message: "该法规按条编排，请提供条号", law: statute.title, article: "" };

  const reference = String(article).normalize("NFKC").replace(/\s/gu, "");
  const arabic = /^(?:第)?(\d+)(?:条)?$/.exec(reference);
  const entry = statute.articles.find(item => arabic ? item.number === Number(arabic[1]) && !item.subNumber && !item.label.includes("条之") : item.label === reference);
  if (!entry) {
    return { status: "article_not_found", message: "条号不存在", law: statute.title, article };
  }

  return {
    status: "found", statute: metadata.parse(statute), sourceKind, article: entry,
    citation: `${statute.citationTitle}${entry.label}（${dates}；条文版本 ${entry.versionId}）`,
    notes: versionNotes(statute),
  };
}

function quoteKey(text: string): string {
  return text.normalize("NFKC").replace(/\s/gu, "");
}

export async function verifyStatuteQuote(
  config: ServerConfig, { quote, ...reference }: z.infer<typeof StatuteVerifySchema>, scope?: JurisdictionResolution,
) {
  const result = await lookupStatute(config, reference, scope);
  if (result.status !== "found" && result.status !== "document") return result;
  const normalized = quoteKey(quote);
  const text = result.status === "found" ? result.article.text : result.paragraphs.join("");
  const matches = /[\p{Letter}\p{Number}]/u.test(normalized) && quoteKey(text).includes(normalized);
  return { ...result, matches, message: matches ? "引文与所收录条文一致" : "该条原文中找不到这段引文" };
}

let bundledText: Promise<{ statuteId: string; title: string; label: string | null; text: string }[]> | undefined;

/** Keyword search over the current versions shipped with the app, for a lawyer who has not downloaded a statute pack. */
export async function searchBundledStatuteText(terms: readonly string[], limit: number) {
  bundledText ??= (async () => {
    const path = jurisdictionProvider.resources(await jurisdictionProvider.forSelection([MAINLAND_JURISDICTION]), "statutes")[0].path;
    const catalog = await loadStatuteCatalog([path]);
    const current = catalog.entries.filter(entry => !entry.effectiveTo && entry.validity !== "historical");
    return (await Promise.all(current.map(async entry => (await catalog.readVersion(entry)).articles.map(article =>
      ({ statuteId: entry.id, title: entry.title, label: article.label, text: article.text }))))).flat();
  })();
  bundledText.catch(() => { bundledText = undefined; });
  return (await bundledText).filter(row => terms.every(term => row.text.includes(term))).slice(0, limit);
}
