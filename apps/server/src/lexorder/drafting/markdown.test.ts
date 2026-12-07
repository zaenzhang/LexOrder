import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createAigcLabel } from "../aigc-label/contract.js";
import { readAigcLabelFromMarkdown } from "../aigc-label/markdown.js";
import { generateMarkdownDraft, markdownDraftSchema } from "./markdown.js";

let root: string;
let workspace: { path: string; contentPath: string };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lexorder-markdown-draft-"));
  workspace = { path: join(root, "state"), contentPath: join(root, "case") };
  await Promise.all([mkdir(workspace.path), mkdir(workspace.contentPath)]);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const digest = (content: Uint8Array | string) => createHash("sha256").update(content).digest("hex");

test("writes and reads every AIGC field while preserving existing frontmatter, CRLF and body", async () => {
  const draftId = randomUUID();
  const body = "# 法律备忘录\r\n\r\n模拟分析。\r\n";
  const content = "\uFEFF---\r\ntitle: 测试备忘\r\n# 自定义字段\r\ntags:\r\n  - 模拟\r\n...\r\n" + body;
  const result = await generateMarkdownDraft(workspace, { draftId, content, generatedByAi: true });
  const relativePath = `文书/备忘-${draftId}.md`;
  const bytes = await readFile(join(workspace.contentPath, relativePath));
  const text = bytes.toString("utf8");
  expect(result).toEqual({
    relativePath, sha256: digest(bytes), contentId: draftId, labelStatus: "written",
    message: "草稿，待律师复核", warnings: [],
  });
  expect(text.startsWith("\uFEFF---\r\n")).toBe(true);
  expect(text).toContain("title: 测试备忘\r\n# 自定义字段\r\ntags:\r\n  - 模拟\r\n");
  expect(text.endsWith("...\r\n" + body)).toBe(true);
  expect(text.replaceAll("\r\n", "")).not.toContain("\n");
  expect(readAigcLabelFromMarkdown(text)).toEqual(createAigcLabel(draftId));
});

test("parallel and resumed retries reuse a result, while different input and manual edits return 409", async () => {
  const draftId = randomUUID();
  const request = { draftId, content: "# 模拟原稿\n", generatedByAi: true };
  const [first, retry] = await Promise.all([
    generateMarkdownDraft(workspace, request),
    generateMarkdownDraft(workspace, request),
  ]);
  expect(retry).toEqual(first);
  const path = join(workspace.contentPath, first.relativePath);
  const original = await readFile(path, "utf8");
  await rm(path);
  expect(await generateMarkdownDraft(workspace, request)).toEqual(first);
  expect(await readFile(path, "utf8")).toBe(original);
  await expect(generateMarkdownDraft(workspace, { ...request, content: "另一个草稿" }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_draft_id_reused" });
  expect(await readFile(path, "utf8")).toBe(original);
  const edited = original.replace("模拟原稿", "人工修订");
  await writeFile(path, edited);
  await expect(generateMarkdownDraft(workspace, request))
    .rejects.toMatchObject({ status: 409, code: "lexorder_draft_exists" });
  expect(await readFile(path, "utf8")).toBe(edited);
});

test("preserves a preexisting file even without a receipt", async () => {
  const draftId = randomUUID();
  const path = join(workspace.contentPath, "文书", `备忘-${draftId}.md`);
  await mkdir(dirname(path));
  await writeFile(path, "# 人工文件");
  await expect(generateMarkdownDraft(workspace, { draftId, content: "# 新文件" }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_draft_exists" });
  expect(await readFile(path, "utf8")).toBe("# 人工文件");
});

test("saves human-authored and damaged-frontmatter drafts as supplied", async () => {
  const human = "# 人工撰写\r\n";
  const humanDraft = await generateMarkdownDraft(workspace, { draftId: randomUUID(), content: human });
  expect(humanDraft).toMatchObject({ contentId: null, labelStatus: "not-applicable", warnings: [], sha256: digest(human) });
  expect(await readFile(join(workspace.contentPath, humanDraft.relativePath), "utf8")).toBe(human);

  const draftId = randomUUID();
  const broken = "---\ntitle: [模拟损坏\n---\n\n# 备忘录\n";
  const request = { draftId, content: broken, generatedByAi: true };
  const fallback = await generateMarkdownDraft(workspace, request);
  expect(fallback).toMatchObject({ contentId: draftId, labelStatus: "not-written", warnings: ["标识未写入"], sha256: digest(broken) });
  expect(await readFile(join(workspace.contentPath, fallback.relativePath), "utf8")).toBe(broken);
  expect(await generateMarkdownDraft(workspace, request)).toEqual(fallback);
});

test("checks empty input and measures the Markdown limit in UTF-8 bytes", () => {
  const draftId = randomUUID();
  expect(markdownDraftSchema.safeParse({ draftId, content: " \r\n" }).success).toBe(false);
  const underLimit = "字".repeat(349525);
  expect(markdownDraftSchema.safeParse({ draftId, content: underLimit + "a" }).success).toBe(true);
  expect(markdownDraftSchema.safeParse({ draftId, content: underLimit + "字" }).success).toBe(false);
});
