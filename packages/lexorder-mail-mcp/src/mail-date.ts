export type MailDateStatus = "parsed" | "timezone_unknown" | "unparsed" | "missing";
export type MailDateInfo = { dateText: string; dateStatus: MailDateStatus; date?: string };

const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const weekdays = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** Parse only an explicit zone from the source header; never use the host's local zone. */
export function parseMailDate(dateText: string, duplicate = false): MailDateInfo {
  const raw = dateText.replace(/\r?\n[ \t]+/g, " ").trim();
  if (!raw) return { dateText, dateStatus: "missing" };
  const explicitZone = /(?:[+-]\d{2}:?\d{2}|Z|UT|GMT)(?:[ \t]*\([^\r\n]*\))?$/i.test(raw);
  const unknown: MailDateInfo = { dateText, dateStatus: explicitZone ? "unparsed" : "timezone_unknown" };
  if (duplicate || raw.length > 256 || /[\r\n]/.test(raw)) return { ...unknown, dateStatus: "unparsed" };
  const match = /^(?:(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[ \t]*,[ \t]*)?(\d{1,2})[ \t]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[ \t]+(\d{4})[ \t]+(\d{2}):(\d{2})(?::(\d{2}))?[ \t]+([+-]\d{4}|UT|GMT)$/i.exec(raw);
  if (!match) return unknown;
  const day = Number(match[2]), month = months.indexOf((match[3] ?? "").toLowerCase());
  const year = Number(match[4]), hour = Number(match[5]), minute = Number(match[6]), second = Number(match[7] ?? "0");
  const zone = (match[8] ?? "").toUpperCase();
  if (year < 1900 || month < 0 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return unknown;
  let offset = 0;
  if (zone !== "UT" && zone !== "GMT") {
    const zoneHour = Number(zone.slice(1, 3)), zoneMinute = Number(zone.slice(3, 5));
    if (zoneHour > 23 || zoneMinute > 59) return unknown;
    offset = (zone.startsWith("-") ? -1 : 1) * (zoneHour * 60 + zoneMinute);
  }
  const wall = new Date(Date.UTC(year, month, day, hour, minute, second));
  if (wall.getUTCFullYear() !== year || wall.getUTCMonth() !== month || wall.getUTCDate() !== day
    || match[1] && weekdays[wall.getUTCDay()] !== match[1].toLowerCase()) return unknown;
  const instant = new Date(wall.getTime() - offset * 60_000);
  if (instant.getUTCFullYear() < 0 || instant.getUTCFullYear() > 9999) return unknown;
  // RFC 5322 -0000 still gives a UTC instant; it does not identify the sender's local zone.
  return { dateText, dateStatus: "parsed", date: instant.toISOString() };
}

/** Retain the source Date field (including folded lines); IMAP envelope.date is not source evidence. */
export function readMailDate(raw: Uint8Array): MailDateInfo {
  const bytes = Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
  const values: string[] = [];
  let cursor = 0, current = -1;
  while (cursor < bytes.length) {
    const lineFeed = bytes.indexOf(10, cursor);
    const end = lineFeed < 0 ? bytes.length : lineFeed;
    const line = bytes.subarray(cursor, end > cursor && bytes[end - 1] === 13 ? end - 1 : end).toString("latin1");
    cursor = lineFeed < 0 ? bytes.length : end + 1;
    if (!line) break;
    if (/^[ \t]/.test(line)) {
      if (current >= 0) values[current] += "\r\n" + line;
      continue;
    }
    const match = /^Date:[ \t]*(.*)$/i.exec(line);
    current = match ? values.push(match[1] ?? "") - 1 : -1;
  }
  return parseMailDate(values.join("\r\nDate: "), values.length > 1);
}

export function mailDateNote(info: MailDateInfo): string | undefined {
  if (info.dateStatus === "parsed") return undefined;
  if (info.dateStatus === "timezone_unknown") return "时区未知：原邮件头未提供可确定的时区，保留原文时间，不推定 UTC 或本机时区。";
  if (info.dateStatus === "missing") return "时间待核：原邮件未提供 Date 邮件头，不使用收信时间或导入时间代替。";
  return "时间待核：原邮件头时间无法可靠解析，保留原文，不作为确定的绝对时间。";
}
