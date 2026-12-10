// Native application menu: template installation, the macOS/system menu
// actions that forward into the renderer (chat windows, settings, updates,
// sidebar, zoom),
// and Windows/Linux menu-bar visibility. Extracted from main.mjs as a
// factory (createRuntimeManager pattern); the NATIVE_MENU_* channels are
// consumed by the preload bridge.
import { BrowserWindow, Menu } from "electron";

const NATIVE_MENU_OPEN_SETTINGS_EVENT = "legalwork:native-menu:open-settings";
const NATIVE_MENU_OPEN_SESSION_WINDOW_EVENT = "legalwork:native-menu:open-session-window";
const NATIVE_MENU_TOGGLE_SIDEBAR_EVENT = "legalwork:native-menu:toggle-sidebar";
const NATIVE_MENU_CHECK_UPDATES_EVENT = "legalwork:native-menu:check-updates";
const NATIVE_MENU_ZOOM_EVENT = "legalwork:native-menu:zoom";
const NATIVE_MENU_SELECT_TAB_EVENT = "legalwork:native-menu:select-tab";

// The main process cannot import the renderer's locale files, so the menu
// carries its own small table. Roles get explicit labels so every item matches
// the interface language instead of the operating system's.
const MENU_LABELS = {
  zh: {
    file: "文件", edit: "编辑", view: "视图", window: "窗口", help: "帮助", speech: "语音",
    openChatWindow: "在新窗口打开对话", settings: "设置", settingsDots: "设置…", checkUpdates: "检查更新…",
    collectLogs: "收集支持日志…", selectTab: "切换标签页", tab: (n) => `标签页 ${n}`, lastTab: "最后一个标签页",
    toggleSidebar: "显示或隐藏侧边栏", actualSize: "实际大小", zoomIn: "放大", zoomOut: "缩小",
    roles: {
      about: "关于", services: "服务", hide: "隐藏", hideOthers: "隐藏其他", unhide: "全部显示", quit: "退出",
      close: "关闭", undo: "撤销", redo: "重做", cut: "剪切", copy: "复制", paste: "粘贴",
      pasteAndMatchStyle: "粘贴并匹配样式", delete: "删除", selectAll: "全选", startSpeaking: "开始朗读",
      stopSpeaking: "停止朗读", reload: "重新加载", forceReload: "强制重新加载", toggleDevTools: "开发者工具",
      togglefullscreen: "切换全屏", minimize: "最小化", zoom: "缩放", front: "全部置于前面", window: "窗口",
    },
  },
  en: {
    file: "File", edit: "Edit", view: "View", window: "Window", help: "Help", speech: "Speech",
    openChatWindow: "Open Chat in New Window", settings: "Settings", settingsDots: "Settings...",
    checkUpdates: "Check for Updates...", collectLogs: "Collect Support Logs...", selectTab: "Select Tab",
    tab: (n) => `Tab ${n}`, lastTab: "Last Tab", toggleSidebar: "Toggle Sidebar", actualSize: "Actual Size",
    zoomIn: "Zoom In", zoomOut: "Zoom Out",
    roles: {
      about: "About", services: "Services", hide: "Hide", hideOthers: "Hide Others", unhide: "Show All",
      quit: "Quit", close: "Close", undo: "Undo", redo: "Redo", cut: "Cut", copy: "Copy", paste: "Paste",
      pasteAndMatchStyle: "Paste and Match Style", delete: "Delete", selectAll: "Select All",
      startSpeaking: "Start Speaking", stopSpeaking: "Stop Speaking", reload: "Reload",
      forceReload: "Force Reload", toggleDevTools: "Toggle Developer Tools",
      togglefullscreen: "Toggle Full Screen", minimize: "Minimize", zoom: "Zoom", front: "Bring All to Front",
      window: "Window",
    },
  },
  de: {
    file: "Datei", edit: "Bearbeiten", view: "Ansicht", window: "Fenster", help: "Hilfe", speech: "Sprache",
    openChatWindow: "Chat in neuem Fenster öffnen", settings: "Einstellungen", settingsDots: "Einstellungen…",
    checkUpdates: "Nach Updates suchen…", collectLogs: "Support-Protokolle sammeln…", selectTab: "Tab auswählen",
    tab: (n) => `Tab ${n}`, lastTab: "Letzter Tab", toggleSidebar: "Seitenleiste ein-/ausblenden",
    actualSize: "Tatsächliche Größe", zoomIn: "Vergrößern", zoomOut: "Verkleinern",
    roles: {
      about: "Über", services: "Dienste", hide: "Ausblenden", hideOthers: "Andere ausblenden",
      unhide: "Alle einblenden", quit: "Beenden", close: "Schließen", undo: "Widerrufen", redo: "Wiederholen",
      cut: "Ausschneiden", copy: "Kopieren", paste: "Einfügen", pasteAndMatchStyle: "Einfügen und Stil anpassen",
      delete: "Löschen", selectAll: "Alles auswählen", startSpeaking: "Sprachausgabe starten",
      stopSpeaking: "Sprachausgabe stoppen", reload: "Neu laden", forceReload: "Neu laden erzwingen",
      toggleDevTools: "Entwicklertools", togglefullscreen: "Vollbild", minimize: "Minimieren", zoom: "Zoomen",
      front: "Alle nach vorne bringen", window: "Fenster",
    },
  },
};

function menuLanguage(tag) {
  const base = String(tag ?? "").toLowerCase().split(/[-_]/)[0];
  return base in MENU_LABELS ? base : "en";
}

export function createApplicationMenu({ appName, getWindow, collectSupportLogs, systemLocale }) {
  let applicationMenuVisible = process.platform === "darwin";
  // The renderer reports its interface language through setLanguage; until
  // then follow the operating system.
  let language = menuLanguage(systemLocale?.());
  let installed = false;

  async function activeMenuWindow() {
    const focused = BrowserWindow.getFocusedWindow();
    return focused && !focused.isDestroyed() ? focused : await getWindow();
  }

  async function openSettingsFromNativeMenu() {
    const win = await activeMenuWindow();
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    win.webContents.send(NATIVE_MENU_OPEN_SETTINGS_EVENT);
  }

  async function openSessionWindowFromNativeMenu(targetWindow) {
    const focusedWindow = targetWindow && !targetWindow.isDestroyed()
      ? targetWindow
      : BrowserWindow.getFocusedWindow();
    const win = focusedWindow && !focusedWindow.isDestroyed()
      ? focusedWindow
      : await getWindow();
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    win.webContents.send(NATIVE_MENU_OPEN_SESSION_WINDOW_EVENT);
  }

  async function checkForUpdatesFromNativeMenu() {
    const win = await activeMenuWindow();
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    win.webContents.send(NATIVE_MENU_CHECK_UPDATES_EVENT);
  }

  async function toggleSidebarFromNativeMenu() {
    const win = await activeMenuWindow();
    win.webContents.send(NATIVE_MENU_TOGGLE_SIDEBAR_EVENT);
  }

  // Zoom must flow through the renderer's font-zoom pathway so the persisted
  // preference and the applied webContents zoom factor never drift apart. The
  // built-in resetZoom/zoomIn/zoomOut roles bypass that pathway (and zoom
  // whichever webContents is focused, including the embedded browser view).
  async function zoomFromNativeMenu(action) {
    const win = await activeMenuWindow();
    win.webContents.send(NATIVE_MENU_ZOOM_EVENT, action);
  }

  async function selectTabFromNativeMenu(number, targetWindow) {
    const win = targetWindow && !targetWindow.isDestroyed() ? targetWindow : await activeMenuWindow();
    win.webContents.send(NATIVE_MENU_SELECT_TAB_EVENT, number);
  }

  function install() {
    const isMac = process.platform === "darwin";
    const L = MENU_LABELS[language];
    const role = (name) => ({ role: name, label: L.roles[name] });
    const template = /** @type {import("electron").MenuItemConstructorOptions[]} */ ([
      ...(isMac
        ? [
            {
              label: appName,
              submenu: [
                role("about"),
                {
                  label: L.checkUpdates,
                  click: () => {
                    void checkForUpdatesFromNativeMenu();
                  },
                },
                { type: "separator" },
                {
                  label: L.settingsDots,
                  accelerator: "Command+,",
                  click: () => {
                    void openSettingsFromNativeMenu();
                  },
                },
                { type: "separator" },
                role("services"),
                { type: "separator" },
                role("hide"),
                role("hideOthers"),
                role("unhide"),
                { type: "separator" },
                role("quit"),
              ],
            },
          ]
        : []),
      {
        id: "File",
        label: L.file,
        submenu: [
          {
            label: L.openChatWindow,
            click: (_menuItem, targetWindow) => {
              void openSessionWindowFromNativeMenu(targetWindow);
            },
          },
          { type: "separator" },
          ...(isMac
            ? []
            : [
                {
                  label: L.settings,
                  accelerator: "Control+,",
                  click: () => {
                    void openSettingsFromNativeMenu();
                  },
                },
                { type: "separator" },
              ]),
          role("close"),
        ],
      },
      {
        id: "Edit",
        label: L.edit,
        submenu: [
          role("undo"),
          role("redo"),
          { type: "separator" },
          role("cut"),
          role("copy"),
          role("paste"),
          ...(isMac
            ? [
                role("pasteAndMatchStyle"),
                role("delete"),
                role("selectAll"),
                { type: "separator" },
                {
                  label: L.speech,
                  submenu: [
                    role("startSpeaking"),
                    role("stopSpeaking"),
                  ],
                },
                { type: "separator" },
                {
                  label: L.settingsDots,
                  click: () => {
                    void openSettingsFromNativeMenu();
                  },
                },
              ]
            : [
                role("delete"),
                { type: "separator" },
                role("selectAll"),
              ]),
        ],
      },
      {
        id: "View",
        label: L.view,
        submenu: [
          {
            label: L.selectTab,
            submenu: Array.from({ length: 9 }, (_, index) => ({
              label: index === 8 ? L.lastTab : L.tab(index + 1),
              accelerator: `CommandOrControl+${index + 1}`,
              click: (_menuItem, targetWindow) => {
                void selectTabFromNativeMenu(index + 1, targetWindow);
              },
            })),
          },
          {
            label: L.toggleSidebar,
            accelerator: "CommandOrControl+B",
            click: () => {
              void toggleSidebarFromNativeMenu();
            },
          },
          { type: "separator" },
          role("reload"),
          role("forceReload"),
          role("toggleDevTools"),
          { type: "separator" },
          {
            label: L.actualSize,
            accelerator: "CommandOrControl+0",
            click: () => {
              void zoomFromNativeMenu("reset");
            },
          },
          {
            label: L.zoomIn,
            accelerator: "CommandOrControl+Plus",
            click: () => {
              void zoomFromNativeMenu("in");
            },
          },
          {
            label: L.zoomOut,
            accelerator: "CommandOrControl+-",
            click: () => {
              void zoomFromNativeMenu("out");
            },
          },
          { type: "separator" },
          role("togglefullscreen"),
        ],
      },
      {
        label: L.window,
        submenu: [
          role("minimize"),
          role("zoom"),
          ...(isMac
            ? [
                { type: "separator" },
                role("front"),
                { type: "separator" },
                role("window"),
              ]
            : [
                role("close"),
              ]),
        ],
      },
      // Help menu: support-log collection on every platform (works even when
      // the renderer is stuck on the boot error screen, since the menu is
      // native), plus the updater entry on non-mac (macOS keeps it in the app
      // menu).
      {
        id: "Help",
        role: "help",
        label: L.help,
        submenu: [
          {
            label: L.collectLogs,
            click: () => {
              collectSupportLogs?.();
            },
          },
          ...(isMac
            ? []
            : [
                { type: "separator" },
                {
                  label: L.checkUpdates,
                  click: () => {
                    void checkForUpdatesFromNativeMenu();
                  },
                },
              ]),
        ],
      },
    ]);

    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
    installed = true;
  }

  // Called by the renderer on start and whenever its language changes.
  function setLanguage(tag) {
    const next = menuLanguage(tag);
    if (next === language) return language;
    language = next;
    if (installed) install();
    return language;
  }

  function applyVisibility(window) {
    if (process.platform === "darwin") return;
    window.setAutoHideMenuBar(false);
    // Windows menus live in the renderer title bar. Alt must not add a second row.
    window.setMenuBarVisibility(process.platform === "win32" ? false : applicationMenuVisible);
  }

  function popup(window, label, point) {
    if (process.platform !== "win32" || !window || window.isDestroyed()) return false;
    if (!["File", "Edit", "View", "Help"].includes(label)) return false;
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return false;
    const menu = Menu.getApplicationMenu()?.items.find((item) =>
      item.id === label || (label === "Help" && item.role === "help"),
    )?.submenu;
    if (!menu) return false;
    const zoom = window.webContents.getZoomFactor();
    menu.popup({ window, x: Math.round(point.x * zoom), y: Math.round(point.y * zoom) });
    return true;
  }

  function setVisible(visible) {
    applicationMenuVisible = visible === true;
    for (const window of BrowserWindow.getAllWindows()) {
      applyVisibility(window);
    }
    return applicationMenuVisible;
  }

  return { install, applyVisibility, setVisible, popup, setLanguage };
}
