import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { gte, valid } from "semver";
import {
  LexorderReviewPackSchema, LexorderReviewPackVersionSchema,
  type LexorderReviewPack, type LexorderReviewPackImport, type LexorderReviewPackList,
} from "@legalwork/types/lexorder-review-pack";
import { SaveReviewLibrarySchema, type ReviewLibraryEntry } from "@legalwork/types/reviews";
import { ApiError } from "../errors.js";
import { withFileWriteLock } from "../file-write-lock.js";
import { ReviewLibrary } from "../reviews/library.js";
import { runtimeStorageDir } from "../runtime-opencode-config-store.js";
import type { ServerConfig } from "../types.js";
import { lexorderResources } from "./resources.js";

const packKeyPrefix = "lexorder:";
const versionTagPrefix = "lexorder@";

async function loadReviewPacks(): Promise<LexorderReviewPack[]> {
  const directory = join(lexorderResources(), "review-packs");
  const entries = await readdir(directory, { withFileTypes: true });
  const files = entries.filter(entry => entry.isFile() && entry.name.endsWith(".json")).map(entry => entry.name).sort();
  if (!files.length) throw new ApiError(500, "lexorder_review_packs_empty", "找不到随附的 Lexorder 中文问题集。");
  return Promise.all(files.map(async file => {
    const raw: unknown = JSON.parse(await readFile(join(directory, file), "utf8"));
    const result = LexorderReviewPackSchema.safeParse(raw);
    if (!result.success || file !== `${result.data.id}.json` || !valid(result.data.version)) {
      throw new ApiError(500, "lexorder_review_pack_invalid", `随附的 Lexorder 中文问题集格式有误（${file}）。`);
    }
    return result.data;
  }));
}

function importedVersions(entries: ReviewLibraryEntry[]): Map<string, string> {
  const versions = new Map<string, string>();
  for (const entry of entries) {
    if (entry.source !== "personal" || !entry.hubItemId?.startsWith(packKeyPrefix)) continue;
    const tag = entry.tags.find(value => value.startsWith(versionTagPrefix));
    const version = LexorderReviewPackVersionSchema.safeParse(tag?.slice(versionTagPrefix.length));
    if (version.success && valid(version.data)) versions.set(entry.hubItemId.slice(packKeyPrefix.length), version.data);
  }
  return versions;
}

function summarize(packs: LexorderReviewPack[], versions: ReadonlyMap<string, string>): LexorderReviewPackList {
  return { packs: packs.map(({ id, title, version, status }) => ({
    id, title, version, status, installedVersion: versions.get(id) ?? null,
  })) };
}

function libraryInput(pack: LexorderReviewPack) {
  return SaveReviewLibrarySchema.parse({
    kind: "set",
    name: pack.title,
    description: `${pack.description}\n草稿 · 法域档案 ${pack.jurisdictionVersion}`,
    language: "en",
    tags: [pack.language, pack.jurisdiction, versionTagPrefix + pack.version],
    columns: pack.columns.map(column => ({
      key: column.key,
      label: column.title,
      kind: "text",
      question: `${column.question}\n\n例外选项：${column.options.join("、")}。`,
      hint: [
        "只根据提供的文件，用中文提取明确写出的内容，并引用文件原句。",
        "完整文件没有相关内容时选「未找到」（提交 Not found）。有文件原文支持该事项与文件无关时选「不适用」（提交 Not applicable，并引用原句）。表述含混、冲突或文件识别不全时选「不明确」（提交 Needs review）。",
        "条文依据供人工复核。单元格引用请使用被审阅文件的原文。",
        ...column.citations.map(citation => [
          `${citation.law} ${citation.article}`,
          citation.effectiveDate && `施行 ${citation.effectiveDate}`,
          citation.version && `版本 ${citation.version}`,
          `取得 ${citation.retrievedDate}`,
          citation.url,
          citation.notes,
        ].filter(Boolean).join(" · ")),
      ].join("\n"),
    })),
  });
}

export async function listReviewPacks(config: ServerConfig): Promise<LexorderReviewPackList> {
  const library = new ReviewLibrary(config);
  const [packs, entries] = await Promise.all([loadReviewPacks(), library.list("en")]);
  return summarize(packs, importedVersions(entries));
}

export async function importReviewPacks(config: ServerConfig, { packId }: LexorderReviewPackImport): Promise<LexorderReviewPackList> {
  const packs = await loadReviewPacks();
  const chosen = packId ? packs.filter(pack => pack.id === packId) : packs;
  if (!chosen.length) throw new ApiError(404, "lexorder_review_pack_not_found", "找不到该 Lexorder 中文问题集。");
  const library = new ReviewLibrary(config);
  return withFileWriteLock(join(runtimeStorageDir(config), "lexorder-review-packs"), async () => {
    const versions = importedVersions(await library.list("en"));
    const updates = chosen.filter(pack => {
      const currentVersion = versions.get(pack.id);
      return !currentVersion || !gte(currentVersion, pack.version);
    }).map(pack => ({ pack, set: libraryInput(pack) }));
    for (const { pack, set } of updates) {
      // Reuse the personal library's atomic copy/update path and namespace the source ID.
      await library.installShared(packKeyPrefix + pack.id, { set });
      versions.set(pack.id, pack.version);
    }
    return summarize(packs, versions);
  });
}
