import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { valid } from "semver";
import { LexorderReviewPackSchema, type LexorderReviewPack } from "./schema.js";
import { SaveReviewLibrarySchema, type ReviewLibraryEntry } from "../reviews/schema.js";
import { ApiError } from "../errors.js";
import { jurisdictionProvider } from "./jurisdiction-provider.js";

export async function loadReviewPacks(directory?: string): Promise<LexorderReviewPack[]> {
  const root = directory ?? jurisdictionProvider.resourcePath(await jurisdictionProvider.forSelection(["cn-mainland"]), "reviewPacks");
  const entries = await readdir(root, { withFileTypes: true });
  const files = entries.filter(entry => entry.isFile() && entry.name.endsWith(".json")).map(entry => entry.name).sort();
  if (!files.length) throw new ApiError(500, "lexorder_review_packs_empty", "找不到随附的 Lexorder 中文问题集。");
  return Promise.all(files.map(async file => {
    const raw: unknown = JSON.parse(await readFile(join(root, file), "utf8"));
    const result = LexorderReviewPackSchema.safeParse(raw);
    if (!result.success || file !== `${result.data.id}.json` || !valid(result.data.version)) {
      throw new ApiError(500, "lexorder_review_pack_invalid", `随附的 Lexorder 中文问题集格式有误（${file}）。`);
    }
    return result.data;
  }));
}

export function reviewPackLibraryInput(pack: LexorderReviewPack) {
  const latest = pack.reviewHistory.at(-1);
  return SaveReviewLibrarySchema.parse({
    kind: "set", name: pack.title, description: `${pack.description}\n草稿 · 法域档案 ${pack.jurisdictionVersion}`,
    // Keep the native transport language; the original's actual language is a catalog field/tag.
    language: "en", tags: [pack.language, pack.jurisdiction, "lexorder@" + pack.version],
    applicability: { kind: "jurisdictions", codes: [pack.jurisdiction] },
    applicabilityStatement: `随包原件 ${pack.id}@${pack.version} 声明 ${pack.jurisdiction}；法域档案 ${pack.jurisdictionVersion}；草稿，待专业复核。${latest ? ` ${latest.date}：${latest.notes}` : ""}`,
    columns: pack.columns.map(column => ({
      key: column.key, label: column.title, kind: "text",
      applicability: { kind: "jurisdictions", codes: [pack.jurisdiction] },
      question: `${column.question}\n\n例外选项：${column.options.join("、")}。`,
      hint: [
        "只根据提供的文件，用中文提取明确写出的内容，并引用文件原句。",
        "完整文件没有相关内容时选「未找到」（提交 Not found）。有文件原文支持该事项与文件无关时选「不适用」（提交 Not applicable，并引用原句）。表述含混、冲突或文件识别不全时选「不明确」（提交 Needs review）。",
        "条文依据供人工复核。单元格引用请使用被审阅文件的原文。",
        ...column.citations.map(citation => [
          `${citation.law} ${citation.article}`, citation.effectiveDate && `施行 ${citation.effectiveDate}`,
          citation.version && `版本 ${citation.version}`, `取得 ${citation.retrievedDate}`, citation.url, citation.notes,
        ].filter(Boolean).join(" · ")),
      ].join("\n"),
    })),
  });
}

/** Loading originals never installs or restores a personal copy. */
export async function bundledReviewLibrary(): Promise<ReviewLibraryEntry[]> {
  return (await loadReviewPacks()).map(pack => {
    const id = `bundled-lexorder:${pack.id}@${pack.version}`;
    const input = reviewPackLibraryInput(pack);
    return { ...input, id, version: 1, source: "bundled", updatedAt: 0,
      bundledPack: { id: pack.id, version: pack.version, status: pack.status, contentLanguage: pack.language },
      columns: input.columns.map(column => ({ ...column, libraryId: id, libraryVersion: 1, libraryColumnKey: column.key })),
    };
  });
}
