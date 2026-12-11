import type { CalendarItem, CalendarOccurrence } from "@legalwork/types/calendar";
import { CalendarDaySchema, CalendarValueSchema } from "@legalwork/types/calendar";
import { currentLocale, t } from "@/i18n";
import { zoneDiffers, zoneName } from "@/lexorder/zone-time";

export type CalendarViewMode = "day" | "week" | "month" | "agenda";

export function calendarValueDay(value: string | null | undefined): string | null {
  const parsed = CalendarValueSchema.safeParse(value);
  if (!parsed.success) return null;
  const day = CalendarDaySchema.safeParse(parsed.data.slice(0, 10));
  return day.success ? day.data : null;
}

// The views place every occurrence on every visible day and re-render often. Creating an
// Intl.DateTimeFormat costs far more than using one, so keep one per locale, zone and options,
// and remember recent conversions (both maps are bounded).
const formatters = new Map<string, Intl.DateTimeFormat>();
export function calendarFormatter(locale: string, options: Intl.DateTimeFormatOptions) {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = formatters.get(key);
  if (!format) {
    if (formatters.size >= 200) formatters.clear();
    format = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, format);
  }
  return format;
}
const conversions = new Map<string, string>();
export function rememberCalendarValue(key: string, compute: () => string) {
  let value = conversions.get(key);
  if (value === undefined) {
    if (conversions.size >= 20000) conversions.clear();
    value = compute();
    conversions.set(key, value);
  }
  return value;
}

export function calendarDay(day: Date) {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

export function shiftDay(day: Date, offset: number) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset);
}

export function calendarRange(anchor: Date, view: CalendarViewMode) {
  const first = view === "week" || view === "day" ? shiftDay(anchor, 0) : new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = view === "agenda" || view === "day" ? first : shiftDay(first, -((first.getDay() + 6) % 7));
  const end = view === "agenda" ? new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1) : shiftDay(start, view === "day" ? 1 : view === "week" ? 7 : 42);
  return { start, end, from: calendarDay(start), to: calendarDay(end) };
}

export function moveCalendar(anchor: Date, view: CalendarViewMode, direction: number) {
  return view === "day" ? shiftDay(anchor, direction) : view === "week" ? shiftDay(anchor, direction * 7) : new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1);
}

function zonedDay(value: string, timeZone: string) {
  // Floating iCalendar times keep their wall-clock date.
  if (value.length <= 19) return value.slice(0, 10);
  return rememberCalendarValue(`day|${timeZone}|${value}`, () => calendarFormatter("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value)));
}

export function occurrenceDay(item: CalendarOccurrence) {
  return item.allDay ? item.start.slice(0, 10) : zonedDay(item.start, item.timeZone);
}

/** iCalendar end dates are exclusive; an event ending at midnight stays on the preceding day. */
export function occursOnDay(item: CalendarOccurrence, day: string) {
  const start = occurrenceDay(item);
  if (day < start) return false;
  const itemEnd = item.end;
  if (!itemEnd || itemEnd <= item.start) return day === start;
  const end = item.allDay ? itemEnd.slice(0, 10) : zonedDay(itemEnd, item.timeZone);
  const midnight = item.allDay || (itemEnd.length === 19 ? itemEnd.slice(11) === "00:00:00" :
    rememberCalendarValue(`clock|${item.timeZone}|${itemEnd}`, () => calendarFormatter("en-GB", { timeZone: item.timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(itemEnd))) === "00:00:00");
  return day < end || (!midnight && day === end) || day === start;
}

export function occursInRange(item: CalendarOccurrence, from: string, to: string) {
  const start = occurrenceDay(item);
  return start < to && (start >= from || occursOnDay(item, from));
}

export function formatCalendarDay(value: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  const locale = currentLocale();
  return rememberCalendarValue(`date|${locale}|${JSON.stringify(options)}|${value.slice(0, 10)}`, () => {
    const [year, month, day] = value.slice(0, 10).split("-").map(Number);
    return calendarFormatter(locale, options).format(new Date(year, month - 1, day));
  });
}

export function occurrenceTime(item: CalendarOccurrence) {
  if (item.allDay) return t("calendar.all_day");
  if (item.start.length === 19) return item.start.slice(11, 16);
  const locale = currentLocale();
  return rememberCalendarValue(`time|${locale}|${item.timeZone}|${item.start}`, () => calendarFormatter(locale, { timeZone: item.timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(item.start)));
}

/** Lexorder: the entry's own clock, e.g. "09:30 北京时间", when the grid shows another zone. */
export function occurrenceOwnTime(item: CalendarOccurrence & { ownTimeZone?: string }) {
  if (item.allDay || !item.ownTimeZone || item.start.length === 19 || !zoneDiffers(item.ownTimeZone, Date.parse(item.start), item.timeZone)) return "";
  return `${occurrenceTime({ ...item, timeZone: item.ownTimeZone })} ${zoneName(item.ownTimeZone)}`;
}

export function occurrenceTimeRange(item: CalendarOccurrence & { ownTimeZone?: string }) {
  const start = occurrenceTime(item), own = occurrenceOwnTime(item);
  const range = item.allDay || !item.end || item.end <= item.start ? start : `${start} – ${occurrenceTime({ ...item, start: item.end })}`;
  return own ? `${range} (${own})` : range;
}

/** Lexorder: hearings are events whose manual source carries a hearing marker; SMS registrations use court-sms:. */
export const HEARING_SOURCE = "hearing:";
export function isHearing(item: Pick<CalendarOccurrence, "kind" | "provenance">) {
  return item.kind === "event" && item.provenance?.kind === "manual" && (item.provenance.source.startsWith("court-sms:") || item.provenance.source.startsWith(HEARING_SOURCE));
}

export function isCompleted(item: CalendarOccurrence) { return item.status === "done" || item.status === "completed"; }
export function isActive(item: CalendarOccurrence) { return !isCompleted(item) && item.status !== "cancelled"; }
export function calendarError(error: unknown) { return error instanceof Error ? error.message : t("calendar.failed"); }

export function calendarKindLabel(kind: CalendarOccurrence["kind"]) {
  const labels = { deadline: t("calendar.deadline"), task: t("calendar.task"), event: t("calendar.event"), journal: t("calendar.journal"), freebusy: t("calendar.freebusy") };
  return labels[kind];
}

export function provenanceLabel(kind: CalendarItem["provenance"]["kind"] | "task") {
  const labels = { manual: t("calendar.manual"), calculated: t("calendar.calculated"), imported: t("calendar.imported"), task: t("calendar.task") };
  return labels[kind];
}

export function deadlineReviewLabel(item: Pick<CalendarOccurrence, "verified" | "provenance">) {
  if (item.verified) return t("calendar.verified");
  if (item.provenance?.kind === "manual" && !item.provenance.reason) return t("calendar.entered_manually");
  return t("calendar.unverified");
}
