import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { PDFDocument } from "pdf-lib";
import type { EvidenceItem, EvidenceList } from "@legalwork/types/lexorder-evidence";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { readEvidenceView, writeEvidenceList } from "../evidence/store.js";
import { snapshotEvidenceSources } from "../evidence/sources.js";
import { isMissingFile, projectLexorderPath, readJson, writeJson } from "../json-store.js";
import {
  CORRESPONDENCE_MAX_FILE_BYTES, CORRESPONDENCE_MAX_TOTAL_BYTES,
  CorrespondenceEvidenceInputSchema, CorrespondenceImportHistorySchema, CorrespondenceImportIdSchema, CorrespondenceImportResultSchema,
  type CorrespondenceEvidenceInput, type CorrespondenceImportResult, type CorrespondenceOriginal,
  type CorrespondenceRecord,
} from "./schema.js";
import { compactLocalDate, formatLocalDateTime } from "../local-time.js";
import { isCalendarAttachmentMime, mailDateNote, parseMailDate } from "./runtime.js";

export type TranscriptPdfRenderer = (html: string) => Promise<Uint8Array>;
export type CorrespondenceImportOptions = { renderTranscriptPdf?: TranscriptPdfRenderer; timeZone?: string };
export type ImportFile = { relativeName: string; bytes: Uint8Array };
export type PreparedImport = {
  files: ImportFile[];
  originals: CorrespondenceOriginal[];
  records: CorrespondenceRecord[];
  evidenceCandidates: EvidenceItem[];
  imagePdfPath: string | null;
  notes: string[];
  mail?: CorrespondenceImportResult["mail"];
};

export const sha256 = (bytes: Uint8Array | string): string => createHash("sha256").update(bytes).digest("hex");

export function decodeImportBase64(value: string): Buffer {
  const bytes = Buffer.from(value, "base64");
  if (!bytes.length || bytes.length > CORRESPONDENCE_MAX_FILE_BYTES || bytes.toString("base64") !== value) {
    throw new ApiError(400, "lexorder_correspondence_file", "文件为空、编码无效或超过单份 24 MiB 的范围。");
  }
  return bytes;
}

export function safeImportName(value: string, fallback: string): string {
  const leaf = basename(value.replace(/\\/g, "/")).normalize("NFC")
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "_").replace(/[. ]+$/g, "");
  const cleaned = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(leaf) ? `_${leaf}` : leaf;
  const suffix = extname(cleaned);
  const extension = Buffer.byteLength(suffix) <= 16 ? suffix : "";
  const stem = extension ? cleaned.slice(0, -extension.length) : cleaned;
  let result = "";
  for (const character of stem) {
    if (Buffer.byteLength(result + character + extension) > 180) break;
    result += character;
  }
  result += extension;
  return result && result !== "." && result !== ".." ? result : fallback;
}

export function importOriginal(folder: string, index: number, input: {
  name: string; bytes: Uint8Array; mediaType: string; role: CorrespondenceOriginal["role"];
}) {
  const relativeName = `原件/${String(index + 1).padStart(3, "0")}-${safeImportName(input.name, "未命名材料")}`;
  const original: CorrespondenceOriginal = {
    name: input.name, path: `${folder}/${relativeName}`, sha256: sha256(input.bytes),
    byteLength: input.bytes.byteLength, mediaType: input.mediaType, role: input.role,
  };
  return { original, file: { relativeName, bytes: input.bytes } };
}

export function evidenceCandidate(id: string, path: string, name: string, source: string): EvidenceItem {
  return { id, path, name: name.slice(0, 500), source: source.slice(0, 2000), purpose: "", isOriginal: false, group: "通信记录" };
}

/** Content signatures select evidence-compatible candidates; extension alone is not trusted. */
export function evidenceMedia(bytes: Uint8Array): { extension: string; mediaType: string; kind: "pdf" | "png" | "jpeg" } | undefined {
  const prefix = Buffer.from(bytes.subarray(0, 16));
  if (prefix.subarray(0, 5).toString("ascii") === "%PDF-") return { extension: ".pdf", mediaType: "application/pdf", kind: "pdf" };
  if (prefix.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { extension: ".png", mediaType: "image/png", kind: "png" };
  if (prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255) return { extension: ".jpg", mediaType: "image/jpeg", kind: "jpeg" };
  return undefined;
}

export function evidenceFileName(name: string, media: NonNullable<ReturnType<typeof evidenceMedia>>): string {
  const current = extname(name).toLowerCase();
  return current === media.extension || media.kind === "jpeg" && current === ".jpeg" ? name : `${name}${media.extension}`;
}

const escapeHtml = (value: string): string => value.replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const markdownText = (value: string): string => value.replace(/([\\`*_{}\[\]<>#!|])/g, "\\$1");

function sourceLabel(record: CorrespondenceRecord): string {
  const source = record.source;
  return [source.path,
    source.page ? `原文件第 ${source.page} 页` : "",
    source.imageBundlePage ? `原图分页.pdf 第 ${source.imageBundlePage} 页` : "",
    source.lineStart ? `第 ${source.lineStart}—${source.lineEnd ?? source.lineStart} 行` : "",
    source.entryIndex !== undefined ? `原文件第 ${source.entryIndex + 1} 条` : "",
  ].filter(Boolean).join("；");
}

function transcript(title: string, prepared: PreparedImport, createdAt: string, timeZone?: string) {
  const generatedAt = formatLocalDateTime(createdAt, timeZone);
  const notes = ["整理稿为草稿；发言人、时间和内容均须对照原文件复核。排序保留导入顺序，不推定跨文件先后。", ...prepared.notes];
  const mail = prepared.mail;
  const header = mail ? [
    `发件人：${mail.from || "未识别"}`, `收件人：${mail.to.join("；") || "未识别"}`,
    `抄送：${mail.cc.join("；") || "无"}`, `主题：${mail.subject || "（无主题）"}`,
    `邮件头时间：${mail.dateText || "未提供"}`, `Message-ID：${mail.messageId ?? "未提供"}`,
  ] : [];
  const markdown = [
    `# ${markdownText(title)}（整理稿·草稿）`, "", `生成时间：${generatedAt}`, "",
    ...header.map(value => markdownText(value)), "", ...notes.map(value => `- ${markdownText(value)}`), "",
    ...prepared.records.flatMap((record, index) => [
      `## ${index + 1}. ${markdownText(record.speaker ?? "发言人未识别")}`, "",
      `原文时间：${markdownText(record.sentAtText || "未识别")}；解析时间：${record.sentAt ?? "待核"}`, "",
      `出处：${markdownText(sourceLabel(record))}`, `来源 SHA-256：${record.source.sha256}`, "",
      ...record.text.split(/\r?\n/).map(line => `> ${markdownText(line)}`), "",
      ...record.notes.map(value => `- ${markdownText(value)}`), "",
    ]),
    "## 原文件", "", ...prepared.originals.map(file => `- ${markdownText(file.path)}；${file.byteLength} 字节；SHA-256 ${file.sha256}`), "",
  ].join("\n");
  const records = prepared.records.map((record, index) => `<article><h2>${index + 1}. ${escapeHtml(record.speaker ?? "发言人未识别")}</h2><p>原文时间：${escapeHtml(record.sentAtText || "未识别")}；解析时间：${escapeHtml(record.sentAt ?? "待核")}</p><p class="source">出处：${escapeHtml(sourceLabel(record))}<br>SHA-256 ${record.source.sha256}</p><pre>${escapeHtml(record.text)}</pre>${record.notes.map(note => `<p class="note">${escapeHtml(note)}</p>`).join("")}</article>`).join("");
  // Only original image bytes are embedded. No attachment HTML, active content or remote image is loaded.
  const images = prepared.originals.filter(file => file.role === "screenshot").map((file, index) => {
    const stored = prepared.files.find(candidate => file.path.endsWith(`/${candidate.relativeName}`));
    if (!stored || file.mediaType !== "image/png" && file.mediaType !== "image/jpeg") return "";
    return `<section class="source-page"><h2>原图 ${index + 1}（原图分页.pdf 第 ${index + 1} 页）</h2><p class="source">${escapeHtml(file.path)}<br>SHA-256 ${file.sha256}</p><img alt="原图 ${index + 1}" src="data:${file.mediaType};base64,${Buffer.from(stored.bytes).toString("base64")}"></section>`;
  }).join("");
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${escapeHtml(title)}（草稿）</title><style>@page{size:A4;margin:18mm}body{font-family:"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif;line-height:1.55;font-size:10pt;color:#111}h1{font-size:18pt}h2{font-size:12pt}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-family:inherit}.source,.note{font-size:9pt;overflow-wrap:anywhere}.source-page{break-before:page}.source-page img{display:block;max-width:100%;max-height:230mm;object-fit:contain}article{border-top:1px solid #ccc;padding-top:8pt}h2{break-after:avoid}a{color:inherit}</style></head><body><h1>${escapeHtml(title)}（整理稿·草稿）</h1><p>生成时间：${generatedAt}</p>${header.map(value => `<p>${escapeHtml(value)}</p>`).join("")}<ul>${notes.map(value => `<li>${escapeHtml(value)}</li>`).join("")}</ul>${records}${images}</body></html>`;
  return { markdown, html };
}

function pdfFailureReason(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message === "pdf_budget") return "生成的 PDF 超过大小限制";
  if (message === "pdf_pages") return "生成的 PDF 页数超出范围";
  if (error instanceof Error && error.name === "TimeoutError") return "PDF 排版超时";
  return "PDF 排版组件没有正常返回";
}

async function validatePdf(bytes: Uint8Array): Promise<void> {
  if (bytes.byteLength === 0 || bytes.byteLength > CORRESPONDENCE_MAX_TOTAL_BYTES) throw new Error("pdf_budget");
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  if (!pdf.getPageCount() || pdf.getPageCount() > 2000) throw new Error("pdf_pages");
}

const metadataPath = (workspace: WorkspaceRoots, importId: string) =>
  projectLexorderPath(workspace.path, "lexorder", "correspondence", `${importId}.json`);

function isV2CalendarDerivation(result: CorrespondenceImportResult): boolean {
  return result.kind === "mail"
    && result.importId === `mail-${sha256(`mail\0${result.sourceHash}\0lexorder-mail-v2-postal-mime-4.0.5`)}`
    && result.originals.some(item => item.role === "attachment" && isCalendarAttachmentMime(item.mediaType));
}

/** Small pages of existing case-local imports; mailbox credentials and other cases are never read. */
export async function listMailImports(workspace: WorkspaceRoots, cursor: string | null = null) {
  return listCorrespondenceImports(workspace, "mail", cursor);
}

export async function listWechatImports(workspace: WorkspaceRoots, cursor: string | null = null) {
  return listCorrespondenceImports(workspace, "wechat", cursor);
}

async function listCorrespondenceImports(workspace: WorkspaceRoots, kind: "mail" | "wechat", cursor: string | null) {
  if (cursor) CorrespondenceImportIdSchema.parse(cursor);
  let names: string[];
  try { names = await readdir(await projectLexorderPath(workspace.path, "lexorder", "correspondence")); }
  catch (error) { if (!isMissingFile(error)) throw error; names = []; }
  const ids = names.filter(name => name.startsWith(kind + "-") && /^(?:mail|wechat)-[a-f0-9]{64}\.json$/.test(name)).map(name => name.slice(0, -5))
    .filter(id => !cursor || id > cursor).sort();
  const imports = await Promise.all(ids.slice(0, 50).map(async importId => {
    const saved = await readCorrespondenceImport(workspace, importId);
    return { importId, title: saved.title, createdAt: saved.createdAt,
      legacy: saved.kind === "mail" && (isV2CalendarDerivation(saved) || !saved.generatedFiles.some(file => file.path === `${saved.folder}/解析说明.json`)) };
  }));
  return CorrespondenceImportHistorySchema.parse({ imports, nextCursor: ids.length > 50 ? ids[49] : null });
}

export async function readCorrespondenceImport(workspace: WorkspaceRoots, importId: string): Promise<CorrespondenceImportResult> {
  const id = CorrespondenceImportIdSchema.parse(importId);
  const saved = await readJson(await metadataPath(workspace, id));
  if (saved === undefined) throw new ApiError(404, "lexorder_correspondence_missing", "找不到本案的这次通信记录导入。");
  const parsed = CorrespondenceImportResultSchema.safeParse(saved);
  if (!parsed.success || parsed.data.importId !== id) throw new ApiError(503, "lexorder_correspondence_metadata", "导入记录无法读取，请恢复案件元数据后重试；原文件保留。");
  const result = parsed.data;
  if (isV2CalendarDerivation(result)) {
    // Display a correction without changing historical bytes, hashes or lawyer edits.
    return { ...result,
      notes: [...result.notes.filter(note => !note.startsWith("原始邮件按完整 RFC822 字节保存；二进制附件仅还原 MIME 传输编码")),
        "旧版日历附件可能经过字符集或换行转换，当前摘要仅证明旧副本，原字节状态待核；请从保存的 EML 重新提取。旧材料与人工修改保留。"],
      originals: result.originals.map(item => item.role === "attachment" && isCalendarAttachmentMime(item.mediaType)
        ? { ...item, name: `${item.name}（旧版·保真未核）` } : item),
    };
  }
  if (result.kind !== "mail" || result.generatedFiles.some(file => file.path === `${result.folder}/解析说明.json`)) return result;
  // Old snapshots stay immutable; the read projection makes their unverified derivation explicit.
  const sourceDate = parseMailDate(result.mail?.dateText ?? result.records[0]?.sentAtText ?? "");
  const dateNote = mailDateNote(sourceDate);
  const notes = [...result.notes.filter(note => note !== "原始邮件按完整 RFC822 字节保存；附件按 MIME 解码后的原始字节保存，均记录 SHA-256。"),
    "旧版邮件解析记录：原始 EML 保留，附件保真未核，可能经过文字或换行转换，当前摘要仅证明旧副本；请从保存的 EML 重新提取，不据此认定附件原字节。",
    ...(dateNote ? [dateNote] : [])];
  return { ...result, notes,
    originals: result.originals.map(original => original.role === "attachment"
      ? { ...original, name: `${original.name}（旧版·保真未核）` } : original),
    records: result.records.map(record => ({ ...record, sentAt: sourceDate.date ?? null,
      notes: [...record.notes, ...(dateNote ? [dateNote] : [])] })),
    chronologyCandidates: result.chronologyCandidates.map(candidate => ({ ...candidate,
      occurredAt: sourceDate.date ?? null, notes: [...candidate.notes, ...(dateNote ? [dateNote] : [])] })),
    ...(result.mail ? { mail: { ...result.mail, date: sourceDate.date ?? null } } : {}),
  };
}

/** The import saved in this folder, e.g. "微信导入/与张三的聊天-20261210"; the record, not the name, carries its id. */
export async function readCorrespondenceImportByFolder(workspace: WorkspaceRoots, folder: string): Promise<CorrespondenceImportResult> {
  let importId: string;
  try { importId = CorrespondenceImportIdSchema.parse(JSON.parse(await readFile(resolveWorkspaceFile(workspace, `${folder}/导入记录.json`).path, "utf8")).importId); }
  catch { throw new ApiError(404, "lexorder_correspondence_missing", "找不到本案的这次通信记录导入。"); }
  const saved = await readCorrespondenceImport(workspace, importId);
  if (saved.folder !== folder) throw new ApiError(404, "lexorder_correspondence_missing", "找不到本案的这次通信记录导入。");
  return saved;
}

/** A readable folder title: no characters Windows forbids, no leading or trailing dots or spaces, at most 40 characters. */
function importFolderTitle(title: string, fallback: string): string {
  const cleaned = title.normalize("NFC").replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, " ").replace(/\s+/g, " ");
  return Array.from(cleaned.replace(/^[. ]+/u, "")).slice(0, 40).join("").replace(/[. ]+$/u, "") || fallback;
}

/** A published batch whose metadata index was not written; found by its manifest, never by its folder name. */
async function findPublishedImport(workspace: WorkspaceRoots, parentName: string, prefix: string, importId: string) {
  let names: string[];
  try { names = await readdir(resolveWorkspaceFile(workspace, parentName).path); }
  catch (error) { if (isMissingFile(error)) return undefined; throw error; }
  for (const name of names.filter(entry => entry.startsWith(prefix))) {
    let saved: unknown;
    try { saved = JSON.parse(await readFile(resolveWorkspaceFile(workspace, `${parentName}/${name}/导入记录.json`).path, "utf8")); }
    catch { continue; }
    const parsed = CorrespondenceImportResultSchema.safeParse(saved);
    if (parsed.success && parsed.data.importId === importId && parsed.data.folder === `${parentName}/${name}`) return parsed.data;
  }
  return undefined;
}

// Folders chosen in this process, so two imports being prepared at once never pick the same name.
const takenFolders = new Set<string>();

export async function persistCorrespondenceImport(
  workspace: WorkspaceRoots,
  input: { kind: "mail" | "wechat"; sourceHash: string; title: string; derivationVersion?: string; previousImportId?: string },
  build: (context: { folder: string; importId: string; createdAt: string; previousImportId: string | null; previousFolder: string | null }) => Promise<PreparedImport>,
  options: CorrespondenceImportOptions = {},
): Promise<CorrespondenceImportResult> {
  const legacyImportId = `${input.kind}-${input.sourceHash}`;
  const importId = input.derivationVersion
    ? `${input.kind}-${sha256(`${input.kind}\0${input.sourceHash}\0${input.derivationVersion}`)}` : legacyImportId;
  CorrespondenceImportIdSchema.parse(importId);
  const metadata = await metadataPath(workspace, importId);
  return withFileWriteLock(metadata, async () => {
    const existing = await readJson(metadata);
    if (existing !== undefined) {
      const saved = CorrespondenceImportResultSchema.safeParse(existing);
      if (!saved.success || saved.data.importId !== importId) throw new ApiError(503, "lexorder_correspondence_metadata", "已有导入记录无法读取，请恢复案件元数据后重试；原文件保留。");
      return saved.data;
    }
    const parentName = input.kind === "mail" ? "邮件导入" : "微信导入";
    const prefix = `${importFolderTitle(input.title, input.kind === "mail" ? "邮件" : "聊天记录")}-`;
    // Recover a fully published batch if only its metadata index write was interrupted.
    const recovered = await findPublishedImport(workspace, parentName, prefix, importId);
    if (recovered) {
      await writeJson(metadata, recovered);
      return recovered;
    }
    let previousImportId: string | null = null;
    let previousFolder: string | null = null;
    if (input.derivationVersion) {
      const previousId = CorrespondenceImportIdSchema.parse(input.previousImportId ?? legacyImportId);
      if (previousId !== importId) {
        const prior = await readJson(await metadataPath(workspace, previousId)) ?? await findPublishedImport(workspace, parentName, prefix, previousId);
        if (prior !== undefined) {
          const previous = CorrespondenceImportResultSchema.safeParse(prior);
          if (!previous.success || previous.data.importId !== previousId || previous.data.sourceHash !== input.sourceHash) {
            throw new ApiError(409, "lexorder_mail_previous_import", "旧导入记录与原邮件摘要不符，请检查来源清单；旧材料保持不变。");
          }
          previousImportId = previousId;
          previousFolder = previous.data.folder;
        }
      }
    }
    const createdAt = new Date().toISOString();
    // "微信导入/与张三的聊天-20261210"; a taken name gets "-2", "-3" and so on.
    const base = `${parentName}/${prefix}${compactLocalDate(createdAt, options.timeZone)}`;
    let folder = base;
    for (let number = 2; ; number++) {
      const path = resolveWorkspaceFile(workspace, folder).path;
      if (!await stat(path).then(() => true, () => false) && !takenFolders.has(path)) break;
      folder = `${base}-${number}`;
    }
    const target = resolveWorkspaceFile(workspace, folder).path;
    takenFolders.add(target);
    const manifestPath = `${folder}/导入记录.json`;
    const prepared = await build({ folder, importId, createdAt, previousImportId, previousFolder });
    if (prepared.originals.reduce((sum, file) => sum + file.byteLength, 0) > CORRESPONDENCE_MAX_TOTAL_BYTES) {
      throw new ApiError(413, "lexorder_correspondence_total", "本次原文件与附件合计超过 48 MiB，请分批导入。");
    }
    if (prepared.records.length > 10_000) throw new ApiError(413, "lexorder_correspondence_records", "本次消息超过一万条，请按时间段分批导入。");
    if (prepared.records.reduce((length, record) => length + record.text.length, 0) > 4_000_000) {
      throw new ApiError(413, "lexorder_correspondence_text", "本次消息文字合计超过四百万字符，请按时间段分批导入。");
    }
    const content = transcript(input.title, prepared, createdAt, options.timeZone);
    const files = [...prepared.files,
      { relativeName: "整理稿（草稿）.md", bytes: Buffer.from(content.markdown) },
      { relativeName: "整理稿（草稿）.html", bytes: Buffer.from(content.html) },
    ];
    let transcriptPdfPath: string | null = null;
    if (options.renderTranscriptPdf) {
      try {
        const pdf = await options.renderTranscriptPdf(content.html);
        await validatePdf(pdf);
        transcriptPdfPath = `${folder}/整理稿（草稿）.pdf`;
        files.push({ relativeName: "整理稿（草稿）.pdf", bytes: pdf });
        prepared.evidenceCandidates.unshift(evidenceCandidate(`${importId}:transcript`, transcriptPdfPath,
          `${input.title}（整理稿·草稿）`, `原文及附件见 ${manifestPath}；整理稿需对照原件复核。`));
      } catch (error) {
        console.warn("[lexorder/correspondence] Transcript PDF was not generated", error);
        prepared.notes.push(`整理稿 PDF 生成未完成（原因：${pdfFailureReason(error)}）。原文件及 HTML/Markdown 整理稿仍已保存。可打开 HTML 打印为 PDF 后从证据目录选择；不要把整理稿当作原件。`);
      }
    } else {
      prepared.notes.push("当前服务没有 PDF 排版器；HTML/Markdown 整理稿已保存。可打开 HTML 打印为 PDF 后从证据目录选择，图片和已有 PDF 可直接加入。");
    }
    const originalPaths = new Set(prepared.originals.map(file => file.path));
    const generatedFiles = files.filter(file => !originalPaths.has(`${folder}/${file.relativeName}`))
      .map(file => ({ path: `${folder}/${file.relativeName}`, sha256: sha256(file.bytes), byteLength: file.bytes.byteLength }));
    const result = CorrespondenceImportResultSchema.parse({
      version: 1, status: "draft", importId, kind: input.kind, title: input.title, createdAt,
      sourceHash: input.sourceHash, folder, transcriptPath: `${folder}/整理稿（草稿）.md`,
      htmlPath: `${folder}/整理稿（草稿）.html`, transcriptPdfPath, imagePdfPath: prepared.imagePdfPath,
      manifestPath, originals: prepared.originals, generatedFiles, records: prepared.records,
      chronologyCandidates: prepared.records.filter(record => record.extraction !== "unread").map(record => ({
        id: `${record.id}:chronology`, status: "draft", title: input.title,
        occurredAt: record.sentAt, occurredAtText: record.sentAtText, speaker: record.speaker,
        excerpt: record.text.slice(0, 4000), source: record.source,
        notes: [...record.notes, "通信时间仅为原文件记载，不代表送达、生效或其他法律事实。"],
      })),
      evidenceCandidates: prepared.evidenceCandidates, notes: prepared.notes, mail: prepared.mail,
    });
    files.push({ relativeName: "导入记录.json", bytes: Buffer.from(JSON.stringify(result, null, 2) + "\n") });
    const stagingReference = `${parentName}/.${importId}.${randomUUID()}.tmp`;
    let stagingCreated = false;
    let published = false;
    try {
      await mkdir(resolveWorkspaceFile(workspace, parentName).path, { recursive: true, mode: 0o700 });
      const staging = resolveWorkspaceFile(workspace, stagingReference).path;
      await mkdir(staging, { mode: 0o700 });
      stagingCreated = true;
      await mkdir(join(staging, "原件"), { mode: 0o700 });
      for (const file of files) {
        const destination = resolveWorkspaceFile(workspace, `${stagingReference}/${file.relativeName}`).path;
        await writeFile(destination, file.bytes, { flag: "wx", mode: 0o600 });
      }
      resolveWorkspaceFile(workspace, stagingReference);
      resolveWorkspaceFile(workspace, folder);
      await rename(staging, target);
      published = true;
      await writeJson(metadata, result);
      return result;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, "lexorder_correspondence_save", published
        ? "材料已完整写入，但案件索引未能保存。请检查文件夹权限后重新导入相同文件，系统会恢复索引且不重复写入。"
        : "导入材料未能保存；原文件未改动。请检查案件文件夹权限和可用空间后重试。", { folder, published });
    } finally {
      if (stagingCreated && !published) {
        try { await rm(resolveWorkspaceFile(workspace, stagingReference).path, { recursive: true, force: true }); }
        catch { /* Leave an inaccessible staging directory for recovery instead of deleting another path. */ }
      }
    }
  });
}

/** Append through the existing evidence CAS. A conflict never replaces a newer list. */
export async function addCorrespondenceEvidence(workspace: WorkspaceRoots, input: CorrespondenceEvidenceInput): Promise<EvidenceList> {
  const parsed = CorrespondenceEvidenceInputSchema.parse(input);
  const imported = await readCorrespondenceImport(workspace, parsed.importId);
  if (!imported.evidenceCandidates.length) throw new ApiError(422, "lexorder_correspondence_no_pdf", "本次还没有可加入的 PDF 或图片。请把已保存的 HTML 整理稿打印为 PDF，再从证据目录选择。");
  const current = (await readEvidenceView(workspace)).list;
  if (current.revision !== parsed.revision) throw new ApiError(409, "lexorder_evidence_revision", "证据清单已更新，请重新加载后再加入。");
  const known = new Map(current.items.map(item => [item.id, item]));
  if (imported.evidenceCandidates.some(item => known.has(item.id) && known.get(item.id)?.path !== item.path)) {
    throw new ApiError(409, "lexorder_correspondence_evidence_id", "已有证据使用了相同编号但材料路径不同，请在证据目录核对后重试。");
  }
  const additions = imported.evidenceCandidates.filter(item => !known.has(item.id));
  if (!additions.length) return current;
  // Read every candidate now. Lost, linked or altered originals must not gain a stale provenance label.
  const snapshots = await snapshotEvidenceSources(workspace, additions);
  for (const snapshot of snapshots) {
    const original = [...imported.originals, ...imported.generatedFiles].find(file => file.path === snapshot.item.path);
    if (!original || original.sha256 !== snapshot.sha256) throw new ApiError(409, "lexorder_correspondence_changed", "导入后的材料已变化，请重新导入当前版本后再加入证据清单。");
  }
  return writeEvidenceList(workspace, { revision: parsed.revision,
    pageNumberPosition: current.pageNumberPosition, items: [...current.items, ...additions] });
}
