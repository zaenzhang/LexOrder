import { createHash } from "node:crypto";
import { open } from "node:fs/promises";
import { extname } from "node:path";
import type { EvidenceItem } from "@legalwork/types/lexorder-evidence";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import type { OcrService } from "../../ocr/service.js";
import { buildEvidencePdf } from "../evidence/bundle.js";
import type { EvidenceSourceSnapshot } from "../evidence/sources.js";
import {
  CORRESPONDENCE_MAX_FILE_BYTES, CORRESPONDENCE_MAX_TEXT_LENGTH, CORRESPONDENCE_MAX_TOTAL_BYTES,
  WechatImportInputSchema, type WechatImportInput, type CorrespondenceRecord,
  WechatReextractInputSchema, type WechatReextractInput, type CorrespondenceOriginal,
} from "../mail/schema.js";
import {
  decodeImportBase64, evidenceCandidate, evidenceMedia, importOriginal,
  persistCorrespondenceImport, type CorrespondenceImportOptions, type ImportFile,
  readCorrespondenceImport, sha256,
} from "../mail/materials.js";
import { bindWechatRecords, parseWechatJson, parseWechatText, parseWechatXml } from "./parse.js";

export type WechatImportOptions = CorrespondenceImportOptions & {
  ocr?: Pick<OcrService, "extract">;
  ocrEngineId?: string;
  signal?: AbortSignal;
};

function decodeText(bytes: Uint8Array): { text: string; note?: string } {
  let encoding = "utf-8";
  if (bytes[0] === 255 && bytes[1] === 254) encoding = "utf-16le";
  if (bytes[0] === 254 && bytes[1] === 255) encoding = "utf-16be";
  try { return { text: new TextDecoder(encoding, { fatal: true }).decode(bytes) }; }
  catch {
    try { return { text: new TextDecoder("gb18030", { fatal: true }).decode(bytes), note: "文件不是 UTF-8/带 BOM 的 UTF-16，按 GB18030 解码；请对照原文件检查中文。" }; }
    catch { throw new ApiError(422, "lexorder_wechat_encoding", "聊天文本编码不能识别，请另存为 UTF-8 TXT、JSON 或 XML 后重试。"); }
  }
}

function textBudget(text: string): void {
  if (text.length > CORRESPONDENCE_MAX_TEXT_LENGTH) throw new ApiError(413, "lexorder_wechat_text_limit", "单份聊天文字超过整理范围，请按时间段分批导入。");
}

/** Import only user-supplied exports. No live WeChat client, database or external media is accessed. */
export async function importWechat(workspace: WorkspaceRoots, input: WechatImportInput, options: WechatImportOptions = {}) {
  const parsed = WechatImportInputSchema.parse(input);
  const files = parsed.files.map(file => ({ ...file, bytes: decodeImportBase64(file.base64) }));
  const pastedBytes = parsed.text?.trim() ? Buffer.from(parsed.text) : undefined;
  const transcriptionBytes = files.reduce((total, file) => total + Buffer.byteLength(file.ocrText ?? ""), 0);
  if (files.reduce((total, file) => total + file.bytes.byteLength, pastedBytes?.byteLength ?? 0) + transcriptionBytes > CORRESPONDENCE_MAX_TOTAL_BYTES) {
    throw new ApiError(413, "lexorder_wechat_total", "本次文件与转录文字合计超过 48 MiB，请分批导入。");
  }
  const digest = createHash("sha256").update("wechat-import-v2\0").update(parsed.title).update("\0").update(JSON.stringify(parsed.languages)).update("\0");
  digest.update(pastedBytes ?? Buffer.alloc(0)).update("\0");
  for (const file of files) {
    // Length framing makes file boundaries unambiguous and order-sensitive.
    digest.update(JSON.stringify([file.name, file.bytes.byteLength, file.ocrText ?? null])).update("\0").update(file.bytes);
  }
  const sourceHash = digest.digest("hex");
  return persistCorrespondenceImport(workspace, { kind: "wechat", title: parsed.title, sourceHash }, async ({ folder, importId, createdAt }) => {
    const stored: ImportFile[] = [];
    const originals: CorrespondenceOriginal[] = [];
    const records: CorrespondenceRecord[] = [];
    const images: EvidenceSourceSnapshot[] = [];
    const notes = ["原文件按选择顺序保存，保留 SHA-256。整理稿与大事记候选均为草稿，不推定聊天身份、真实性或法律效果。", "未读取微信数据库、未解密备份、未下载消息内的外部图片或链接。"];
    const saveOriginal = (file: { name: string; bytes: Uint8Array; mediaType: string; role: CorrespondenceOriginal["role"] }) => {
      const saved = importOriginal(folder, originals.length, file);
      originals.push(saved.original);
      stored.push(saved.file);
      return saved.original;
    };
    if (pastedBytes) {
      const original = saveOriginal({ name: "粘贴的聊天记录.txt", bytes: pastedBytes, mediaType: "text/plain", role: "text" });
      records.push(...bindWechatRecords(parseWechatText(parsed.text ?? ""), { path: original.path, sha256: original.sha256 }, importId, records.length, "text"));
    }
    for (const file of files) {
      options.signal?.throwIfAborted();
      const extension = extname(file.name).toLowerCase();
      if ([".png", ".jpg", ".jpeg"].includes(extension)) {
        const media = evidenceMedia(file.bytes);
        if (!media || media.kind === "pdf") throw new ApiError(422, "lexorder_wechat_image", "图片内容与 PNG/JPEG 格式不符，请重新导出截图。");
        const { imageSize } = await import("image-size");
        let info: ReturnType<typeof imageSize>;
        try { info = imageSize(file.bytes); }
        catch { throw new ApiError(422, "lexorder_wechat_image", "截图无法读取，请使用有效的 PNG 或 JPEG 文件。"); }
        if (!info.width || !info.height || info.width > 20_000 || info.height > 20_000 || info.width * info.height > 40_000_000) {
          throw new ApiError(413, "lexorder_wechat_image_size", "截图超过单图 4000 万像素或边长两万像素，请使用适当尺寸的副本。");
        }
        const original = saveOriginal({ name: file.name, bytes: file.bytes, mediaType: media.mediaType, role: "screenshot" });
        const page = images.length + 1;
        const source = { path: original.path, sha256: original.sha256, page: 1, imageBundlePage: page };
        images.push({ item: evidenceCandidate(`${importId}:image:${page}`, original.path, `原图 ${page}：${file.name}`, "用户提供的微信截图，未验证聊天身份。"),
          kind: media.kind, bytes: file.bytes, sha256: original.sha256 });
        let text = file.ocrText;
        let extraction: CorrespondenceRecord["extraction"] = "user-transcription";
        const recognitionNotes: string[] = [];
        if (text !== undefined) {
          saveOriginal({ name: `${file.name}.用户转录.txt`, bytes: Buffer.from(text), mediaType: "text/plain", role: "transcription" });
          recognitionNotes.push("此页文字由导入者提供，未声称是自动 OCR 结果；须逐字对照原图。");
        } else if (options.ocr) {
          try {
            const result = await options.ocr.extract({ sourceId: original.sha256,
              pages: [{ pageNumber: 1, mimeType: media.kind === "png" ? "image/png" : "image/jpeg", width: info.width, height: info.height, data: Uint8Array.from(file.bytes) }],
              languages: parsed.languages, engineId: options.ocrEngineId, signal: options.signal });
            const recognized = result.pages.find(resultPage => resultPage.pageNumber === 1 && resultPage.imageSha256 === original.sha256);
            if (recognized) {
              text = recognized.text;
              extraction = "ocr";
              recognitionNotes.push(`文字来自 OCR（${result.engine.label}），发言人和时间仅按识别出的显式文本提取，须对照原图。`);
              if (recognized.truncated) recognitionNotes.push("OCR 输出已截断，原图保留；未识别部分待补录。");
              if (result.engine.execution === "remote") recognitionNotes.push("此页 OCR 使用当前已配置的远程识别服务。");
              saveOriginal({ name: `${file.name}.OCR.txt`, bytes: Buffer.from(text), mediaType: "text/plain", role: "transcription" });
            }
          } catch {
            if (options.signal?.aborted) options.signal.throwIfAborted();
            recognitionNotes.push("此页 OCR 未完成，原图保留，可补充转录文字后重新导入。");
          }
        }
        if (text?.trim()) {
          textBudget(text);
          const extracted = bindWechatRecords(parseWechatText(text), source, importId, records.length, extraction);
          for (const record of extracted) record.notes.push(...recognitionNotes);
          records.push(...extracted);
        } else {
          records.push({ id: `${importId}:message:${records.length + 1}`, speaker: null, sentAt: null, sentAtText: "",
            text: "[原图已保留；此页没有可用转录文字]", source, extraction: "unread", needsOcr: true,
            notes: [...recognitionNotes, "发言人、时间和内容待对照原图转录，不从气泡位置推断身份。"] });
        }
      } else if ([".txt", ".json", ".xml"].includes(extension)) {
        const decoded = decodeText(file.bytes);
        textBudget(decoded.text);
        const format = extension === ".json" ? "application/json" : extension === ".xml" ? "application/xml" : "text/plain";
        const original = saveOriginal({ name: file.name, bytes: file.bytes, mediaType: format, role: extension === ".txt" ? "text" : "forwarded" });
        const parsedRecords = extension === ".json" ? parseWechatJson(decoded.text)
          : extension === ".xml" ? parseWechatXml(decoded.text) : parseWechatText(decoded.text);
        if (decoded.note) notes.push(`${file.name}：${decoded.note}`);
        records.push(...bindWechatRecords(parsedRecords, { path: original.path, sha256: original.sha256 }, importId,
          records.length, extension === ".txt" ? "text" : "structured"));
      } else {
        throw new ApiError(415, "lexorder_wechat_format", "微信导入支持 TXT、JSON、XML 和 PNG/JPEG 截图；加密备份、数据库、网页和压缩包不属于本次导入格式。");
      }
      if (records.length > 10_000) throw new ApiError(413, "lexorder_wechat_records", "本次消息超过一万条，请按时间段分批导入。");
    }
    const candidates: EvidenceItem[] = [];
    let imagePdfPath: string | null = null;
    if (images.length) {
      const bundle = await buildEvidencePdf(images, "center", createdAt);
      imagePdfPath = `${folder}/原图分页.pdf`;
      stored.push({ relativeName: "原图分页.pdf", bytes: bundle.bytes });
      stored.push({ relativeName: "原图页码映射.json", bytes: Buffer.from(JSON.stringify({ version: 1, importId, status: "draft", entries: bundle.entries }, null, 2) + "\n") });
      candidates.push(evidenceCandidate(`${importId}:screenshots`, imagePdfPath, `${parsed.title}（原图分页）`, "每一页对应一张输入截图；来源文件、摘要和页码见原图页码映射.json。"));
    }
    if (records.some(record => record.needsOcr)) notes.push("部分截图待识别；整理稿已保留原图和页码，没有编造缺失的发言人或时间。");
    return { files: stored, originals, records, evidenceCandidates: candidates, imagePdfPath, notes };
  }, options);
}

/** Add a transcription version from the same preserved images; earlier files and lawyer edits remain untouched. */
export async function reextractWechat(workspace: WorkspaceRoots, input: WechatReextractInput, options: WechatImportOptions = {}) {
  const parsed = WechatReextractInputSchema.parse(input);
  const previous = await readCorrespondenceImport(workspace, parsed.importId);
  if (previous.kind !== "wechat") throw new ApiError(400, "lexorder_wechat_reextract_kind", "请选择本案的聊天记录导入。");
  const missing = new Set(previous.records.filter(record => record.needsOcr).map(record => record.source.path));
  if (!missing.size) throw new ApiError(409, "lexorder_wechat_reextract_complete", "此版本没有待识别原图，请直接核对已有转录。");
  if (!options.ocr) throw new ApiError(409, "lexorder_wechat_reextract_ocr", "请先在模型管理中配置可用的 OCR，再回到此原图重试。");
  const ocr = options.ocr;
  return persistCorrespondenceImport(workspace, { kind: "wechat", title: previous.title, sourceHash: previous.sourceHash,
    derivationVersion: `wechat-ocr-v2:${parsed.requestId}:${JSON.stringify(parsed.languages)}`, previousImportId: previous.importId }, async ({ importId }) => {
    const records: CorrespondenceRecord[] = [];
    const notes = [`本次为 ${previous.folder} 的补充转录版本，沿用同一批原件及页码。旧整理稿、人工编辑、已核对文字和证据清单均保留。`,
      `本次 OCR 材料语言：${parsed.languages.join("、")}。仅重试原版本中待识别的图片，不重做已有转录。`];
    let totalBytes = 0;
    for (const record of previous.records) {
      options.signal?.throwIfAborted();
      if (!record.needsOcr) {
        records.push({ ...record, id: `${importId}:message:${records.length + 1}` });
        continue;
      }
      const original = previous.originals.find(item => item.path === record.source.path && item.role === "screenshot");
      if (!original) throw new ApiError(409, "lexorder_wechat_original_missing", "待识别页没有可核对的原图，旧记录保持不变。");
      const handle = await open(resolveWorkspaceFile(workspace, original.path).path, "r").catch(() => {
        throw new ApiError(409, "lexorder_wechat_original_missing", "原图不存在或无法读取，未重新识别；旧记录保持不变。");
      });
      let bytes: Buffer;
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size > CORRESPONDENCE_MAX_FILE_BYTES) throw new ApiError(413, "lexorder_wechat_original_size", "原图超过单份读取范围。");
        const chunks: Buffer[] = [];
        let length = 0;
        for await (const chunk of handle.createReadStream({ autoClose: false })) {
          if (!Buffer.isBuffer(chunk)) throw new Error("original_content");
          length += chunk.length;
          if (length > CORRESPONDENCE_MAX_FILE_BYTES || totalBytes + length > CORRESPONDENCE_MAX_TOTAL_BYTES) throw new ApiError(413, "lexorder_wechat_original_size", "待识别原图超过本次读取范围。");
          chunks.push(chunk);
        }
        bytes = Buffer.concat(chunks);
        totalBytes += bytes.byteLength;
      } finally { await handle.close(); }
      if (bytes.byteLength !== original.byteLength || sha256(bytes) !== original.sha256) {
        throw new ApiError(409, "lexorder_wechat_original_changed", "原图与导入时摘要不符，未重新识别；请核对原文件，旧记录保持不变。");
      }
      const media = evidenceMedia(bytes);
      const { imageSize } = await import("image-size");
      const dimensions = imageSize(bytes);
      if (!media || media.kind === "pdf" || !dimensions.width || !dimensions.height) throw new ApiError(422, "lexorder_wechat_image", "原图无法作为 PNG/JPEG 识别。");
      const result = await ocr.extract({ sourceId: original.sha256, pages: [{ pageNumber: 1,
        mimeType: media.kind === "png" ? "image/png" : "image/jpeg", width: dimensions.width, height: dimensions.height, data: Uint8Array.from(bytes) }],
        languages: parsed.languages, engineId: options.ocrEngineId, signal: options.signal });
      const recognized = result.pages.find(page => page.pageNumber === 1 && page.imageSha256 === original.sha256);
      if (!recognized?.text.trim()) {
        records.push({ ...record, id: `${importId}:message:${records.length + 1}`, notes: [...record.notes, "本次 OCR 未返回可用文字；原图和旧转录仍保留。"] });
        continue;
      }
      textBudget(recognized.text);
      const extracted = bindWechatRecords(parseWechatText(recognized.text), record.source, importId, records.length, "ocr");
      for (const item of extracted) item.notes.push(`补充 OCR（${result.engine.label}），须对照同一原图；未改写旧转录。`, ...(recognized.truncated ? ["OCR 输出已截断，缺失部分待核。"] : []));
      records.push(...extracted);
    }
    return { files: [], originals: previous.originals, records, evidenceCandidates: [], imagePdfPath: previous.imagePdfPath, notes };
  }, options);
}
