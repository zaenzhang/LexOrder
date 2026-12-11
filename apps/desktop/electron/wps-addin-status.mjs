import { readFileSync, statSync } from "node:fs";
import path from "node:path";

/** @param {string} file */
function isFile(file) {
  try { return statSync(file).isFile(); } catch { return false; }
}

// Packaged builds keep add-in files that are byte-identical to app files only in
// app-dist beside the pane folder and list them here (scripts/word-addin-shared.cjs;
// the server serves them from there, apps/server/src/word-addin.ts).
const SHARED_FILES_MANIFEST = "app-dist-shared.json";

/** @param {string} root @returns {Set<string>} */
function sharedFiles(root) {
  try {
    const files = JSON.parse(readFileSync(path.join(root, SHARED_FILES_MANIFEST), "utf8"))?.files;
    return new Set(Array.isArray(files) ? files.filter(file => typeof file === "string") : []);
  } catch { return new Set(); }
}

/** The file a pane path is served from, or null. @param {string} root @param {Set<string>} shared @param {string} relative "/"-separated */
function paneFile(root, shared, relative) {
  const own = path.join(root, ...relative.split("/"));
  if (isFile(own)) return own;
  const twin = path.join(root, "..", "app-dist", ...relative.split("/"));
  return shared.has(relative) && isFile(twin) ? twin : null;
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
  const shared = sharedFiles(root);
  const taskpane = paneFile(root, shared, "wps/taskpane.html");
  if (!taskpane || !["index.html", "main.js", "ribbon.xml"].every(name => paneFile(root, shared, `wps/${name}`))) return false;
  try {
    const html = readFileSync(taskpane, "utf8").replace(/<!--[\s\S]*?-->/g, "");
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
      if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative) || !paneFile(root, shared, relative.split(path.sep).join("/"))) return false;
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
