import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { listWechatImports, readCorrespondenceImport, sha256 } from "../mail/materials.js";
import { compactLocalDate } from "../local-time.js";
import { importWechat, reextractWechat } from "./import.js";
import { OcrService } from "../../ocr/service.js";
import type { OcrEngine } from "../../ocr/types.js";

const temporary: string[] = [];
afterEach(async () => {
  for (const root of temporary.splice(0)) await rm(root, { recursive: true, force: true });
});

async function workspace() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-tests-a-wechat-"));
  temporary.push(root);
  const current = { path: join(root, "case-support"), contentPath: join(root, "case-materials") };
  await Promise.all([mkdir(current.path), mkdir(current.contentPath)]);
  return current;
}

test("pasted and UTF-16 exported messages preserve order, original bytes and separate material/support roots", async () => {
  const current = await workspace();
  const exported = Buffer.concat([Buffer.from([255, 254]), Buffer.from("合成乙 2026-12-07 09:00: 文件消息", "utf16le")]);
  const result = await importWechat(current, { title: "合成往来", text: "合成甲 2026-12-07 08:00: 粘贴消息",
    files: [{ name: "C:\\synthetic\\chat.txt", base64: exported.toString("base64") }] });
  expect(result).toMatchObject({ kind: "wechat", status: "draft", title: "合成往来", transcriptPdfPath: null, imagePdfPath: null });
  expect(result.records.map(record => record.text)).toEqual(["粘贴消息", "文件消息"]);
  expect(result.records.map(record => record.speaker)).toEqual(["合成甲", "合成乙"]);
  expect(result.chronologyCandidates.map(candidate => candidate.status)).toEqual(["draft", "draft"]);
  const file = result.originals.find(original => original.name === "C:\\synthetic\\chat.txt");
  if (!file) throw new Error("Expected the synthetic exported TXT original");
  expect(file.path).toBe(`${result.folder}/原件/002-chat.txt`);
  expect(file.sha256).toBe(sha256(exported));
  expect(await readFile(join(current.contentPath, file.path))).toEqual(exported);
  expect(await readCorrespondenceImport(current, result.importId)).toEqual(result);
  expect(await readdir(current.path)).toEqual([".legalwork"]);
  expect(await readdir(current.contentPath)).toEqual(["微信导入"]);
  expect(result.folder).toBe(`微信导入/合成往来-${compactLocalDate(result.createdAt)}`);
});

test("folders are named by a cleaned title and local date; another batch with the same name gets a running number", async () => {
  const current = await workspace();
  const first = await importWechat(current, { title: " .合成:往来?/记录. ", text: "合成甲 2026-12-07 08:00: 第一份" });
  const second = await importWechat(current, { title: " .合成:往来?/记录. ", text: "合成甲 2026-12-07 08:00: 第二份" });
  const blank = await importWechat(current, { title: "???", text: "合成甲 2026-12-07 08:00: 第三份" });
  const day = compactLocalDate(first.createdAt);
  expect([first.folder, second.folder, blank.folder]).toEqual([`微信导入/合成 往来 记录-${day}`, `微信导入/合成 往来 记录-${day}-2`, `微信导入/聊天记录-${day}`]);
  expect(second.records[0]?.source.path).toBe(`微信导入/合成 往来 记录-${day}-2/原件/001-粘贴的聊天记录.txt`);
});

test("simultaneous duplicate imports publish one batch and preserve later lawyer edits", async () => {
  const current = await workspace();
  const input = { title: "合成并发导入", text: "合成甲 2026-12-07 08:00: 同一原文" };
  let renders = 0;
  const options = { renderTranscriptPdf: async () => { renders++; throw new Error("Synthetic renderer unavailable"); } };
  const results = await Promise.all(Array.from({ length: 4 }, () => importWechat(current, input, options)));
  const first = results[0];
  if (!first) throw new Error("Expected at least one synthetic import");
  expect(new Set(results.map(result => result.importId)).size).toBe(1);
  expect(renders).toBe(1);
  expect(await readdir(join(current.contentPath, "微信导入"))).toEqual([first.folder.slice("微信导入/".length)]);
  const transcript = join(current.contentPath, first.transcriptPath);
  await writeFile(transcript, "合成律师编辑，不应被重新导入覆盖。\n");
  expect((await importWechat(current, input, options)).importId).toBe(first.importId);
  expect(await readFile(transcript, "utf8")).toBe("合成律师编辑，不应被重新导入覆盖。\n");
  expect(renders).toBe(1);
});

test("identical source IDs remain isolated between cases and missing foreign imports return 404", async () => {
  const firstCase = await workspace(), secondCase = await workspace();
  const input = { title: "合成跨案样本", text: "合成甲 2026-12-07 08:00: 原始内容" };
  const first = await importWechat(firstCase, input);
  await expect(readCorrespondenceImport(secondCase, first.importId)).rejects.toMatchObject({
    status: 404, code: "lexorder_correspondence_missing",
  });
  await writeFile(join(firstCase.contentPath, first.transcriptPath), "仅属于合成案件甲的律师编辑。\n");
  const second = await importWechat(secondCase, input);
  expect(second.importId).toBe(first.importId);
  expect(await readCorrespondenceImport(secondCase, second.importId)).toEqual(second);
  expect(await readFile(join(secondCase.contentPath, second.transcriptPath), "utf8")).not.toContain("仅属于合成案件甲");
  expect(await readFile(join(firstCase.contentPath, first.transcriptPath), "utf8")).toBe("仅属于合成案件甲的律师编辑。\n");
});

test("a published manifest restores a missing metadata index without rewriting material files", async () => {
  const current = await workspace();
  const input = { title: "合成索引恢复", text: "合成甲 2026-12-07 08:00: 原文" };
  const original = await importWechat(current, input);
  const metadata = join(current.path, ".legalwork", "lexorder", "correspondence", `${original.importId}.json`);
  await rm(metadata);
  await writeFile(join(current.contentPath, original.transcriptPath), "合成恢复前编辑\n");
  expect(await importWechat(current, input)).toEqual(original);
  expect(await readCorrespondenceImport(current, original.importId)).toEqual(original);
  expect(await readFile(join(current.contentPath, original.transcriptPath), "utf8")).toBe("合成恢复前编辑\n");
  expect(await readdir(join(current.contentPath, "微信导入"))).toEqual([original.folder.slice("微信导入/".length)]);
});

test("conflicting existing metadata is rejected without replacing the original batch", async () => {
  const current = await workspace();
  const input = { title: "合成索引冲突", text: "合成甲 2026-12-07 08:00: 原文" };
  const original = await importWechat(current, input);
  const metadata = join(current.path, ".legalwork", "lexorder", "correspondence", `${original.importId}.json`);
  const manifest = await readFile(join(current.contentPath, original.manifestPath));
  await writeFile(metadata, "{}\n");
  await expect(importWechat(current, input)).rejects.toMatchObject({ status: 503, code: "lexorder_correspondence_metadata" });
  expect(await readFile(metadata, "utf8")).toBe("{}\n");
  expect(await readFile(join(current.contentPath, original.manifestPath))).toEqual(manifest);
  expect(await readdir(join(current.contentPath, "微信导入"))).toEqual([original.folder.slice("微信导入/".length)]);
});

test("a corrupt published manifest is left untouched and the import is saved in a new folder", async () => {
  const current = await workspace();
  const input = { title: "合成目录冲突", text: "合成甲 2026-12-07 08:00: 原文" };
  const original = await importWechat(current, input);
  await rm(join(current.path, ".legalwork", "lexorder", "correspondence", `${original.importId}.json`));
  const manifest = join(current.contentPath, original.manifestPath);
  await writeFile(manifest, "synthetic broken manifest");
  const again = await importWechat(current, input);
  expect(again.importId).toBe(original.importId);
  expect(again.folder).toBe(`${original.folder}-2`);
  expect(await readFile(manifest, "utf8")).toBe("synthetic broken manifest");
  expect((await readdir(join(current.contentPath, "微信导入"))).sort()).toEqual([original.folder, again.folder].map(folder => folder.slice("微信导入/".length)).sort());
});

test.each([
  { name: "synthetic.db", bytes: "synthetic unsupported export", status: 415, code: "lexorder_wechat_format" },
  { name: "synthetic.json", bytes: "{", status: 422, code: "lexorder_wechat_json" },
  { name: "synthetic.png", bytes: "not a PNG", status: 422, code: "lexorder_wechat_image" },
])("invalid $name leaves no published files", async ({ name, bytes, status, code }) => {
  const current = await workspace();
  await expect(importWechat(current, { files: [{ name, base64: Buffer.from(bytes).toString("base64") }] }))
    .rejects.toMatchObject({ status, code });
  expect(await readdir(current.path)).toEqual([]);
  expect(await readdir(current.contentPath)).toEqual([]);
});

test("empty text and the 41st file are rejected before creating case metadata", async () => {
  const current = await workspace();
  await expect(importWechat(current, { text: " \n\t " })).rejects.toBeInstanceOf(z.ZodError);
  await expect(importWechat(current, { files: Array.from({ length: 41 }, (_, index) => ({
    name: `synthetic-${index}.txt`, base64: Buffer.from("合成消息").toString("base64"),
  })) })).rejects.toBeInstanceOf(z.ZodError);
  expect(await readdir(current.path)).toEqual([]);
  expect(await readdir(current.contentPath)).toEqual([]);
});

test("a cancelled file import propagates its abort reason and leaves no published batch", async () => {
  const current = await workspace();
  const controller = new AbortController();
  const reason = new Error("Synthetic import cancelled");
  controller.abort(reason);
  await expect(importWechat(current, { files: [{ name: "synthetic.txt", base64: Buffer.from("合成文本").toString("base64") }] },
    { signal: controller.signal })).rejects.toBe(reason);
  expect(await readdir(current.path)).toEqual([]);
  expect(await readdir(current.contentPath)).toEqual([]);
});

test("a failed transcript renderer preserves originals and usable HTML/Markdown drafts", async () => {
  const current = await workspace();
  const text = '合成甲 2026-12-07 08:00: <script>synthetic-marker</script> & "正文"';
  const result = await importWechat(current, { text }, { renderTranscriptPdf: async () => { throw new Error("Synthetic renderer failure"); } });
  expect(result.transcriptPdfPath).toBeNull();
  expect(result.notes.some(note => note.includes("PDF 生成未完成"))).toBe(true);
  expect(result.evidenceCandidates).toEqual([]);
  const original = result.originals[0];
  if (!original) throw new Error("Expected the preserved synthetic pasted text");
  expect(await readFile(join(current.contentPath, original.path), "utf8")).toBe(text);
  const html = await readFile(join(current.contentPath, result.htmlPath), "utf8");
  expect(html).toContain("&lt;script&gt;synthetic-marker&lt;/script&gt;");
  expect(html).not.toContain("<script>synthetic-marker</script>");
  expect(await readFile(join(current.contentPath, result.transcriptPath), "utf8")).toContain("synthetic-marker");
});

const screenshot = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=", "base64");

test("missing OCR can be retried on the same originals without replacing checked text or lawyer edits", async () => {
  const current = await workspace();
  const previous = await importWechat(current, { title: "合成多来源截图", files: [
    { name: "feishu.png", base64: screenshot.toString("base64") },
    { name: "wechat.png", base64: screenshot.toString("base64"), ocrText: "合成乙 2026-12-07 09:00 +00:00: 已核对文字" },
  ] });
  expect(previous.records.map(record => record.needsOcr)).toEqual([true, false]);
  await writeFile(join(current.contentPath, previous.transcriptPath), "合成律师已核对的旧整理稿\n");
  let recognitions = 0;
  const engine: OcrEngine = {
    info: { id: "synthetic", label: "Synthetic OCR", model: "synthetic", execution: "local", languages: ["de"], regions: false, warnings: [] },
    async recognize(page, context) {
      recognitions++;
      expect(context.languages).toEqual(["de"]);
      expect(page.data).toEqual(Uint8Array.from(screenshot));
      return { text: "合成甲 2026-12-07 08:00 +01:00: 新识别文字", regions: [], truncated: false };
    },
  };
  const ocr = new OcrService([engine], "synthetic");
  const request = { importId: previous.importId, requestId: "31f62343-9ecd-470f-986c-f3378bdf5420", languages: ["de"] };
  const result = await reextractWechat(current, request, { ocr });
  expect(result.importId).not.toBe(previous.importId);
  expect(result.originals).toEqual(previous.originals);
  expect(result.records.map(record => record.text)).toEqual(["新识别文字", "已核对文字"]);
  expect(result.records[0]?.source).toMatchObject(previous.records[0]?.source ?? {});
  expect(result.records[1]?.extraction).toBe("user-transcription");
  expect(result.records.map(record => record.needsOcr)).toEqual([false, false]);
  expect(result.records[0]?.sentAt).toBe("2026-12-07T08:00:00+01:00");
  expect(await readdir(join(current.contentPath, result.folder, "原件"))).toEqual([]);
  expect(await readFile(join(current.contentPath, previous.transcriptPath), "utf8")).toBe("合成律师已核对的旧整理稿\n");
  expect(await readCorrespondenceImport(current, previous.importId)).toEqual(previous);
  expect(await reextractWechat(current, request, { ocr })).toEqual(result);
  expect(recognitions).toBe(1);
  const history = await listWechatImports(current);
  expect(new Set(history.imports.map(item => item.importId))).toEqual(new Set([previous.importId, result.importId]));
  expect(history.imports.every(item => !item.legacy)).toBe(true);
});

test("OCR retry rejects unavailable services and changed originals without publishing a transcription", async () => {
  const current = await workspace();
  const previous = await importWechat(current, { files: [{ name: "synthetic.png", base64: screenshot.toString("base64") }] });
  const request = { importId: previous.importId, requestId: "685965fe-7c40-47cc-a904-9fb644342d57", languages: ["en"] };
  await expect(reextractWechat(current, request)).rejects.toMatchObject({ status: 409, code: "lexorder_wechat_reextract_ocr" });
  const original = previous.originals[0];
  if (!original) throw new Error("Expected preserved screenshot");
  await writeFile(join(current.contentPath, original.path), Buffer.from("synthetic changed source"));
  await expect(reextractWechat(current, request, { ocr: { extract: async () => { throw new Error("must not run"); } } }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_wechat_original_changed" });
  expect(await readdir(join(current.contentPath, "微信导入"))).toEqual([previous.folder.slice("微信导入/".length)]);
});
