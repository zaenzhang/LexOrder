import { isAbsolute, join } from "node:path";
import { z } from "zod";
import type { ServerConfig } from "../types.js";
import { ApiError } from "../errors.js";
import { withFileWriteLock } from "../file-write-lock.js";
import { readJson, writeJson } from "./json-store.js";
import { lexorderSettingsPath } from "./settings-path.js";
import { jurisdictionProvider, type JurisdictionResolution } from "./jurisdiction-provider.js";

const metadata = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  shortName: z.string().min(1),
  citationTitle: z.string().min(1),
  publisher: z.string(),
  publishedOn: z.iso.date(),
  effectiveFrom: z.iso.date(),
  versionId: z.string().min(1),
  profileVersion: z.string().min(1),
  sourceUrl: z.url(),
  status: z.literal("draft").optional(),
  versionKind: z.literal("consolidated").optional(),
  consolidatedAsOf: z.iso.date().optional(),
  originalPublishedOn: z.iso.date().optional(),
  originalEffectiveFrom: z.iso.date().optional(),
  consolidationBasisPublishedOn: z.iso.date().optional(),
  consolidationBasisSourceUrl: z.url({ protocol: /^https?$/ }).optional(),
  notes: z.array(z.string()).optional(),
});
const statuteIndex = z.object({
  schemaVersion: z.literal(1),
  jurisdiction: z.literal("cn-mainland"),
  statutes: z.array(metadata.extend({
    file: z.string().regex(/^[^\\/:*?"<>|]+\.json$/),
    articleCount: z.int().positive(),
    aliases: z.array(z.string()).optional(),
  })),
});
const statuteArticle = z.object({
  number: z.int().positive(),
  label: z.string().min(1),
  text: z.string().min(1),
  versionId: z.string().min(1),
  status: z.literal("draft").optional(),
  notes: z.array(z.string()).optional(),
  paragraphMapping: z.array(z.object({
    textParagraph: z.int().positive(),
    originalParagraph: z.int().positive(),
  })).nonempty().optional(),
  repealedParagraphs: z.array(z.object({
    number: z.int().positive(),
    effectiveTo: z.iso.date(),
    basis: z.string().min(1),
    sourceUrl: z.url({ protocol: /^https?$/ }),
  })).optional(),
});
const statuteFile = metadata.extend({
  schemaVersion: z.literal(1),
  articles: z.array(statuteArticle),
});
export const StatuteLookupSchema = z.strictObject({
  law: z.string().trim().min(1).max(500).describe("Use a full title or a short name such as 民法典 or 民诉法解释."),
  article: z.union([z.int().positive(), z.string().trim().min(1).max(32)]).describe("For example, 577 or 第五百七十七条."),
});
export const StatuteVerifySchema = StatuteLookupSchema.extend({ quote: z.string().trim().min(1).max(64_000) });
export const StatuteSettingsSchema = z.strictObject({
  directory: z.string().trim().min(1).refine(isAbsolute, "输入服务端上的完整目录路径。").nullable(),
});

const aliases: Record<string, string[]> = {
  "cn-civil-procedure-law-2023": ["民诉法"],
  "cn-civil-procedure-interpretation-2022": ["民事诉讼法解释", "民诉解释"],
  "cn-civil-evidence-provisions-2019": ["民事证据规定", "民事诉讼证据规定"],
};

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
  const path = directory ?? jurisdictionProvider.resourcePath(await jurisdictionProvider.forSelection(["cn-mainland"]), "statutes");
  return readIndex(path, false);
}

function nameKey(title: string): string {
  return title.normalize("NFKC").replace(/[\s《》〈〉]/gu, "");
}

async function findStatute(directory: string, external: boolean, name: string) {
  const key = nameKey(name);
  const match = (await readIndex(directory, external)).statutes.find(entry => {
    const names = [entry.id, entry.title, entry.shortName, entry.citationTitle, ...(entry.aliases ?? []), ...(aliases[entry.id] ?? [])];
    return names.some(title => nameKey(title) === key);
  });
  if (!match) return null;
  try {
    const result = statuteFile.parse(await readJson(join(directory, match.file)));
    if (result.id === match.id && result.versionId === match.versionId && result.articles.length === match.articleCount)
      return result;
  } catch {
    // Surface corrupt data separately from a missing law or article.
  }
  throw new ApiError(external ? 400 : 500, "lexorder_statute_file", "法规文件无法读取，或与索引记录不一致。");
}

type LookupResult =
  | { status: "unavailable"; message: string; law: string; jurisdictions: string[] }
  | { status: "law_not_found"; message: string; law: string }
  | { status: "article_not_found"; message: string; law: string; article: string | number }
  | { status: "found"; statute: z.infer<typeof metadata>; article: z.infer<typeof statuteArticle>; citation: string };

export async function lookupStatute(
  config: ServerConfig, { law, article }: z.infer<typeof StatuteLookupSchema>, scope?: JurisdictionResolution,
): Promise<LookupResult> {
  const resolved = scope ?? await jurisdictionProvider.forSelection(["cn-mainland"]);
  const libraries = jurisdictionProvider.resources(resolved, "statutes");
  if (!libraries.length) return { status: "unavailable", law, jurisdictions: resolved.jurisdictions,
    message: "当前法域尚无已安装的法规原文库，请选择已授权的检索来源核对。" };
  const { directory } = await readStatuteSettings(config);
  const external = directory && libraries.some(item => item.jurisdiction === "cn-mainland")
    ? await findStatute(directory, true, law) : null;
  const bundled = external ? [] : await Promise.all(libraries.map(item => findStatute(item.path, false, law)));
  const statute = external ?? bundled.find(item => item !== null);
  if (!statute) return { status: "law_not_found", message: "法规库未收录", law };

  const reference = String(article).normalize("NFKC").replace(/\s/gu, "");
  const arabic = /^(?:第)?(\d+)(?:条)?$/.exec(reference);
  const entry = statute.articles.find(item => arabic ? item.number === Number(arabic[1]) : item.label === reference);
  if (!entry) {
    return { status: "article_not_found", message: "条号不存在", law: statute.title, article };
  }

  return {
    status: "found",
    statute: metadata.parse(statute),
    article: entry,
    citation: statute.citationTitle + entry.label +
      "（" + statute.effectiveFrom + " 施行；条文版本 " + entry.versionId + "）",
  };
}

function quoteKey(text: string): string {
  return text.normalize("NFKC").replace(/\s/gu, "");
}

export async function verifyStatuteQuote(
  config: ServerConfig, { quote, ...reference }: z.infer<typeof StatuteVerifySchema>, scope?: JurisdictionResolution,
) {
  const result = await lookupStatute(config, reference, scope);
  if (result.status !== "found") return result;
  const normalized = quoteKey(quote);
  const matches = /[\p{Letter}\p{Number}]/u.test(normalized) && quoteKey(result.article.text).includes(normalized);
  return { ...result, matches, message: matches ? "引文与所收录条文一致" : "该条原文中找不到这段引文" };
}
