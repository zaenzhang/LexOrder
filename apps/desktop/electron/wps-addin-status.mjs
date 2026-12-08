import { readFileSync, statSync } from "node:fs";
import path from "node:path";

/** @param {string} file */
function isFile(file) {
  try { return statSync(file).isFile(); } catch { return false; }
}

/** @param {string} tag @param {string} name */
function attribute(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match?.[1] ?? match?.[2] ?? match?.[3];
}

/** Check the built entry and its directly referenced local scripts/styles only.
 * @param {string | null} paneDirectory */
function wpsBundlePresent(paneDirectory) {
  if (!paneDirectory) return false;
  const root = path.resolve(paneDirectory);
  if (!["index.html", "main.js", "ribbon.xml", "taskpane.html"].every(name => isFile(path.join(root, "wps", name)))) return false;
  try {
    const html = readFileSync(path.join(root, "wps", "taskpane.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
    const base = new URL("https://wps.local/word-addin/wps/taskpane.html");
    let localScript = false;
    for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
      const script = /^<script\b/i.test(tag);
      if (!script && !attribute(tag, "rel")?.split(/\s+/).some(value => /^(?:stylesheet|modulepreload)$/i.test(value))) continue;
      const reference = attribute(tag, script ? "src" : "href");
      if (!reference) continue;
      const url = new URL(reference, base);
      if (url.origin !== base.origin) continue;
      if (!url.pathname.startsWith("/word-addin/")) return false;
      const file = path.resolve(root, decodeURIComponent(url.pathname.slice("/word-addin/".length)));
      const relative = path.relative(root, file);
      if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative) || !isFile(file)) return false;
      if (script) localScript = true;
    }
    return localScript;
  } catch { return false; }
}

/**
 * Read-only; does not publish manifests, install certificates, or open a document.
 * @param {string | null} paneDirectory
 * @param {Pick<import("@legalwork/types/desktop-ipc").OfficeAddinStatus, "listenerRunning" | "port">} officeStatus
 * @param {string} [platform]
 * @returns {import("@legalwork/types/desktop-ipc").WpsAddinStatus}
 */
export function readWpsAddinStatus(paneDirectory, officeStatus, platform = process.platform) {
  const paneBundlePresent = wpsBundlePresent(paneDirectory);
  const listenerRunning = officeStatus.listenerRunning;
  return { platform, paneBundlePresent, listenerRunning,
    taskpaneUrl: paneBundlePresent && listenerRunning && officeStatus.port ? `https://localhost:${officeStatus.port}/word-addin/wps/` : null,
    installation: "unverified", documentConnection: "unverified" };
}
