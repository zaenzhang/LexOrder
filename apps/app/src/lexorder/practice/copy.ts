import { currentLocale } from "@/i18n";
import type { TrialPracticeStepId, TrialPracticeStatus } from "@legalwork/types/lexorder-trial-practice";

const copy = {
  title: ["五步演练", "Five practice actions", "Fünf Übungsschritte"],
  description: ["使用本案合成材料练习。两段可独立进入，完成状态以已保存的产物、核对报告和日历回执为准。", "Practise with this matter’s synthetic material. Both sections can be entered independently. Status comes from saved outputs, reports and calendar receipts.", "Üben Sie mit den synthetischen Materialien dieses Falls. Beide Bereiche sind unabhängig nutzbar. Der Status beruht auf gespeicherten Ergebnissen, Berichten und Kalenderbelegen."],
  materials: ["材料与文书", "Evidence and drafting", "Beweise und Schriftsätze"],
  service: ["送达与期限", "Delivery and deadlines", "Zustellung und Fristen"],
  independent: ["可从任意一项开始；不要求先完成另一段。", "Start with any action; neither section requires the other.", "Beginnen Sie mit einem beliebigen Schritt; die Bereiche sind unabhängig."],
  refresh: ["刷新进度", "Refresh progress", "Fortschritt aktualisieren"],
  loading: ["正在读取本案演练记录…", "Reading this matter’s practice records…", "Übungsnachweise dieses Falls werden geladen…"],
  failure: ["无法读取演练进度，请检查连接后重试。", "Could not read practice progress. Check the connection and retry.", "Der Übungsfortschritt konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut."],
  actionFailure: ["未能打开原事项，请重试。", "Could not open the original item. Please retry.", "Der ursprüngliche Eintrag konnte nicht geöffnet werden. Bitte erneut versuchen."],
  start: ["打开工具", "Open tool", "Werkzeug öffnen"],
  continue: ["继续核对", "Continue review", "Prüfung fortsetzen"],
  again: ["返回工具", "Return to tool", "Zum Werkzeug"],
  result: ["最近结果", "Recent results", "Letzte Ergebnisse"],
  details: ["材料、版本与回执", "Material, versions and receipts", "Material, Versionen und Belege"],
  missing: ["材料不可用", "Material unavailable", "Material nicht verfügbar"],
  checked: ["进度核对时间", "Progress checked", "Fortschritt geprüft"],
  close: ["关闭演练", "Close practice", "Übung schließen"],
  file: ["文件", "File", "Datei"],
  report: ["核引报告", "Citation report", "Zitierbericht"],
  sms: ["短信记录", "SMS record", "SMS-Eintrag"],
  calendar: ["日历回执", "Calendar receipt", "Kalenderbeleg"],
  document: ["正文", "Document", "Dokument"],
  version: ["内容版本", "Content version", "Inhaltsversion"],
  session: ["本案会话", "Matter chat", "Fall-Chat"],
  receipt: ["回执", "Receipt", "Beleg"],
};
const steps: Record<TrialPracticeStepId, [string, string, string]> = {
  evidence: ["整理证据目录", "Organise an evidence catalog", "Beweisverzeichnis erstellen"],
  draft: ["起草文书", "Draft a document", "Schriftsatz entwerfen"],
  cite: ["核对同版引文", "Check citations in the same version", "Zitate derselben Version prüfen"],
  sms: ["核实法院短信", "Review a court SMS", "Gerichts-SMS prüfen"],
  deadline: ["登记本案期限", "Register this matter’s deadline", "Frist dieses Falls eintragen"],
};
const statuses: Record<TrialPracticeStatus, [string, string, string]> = {
  "not-started": ["尚无完成记录", "No completion record", "Kein Abschlussnachweis"],
  done: ["已有对应记录", "Matching record saved", "Zugehöriger Nachweis gespeichert"],
  "needs-review": ["需要核对", "Review needed", "Prüfung erforderlich"],
  unavailable: ["记录读取失败", "Record unavailable", "Nachweis nicht lesbar"],
};
function localized(values: readonly string[]) { return values[currentLocale() === "zh" ? 0 : currentLocale() === "de" ? 2 : 1]; }
export function practiceText(key: keyof typeof copy) { return localized(copy[key]); }
export function practiceStepTitle(id: TrialPracticeStepId) { return localized(steps[id]); }
export function practiceStatusTitle(status: TrialPracticeStatus) { return localized(statuses[status]); }
