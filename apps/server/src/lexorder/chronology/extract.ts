import { createHash } from "node:crypto";
import type { CorpusText } from "../../corpus/extract.js";
import { ApiError } from "../../errors.js";
import { ChronologyDateSchema, chronologyDetails, type ChronologyDate, type ChronologyEvent } from "./schema.js";

const yearToken = "[0-9０-９〇○零一二三四五六七八九]{4}";
const numberToken = "[0-9０-９〇○零一二两三四五六七八九十廿]{1,3}";
const fullDate = `${yearToken}\\s*年(?:\\s*${numberToken}\\s*月(?:\\s*${numberToken}\\s*[日号])?)?`;
// A numeric year starts with 1 or 2, so an amount such as 6545.02 is not read as a date.
const numericDate = "[12１２][0-9０-９]{3}\\s*[-/.]\\s*[0-9０-９]{1,2}(?:\\s*[-/.]\\s*[0-9０-９]{1,2})?(?!\\s*[-/.]\\s*[0-9０-９])";
const shortDate = `(?:同年\\s*)?${numberToken}\\s*月(?:\\s*${numberToken}\\s*[日号])?`;
const endpoint = `(?:${fullDate}|${numericDate}|${shortDate}|${numberToken}\\s*[日号])`;
const DATE_PATTERN = `(?<![0-9０-９〇○零一二三四五六七八九])(?:${fullDate}|${numericDate}|${shortDate}|同日|次日|翌日|当日)(?:\\s*(?:至|到|—|–|~|～)\\s*${endpoint})?(?![0-9０-９])`;

type CalendarPoint = { year?: number; month?: number; day?: number };

function chineseNumber(raw: string): number | undefined {
  const value = raw.normalize("NFKC").replaceAll("○", "〇").replaceAll("零", "〇").replaceAll("两", "二");
  const digits = "〇一二三四五六七八九";
  const decimal = [...value].map(character => /\d/u.test(character) ? character : digits.indexOf(character));
  if (decimal.every(character => character !== -1)) return Number(decimal.join(""));
  const tens = value.match(/^([一二三四五六七八九])?十([一二三四五六七八九])?$/u);
  if (tens) return (tens[1] ? digits.indexOf(tens[1]) : 1) * 10 + (tens[2] ? digits.indexOf(tens[2]) : 0);
  const twenty = value.match(/^廿([一二三四五六七八九])?$/u);
  return twenty ? 20 + (twenty[1] ? digits.indexOf(twenty[1]) : 0) : undefined;
}

function calendarPoint(raw: string): CalendarPoint | undefined {
  const value = raw.normalize("NFKC").replace(/\s/gu, "");
  const numeric = value.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/u);
  if (numeric) return { year: Number(numeric[1]), month: Number(numeric[2]), day: numeric[3] ? Number(numeric[3]) : undefined };
  const chinese = value.match(/^([0-9〇○零一二三四五六七八九]{4})年(?:([0-9〇○零一二两三四五六七八九十廿]{1,3})月(?:([0-9〇○零一二两三四五六七八九十廿]{1,3})[日号])?)?$/u);
  if (chinese) return { year: chineseNumber(chinese[1]), month: chinese[2] ? chineseNumber(chinese[2]) : undefined, day: chinese[3] ? chineseNumber(chinese[3]) : undefined };
  const partial = value.match(/^(?:同年)?([0-9〇○零一二两三四五六七八九十廿]{1,3})月(?:([0-9〇○零一二两三四五六七八九十廿]{1,3})[日号])?$/u);
  if (partial) return { month: chineseNumber(partial[1]), day: partial[2] ? chineseNumber(partial[2]) : undefined };
  const day = value.match(/^([0-9〇○零一二两三四五六七八九十廿]{1,3})[日号]$/u);
  return day ? { day: chineseNumber(day[1]) } : undefined;
}

function dateForPoint(point: CalendarPoint, raw: string): ChronologyDate | undefined {
  if (point.year === undefined) return undefined;
  const year = String(point.year).padStart(4, "0");
  const month = point.month === undefined ? undefined : String(point.month).padStart(2, "0");
  const day = point.day === undefined ? undefined : String(point.day).padStart(2, "0");
  const candidate = day !== undefined && month !== undefined
    ? { precision: "day", start: `${year}-${month}-${day}`, end: null, text: raw }
    : month !== undefined
      ? { precision: "month", start: `${year}-${month}`, end: null, text: raw }
      : { precision: "year", start: year, end: null, text: raw };
  const parsed = ChronologyDateSchema.safeParse(candidate);
  return parsed.success ? parsed.data : undefined;
}

/** No machine timezone, current year, or first-of-month fallback participates. */
export function extractChronologyDate(raw: string): ChronologyDate {
  const parts = raw.split(/\s*(?:至|到|—|–|~|～)\s*/u);
  const point = calendarPoint(parts[0]);
  const start = point && dateForPoint(point, raw);
  if (parts.length === 1 && start) return start;
  if (parts.length === 2 && point && start && start.start !== null) {
    const last = calendarPoint(parts[1]);
    if (last) {
      // Only a connected range permits syntactic inheritance: 2026年5月2日至3日.
      const end = dateForPoint({
        year: last.year ?? point.year,
        month: last.month ?? (last.day !== undefined ? point.month : undefined),
        day: last.day,
      }, raw);
      if (end?.start) {
        const range = ChronologyDateSchema.safeParse({ precision: "range", text: raw, start: start.start, end: end.start });
        if (range.success) return range.data;
      }
    }
  }
  return { precision: "unknown", text: raw, start: null, end: null };
}

function sectionLabel(text: string): string {
  const part = text.match(/^\[word\/([^\]]+)\.xml\]/u)?.[1];
  if (!part) return "";
  if (part === "document") return "Word 正文";
  if (part === "footnotes") return "Word 脚注";
  if (part === "endnotes") return "Word 尾注";
  if (part === "comments") return "Word 批注";
  if (part.startsWith("header")) return "Word 页眉";
  if (part.startsWith("footer")) return "Word 页脚";
  return `Word ${part}`;
}

/** Candidate events keep a verbatim source window and exact offsets into the reader's page text. */
export function extractChronologyCandidates(path: string, document: CorpusText, extractedAt: string): ChronologyEvent[] {
  const events: ChronologyEvent[] = [];
  const alternativeReadings = new Map<string, "native" | "ocr">();
  for (const [sectionIndex, page] of document.pages.entries()) {
    let paragraph = 0;
    const method = page.source ?? document.extraction;
    for (const line of page.text.matchAll(/[^\r\n]+/gu)) {
      if (!line[0].trim() || /^\[word\/[^\]]+\.xml\]$/u.test(line[0].trim())) continue;
      paragraph++;
      for (const sentence of line[0].matchAll(/[^。！？!?；;]+[。！？!?；;]?/gu)) {
        const foundDates = [...sentence[0].matchAll(new RegExp(DATE_PATTERN, "gu"))];
        if (foundDates.length) {
          const match = foundDates[0];
          if (events.length === 2000) throw new ApiError(413, "lexorder_chronology_count", "一份材料提取超过 2000 条日期候选，请拆分材料后再提取。");
          if (match[0].length > 500) throw new ApiError(413, "lexorder_chronology_date_size", "材料中的日期原文超出 500 字符，请核对文字提取或 OCR 结果后重试。");
          const trimmedStart = sentence[0].length - sentence[0].trimStart().length;
          const trimmedEnd = sentence[0].trimEnd().length;
          const localStart = Math.max(trimmedStart, match.index - 2000);
          const localEnd = Math.min(trimmedEnd, Math.max(match.index + match[0].length, localStart + 6000));
          const start = line.index + sentence.index + localStart;
          const end = line.index + sentence.index + localEnd;
          const quote = page.text.slice(start, end);
          const mentions = foundDates.filter(item => item.index >= localStart && item.index + item[0].length <= localEnd);
          if (mentions.length > 100) throw new ApiError(413, "lexorder_chronology_dates", "同一片段提及超过 100 个日期，请拆分材料后再提取。");
          const first = extractChronologyDate(match[0]);
          // A line that opens with a full date, such as a chat message's timestamp, is dated by it when no later mention is itself a complete date.
          const leading = first.precision === "day" && match.index === trimmedStart
            && mentions.slice(1).every(item => extractChronologyDate(item[0]).precision === "unknown");
          const date: ChronologyDate = mentions.length === 1 || leading ? first
            : { precision: "unknown", text: mentions.map(item => item[0]).join("；").slice(0, 500), start: null, end: null };
          // A bare table cell such as “9月12日” or an amount that only looks like a date says nothing that happened.
          if (date.precision === "unknown" && quote.trim() === match[0]) continue;
          // A party's date of birth in the heading of a pleading is identity, not an event of the case.
          if (mentions.length === 1 && (/^\s*(?:出生|生(?![\p{Script=Han}]))/u.test(sentence[0].slice(match.index + match[0].length))
            || /(?:出生(?:日期)?|生日|^\s*生)\s*[:：]?\s*$/u.test(sentence[0].slice(0, match.index)))) continue;
          // Native text and OCR space the same sentence differently, so the two readings are compared without whitespace.
          const duplicateKey = JSON.stringify([page.page, sectionLabel(page.text), date.start, date.end, `${date.text}
${quote}`.replace(/\s+/gu, "")]);
          const previousMethod = alternativeReadings.get(duplicateKey);
          if (previousMethod && previousMethod !== method) continue;
          alternativeReadings.set(duplicateKey, method);
          const id = createHash("sha256").update(JSON.stringify([
            path, document.hash, sectionIndex + 1, page.page, method, start, end, match.index, date, quote,
          ])).digest("hex");
          const notes = [
            ...(date.precision === "unknown" ? ["原文时间未能确定为完整公历日期；未推定年份或补全月、日。"] : []),
            ...(localStart > trimmedStart || localEnd < trimmedEnd ? ["原句较长，本条保留日期附近的原文片段；请打开材料核对上下文。"] : []),
          ];
          const event: ChronologyEvent = {
            id, date, event: quote.trim(),
            source: {
              path, sha256: document.hash, page: page.page, section: sectionIndex + 1,
              sectionLabel: sectionLabel(page.text), paragraph, start, end, quote,
              extraction: method, complete: document.complete && page.status === "complete",
            },
            decision: "pending", note: notes.join("\n"), extractedAt, reviewedAt: null, generatedByAi: false,
          };
          event.details = { ...chronologyDetails(event),
            issues: ["classification_pending", ...(mentions.length > 1 ? ["multiple_dates"] : [])],
            assertions: mentions.map((item, index) => ({ id: mentions.length === 1 ? id : createHash("sha256").update(JSON.stringify([id, index, item[0]])).digest("hex"),
              source: event.source, date: extractChronologyDate(item[0]), nature: "uncertain", basis: /同日|次日|翌日|当日/u.test(item[0]) ? "relative" : "stated", note: "" })) };
          events.push(event);
        }
      }
    }
  }
  return events;
}
