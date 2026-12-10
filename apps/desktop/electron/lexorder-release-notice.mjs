import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import semver from "semver";
import { LEXORDER_SOURCE_REPOSITORY } from "./lexorder-distribution.mjs";

// Trial packages are not signed, so they cannot update themselves. This only tells the user that a
// newer package exists and where to get it. It reads the public release list and sends nothing else.
const RELEASES_URL = `https://api.github.com/repos/${LEXORDER_SOURCE_REPOSITORY}/releases?per_page=20`;
const TAG = /^lexorder-v(.+)$/;

/** The newest published release above `current`, or null. Trial releases count; drafts do not. */
export function newerLexorderRelease(releases, current) {
  if (!Array.isArray(releases) || !semver.valid(current)) return null;
  let found = null;
  for (const release of releases) {
    const version = semver.valid(TAG.exec(release?.tag_name ?? "")?.[1] ?? "");
    if (!version || release.draft || typeof release.html_url !== "string") continue;
    if (semver.gt(version, found?.version ?? current)) found = { version, url: release.html_url };
  }
  return found;
}

/** Asks once per launch; "skip" is remembered for that version only. Failures stay silent. */
export async function notifyNewerLexorderRelease({ app, dialog, shell, window, fetch = globalThis.fetch }) {
  const remembered = path.join(app.getPath("userData"), "lexorder-release-notice.json");
  try {
    const response = await fetch(RELEASES_URL, { headers: { accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(15_000) });
    if (!response.ok) return;
    const release = newerLexorderRelease(await response.json(), app.getVersion());
    if (!release) return;
    const skipped = await readFile(remembered, "utf8").then(text => JSON.parse(text).skipped, () => undefined);
    if (skipped === release.version) return;
    const zh = app.getLocale().toLowerCase().startsWith("zh");
    const options = {
      type: "info", noLink: true, defaultId: 0, cancelId: 1,
      message: zh ? `律迹有新版本 ${release.version}` : `Lexorder ${release.version} is available`,
      detail: zh ? `您现在用的是 ${app.getVersion()}。新版本需要下载安装包后手动安装，案件和设置会保留。`
        : `You are using ${app.getVersion()}. Download the new installer and run it; your matters and settings are kept.`,
      buttons: zh ? ["去下载", "以后再说", "这个版本不再提醒"] : ["Download", "Later", "Skip this version"],
    };
    const { response: choice } = window && !window.isDestroyed() ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
    if (choice === 0) await shell.openExternal(release.url);
    if (choice === 2) await writeFile(remembered, JSON.stringify({ skipped: release.version }));
  } catch { /* Offline, GitHub unreachable or an unreadable answer: say nothing. */ }
}
