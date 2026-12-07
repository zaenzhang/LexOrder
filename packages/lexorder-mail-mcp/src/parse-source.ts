import PostalMime, { type Address, type Attachment } from "postal-mime";
import { MailError, MAX_MAIL_BYTES } from "./schemas.js";
import { readMailDate } from "./mail-date.js";

export type { Address };
export const MAIL_PARSER_VERSION = "postal-mime@4.0.5";
export const MAIL_DERIVATION_VERSION = "lexorder-mail-v3-postal-mime-4.0.5";
export const MAX_MIME_PARTS = 1000;

/** Both the server import and IMAP runtime use the same pinned parser and real node budget. */
export async function parseMailSource(raw: Uint8Array, maxHeadersSize = 512 * 1024) {
  if (!raw.byteLength || raw.byteLength > MAX_MAIL_BYTES) throw new MailError("mail_too_large", "邮件原件为空或超过 24 MiB。");
  let mail: Awaited<ReturnType<typeof PostalMime.parse>>;
  try {
    mail = await PostalMime.parse(raw, {
      attachmentEncoding: "arraybuffer", maxPartCount: MAX_MIME_PARTS,
      maxNestingDepth: 32, maxHeadersSize, forceRfc822Attachments: true, maxRfc822NestingDepth: 0,
    });
  } catch (error) {
    if (error instanceof Error && /Maximum MIME part count/i.test(error.message)) {
      throw new MailError("mail_parts_limit", "邮件 MIME 部件超过 1000 个（包括无头部件），请拆分后导入。");
    }
    throw new MailError("mail_parse", "无法在本次处理范围内解析完整 EML，请从邮箱另存包含邮件头和附件的原始邮件。");
  }
  if (!mail.headers.length) throw new MailError("mail_headers", "文件未包含可识别的邮件头，请选择完整的 .eml 原始邮件。");
  if (mail.attachments.length > 200) throw new MailError("mail_attachments_limit", "单封邮件附件超过 200 个，请分批整理。");
  if ((mail.text?.length ?? 0) > 2_000_000 || (mail.html?.length ?? 0) > 2_000_000) {
    throw new MailError("mail_text", "邮件正文超过本次整理范围，请按原件分段处理。");
  }
  const sourceDate = readMailDate(raw);
  if (sourceDate.dateText.length > 2000) throw new MailError("mail_date_size", "原邮件的 Date 邮件头超过 2000 字符，无法完整记录，请保留 EML 原件并单独整理。");
  return { mail, sourceDate };
}

export type AttachmentBytes = { bytes: Buffer; byteStatus: "original" | "converted"; note?: string };

export function isCalendarAttachmentMime(mimeType: string): boolean {
  const type = mimeType.split(";", 1)[0].trim().toLowerCase();
  return type === "text/calendar" || type === "application/ics";
}

/** PostalMime normalizes calendar text before returning binary content. */
export function attachmentBytes(attachment: Attachment): AttachmentBytes {
  if (typeof attachment.content === "string") {
    return { bytes: Buffer.from(attachment.content, attachment.encoding === "base64" ? "base64" : "utf8"),
      byteStatus: "converted", note: "已转换：解析器未返回二进制附件；本文件摘要仅对应转换后的副本，原字节请核对完整 EML。" };
  }
  const provenance: Pick<AttachmentBytes, "byteStatus" | "note"> = isCalendarAttachmentMime(attachment.mimeType)
    ? { byteStatus: "converted", note: "已转换：解析器规范化了日历附件的字符集、换行或末尾字节；摘要只对应当前副本，原字节请核对完整 EML。" }
    : { byteStatus: "original" };
  if (attachment.content instanceof ArrayBuffer) return { bytes: Buffer.from(attachment.content), ...provenance };
  return { bytes: Buffer.from(attachment.content), ...provenance };
}
