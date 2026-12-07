import { currentLocale, type Language } from "@/i18n";
import { LEXORDER_APP_NAME, LEXORDER_APP_NAME_DEV } from "./lexorder-brand";

const permissionAppName = import.meta.env.DEV ? LEXORDER_APP_NAME_DEV : LEXORDER_APP_NAME;

const en = {
  builtInSkillBadge: LEXORDER_APP_NAME,
  serverNotConnected: `${LEXORDER_APP_NAME} server is not connected.`,
  workspaceServerNotConnected: `${LEXORDER_APP_NAME} server is not connected for this workspace.`,
  imageKeySaved: `Saved OPENAI_API_KEY. Agents can use ${LEXORDER_APP_NAME} extension actions for image generation.`,
  serverCannotWritePlugins: `${LEXORDER_APP_NAME} server cannot write plugins for this workspace.`,
  calendarAdd: "Add to project calendar",
  calendarUpdate: "Update project calendar",
  calendarAdded: "Added to project calendar",
  calendarLoadError: "Could not load the project calendar. Try again.",
  microphoneDenied: `macOS denied microphone access. Enable ${permissionAppName} under System Settings → Privacy & Security → Microphone.`,
  microphoneDeniedRestart: `macOS denied microphone access. Enable ${permissionAppName} under System Settings → Privacy & Security → Microphone, then restart.`,
  systemAudioUnavailable: `System audio track unavailable. On macOS 13+ allow Screen & System Audio Recording for ${permissionAppName}; on older systems system audio capture is not supported.`,
  serverStarting: `Starting ${LEXORDER_APP_NAME} server`,
  serverStartFailed: `${LEXORDER_APP_NAME} server did not finish starting. Please restart ${LEXORDER_APP_NAME}.`,
  workspaceConfigTimeout: `${LEXORDER_APP_NAME} could not read the workspace config before the filesystem timed out. This often happens when the folder is still syncing from iCloud Drive or another remote folder. Wait for the folder to finish downloading, move the workspace to a local folder, or try again.`,
  providerAvailability: `Connect to a ${LEXORDER_APP_NAME} server to change provider availability.`,
  customProviderSave: `Connect to a ${LEXORDER_APP_NAME} server to save custom provider settings.`,
  customProviderChange: `Connect to a ${LEXORDER_APP_NAME} server to change custom provider settings.`,
  customProviderEdit: `Connect to a ${LEXORDER_APP_NAME} server to edit custom provider settings.`,
  fetchModels: `Connect to the ${LEXORDER_APP_NAME} service to fetch models.`,
  fetchModelsManual: `Connect to the ${LEXORDER_APP_NAME} service to fetch models, or enter model IDs manually.`,
  notConnected: `${LEXORDER_APP_NAME} is not connected.`,
  legalMemoryDescription: "Optional third-party knowledge index from Eigenwelt Labs. Search your firm's prior matters, precedent, decision records, entities and billing within your permissions.",
};
export type LexorderBrandMessage = keyof typeof en;

const messages: Record<Language, Record<LexorderBrandMessage, string>> = {
  en,
  zh: {
    builtInSkillBadge: "律迹",
    serverNotConnected: "律迹服务尚未连接。",
    workspaceServerNotConnected: "此工作区尚未连接律迹服务。",
    imageKeySaved: "已保存 OPENAI_API_KEY。智能体可使用律迹扩展操作生成图像。",
    serverCannotWritePlugins: "律迹服务无法为此工作区写入插件。",
    calendarAdd: "添加到案件日历",
    calendarUpdate: "更新案件日历",
    calendarAdded: "已添加到案件日历",
    calendarLoadError: "无法加载案件日历，请重试。",
    microphoneDenied: `macOS 已拒绝麦克风访问。请在“系统设置 → 隐私与安全性 → 麦克风”中允许 ${permissionAppName}。`,
    microphoneDeniedRestart: `macOS 已拒绝麦克风访问。请在“系统设置 → 隐私与安全性 → 麦克风”中允许 ${permissionAppName}，然后重新启动应用。`,
    systemAudioUnavailable: `无法获取系统音频。在 macOS 13 及以上版本中，请允许 ${permissionAppName} 使用“屏幕与系统音频录制”；更早的系统版本不支持系统音频采集。`,
    serverStarting: "正在启动律迹服务",
    serverStartFailed: "律迹服务未能完成启动，请重新启动律迹。",
    workspaceConfigTimeout: "文件系统超时，律迹无法读取项目配置。这通常发生在文件夹仍从 iCloud Drive 或其他远程位置同步时。请等待文件夹下载完成，将项目移至本地文件夹，或重试。",
    providerAvailability: "请连接律迹服务后修改提供商可用状态。",
    customProviderSave: "请连接律迹服务后保存自定义提供商设置。",
    customProviderChange: "请连接律迹服务后修改自定义提供商设置。",
    customProviderEdit: "请连接律迹服务后编辑自定义提供商设置。",
    fetchModels: "请连接律迹服务后获取模型。",
    fetchModelsManual: "请连接律迹服务后获取模型，或手动输入模型 ID。",
    notConnected: "律迹尚未连接。",
    legalMemoryDescription: "Eigenwelt Labs 提供的可选第三方知识索引。可在你的权限范围内检索律所过往案件、先例、决策记录、实体和计费信息。",
  },
  de: {
    builtInSkillBadge: LEXORDER_APP_NAME,
    serverNotConnected: `Der ${LEXORDER_APP_NAME}-Server ist nicht verbunden.`,
    workspaceServerNotConnected: `Für diesen Workspace ist kein ${LEXORDER_APP_NAME}-Server verbunden.`,
    imageKeySaved: `OPENAI_API_KEY wurde gespeichert. Agenten können ${LEXORDER_APP_NAME}-Erweiterungsaktionen zur Bilderzeugung verwenden.`,
    serverCannotWritePlugins: `Der ${LEXORDER_APP_NAME}-Server kann für diesen Workspace keine Plugins schreiben.`,
    calendarAdd: "Zum Projektkalender hinzufügen",
    calendarUpdate: "Projektkalender aktualisieren",
    calendarAdded: "Zum Projektkalender hinzugefügt",
    calendarLoadError: "Der Projektkalender konnte nicht geladen werden. Versuchen Sie es erneut.",
    microphoneDenied: `macOS hat den Mikrofonzugriff verweigert. Erlauben Sie ${permissionAppName} unter Systemeinstellungen → Datenschutz & Sicherheit → Mikrofon.`,
    microphoneDeniedRestart: `macOS hat den Mikrofonzugriff verweigert. Erlauben Sie ${permissionAppName} unter Systemeinstellungen → Datenschutz & Sicherheit → Mikrofon und starten Sie die App neu.`,
    systemAudioUnavailable: `Systemaudio ist nicht verfügbar. Erlauben Sie unter macOS 13 oder neuer die Bildschirm- und Systemaudioaufnahme für ${permissionAppName}; ältere Systeme unterstützen die Systemaudioaufnahme nicht.`,
    serverStarting: `${LEXORDER_APP_NAME}-Server wird gestartet`,
    serverStartFailed: `Der ${LEXORDER_APP_NAME}-Server wurde nicht vollständig gestartet. Starten Sie ${LEXORDER_APP_NAME} neu.`,
    workspaceConfigTimeout: `${LEXORDER_APP_NAME} konnte die Workspace-Konfiguration wegen einer Zeitüberschreitung des Dateisystems nicht lesen. Dies kann passieren, wenn der Ordner noch aus iCloud Drive oder einem anderen entfernten Ordner synchronisiert wird. Warten Sie auf den vollständigen Download, verschieben Sie den Workspace in einen lokalen Ordner oder versuchen Sie es erneut.`,
    providerAvailability: `Verbinden Sie einen ${LEXORDER_APP_NAME}-Server, um die Verfügbarkeit des Anbieters zu ändern.`,
    customProviderSave: `Verbinden Sie einen ${LEXORDER_APP_NAME}-Server, um Einstellungen eines eigenen Anbieters zu speichern.`,
    customProviderChange: `Verbinden Sie einen ${LEXORDER_APP_NAME}-Server, um Einstellungen eines eigenen Anbieters zu ändern.`,
    customProviderEdit: `Verbinden Sie einen ${LEXORDER_APP_NAME}-Server, um Einstellungen eines eigenen Anbieters zu bearbeiten.`,
    fetchModels: `Verbinden Sie den ${LEXORDER_APP_NAME}-Dienst, um Modelle abzurufen.`,
    fetchModelsManual: `Verbinden Sie den ${LEXORDER_APP_NAME}-Dienst, um Modelle abzurufen, oder geben Sie Modell-IDs manuell ein.`,
    notConnected: `${LEXORDER_APP_NAME} ist nicht verbunden.`,
    legalMemoryDescription: "Optionaler Wissensindex des Drittanbieters Eigenwelt Labs. Durchsuchen Sie frühere Mandate, Präzedenzfälle, Entscheidungsdokumentationen, Entitäten und Abrechnungen Ihrer Kanzlei im Rahmen Ihrer Berechtigungen.",
  },
};

export function lexorderBrandText(key: LexorderBrandMessage, language: Language = currentLocale()): string {
  return messages[language][key];
}
