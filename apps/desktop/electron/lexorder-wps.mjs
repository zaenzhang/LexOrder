import { execFile, spawn } from "node:child_process";
import { readdir, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const windowsPath = path.win32;

const components = [
  { executable: "wps.exe", extensions: [".doc", ".docx", ".docm", ".dot", ".dotx", ".dotm", ".wps", ".wpt", ".rtf", ".odt"] },
  { executable: "et.exe", extensions: [".xls", ".xlsx", ".xlsm", ".xlsb", ".xlt", ".xltx", ".xltm", ".et", ".ett", ".csv", ".ods"] },
  { executable: "wpp.exe", extensions: [".ppt", ".pptx", ".pptm", ".pps", ".ppsx", ".ppsm", ".pot", ".potx", ".potm", ".dps", ".dpt", ".odp"] },
  { executable: "wpspdf.exe", extensions: [".pdf"] },
];

// Read-only registry discovery. Explicit UTF-8 preserves Chinese custom install paths.
// The component travels in an environment variable, never as interpolated PowerShell code.
const registryScript = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$wpsPaths = [System.Collections.Generic.List[string]]::new()
foreach ($wpsHive in @([Microsoft.Win32.RegistryHive]::CurrentUser, [Microsoft.Win32.RegistryHive]::LocalMachine)) {
  foreach ($wpsView in @([Microsoft.Win32.RegistryView]::Registry64, [Microsoft.Win32.RegistryView]::Registry32)) {
    $wpsBase = $null; $wpsKey = $null
    try {
      $wpsBase = [Microsoft.Win32.RegistryKey]::OpenBaseKey($wpsHive, $wpsView)
      $wpsKey = $wpsBase.OpenSubKey(('SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\' + $env:LEXORDER_WPS_COMPONENT), $false)
      if ($null -ne $wpsKey) {
        $wpsValue = $wpsKey.GetValue('', $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        if ($wpsValue -is [string]) { $wpsPaths.Add($wpsValue) }
      }
    } catch { } finally {
      if ($null -ne $wpsKey) { $wpsKey.Dispose() }
      if ($null -ne $wpsBase) { $wpsBase.Dispose() }
    }
  }
}
[Console]::Write((ConvertTo-Json -Compress -InputObject ($wpsPaths.ToArray())))
`;

/** @param {string} value */
function expandedPath(value) {
  const expanded = value.trim().replace(/^"([^"]+)"$/, "$1").replace(/%([^%]+)%/g, (original, name) => {
    const key = Object.keys(process.env).find(key => key.toLowerCase() === String(name).toLowerCase());
    return key ? process.env[key] ?? original : original;
  });
  return windowsPath.isAbsolute(expanded) && !expanded.includes("\0") ? windowsPath.normalize(expanded) : null;
}

/** @param {string} executable */
async function registeredExecutables(executable) {
  const powershell = windowsPath.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  try {
    const { stdout } = await run(powershell, ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", registryScript], {
      timeout: 3000, maxBuffer: 16 * 1024, windowsHide: true,
      env: { ...process.env, LEXORDER_WPS_COMPONENT: executable },
    });
    /** @type {unknown} */
    const values = JSON.parse(stdout.replace(/^\uFEFF/, ""));
    if (!Array.isArray(values)) return [];
    return values.filter(value => typeof value === "string").map(expandedPath)
      .filter(value => value !== null).filter(value => windowsPath.basename(value).toLowerCase() === executable);
  } catch { return []; }
}

/** @param {string} root @param {string} executable */
async function installedExecutables(root, executable) {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const versions = entries.filter(entry => entry.isDirectory() && /^\d+(?:\.\d+)+(?:[._-][\w.-]+)?$/.test(entry.name))
    .map(entry => entry.name).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  return [
    windowsPath.join(root, "office6", executable),
    ...versions.map(version => windowsPath.join(root, version, "office6", executable)),
    windowsPath.join(root, executable),
  ];
}

/**
 * Windows has no upstream handler discovery. Reuse its { name, appPath } contract.
 * App Paths also covers custom install locations; known roots cover versions that do not register it.
 * WPS component names/version directories: https://www.wps.cn/learning/question/detail/id/335345.html
 * @param {string} target
 * @param {NodeJS.Platform} [platform]
 * @returns {Promise<Array<{ name: string, appPath: string }>>}
 */
export async function getWpsApplicationsForFile(target, platform = process.platform) {
  if (platform !== "win32" || !target || target.includes("\0")) return [];
  const extension = windowsPath.extname(target).toLowerCase();
  const executable = components.find(component => component.extensions.includes(extension))?.executable;
  if (!executable) return [];
  const localAppData = process.env.LOCALAPPDATA || windowsPath.join(os.homedir(), "AppData", "Local");
  const locations = [localAppData, windowsPath.join(localAppData, "Programs"), process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.ProgramW6432,
    "C:\\Program Files", "C:\\Program Files (x86)"].filter(value => typeof value === "string").filter(value => windowsPath.isAbsolute(value));
  const roots = [...new Set(locations.flatMap(base => [windowsPath.join(base, "Kingsoft", "WPS Office"), windowsPath.join(base, "WPS Office")]))];
  const [registered, writers, installed] = await Promise.all([
    registeredExecutables(executable),
    executable === "wps.exe" ? Promise.resolve([]) : registeredExecutables("wps.exe"),
    Promise.all(roots.map(root => installedExecutables(root, executable))),
  ]);
  // Some releases register only Writer. Its sibling executable is the matching component.
  const siblings = writers.map(writer => windowsPath.join(windowsPath.dirname(writer), executable));
  const seen = new Set();
  for (const candidate of [...registered, ...siblings, ...installed.flat()]) {
    const normalized = windowsPath.normalize(candidate);
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if ((await stat(normalized).catch(() => null))?.isFile()) return [{ name: "WPS", appPath: normalized }];
  }
  return [];
}

/**
 * Called only by the existing desktop "open with" action. Shell-free argv preserves spaces/Chinese.
 * Re-discovery avoids treating a stale or renderer-supplied path as an arbitrary executable.
 * @param {string} target
 * @param {string} appPath
 * @returns {Promise<void>}
 */
export async function openFileWithWps(target, appPath) {
  if (process.platform !== "win32") throw new Error("此 WPS 打开方式仅用于 Windows。");
  if (!windowsPath.isAbsolute(target) || target.includes("\0") || !(await stat(target).catch(() => null))?.isFile()) {
    throw new Error("找不到要打开的本地文件，请刷新文件列表。");
  }
  const installed = await getWpsApplicationsForFile(target);
  const selected = installed.find(application => application.appPath.toLowerCase() === windowsPath.normalize(appPath).toLowerCase());
  if (!selected) throw new Error("未找到可用的 WPS 组件，请安装或修复 WPS 后重试。");
  await new Promise((resolve, reject) => {
    const child = spawn(selected.appPath, [windowsPath.normalize(target)], { shell: false, detached: true, stdio: "ignore" });
    child.once("error", () => reject(new Error("无法启动 WPS，请在系统中检查安装状态。")));
    child.once("spawn", () => { child.unref(); resolve(undefined); });
  });
}
