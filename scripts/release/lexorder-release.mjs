#!/usr/bin/env node
/**
 * Prepare this distribution's local package and release metadata without publishing.
 * Example: node scripts/release/lexorder-release.mjs --package --tag v1.2.3
 * Existing uploaded artifacts can use --assets-dir <directory> without --package.
 * Configure LEXORDER_RELEASE_REPOSITORY / LEXORDER_UPDATE_FEED_URL explicitly.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LEXORDER_APP_NAME, LEXORDER_RELEASE_CONFIG } from "../../apps/desktop/electron/lexorder-distribution.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
let tag = "";
let assetsDir = path.join(root, "apps/desktop/dist-electron");
let packageApp = false;
for (let index = 0; index < args.length; index++) {
  if (args[index] === "--package") packageApp = true;
  else if (args[index] === "--tag" && args[index + 1]) tag = args[++index];
  else if (args[index] === "--assets-dir" && args[index + 1]) assetsDir = path.resolve(args[++index]);
  else throw new Error(`Unknown or incomplete option: ${args[index]}`);
}
if (!/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(tag)) {
  throw new Error("Provide the package version as --tag vX.Y.Z (an optional prerelease suffix is supported).");
}
if (packageApp) {
  const pkg = JSON.parse(await readFile(path.join(root, "apps/desktop/package.json"), "utf8"));
  if (pkg.version !== tag.slice(1)) throw new Error("The release tag must match apps/desktop/package.json before packaging.");
  const windows = process.platform === "win32";
  const result = spawnSync(windows ? (process.env.ComSpec || "cmd.exe") : "pnpm",
    windows ? ["/d", "/s", "/c", "pnpm --filter @legalwork/desktop package:lexorder"]
      : ["--filter", "@legalwork/desktop", "package:lexorder"],
    { cwd: root, stdio: "inherit", shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const entries = await readdir(assetsDir, { withFileTypes: true });
const installers = entries.filter((entry) => entry.isFile()
  && entry.name.startsWith(`${LEXORDER_RELEASE_CONFIG.assetPrefix}-`)
  && entry.name.includes(`-${tag.slice(1)}.`)
  && /\.(?:dmg|zip|exe|AppImage|deb|rpm)(?:\.blockmap)?$/.test(entry.name)).map((entry) => entry.name).sort();
if (!installers.length) throw new Error(`No ${LEXORDER_APP_NAME} assets for ${tag} were found in ${assetsDir}.`);
// A shared output directory can still contain another platform's older manifest.
const manifests = [];
for (const entry of entries) {
  if (!entry.isFile() || !/^latest(?:-[a-z0-9-]+)?\.yml$/.test(entry.name)) continue;
  const manifest = await readFile(path.join(assetsDir, entry.name), "utf8");
  const version = manifest.match(/^version:\s*["']?([^"'\s]+)["']?\s*$/m)?.[1];
  if (version === tag.slice(1)) manifests.push(entry.name);
}
manifests.sort();
const files = [...installers, ...manifests];
const sums = await Promise.all(files.map(async (name) =>
  `${createHash("sha256").update(await readFile(path.join(assetsDir, name))).digest("hex")}  ${name}`));
await writeFile(path.join(assetsDir, "SHA256SUMS"), sums.join("\n") + "\n");
const downloadBase = LEXORDER_RELEASE_CONFIG.repository
  ? `https://github.com/${LEXORDER_RELEASE_CONFIG.repository}/releases/download/${encodeURIComponent(tag)}`
  : "";
const listedFiles = [...files, "SHA256SUMS"];
const body = [
  `# ${LEXORDER_APP_NAME} ${tag}`,
  "",
  "Use the attached installer for your platform. SHA256SUMS covers the attached packages and update manifests.",
  "The Lexorder packaging overlay is used. Signing status must be established from the actual package; no upstream signing identity is implied.",
  "",
  ...listedFiles.map((name) => downloadBase ? `- [${name}](${downloadBase}/${encodeURIComponent(name)})` : `- ${name}`),
  "",
  LEXORDER_RELEASE_CONFIG.feedUrl
    ? `Configured update feed: ${LEXORDER_RELEASE_CONFIG.feedUrl}`
    : "Automatic updates are unavailable until an actual update feed is configured.",
  "",
].join("\n");
await writeFile(path.join(assetsDir, "LEXORDER-RELEASE.md"), body);
await writeFile(path.join(assetsDir, "lexorder-release.json"), JSON.stringify({
  tagName: tag,
  name: `${LEXORDER_APP_NAME} ${tag}`,
  body,
  repository: LEXORDER_RELEASE_CONFIG.repository || null,
  feedUrl: LEXORDER_RELEASE_CONFIG.feedUrl || null,
  assetPrefix: LEXORDER_RELEASE_CONFIG.assetPrefix,
  files: listedFiles,
  published: false,
}, null, 2) + "\n");
console.log(`Prepared ${LEXORDER_APP_NAME} release metadata in ${assetsDir}; no release was published.`);
