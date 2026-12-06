import { open } from "node:fs/promises";
import { DOMParser, type Node } from "@xmldom/xmldom";
import type { EvidenceItem } from "@legalwork/types/lexorder-evidence";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import {
  CORRESPONDENCE_MAX_FILE_BYTES,
  MailImportInputSchema, type MailImportInput, type CorrespondenceRecord,
} from "./schema.js";
import {
  decodeImportBase64, evidenceCandidate, evidenceFileName, evidenceMedia,
  importOriginal, persistCorrespondenceImport, safeImportName, sha256,
  readCorrespondenceImport,
  type CorrespondenceImportOptions, type ImportFile,
} from "./materials.js";
import { attachmentBytes, mailDateNote, parseMailSource, MAIL_DERIVATION_VERSION, MAIL_PARSER_VERSION, type Address } from "./runtime.js";

export { readCorrespondenceImport, addCorrespondenceEvidence } from "./materials.js";
export type { CorrespondenceImportOptions, TranscriptPdfRenderer } from "./materials.js";

function displayAddress(address: Address): string {
  if (address.group) return `${address.name}: ${address.group.map(displayAddress).join("; ")}`;
  return address.name ? `${address.name} <${address.address}>` : address.address;
}

function plainHtml(value: string): string {
  const document = new DOMParser({ onError: () => undefined }).parseFromString(
    value.replace(/<!DOCTYPE[^>]*>/gi, ""), "text/html",
  );
  const pending: Array<{ node: Node; closeBlock: boolean }> = [{ node: document, closeBlock: false }];
  const parts: string[] = [];
  let visited = 0;
  while (pending.length) {
    const item = pending.pop();
    if (!item) break;
    const { node, closeBlock } = item;
    if (closeBlock) { parts.push("\n"); continue; }
    if (++visited > 100_000) throw new ApiError(413, "lexorder_mail_html", "邮件 HTML 部件过多，请从原邮件另存纯文本后处理。");
    const name = node.nodeName.toLowerCase();
    if (["script", "style", "noscript", "iframe", "object", "head"].includes(name)) continue;
    if (node.nodeType === 3 || node.nodeType === 4) { parts.push(node.nodeValue ?? ""); continue; }
    if (name === "br") { parts.push("\n"); continue; }
    if (["p", "div", "tr", "li", "blockquote", "h1", "h2", "h3", "section"].includes(name)) pending.push({ node, closeBlock: true });
    for (const child of Array.from(node.childNodes).reverse()) pending.push({ node: child, closeBlock: false });
  }
  return parts.join("").replace(/\n{3,}/g, "\n\n").trim();
}

/** Freeze RFC822 bytes and decoded attachments as one case-local batch. No mail HTML is executed. */
export async function importMail(workspace: WorkspaceRoots, input: MailImportInput, options: CorrespondenceImportOptions = {}, previousImportId?: string) {
  const parsed = MailImportInputSchema.parse(input);
  const raw = decodeImportBase64(parsed.rawBase64);
  const { mail, sourceDate } = await parseMailSource(raw, 256 * 1024);
  const body = mail.text ?? (mail.html ? plainHtml(mail.html) : "");
  const subject = mail.subject?.trim() || "（无主题邮件）";
  const from = mail.from ? displayAddress(mail.from) : "";
  const { dateText } = sourceDate;
  const date = sourceDate.date ?? null;
  const dateNote = mailDateNote(sourceDate);
  const sourceHash = sha256(raw);
  return persistCorrespondenceImport(workspace, { kind: "mail", sourceHash, title: subject.slice(0, 300),
    derivationVersion: MAIL_DERIVATION_VERSION, previousImportId }, async ({ folder, importId, previousImportId }) => {
    const original = importOriginal(folder, 0, { name: parsed.originalName.endsWith(".eml") ? parsed.originalName : `${parsed.originalName}.eml`,
      bytes: raw, mediaType: "message/rfc822", role: "message" });
    const originals = [original.original];
    const files: ImportFile[] = [original.file];
    const candidates: EvidenceItem[] = [];
    const notes = ["原始邮件按完整 RFC822 字节保存；二进制附件仅还原 MIME 传输编码，不作文字、字符集或换行改写，摘要对应实际保存字节。", "发件人、主题和时间来自邮件头，未作发送身份、收件或真实性认证。",
      `本次解析版本：${MAIL_DERIVATION_VERSION}；解析说明和逐附件字节状态见 ${folder}/解析说明.json。`];
    if (previousImportId) notes.push(`这是旧导入 ${previousImportId} 的新派生版本。旧材料、律师编辑和证据清单均保留；旧解析器产生的附件不能据此认定为原字节。`);
    if (dateNote) notes.push(dateNote);
    if (!body.trim()) notes.push("邮件没有可整理的文字正文；请查看原始 EML 和附件。");
    if (!mail.text && mail.html) notes.push("HTML 正文已提取为文字；外部图片、脚本和远程链接没有加载，完整排版保留在原始 EML。");
    const attachmentSources: Array<{ path: string; sha256: string; byteLength: number; byteStatus: "original" | "converted"; note?: string }> = [];
    for (const [index, attachment] of mail.attachments.entries()) {
      const { bytes, byteStatus, note } = attachmentBytes(attachment);
      if (bytes.byteLength > CORRESPONDENCE_MAX_FILE_BYTES) throw new ApiError(413, "lexorder_mail_attachment_size", "某个邮件附件超过 24 MiB，请单独导入。");
      const media = evidenceMedia(bytes);
      const decodedName = attachment.filename || `附件-${index + 1}`;
      const originalName = byteStatus === "converted" ? `${decodedName}（已转换）` : decodedName;
      const attachmentName = media ? evidenceFileName(originalName, media) : originalName;
      const saved = importOriginal(folder, index + 1, { name: attachmentName, bytes,
        mediaType: media?.mediaType ?? attachment.mimeType, role: "attachment" });
      originals.push(saved.original);
      files.push(saved.file);
      attachmentSources.push({ path: saved.original.path, sha256: saved.original.sha256,
        byteLength: bytes.byteLength, byteStatus, ...(note ? { note } : {}) });
      if (note) notes.push(`${originalName}：${note}`);
      if (media) candidates.push(evidenceCandidate(`${importId}:attachment:${index + 1}`, saved.original.path,
        originalName, `邮件“${subject}”；发件人 ${from || "未识别"}；原文时间 ${dateText || "未提供"}；附件序号 ${index + 1}。`));
    }
    const record: CorrespondenceRecord = {
      id: `${importId}:message`, speaker: from || null, sentAt: date, sentAtText: dateText,
      text: body, source: { path: original.original.path, sha256: original.original.sha256 },
      extraction: "mail", needsOcr: false,
      notes: dateNote ? [dateNote] : [],
    };
    files.push({ relativeName: "解析说明.json", bytes: Buffer.from(JSON.stringify({
      version: 1, parser: MAIL_PARSER_VERSION, derivationVersion: MAIL_DERIVATION_VERSION,
      importId, previousImportId, sourceHash, originalEmlPath: original.original.path,
      date: sourceDate, attachments: attachmentSources,
    }, null, 2) + "\n") });
    return { files, originals, records: [record], evidenceCandidates: candidates, imagePdfPath: null, notes,
      mail: { from, to: (mail.to ?? []).map(displayAddress), cc: (mail.cc ?? []).map(displayAddress),
        subject, messageId: mail.messageId ?? null, date, dateText, ...parsed.source } };
  }, options);
}

/** Re-extract from the preserved EML, verifying its bytes; never overwrite an older derivation. */
export async function reextractMail(workspace: WorkspaceRoots, importId: string, options: CorrespondenceImportOptions = {}) {
  const previous = await readCorrespondenceImport(workspace, importId);
  if (previous.kind !== "mail") throw new ApiError(400, "lexorder_mail_reextract_kind", "请选择本案的邮件导入记录。");
  const original = previous.originals.find(item => item.role === "message" && item.mediaType === "message/rfc822");
  if (!original || !original.path.startsWith(previous.folder + "/原件/")) {
    throw new ApiError(409, "lexorder_mail_original_missing", "旧记录没有可核对的完整 EML 原件。请重新选择原始 .eml 文件导入；旧材料保持不变。");
  }
  let raw: Buffer;
  try {
    const handle = await open(resolveWorkspaceFile(workspace, original.path).path, "r");
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > CORRESPONDENCE_MAX_FILE_BYTES) throw new Error("original_size");
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of handle.createReadStream({ autoClose: false })) {
        if (!Buffer.isBuffer(chunk)) throw new Error("original_content");
        size += chunk.length;
        if (size > CORRESPONDENCE_MAX_FILE_BYTES) throw new Error("original_size");
        chunks.push(chunk);
      }
      raw = Buffer.concat(chunks);
    } finally { await handle.close(); }
  } catch {
    throw new ApiError(409, "lexorder_mail_original_missing", "已保存的 EML 原件不存在、无法读取或超过 24 MiB。请重新选择原始 .eml 文件导入；旧材料保持不变。");
  }
  if (raw.byteLength !== original.byteLength || sha256(raw) !== original.sha256 || original.sha256 !== previous.sourceHash) {
    throw new ApiError(409, "lexorder_mail_original_changed", "已保存的 EML 与导入时摘要不符，未重新提取。请核对原文件后导入当前版本；旧材料保持不变。");
  }
  return importMail(workspace, { rawBase64: raw.toString("base64"), originalName: safeImportName(original.name, "原始邮件.eml"),
    ...(previous.mail?.accountId && previous.mail.mailbox && previous.mail.uidValidity && previous.mail.uid
      ? { source: { accountId: previous.mail.accountId, mailbox: previous.mail.mailbox,
        uidValidity: previous.mail.uidValidity, uid: previous.mail.uid } } : {}) }, options, previous.importId);
}
