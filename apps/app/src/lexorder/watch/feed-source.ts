import type { MatterFeedEvent } from "@legalwork/types/lexorder-watch";
import { currentLocale } from "@/i18n";
import { zoneName } from "../zone-time";

export function scopedFeedSource(event: MatterFeedEvent, workspaceId: string) {
  const source = event.source;
  if (!source || event.workspaceId !== workspaceId || source.workspaceId !== workspaceId) return null;
  if (source.kind === "calendar" ? event.kind !== "calendar" && event.kind !== "deadline" : event.kind !== source.kind) return null;
  return source;
}

export function feedExternalLinks(links: readonly string[]) {
  return [...new Set(links)].filter(value => {
    try { const url = new URL(value); return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password; }
    catch { return false; }
  });
}

export function formatFeedTime(value: string, timeZone?: string | null): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Intl.DateTimeFormat(currentLocale(), { timeZone: "UTC", dateStyle: "medium" }).format(new Date(value + "T00:00:00Z"));
  if (!/(?:Z|T.*[+-]\d{2}:\d{2})$/i.test(value) || !timeZone) return value.replace("T", " ").replace(/Z$/i, " UTC");
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return value;
  // Lexorder: name the zone as the calendar does (北京时间), not as GMT+8.
  try { return `${new Intl.DateTimeFormat(currentLocale(), { timeZone, year: "numeric", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit" }).format(instant)} ${zoneName(timeZone)}`; }
  catch { return value.replace("T", " "); }
}

const zh = { sms: "查看短信原文", hearing: "查看开庭候选", deadline: "查看期限候选", calendar: "查看日历事项", service: "查看送达记录",
  legal: "查看案件法域", unavailable: "原记录当前不可用，请刷新动态后核对。", legacy: "这条动态当前没有可打开的原记录位置。", details: "查看依据详情",
  noTime: "未记录时间", sourceZone: "案件时区未确定；时间保留来源记录的时区。", external: "打开外部来源", close: "关闭来源", opening: "正在打开原记录…" };
const en: Record<keyof typeof zh, string> = { sms: "View original SMS", hearing: "View hearing candidate", deadline: "View deadline candidate", calendar: "View calendar item", service: "View service record",
  legal: "View case legal context", unavailable: "The original record is unavailable. Refresh the feed and check.", legacy: "This event currently has no original record location that can be opened.", details: "View basis details",
  noTime: "No time recorded", sourceZone: "The case time zone is unknown; times retain the source record’s zone.", external: "Open external source", close: "Close source", opening: "Opening original record…" };
const de: Record<keyof typeof zh, string> = { sms: "Original-SMS anzeigen", hearing: "Terminvorschlag anzeigen", deadline: "Fristvorschlag anzeigen", calendar: "Kalendereintrag anzeigen", service: "Zustellungsnachweis anzeigen",
  legal: "Rechtskontext des Falls anzeigen", unavailable: "Der Originaleintrag ist nicht verfügbar. Aktivitäten aktualisieren und prüfen.", legacy: "Für diese Aktivität ist derzeit keine Originalfundstelle verfügbar, die geöffnet werden kann.", details: "Grundlagen anzeigen",
  noTime: "Keine Zeit erfasst", sourceZone: "Die Zeitzone des Falls ist unbekannt; Zeiten behalten die Zeitzone des Quelleintrags.", external: "Externe Quelle öffnen", close: "Quelle schließen", opening: "Originaleintrag wird geöffnet…" };
export const feedCopy = () => ({ zh, en, de })[currentLocale()];
