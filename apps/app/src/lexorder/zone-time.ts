import { currentLocale, t } from "@/i18n";

export const viewerTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const wallClock = (timeZone: string, instant: number) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instant);

/** True when a zone shows another clock than this computer at that instant (Asia/Hong_Kong and Asia/Shanghai do not differ). */
export function zoneDiffers(timeZone: string, instant = Date.now(), shownZone = viewerTimeZone()) {
  // A zone still being typed is not a zone yet.
  try { return wallClock(timeZone, instant) !== wallClock(shownZone, instant); } catch { return false; }
}

/** 北京时间 for mainland matters, the locale's own zone name elsewhere. */
export function zoneName(timeZone: string) {
  if (timeZone === "Asia/Shanghai") return t("calendar.beijing_time");
  return new Intl.DateTimeFormat(currentLocale(), { timeZone, timeZoneName: "long" }).formatToParts(Date.now())
    .find(part => part.type === "timeZoneName")?.value ?? timeZone;
}
