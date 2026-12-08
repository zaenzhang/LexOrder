import { currentLocale } from "@/i18n";

const zh = {
  action: "同步这一项", title: "同步已登记事项", description: "选择企业应用，核对本案已保存的事项和平台目标，再明确确认。配置和预览均不会同步。",
  configure: "配置企业应用", preview: "预览这一项", back: "返回日历事项", backToSync: "返回同步并刷新设置", checking: "正在核对已保存事项…",
  changed: "所选事项已更改，请关闭并重新打开日历事项，核对保存内容后再同步。",
  needsConfig: "此平台尚未配置或启用。先配置企业应用，返回后再预览同一条日历事项。",
  readOnly: "当前连接没有配置或同步权限。", unsaved: "请先保存日历修改，再同步这一项。",
  receipt: "本事项的上次同步回执", configuration: "这里使用集成中的同一份企业应用设置。返回后会重新读取设置，并核对原事项版本；保存设置不会自动同步。",
  loadFailed: "读取企业应用设置失败，请重试。", retry: "重试", unsupported: "此平台当前不支持待办或日程同步。",
  messagesTitle: "从已连接的应用导入材料", messagesDescription: "选择已连接且获准读取的消息来源，预览后明确保存到本案。这里不会发送消息、待办或日历事项。",
  noMessageSources: "尚无已连接且支持读取群消息的企业应用。可到「设置 → 集成 → 通信 → 飞书 → 企业应用」配置并测试连接。钉钉和企业微信当前不提供群消息读取。",
  itemUnavailable: "所选事项不在该平台未来三十天的同步范围内，请返回核对事项和平台设置。",
  destination: "数据去向", sentFields: "仅发送本案名称、所选事项的标题、时间、时区、登记说明和指定人员编号，不上传案件文件。",
};
const en: typeof zh = {
  action: "Sync this item", title: "Sync a saved calendar item", description: "Choose an enterprise app, review this matter's saved item and destination, then confirm. Setup and preview do not sync anything.",
  configure: "Configure enterprise app", preview: "Preview this item", back: "Return to calendar item", backToSync: "Return to sync and refresh settings", checking: "Checking the saved item…",
  changed: "This item has changed. Close and reopen the calendar item, review its saved content, then sync again.",
  needsConfig: "This platform is not configured or enabled. Set up the enterprise app, then return to preview this same calendar item.",
  readOnly: "This connection cannot configure or sync enterprise apps.", unsaved: "Save your calendar changes before syncing this item.",
  receipt: "Last sync receipt for this item", configuration: "This is the same enterprise app setup used in Integrations. Returning reloads settings and checks the original item version. Saving settings does not start a sync.",
  loadFailed: "Could not read enterprise app settings. Try again.", retry: "Try again", unsupported: "This platform currently supports neither task nor calendar sync.",
  messagesTitle: "Import materials from connected apps", messagesDescription: "Choose a connected, authorized message source, preview it, then explicitly save it to this matter. This screen sends no messages, tasks or calendar items.",
  noMessageSources: "No connected enterprise app currently supports reading group messages. Set up and test Feishu under Settings > Integrations > Communication > Feishu > Enterprise app. The current DingTalk and WeCom adapters do not read group messages.",
  itemUnavailable: "This item is outside this platform's next-30-day sync scope. Return and check the item and platform settings.",
  destination: "Data destination", sentFields: "Only the matter name, selected item title, time, time zone, registration notes and specified member IDs are sent. Matter files are not uploaded.",
};
const de: typeof zh = {
  action: "Diesen Eintrag synchronisieren", title: "Gespeicherten Kalendereintrag synchronisieren", description: "Unternehmens-App auswählen, den gespeicherten Eintrag dieser Akte und das Ziel prüfen und dann bestätigen. Einrichtung und Vorschau starten keine Synchronisierung.",
  configure: "Unternehmens-App einrichten", preview: "Vorschau dieses Eintrags", back: "Zurück zum Kalendereintrag", backToSync: "Zurück zur Synchronisierung und Einstellungen laden", checking: "Gespeicherten Eintrag prüfen…",
  changed: "Dieser Eintrag wurde geändert. Schließen und öffnen Sie ihn erneut, prüfen Sie den gespeicherten Inhalt und synchronisieren Sie dann erneut.",
  needsConfig: "Diese Plattform ist noch nicht eingerichtet oder aktiviert. Richten Sie die Unternehmens-App ein und kehren Sie zur Vorschau desselben Eintrags zurück.",
  readOnly: "Diese Verbindung darf Unternehmens-Apps weder einrichten noch synchronisieren.", unsaved: "Speichern Sie die Kalenderänderungen vor der Synchronisierung.",
  receipt: "Letzter Synchronisierungsbeleg dieses Eintrags", configuration: "Dies sind dieselben Einstellungen der Unternehmens-App wie unter Integrationen. Bei der Rückkehr werden Einstellungen und die Version des ursprünglichen Eintrags geprüft. Speichern startet keine Synchronisierung.",
  loadFailed: "Die Einstellungen der Unternehmens-App konnten nicht geladen werden. Versuchen Sie es erneut.", retry: "Erneut versuchen", unsupported: "Diese Plattform unterstützt derzeit weder Aufgaben- noch Kalendersynchronisierung.",
  messagesTitle: "Unterlagen aus verbundenen Apps importieren", messagesDescription: "Eine verbundene und freigegebene Nachrichtenquelle auswählen, die Vorschau prüfen und ausdrücklich in dieser Akte speichern. Hier werden keine Nachrichten, Aufgaben oder Kalendereinträge gesendet.",
  noMessageSources: "Keine verbundene Unternehmens-App unterstützt derzeit das Lesen von Gruppennachrichten. Feishu unter Einstellungen > Integrationen > Kommunikation > Feishu > Unternehmens-App einrichten und testen. Die aktuellen DingTalk- und WeCom-Adapter lesen keine Gruppennachrichten.",
  itemUnavailable: "Dieser Eintrag liegt außerhalb des Synchronisierungsumfangs dieser Plattform für die nächsten 30 Tage. Prüfen Sie den Eintrag und die Plattform-Einstellungen.",
  destination: "Datenziel", sentFields: "Gesendet werden nur Aktenname, Titel des ausgewählten Eintrags, Zeit, Zeitzone, Registrierungshinweise und angegebene Mitglieds-IDs. Aktendateien werden nicht hochgeladen.",
};

export function calendarSyncCopy() {
  return currentLocale() === "zh" ? zh : currentLocale() === "de" ? de : en;
}
