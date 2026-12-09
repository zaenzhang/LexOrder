import { currentLocale } from "@/i18n";

const copy = {
  welcome: ["开始使用律迹", "Welcome to Lexorder", "Willkommen bei Lexorder"],
  welcomeHint: ["先设置模型、常用办案地区和文书编辑器。没有模型密钥或 Office，也能使用合成案件练习证据编排等工具。", "Set up a model, your usual practice region and a document editor. You can try deterministic tools with the synthetic matter without a model key or Office.", "Richten Sie Modell, übliche Tätigkeitsregion und Dokumenteditor ein. Deterministische Werkzeuge lassen sich im synthetischen Fall auch ohne Modellschlüssel oder Office nutzen."],
  start: ["开始首次设置", "Start setup", "Einrichtung starten"],
  reopen: ["打开演练案件", "Open practice matter", "Übungsfall öffnen"],
  reopenHint: ["打开本机已有的可写练习副本；首次打开才创建。材料均为合成数据，保留你上次的修改和删除。", "Open your existing writable practice copy, creating it only on the first visit. All material is synthetic; your edits and deletions are preserved.", "Öffnen Sie Ihre beschreibbare Übungskopie. Sie wird nur beim ersten Aufruf erstellt. Alle Daten sind synthetisch; Änderungen und Löschungen bleiben erhalten."],
  setupAgain: ["重新检查首次设置", "Review setup", "Einrichtung prüfen"],
  setupMenu: ["首次设置", "Initial setup", "Ersteinrichtung"],
  practice: ["打开五步演练", "Open five practice actions", "Fünf Übungsschritte öffnen"],
  setupPractice: ["设置并打开五步演练", "Set up and open practice", "Einrichten und Übung öffnen"],
  practiceHint: ["主动打开独立的五项练习：证据目录、文书、同版核引、法院短信和期限登记。旧用户直接复用演练案；首次用户先完成或跳过三步设置，再核对实际权限。", "Open five independent practice actions: evidence catalog, drafting, citations in the same version, court SMS and deadline registration. Returning users reuse their practice matter; first-time users complete or skip setup and review actual permissions first.", "Öffnen Sie fünf unabhängige Übungen: Beweisverzeichnis, Schriftsatz, Zitate derselben Version, Gerichts-SMS und Fristeintrag. Bestehende Nutzer öffnen ihren Übungsfall; neue Nutzer richten zuerst die App ein und prüfen die tatsächlichen Berechtigungen."],
  ownMatter: ["使用自己的案件", "Use your own matter", "Eigenen Fall verwenden"],
  preparing: ["正在准备练习案件…", "Preparing practice matter…", "Übungsfall wird vorbereitet…"],
  preparingHint: ["正在复制合成材料并启动案件引擎，请稍候。", "Copying the synthetic material and starting the matter engine. Please wait.", "Die synthetischen Unterlagen werden kopiert und die Fall-Engine gestartet. Bitte warten."],
  preparingSlow: ["首次准备需要约半分钟，请不要关闭窗口。", "First-time preparation takes about half a minute. Please keep the window open.", "Die erste Vorbereitung dauert etwa eine halbe Minute. Bitte lassen Sie das Fenster geöffnet."],
  model: ["连接模型", "Connect a model", "Modell verbinden"],
  modelHint: ["选择模型供应商，在原有授权窗口填写自己的凭据。材料是否发送及发送到哪里，取决于你选择的模型和操作。", "Choose a provider and enter your credentials in its connection dialog. Your selected model and actions determine where material is sent.", "Wählen Sie einen Anbieter und geben Sie Ihre Zugangsdaten im Verbindungsdialog ein. Modell und Aktion bestimmen, wohin Inhalte gesendet werden."],
  provider: ["模型供应商", "Model provider", "Modellanbieter"],
  otherProvider: ["其他供应商或本地模型", "Other provider or local model", "Anderer Anbieter oder lokales Modell"],
  connect: ["打开模型配置", "Open model setup", "Modelleinrichtung öffnen"],
  providerSaved: ["已保存模型连接。是否可用仍以模型列表和实际请求结果为准。", "A model connection is saved. Availability depends on the model list and actual request results.", "Eine Modellverbindung ist gespeichert. Die Verfügbarkeit ergibt sich aus der Modellliste und tatsächlichen Anfragen."],
  providerNone: ["尚未保存模型连接。可稍后在「设置 → AI 提供商」连接。", "No model connection is saved. You can connect later in Settings → AI Providers.", "Keine Modellverbindung gespeichert. Die Verbindung kann später unter Einstellungen → KI-Anbieter erfolgen."],
  providerWaiting: ["案件引擎尚未就绪。可以稍后配置模型，进入案件后从原入口重试。", "The matter engine is not ready yet. You can configure a model later and retry from the matter.", "Die Fall-Engine ist noch nicht bereit. Sie können das Modell später im Fall einrichten."],
  later: ["稍后配置", "Set up later", "Später einrichten"],
  next: ["继续", "Continue", "Weiter"],
  back: ["上一步", "Back", "Zurück"],
  cancel: ["取消设置", "Cancel setup", "Einrichtung abbrechen"],
  region: ["常用办案地区", "Usual practice region", "Übliche Tätigkeitsregion"],
  regionHint: ["用于无案时的资料推荐。已有案件保持自己的法院地和准据法，内地练习案也不会改变你的个人选择。", "Used for resource suggestions outside a matter. Existing matters keep their own forum and governing law; the mainland practice matter does not change your personal choice.", "Dient Ressourcenempfehlungen außerhalb eines Falls. Bestehende Fälle behalten Gerichtsort und anwendbares Recht; der chinesische Übungsfall ändert Ihre Auswahl nicht."],
  saveRegion: ["保存并继续", "Save and continue", "Speichern und weiter"],
  discardRegion: ["放弃更改，继续", "Discard the change and continue", "Änderung verwerfen und weiter"],
  keepRegion: ["保留当前设置，继续", "Keep current setting and continue", "Aktuelle Einstellung behalten und weiter"],
  office: ["选择 WPS 或 Word", "Choose WPS or Word", "WPS oder Word wählen"],
  officeHint: ["选择只记录本机的编辑器偏好。安装加载项和连接文档需要分别完成；没有编辑器也能进入练习案件。", "This choice saves a preference on this device. Add-in installation and document connection are separate steps. You can enter the practice matter without an editor.", "Die Auswahl speichert eine Gerätepräferenz. Add-in-Installation und Dokumentverbindung sind separate Schritte. Der Übungsfall ist auch ohne Editor verfügbar."],
  editor: ["文书编辑器", "Document editor", "Dokumenteditor"],
  wpsHint: ["WPS：此处未检测安装状态。可在项目文件菜单的「打开方式 → WPS」检查本机支持。WPS 内的加载项需另行部署，此处不能自动安装或验证连接。", "WPS: installation is not checked here. Check Open with → WPS in a project file menu for device support. The WPS add-in requires separate deployment; this screen cannot install it or verify its connection.", "WPS: Der Installationsstatus wird hier nicht geprüft. Prüfen Sie Öffnen mit → WPS im Projektdateimenü. Das WPS-Add-in muss separat bereitgestellt werden; dieser Bildschirm installiert es nicht und prüft keine Verbindung."],
  wordMissing: ["未检测到可安装加载项的 Word；仍可继续，稍后在桌面端的 Office 加载项设置中重试。", "No Word installation supporting add-in setup was detected. Continue and retry later in the desktop Office Add-ins settings.", "Keine Word-Installation mit unterstützter Add-in-Einrichtung erkannt. Sie können fortfahren und es später in den Desktop-Einstellungen erneut versuchen."],
  statusUnknown: ["无法读取本机 Office 安装状态。可稍后在「设置 → Office 加载项」重试。", "Could not read the Office installation status. Retry later in Settings → Office Add-ins.", "Der Office-Installationsstatus konnte nicht gelesen werden. Versuchen Sie es später unter Einstellungen → Office-Add-ins erneut."],
  checking: ["正在读取本机 Office 状态…", "Checking Office on this device…", "Office-Status wird geprüft…"],
  connectionUnknown: ["当前文档连接：未验证。请在 Word 或 WPS 中打开加载项并选择同一案件，再核对连接和文档版本。", "Current document connection: unverified. Open the add-in in Word or WPS, choose the same matter and check its connection and document version.", "Aktuelle Dokumentverbindung: ungeprüft. Öffnen Sie das Add-in in Word oder WPS, wählen Sie denselben Fall und prüfen Sie Verbindung und Dokumentversion."],
  bundleReady: ["安装包内加载项：已提供", "Bundled add-in: available", "Mitgeliefertes Add-in: vorhanden"],
  bundleMissing: ["安装包内加载项：未就绪", "Bundled add-in: not ready", "Mitgeliefertes Add-in: nicht bereit"],
  listenerReady: ["本机连接服务：正在运行", "Local connection service: running", "Lokaler Verbindungsdienst: aktiv"],
  listenerStopped: ["本机连接服务：未运行", "Local connection service: not running", "Lokaler Verbindungsdienst: nicht aktiv"],
};

export function setupText(key: keyof typeof copy) {
  return copy[key][currentLocale() === "zh" ? 0 : currentLocale() === "de" ? 2 : 1];
}

export type PreferredOfficeEditor = "wps" | "word" | null;
