import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { gte, valid } from "semver";
import { z } from "zod";
import {
  LexorderReviewPackSchema, LexorderReviewPackVersionSchema,
  type LexorderReviewPack, type LexorderReviewPackImport, type LexorderReviewPackList,
} from "./schema.js";
import { SaveReviewLibrarySchema, type ReviewLibraryEntry } from "../reviews/schema.js";
import { ApiError } from "../errors.js";
import { withFileWriteLock } from "../file-write-lock.js";
import { ReviewLibrary } from "../reviews/library.js";
import { runtimeStorageDir } from "../runtime-opencode-config-store.js";
import type { ServerConfig } from "../types.js";
import { lexorderResources } from "./resources.js";
import { readJson, writeJson } from "./json-store.js";

const packKeyPrefix = "lexorder:";
const versionTagPrefix = "lexorder@";

async function loadReviewPacks(directory = join(lexorderResources(), "review-packs")): Promise<LexorderReviewPack[]> {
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

function importedEntries(entries: ReviewLibraryEntry[], saved: Receipts): Map<string, { version: string; entry: ReviewLibraryEntry }> {
  const found = new Map<string, { version: string; entry: ReviewLibraryEntry }>();
  for (const entry of entries) {
    if (entry.source !== "personal" || !entry.hubItemId?.startsWith(packKeyPrefix)) continue;
    const [id, sourceVersion] = entry.hubItemId.slice(packKeyPrefix.length).split("@");
    if (!id) continue;
    const tag = entry.tags.find(value => value.startsWith(versionTagPrefix));
    const version = LexorderReviewPackVersionSchema.safeParse(sourceVersion ?? (saved[id]?.libraryId === entry.id ? saved[id]?.sourceVersion : tag?.slice(versionTagPrefix.length)));
    const previous = found.get(id);
    if (version.success && valid(version.data) && (!previous || !gte(previous.version, version.data) || previous.version === version.data && previous.entry.updatedAt < entry.updatedAt)) found.set(id, { version: version.data, entry });
  }
  return found;
}

const ReceiptSchema = z.object({ libraryId: z.string(), sourceVersion: LexorderReviewPackVersionSchema, entryVersion: z.number().int().positive() });
const ReceiptsSchema = z.record(z.string(), ReceiptSchema);
type Receipts = z.infer<typeof ReceiptsSchema>;
const receiptPath = (config: ServerConfig) => join(runtimeStorageDir(config), "lexorder-review-pack-receipts.json");
async function receipts(config: ServerConfig): Promise<Receipts> {
  const raw = await readJson(receiptPath(config));
  return raw === undefined ? {} : ReceiptsSchema.parse(raw);
}

function summarize(packs: LexorderReviewPack[], entries: ReviewLibraryEntry[], saved: Receipts): LexorderReviewPackList {
  const imported = importedEntries(entries, saved);
  return { packs: packs.map(({ id, title, version, status }) => ({
    id, title, version, status, installedVersion: imported.get(id)?.version ?? null,
    state: saved[id] && !entries.some(entry => entry.id === saved[id]!.libraryId) ? "removed"
      : imported.has(id) ? imported.get(id)!.entry.version > (saved[id]?.entryVersion ?? 1) ? "edited"
        : !gte(imported.get(id)!.version, version) ? "update-available" : "installed" : "available",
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

export async function listReviewPacks(config: ServerConfig, directory?: string): Promise<LexorderReviewPackList> {
  const library = new ReviewLibrary(config);
  const [packs, entries, saved] = await Promise.all([loadReviewPacks(directory), library.list("en"), receipts(config)]);
  return summarize(packs, entries, saved);
}

export async function readReviewPack(packId: string): Promise<LexorderReviewPack> {
  const pack = (await loadReviewPacks()).find(item => item.id === packId);
  if (!pack) throw new ApiError(404, "lexorder_review_pack_not_found", "找不到该律迹中文问题集。");
  return pack;
}

export async function importReviewPacks(config: ServerConfig, { packId }: LexorderReviewPackImport, directory?: string): Promise<LexorderReviewPackList> {
  if (config.readOnly) throw new ApiError(403, "read_only", "服务器为只读，无法导入问题集。");
  const packs = await loadReviewPacks(directory);
  const chosen = packId ? packs.filter(pack => pack.id === packId) : packs;
  if (!chosen.length) throw new ApiError(404, "lexorder_review_pack_not_found", "找不到该 Lexorder 中文问题集。");
  const library = new ReviewLibrary(config);
  return withFileWriteLock(join(runtimeStorageDir(config), "lexorder-review-packs"), async () => {
    const entries = await library.list("en");
    const saved = await receipts(config);
    const imported = importedEntries(entries, saved);
    for (const pack of chosen) {
      const current = imported.get(pack.id);
      // Bulk selection never restores a deleted choice. A per-pack click explicitly restores it.
      if (saved[pack.id] && !entries.some(entry => entry.id === saved[pack.id]!.libraryId) && !packId) continue;
      if (current && gte(current.version, pack.version)) {
        saved[pack.id] ??= { libraryId: current.entry.id, sourceVersion: current.version, entryVersion: 1 };
        continue;
      }
      // New bundle versions are separate native copies, so old review references and edits survive.
      const sourceId = packKeyPrefix + pack.id + "@" + pack.version;
      const entry = await library.installShared(sourceId, { set: libraryInput(pack) }, { preserveExisting: true });
      saved[pack.id] = { libraryId: entry.id, sourceVersion: pack.version, entryVersion: entry.version };
    }
    await writeJson(receiptPath(config), saved);
    return summarize(packs, await library.list("en"), saved);
  });
}
