import { currentLocale } from "@/i18n";
import type { CaseTool } from "./case-tools";

type ToolCopy = Record<CaseTool, { title: string; description: string }>;
const tools: Record<"zh" | "en" | "de", ToolCopy> = {
  zh: {
    evidence: { title: "整理证据目录", description: "编排材料，导出目录和 PDF 合订本" },
    chronology: { title: "生成事实时间线", description: "对照出处整理事件，导出大事记" },
    redaction: { title: "材料脱敏", description: "核对个人信息，生成统一代称副本" },
    draft: { title: "起草法律文书", description: "选择模板和版式，保存本案草稿" },
    cite: { title: "核对文书引文", description: "对照原文与法源，保留各版核引和判断" },
    sms: { title: "整理法院短信", description: "核实来源和日期，登记本案日历" },
    review: { title: "表格审阅", description: "对照每份材料及其来源逐项审阅" },
  },
  en: {
    evidence: { title: "Prepare evidence catalog", description: "Order materials and export a catalog and combined PDF" },
    chronology: { title: "Build factual chronology", description: "Review events against sources and export a chronology" },
    redaction: { title: "Redact materials", description: "Review personal data and create consistently named copies" },
    draft: { title: "Draft legal document", description: "Choose a template and style, then save a matter draft" },
    cite: { title: "Check document citations", description: "Compare document and sources, retaining each check and decision" },
    sms: { title: "Review court SMS", description: "Verify sources and dates, then register matter calendar items" },
    review: { title: "Tabular Review", description: "Review each document alongside its sources" },
  },
  de: {
    evidence: { title: "Beweisverzeichnis erstellen", description: "Unterlagen ordnen und Verzeichnis sowie Sammel-PDF exportieren" },
    chronology: { title: "Sachverhaltschronologie erstellen", description: "Ereignisse mit Quellen abgleichen und Chronologie exportieren" },
    redaction: { title: "Unterlagen anonymisieren", description: "Personenangaben prüfen und einheitlich benannte Kopien erstellen" },
    draft: { title: "Rechtsdokument entwerfen", description: "Vorlage und Format wählen und einen Aktenentwurf speichern" },
    cite: { title: "Zitate im Dokument prüfen", description: "Dokument und Quellen vergleichen, Prüfungen und Entscheidungen behalten" },
    sms: { title: "Gerichts-SMS prüfen", description: "Quellen und Termine prüfen und im Aktenkalender eintragen" },
    review: { title: "Tabellarische Prüfung", description: "Jede Unterlage zusammen mit ihren Quellen prüfen" },
  },
};

const navigation = {
  zh: { facts: "事实与证据", drafting: "起草与核对", deadlines: "送达与期限", previous: "上一组任务", next: "下一组任务" },
  en: { facts: "Facts and evidence", drafting: "Drafting and review", deadlines: "Service and deadlines", previous: "Previous actions", next: "Next actions" },
  de: { facts: "Sachverhalt und Beweise", drafting: "Entwurf und Prüfung", deadlines: "Zustellung und Fristen", previous: "Vorherige Aktionen", next: "Nächste Aktionen" },
};

export function caseToolCopy(tool: CaseTool) { return tools[currentLocale()][tool]; }
export function caseToolNavigationCopy() { return navigation[currentLocale()]; }
