import PostalMime, { type Address } from "postal-mime";
import { DOMParser, type Node } from "@xmldom/xmldom";
import { z } from "zod";
import type { EvidenceItem } from "@legalwork/types/lexorder-evidence";
import { ApiError } from "../../errors.js";
import type { WorkspaceRoots } from "../../project-storage-paths.js";
import {
  CORRESPONDENCE_MAX_FILE_BYTES, CORRESPONDENCE_MAX_TEXT_LENGTH,
  MailImportInputSchema, type MailImportInput, type CorrespondenceRecord,
} from "./schema.js";
import {
  decodeImportBase64, evidenceCandidate, evidenceFileName, evidenceMedia,
  importOriginal, persistCorrespondenceImport, sha256,
  type CorrespondenceImportOptions, type ImportFile,
} from "./materials.js";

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
export async function importMail(workspace: WorkspaceRoots, input: MailImportInput, options: CorrespondenceImportOptions = {}) {
  const parsed = MailImportInputSchema.parse(input);
  const raw = decodeImportBase64(parsed.rawBase64);
  // MIME metadata is bounded before parsing as well as by the mature MIME parser itself.
  if ((raw.toString("latin1").match(/(?:^|\r?\n)Content-Type:/gi)?.length ?? 0) > 1000) {
    throw new ApiError(413, "lexorder_mail_parts", "邮件 MIME 部件过多，请拆分后导入。");
  }
  let mail: Awaited<ReturnType<typeof PostalMime.parse>>;
  try {
    mail = await PostalMime.parse(raw, { attachmentEncoding: "arraybuffer", forceRfc822Attachments: true,
      maxNestingDepth: 32, maxHeadersSize: 256 * 1024, maxRfc822NestingDepth: 0 });
  } catch {
    throw new ApiError(422, "lexorder_mail_parse", "无法解析此 EML 邮件。请从邮箱另存完整原始邮件，保留邮件头和附件后重试。");
  }
  if (!mail.headers.length) throw new ApiError(422, "lexorder_mail_headers", "文件未包含可识别的邮件头，请选择完整的 .eml 原始邮件。");
  if (mail.attachments.length > 200) throw new ApiError(413, "lexorder_mail_attachments", "单封邮件附件超过 200 个，请分批整理。");
  if ((mail.text?.length ?? 0) > CORRESPONDENCE_MAX_TEXT_LENGTH || (mail.html?.length ?? 0) > CORRESPONDENCE_MAX_TEXT_LENGTH) {
    throw new ApiError(413, "lexorder_mail_text", "邮件正文超过本次整理范围，请按原件分段处理。");
  }
  const body = mail.text ?? (mail.html ? plainHtml(mail.html) : "");
  const subject = mail.subject?.trim() || "（无主题邮件）";
  const from = mail.from ? displayAddress(mail.from) : "";
  const dateText = mail.headers.find(header => header.key === "date")?.value ?? "";
  const date = mail.date && z.iso.datetime({ offset: true }).safeParse(mail.date).success ? mail.date : null;
  const sourceHash = sha256(raw);
  return persistCorrespondenceImport(workspace, { kind: "mail", sourceHash, title: subject.slice(0, 300) }, async ({ folder, importId }) => {
    const original = importOriginal(folder, 0, { name: parsed.originalName.endsWith(".eml") ? parsed.originalName : `${parsed.originalName}.eml`,
      bytes: raw, mediaType: "message/rfc822", role: "message" });
    const originals = [original.original];
    const files: ImportFile[] = [original.file];
    const candidates: EvidenceItem[] = [];
    const notes = ["原始邮件按完整 RFC822 字节保存；附件按 MIME 解码后的原始字节保存，均记录 SHA-256。", "发件人、主题和时间来自邮件头，未作发送身份、收件或真实性认证。"];
    if (!date) notes.push("邮件头缺少可解析的带时区时间，整理稿保留原文时间，不补入导入时间。");
    if (!body.trim()) notes.push("邮件没有可整理的文字正文；请查看原始 EML 和附件。");
    if (!mail.text && mail.html) notes.push("HTML 正文已提取为文字；外部图片、脚本和远程链接没有加载，完整排版保留在原始 EML。");
    for (const [index, attachment] of mail.attachments.entries()) {
      const bytes = typeof attachment.content === "string"
        ? Buffer.from(attachment.content, attachment.encoding === "base64" ? "base64" : "utf8")
        : attachment.content instanceof Uint8Array ? attachment.content : new Uint8Array(attachment.content);
      if (bytes.byteLength > CORRESPONDENCE_MAX_FILE_BYTES) throw new ApiError(413, "lexorder_mail_attachment_size", "某个邮件附件超过 24 MiB，请单独导入。");
      const media = evidenceMedia(bytes);
      const originalName = attachment.filename || `附件-${index + 1}`;
      const attachmentName = media ? evidenceFileName(originalName, media) : originalName;
      const saved = importOriginal(folder, index + 1, { name: attachmentName, bytes,
        mediaType: media?.mediaType ?? attachment.mimeType, role: "attachment" });
      originals.push(saved.original);
      files.push(saved.file);
      if (media) candidates.push(evidenceCandidate(`${importId}:attachment:${index + 1}`, saved.original.path,
        originalName, `邮件“${subject}”；发件人 ${from || "未识别"}；原文时间 ${dateText || "未提供"}；附件序号 ${index + 1}。`));
    }
    const record: CorrespondenceRecord = {
      id: `${importId}:message`, speaker: from || null, sentAt: date, sentAtText: dateText,
      text: body, source: { path: original.original.path, sha256: original.original.sha256 },
      extraction: "mail", needsOcr: false,
      notes: date ? [] : ["时间待核：未获得可解析的带时区邮件头时间。"],
    };
    return { files, originals, records: [record], evidenceCandidates: candidates, imagePdfPath: null, notes,
      mail: { from, to: (mail.to ?? []).map(displayAddress), cc: (mail.cc ?? []).map(displayAddress),
        subject, messageId: mail.messageId ?? null, date, dateText, ...parsed.source } };
  }, options);
}
