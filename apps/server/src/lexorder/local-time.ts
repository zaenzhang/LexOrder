export const DEFAULT_TIME_ZONE = "Asia/Shanghai";

export function isUsableTimeZone(timeZone: string): boolean {
  try { new Intl.DateTimeFormat("zh-CN", { timeZone }); return true; } catch { return false; }
}

function parts(value: string | Date, timeZone: string) {
  const zone = isUsableTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  const found = Object.fromEntries(new Intl.DateTimeFormat("zh-CN", {
    timeZone: zone, year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value)).map(part => [part.type, part.value]));
  return { zone, year: found.year, month: found.month, day: found.day, hour: found.hour, minute: found.minute };
}

/** "2026年12月10日 02:16（北京时间）"; other zones are named by their zone id. */
export function formatLocalDateTime(value: string | Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const p = parts(value, timeZone);
  return `${p.year}年${p.month}月${p.day}日 ${p.hour}:${p.minute}（${p.zone === DEFAULT_TIME_ZONE ? "北京时间" : p.zone}）`;
}

/** "20261210" for file names. */
export function compactLocalDate(value: string | Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const p = parts(value, timeZone);
  return `${p.year}${p.month.padStart(2, "0")}${p.day.padStart(2, "0")}`;
}
