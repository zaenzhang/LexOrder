import { currentLocale } from "@/i18n";

const zh = {
  caseSync: "案件同步", shipping: "快递查询", litigation: "涉诉查询", mail: "邮箱账号",
  downloads: "下载与离线导入", resources: "法律资料", advanced: "高级设置",
  chooseCase: "请选择案件以读取按案引擎状态。", group: "群提醒", application: "企业应用",
  confirmLogin: "确认当前登录网站",
};
const en: typeof zh = {
  caseSync: "Matter sync", shipping: "Delivery tracking", litigation: "Litigation monitoring", mail: "Email accounts",
  downloads: "Downloads and offline import", resources: "Legal resources", advanced: "Advanced settings",
  chooseCase: "Choose a matter to read its engine status.", group: "Group reminders", application: "Enterprise app",
  confirmLogin: "Confirm the current sign-in website",
};
const de: typeof zh = {
  caseSync: "Aktensynchronisierung", shipping: "Sendungsverfolgung", litigation: "Verfahrensmonitoring", mail: "E-Mail-Konten",
  downloads: "Downloads und Offlineimport", resources: "Rechtsmaterialien", advanced: "Erweiterte Einstellungen",
  chooseCase: "Wählen Sie eine Akte, um ihren Engine-Status zu lesen.", group: "Gruppenerinnerungen", application: "Unternehmens-App",
  confirmLogin: "Aktuelle Anmeldewebsite bestätigen",
};
export function lexorderSettingsCopy() {
  return currentLocale() === "zh" ? zh : currentLocale() === "de" ? de : en;
}
