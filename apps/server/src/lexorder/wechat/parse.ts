import { DOMParser, type Element } from "@xmldom/xmldom";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import type { CorrespondenceRecord, CorrespondenceSource } from "../mail/schema.js";

type ParsedRecord = Omit<CorrespondenceRecord, "id" | "source" | "extraction" | "needsOcr"> & {
  lineStart?: number; lineEnd?: number; entryIndex?: number;
};
const MAX_RECORDS = 10_000;
const fullTime = /(?:\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?[ T]\d{1,2}[:：]\d{2}(?:[:：]\d{2})?(?:\s?(?:Z|[+-]\d{2}:?\d{2}))?)/u;
const objectSchema = z.record(z.string(), z.unknown());

function normalizedTime(input: unknown): { raw: string; date: string | null; notes: string[] } {
  const raw = typeof input === "number" || typeof input === "string" ? String(input).trim() : "";
  if (!raw) return { raw, date: null, notes: ["原文未提供时间。"] };
  if (typeof input === "number" && Number.isSafeInteger(input) && /^(?:\d{10}|\d{13})$/.test(raw)) {
    const date = new Date(raw.length === 10 ? input * 1000 : input);
    if (date.getUTCFullYear() >= 1990 && date.getUTCFullYear() <= 2100) {
      return { raw, date: date.toISOString(), notes: [`原字段为 ${raw.length === 10 ? "秒" : "毫秒"} Unix 时间戳，已换算为 UTC。`] };
    }
  }
  if (z.iso.datetime({ offset: true }).safeParse(raw).success) return { raw, date: raw, notes: [] };
  const match = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?[ T](\d{1,2})[:：](\d{2})(?:[:：](\d{2}))?(?:\s?(Z|[+-]\d{2}:?\d{2}))?$/.exec(raw);
  if (!match) return { raw, date: null, notes: ["原文时间不完整或格式未识别，保留原文待核。"] };
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(value => value === undefined ? 0 : Number(value));
  const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day
    || hour > 23 || minute > 59 || second > 59) return { raw, date: null, notes: ["原文日期或时间无效，未自动纠正。"] };
  if (!match[7]) return { raw, date: null, notes: ["原文未注明时区，保留原始时间待核，不推定设备所在地区。"] };
  const zone = match[7].replace(/^([+-]\d{2})(\d{2})$/, "$1:$2");
  const date = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}${zone}`;
  if (!z.iso.datetime({ offset: true }).safeParse(date).success) return { raw, date: null, notes: ["原文时区无效，保留原文待核。"] };
  return { raw, date, notes: [] };
}

function parsedRecord(speaker: string | undefined, time: unknown, text: string, extraNotes: string[] = []): ParsedRecord {
  const normalized = normalizedTime(time);
  return { speaker: speaker?.trim() || null, sentAt: normalized.date, sentAtText: normalized.raw,
    text, notes: [...normalized.notes, ...(!speaker?.trim() ? ["发言人未识别，未根据气泡方向或文件名推断身份。"] : []), ...extraNotes] };
}

/** Recognize explicit timestamp headers; unrecognized lines stay in an attributed-or-unknown record. */
export function parseWechatText(text: string): ParsedRecord[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const records: ParsedRecord[] = [];
  let current: ParsedRecord | undefined;
  const finish = () => {
    if (current && (current.text.trim() || current.speaker || current.sentAtText)) {
      records.push(current);
      if (records.length > MAX_RECORDS) throw new ApiError(413, "lexorder_wechat_records", "聊天记录超过一万条，请按时间段分批导入。");
    }
    current = undefined;
  };
  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    const timeMatch = fullTime.exec(line);
    let header: { speaker?: string; time: string; text: string } | undefined;
    if (timeMatch) {
      const rawBefore = line.slice(0, timeMatch.index);
      const rawAfter = line.slice(timeMatch.index + timeMatch[0].length);
      const before = rawBefore.replace(/^[\[【(（]|[\s\[【(（]+$/g, "").trim();
      const after = rawAfter.replace(/^[\s\]】)）]+/g, "").trim();
      if (!before && (!rawAfter || /^[\s\]】)）]/.test(rawAfter))) {
        const separator = /^([^:：]{1,120})[:：]\s?(.*)$/.exec(after);
        if (separator) header = { speaker: separator[1].trim(), time: timeMatch[0], text: separator[2] };
        else if (after.length <= 80 && !/[。！？!?\s]/u.test(after)) header = { speaker: after || undefined, time: timeMatch[0], text: "" };
      } else if (/\s$/.test(rawBefore) && before.length <= 120 && !/[。！？!?：:]/u.test(before)
        && (!after || /^[:：]/.test(after))) {
        header = { speaker: before, time: timeMatch[0], text: after.replace(/^[:：]\s?/, "") };
      }
    }
    if (header) {
      finish();
      current = { ...parsedRecord(header.speaker, header.time, header.text,
        ["发言人和时间按文本头部结构识别，须对照原记录核对，不推定真实身份。"]), lineStart: index + 1, lineEnd: index + 1 };
      continue;
    }
    // A standalone explicit timestamp followed immediately by a speaker label is a common text export.
    if (current && !current.speaker && current.sentAtText && !current.text && current.lineStart === index) {
      const speakerLine = /^([^:：]{1,120})[:：]\s?(.*)$/.exec(line);
      if (speakerLine) {
        current.speaker = speakerLine[1].trim();
        current.text = speakerLine[2];
        current.lineEnd = index + 1;
        current.notes = current.notes.filter(note => !note.startsWith("发言人未识别"));
        continue;
      }
    }
    if (!current) current = { ...parsedRecord(undefined, undefined, ""), lineStart: index + 1, lineEnd: index + 1 };
    current.text += `${current.text ? "\n" : ""}${rawLine}`;
    current.lineEnd = index + 1;
  }
  finish();
  return records;
}

function firstValue(object: Record<string, unknown>, names: readonly string[]): unknown {
  for (const name of names) if (Object.hasOwn(object, name) && object[name] !== undefined && object[name] !== null) return object[name];
  return undefined;
}

function textValue(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return undefined;
}

function speakerValue(value: unknown): string | undefined {
  const text = textValue(value);
  if (text !== undefined) return text;
  const object = objectSchema.safeParse(value);
  return object.success ? textValue(firstValue(object.data, ["name", "displayName", "nickname", "id"])) : undefined;
}

export function parseWechatJson(text: string): ParsedRecord[] {
  let source: unknown;
  try { source = JSON.parse(text); }
  catch { throw new ApiError(422, "lexorder_wechat_json", "合并转发 JSON 不能解析，请保留完整文件后重新导入。"); }
  const root = objectSchema.safeParse(source);
  const entries = Array.isArray(source) ? source : root.success ? firstValue(root.data, ["messages", "msgList"]) : undefined;
  if (!Array.isArray(entries)) throw new ApiError(422, "lexorder_wechat_json_format", "JSON 须为消息数组或含 messages/msgList 的对象；不支持加密备份或数据库文件。");
  const records: ParsedRecord[] = [];
  function visit(values: unknown[], depth: number) {
    if (depth > 8) throw new ApiError(413, "lexorder_wechat_forward_depth", "合并转发嵌套过深，请拆分后导入。");
    for (const value of values) {
      if (records.length >= MAX_RECORDS) throw new ApiError(413, "lexorder_wechat_records", "聊天记录超过一万条，请按时间段分批导入。");
      const object = objectSchema.safeParse(value);
      if (!object.success) throw new ApiError(422, "lexorder_wechat_message", "消息数组中有不能识别的条目；原文件未改动，请检查格式。");
      const item = object.data;
      const speaker = speakerValue(firstValue(item, ["speaker", "sender", "from", "displayName", "nickname", "StrTalker", "sourcename"]));
      const time = firstValue(item, ["time", "timestamp", "createTime", "CreateTime", "datetime", "sourcetime"]);
      const content = firstValue(item, ["text", "content", "message", "StrContent", "datadesc"]);
      const text = textValue(content);
      const nested = firstValue(item, ["messages", "msgList"]);
      const hasNested = Array.isArray(nested);
      const rendered = text ?? (hasNested ? "[合并转发消息，子消息按原文件顺序列于下方]" : "[非文字消息：请在原文件中查看附件、图片、语音或视频]");
      records.push({ ...parsedRecord(speaker, time, rendered,
        text === undefined && !hasNested ? ["未把非文字内容推断为文字；外部媒体地址没有下载。"] : []), entryIndex: records.length });
      if (hasNested) visit(nested, depth + 1);
    }
  }
  visit(entries, 0);
  return records;
}

function directChildText(element: Element, names: readonly string[]): string | undefined {
  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType === 1 && names.includes(child.nodeName.toLowerCase())) return child.textContent ?? "";
  }
  return undefined;
}

/** Native merged-forward record XML and simple <message> exports; external entities are rejected. */
export function parseWechatXml(text: string, depth = 0): ParsedRecord[] {
  if (depth > 4) throw new ApiError(413, "lexorder_wechat_xml_depth", "合并转发 XML 包装层数过多，请拆分后导入。");
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new ApiError(422, "lexorder_wechat_xml_doctype", "聊天记录 XML 含外部实体或文档类型声明，不能导入。请导出纯消息记录。");
  let failed = false;
  const document = new DOMParser({ onError: (level) => { if (level !== "warning") failed = true; } }).parseFromString(text, "application/xml");
  if (failed || !document.documentElement) throw new ApiError(422, "lexorder_wechat_xml", "合并转发 XML 不完整或无法解析。");
  let entries = Array.from(document.getElementsByTagName("dataitem"));
  if (!entries.length) {
    const embedded = document.getElementsByTagName("recorditem").item(0)?.textContent?.trim();
    if (embedded?.startsWith("<")) return parseWechatXml(embedded, depth + 1);
  }
  if (!entries.length) entries = Array.from(document.getElementsByTagName("message"));
  if (!entries.length) throw new ApiError(422, "lexorder_wechat_xml_format", "未找到合并转发 dataitem 或 message 消息；不支持微信加密备份。");
  if (entries.length > MAX_RECORDS) throw new ApiError(413, "lexorder_wechat_records", "聊天记录超过一万条，请按时间段分批导入。");
  return entries.map((item, index) => {
    const speaker = directChildText(item, ["sourcename", "sender", "speaker", "from", "displayname"]);
    const time = directChildText(item, ["sourcetime", "time", "timestamp", "createtime"]);
    const content = directChildText(item, ["datadesc", "content", "text"]);
    const record = parsedRecord(speaker, time, content ?? "[非文字消息：请在原文件中查看]",
      content === undefined ? ["原 XML 未提供消息文字；远程媒体没有下载。"] : []);
    return { ...record, entryIndex: index };
  });
}

export function bindWechatRecords(
  parsed: ParsedRecord[], source: CorrespondenceSource, importId: string, startIndex: number,
  extraction: CorrespondenceRecord["extraction"],
): CorrespondenceRecord[] {
  return parsed.map((record, index) => {
    const { lineStart, lineEnd, entryIndex, ...message } = record;
    return { ...message, id: `${importId}:message:${startIndex + index + 1}`,
      source: { ...source, lineStart, lineEnd, entryIndex }, extraction, needsOcr: false };
  });
}
