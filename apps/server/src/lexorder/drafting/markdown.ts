import { createHash, randomUUID } from "node:crypto";
import { link, lstat, mkdir, open, readFile, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLocks } from "../../file-write-lock.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { createAigcLabel } from "../aigc-label/contract.js";
import { readAigcLabelFromMarkdown, writeAigcLabelToMarkdown } from "../aigc-label/markdown.js";
import { isMissingFile, projectLexorderPath, readJson, writeJson } from "../json-store.js";

const markdownByteLimit = 1024 * 1024;
const digestSchema = z.string().regex(/^[0-9a-f]{64}$/);

export const markdownDraftSchema = z.strictObject({
  draftId: z.uuid().transform(value => value.toLowerCase()),
  content: z.string()
    .refine(value => value.trim().length > 0, "请输入备忘录正文。")
    .refine(value => Buffer.byteLength(value, "utf8") <= markdownByteLimit, "备忘录正文不能超过 1 MiB。"),
  generatedByAi: z.boolean().default(false),
});

const resultSchema = z.object({
  relativePath: z.string(),
  sha256: digestSchema,
  contentId: z.uuid().nullable(),
  labelStatus: z.enum(["written", "not-written", "not-applicable"]),
  message: z.string(),
  warnings: z.array(z.string()),
});
const receiptSchema = z.object({
  requestSha256: digestSchema,
  byteLength: z.int().positive(),
  result: resultSchema,
});
type MarkdownDraftResult = z.infer<typeof resultSchema>;

function sha256(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function existingDraft(): ApiError {
  return new ApiError(409, "lexorder_draft_exists", "案件中已有同名文件或草稿已被修改，请为新草稿分配编号。");
}

async function saveNewMarkdown(workspace: WorkspaceRoots, relativePath: string, text: string) {
  const { path } = resolveWorkspaceFile(workspace, relativePath);
  await mkdir(dirname(path), { recursive: true });
  const temporary = resolveWorkspaceFile(workspace, relativePath + "." + randomUUID() + ".tmp").path;
  const file = await open(temporary, "wx", 0o600);
  try {
    try { await file.writeFile(text, "utf8"); }
    finally { await file.close(); }
    // Publish the completed file without replacing a file created by an external editor.
    await link(temporary, resolveWorkspaceFile(workspace, relativePath).path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "EEXIST") throw existingDraft();
    throw error;
  } finally {
    await rm(temporary, { force: true });
  }
}

function markMarkdown(content: string, contentId: string | null): { text: string; labelStatus: MarkdownDraftResult["labelStatus"] } {
  if (contentId === null) return { text: content, labelStatus: "not-applicable" };
  try {
    const label = createAigcLabel(contentId);
    const text = writeAigcLabelToMarkdown(content, label);
    const recovered = readAigcLabelFromMarkdown(text);
    if (recovered && Object.entries(label).every(([key, value]) => Reflect.get(recovered, key) === value)) {
      return { text, labelStatus: "written" };
    }
  } catch {
    // Metadata errors must leave the supplied Markdown readable.
  }
  return { text: content, labelStatus: "not-written" };
}

export async function generateMarkdownDraft(workspace: WorkspaceRoots, request: unknown): Promise<MarkdownDraftResult> {
  const input = markdownDraftSchema.parse(request);
  const relativePath = `文书/备忘-${input.draftId}.md`;
  const receiptPath = await projectLexorderPath(workspace.path, "lexorder", "drafts", `markdown-${input.draftId}.json`);
  const { path } = resolveWorkspaceFile(workspace, relativePath);
  const requestSha256 = sha256(JSON.stringify([input.content, input.generatedByAi]));
  return withFileWriteLocks([receiptPath, path], async () => {
    await projectLexorderPath(workspace.path, "lexorder", "drafts", `markdown-${input.draftId}.json`);
    const saved = await readJson(receiptPath);
    const receipt = saved === undefined ? undefined : receiptSchema.parse(saved);
    if (receipt && receipt.requestSha256 !== requestSha256) {
      throw new ApiError(409, "lexorder_draft_id_reused", "这份草稿的输入已经变更，请为新草稿分配编号。");
    }

    const currentPath = resolveWorkspaceFile(workspace, relativePath).path;
    const current = await lstat(currentPath).catch((error: unknown) => {
      if (!isMissingFile(error)) throw error;
      return undefined;
    });
    if (current) {
      if (current.isFile() && receipt?.result.relativePath === relativePath && current.size === receipt.byteLength
        && sha256(await readFile(currentPath)) === receipt.result.sha256) return receipt.result;
      throw existingDraft();
    }

    const contentId = input.generatedByAi ? input.draftId : null;
    const { text, labelStatus } = markMarkdown(input.content, contentId);
    const result: MarkdownDraftResult = {
      relativePath, sha256: sha256(text), contentId, labelStatus,
      message: input.generatedByAi ? "草稿，待律师复核" : "文书已生成",
      warnings: labelStatus === "not-written" ? ["标识未写入"] : [],
    };
    // Record the digest before publication so a retry can recover a partially completed save.
    if (!receipt) {
      await writeJson(receiptPath, { requestSha256, byteLength: Buffer.byteLength(text, "utf8"), result });
    } else if (receipt.result.sha256 !== result.sha256 || receipt.result.relativePath !== relativePath) {
      throw new ApiError(409, "lexorder_draft_inputs_changed", "重试生成的草稿与原记录不一致，请为新草稿分配编号。");
    }
    await saveNewMarkdown(workspace, relativePath, text);
    return receipt?.result ?? result;
  });
}
