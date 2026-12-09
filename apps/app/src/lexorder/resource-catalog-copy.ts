import { currentLocale } from "@/i18n";

const zh = {
  title: "法律资料与来源", scope: "本次资料范围", recommended: "按当前资料地区", all: "查看全部",
  caseScope: "本案法院地、准据法和比较法", personalScope: "常用办案地区", unset: "尚未设置",
  temporary: "本次改选只影响资料列表。", connectedHint: "网站入口不代表已连接；实际检索及全文范围取决于账号授权。",
  loginHint: "北大法宝、威科先行和元典通过官方 MCP 接入。从本行进入集成 → 法律数据库，按提供商要求授权。",
  loginManage: "管理已保存登录", loginSetup: "设置登录", loginReadError: "读取登录状态失败", loginSaved: "已保存登录",
  statutes: "随包法规版本", templates: "文书模板", styles: "文书版式", citation: "核引覆盖",
  bundled: "随软件内置",
  original: "内地法规原文核对（限已收录条文与版本）", format: "仅引文格式识别", unavailable: "暂无核引档案",
  noTemplates: "此范围没有随包文书模板或版式。可单次改选资料地区，或查看全部并选择适用的文书。",
  mainlandDocuments: "以下随包模板和版式适用于中国内地。请核对目标机关和本案适用性。",
  noSources: "此范围尚无已收录的检索来源。", versions: "资料目录版本", checked: "数据库目录登记日期",
  profiles: "引注档案", gaps: "资料覆盖说明", loadError: "资料目录无法读取，请重试。",
};
const en: typeof zh = {
  title: "Legal resources and sources", scope: "Resources for this action", recommended: "Use current scope", all: "View all",
  caseScope: "Matter forum, governing and comparative law", personalScope: "Usual practice region", unset: "Not set",
  temporary: "This selection only changes the resource list.", connectedHint: "A website listing does not mean it is connected. Search and full-text access depend on account rights.",
  loginHint: "Connect PKULaw, Wolters Kluwer China and YuanDian through their official MCP services in Integrations > Legal databases.",
  loginManage: "Manage saved logins", loginSetup: "Set up sign-in", loginReadError: "Could not read saved logins", loginSaved: "Saved logins",
  statutes: "Bundled statute versions", templates: "Document templates", styles: "Document formats", citation: "Citation coverage",
  bundled: "bundled with the app",
  original: "Mainland statute text checks (included provisions and versions)", format: "Citation format recognition only", unavailable: "No citation profile",
  noTemplates: "No bundled templates or formats cover this scope. Choose another region for this action or view all resources.",
  mainlandDocuments: "These bundled templates and formats are for mainland China. Check the recipient authority and suitability for this matter.",
  noSources: "No research sources are registered for this scope.", versions: "Source catalog version", checked: "Database catalog checked on",
  profiles: "Citation profiles", gaps: "Coverage notes", loadError: "The resource catalog could not be loaded. Please retry.",
};
const de: typeof zh = {
  title: "Rechtsquellen und Materialien", scope: "Materialien für diesen Vorgang", recommended: "Aktuellen Bereich verwenden", all: "Alle anzeigen",
  caseScope: "Gerichtsstand, anwendbares Recht und Rechtsvergleich der Akte", personalScope: "Übliche Tätigkeitsregion", unset: "Nicht festgelegt",
  temporary: "Diese Auswahl ändert nur die Materialliste.", connectedHint: "Ein Websiteeintrag bestätigt keine Verbindung. Recherche und Volltextzugriff hängen von den Kontorechten ab.",
  loginHint: "Verbinden Sie PKULaw, Wolters Kluwer China und YuanDian über ihre offiziellen MCP-Dienste unter Integrationen > Rechtsdatenbanken.",
  loginManage: "Gespeicherte Anmeldungen verwalten", loginSetup: "Anmeldung einrichten", loginReadError: "Anmeldungen konnten nicht gelesen werden", loginSaved: "Gespeicherte Anmeldungen",
  statutes: "Mitgelieferte Gesetzesfassungen", templates: "Dokumentvorlagen", styles: "Dokumentformate", citation: "Zitierprüfung",
  bundled: "mit der App geliefert",
  original: "Abgleich chinesischer Gesetzestexte (enthaltene Vorschriften und Fassungen)", format: "Nur Erkennung des Zitierformats", unavailable: "Kein Zitierprofil",
  noTemplates: "Für diesen Bereich gibt es keine mitgelieferten Vorlagen oder Formate. Wählen Sie für diesen Vorgang einen anderen Bereich oder alle Materialien.",
  mainlandDocuments: "Diese Vorlagen und Formate gelten für Festlandchina. Prüfen Sie Empfänger und Eignung für diese Akte.",
  noSources: "Für diesen Bereich sind keine Recherchequellen erfasst.", versions: "Version des Quellenkatalogs", checked: "Datenbankverzeichnis geprüft am",
  profiles: "Zitierprofile", gaps: "Abdeckung", loadError: "Der Materialkatalog konnte nicht geladen werden. Bitte erneut versuchen.",
};
export function resourceCatalogCopy() {
  return currentLocale() === "zh" ? zh : currentLocale() === "de" ? de : en;
}
