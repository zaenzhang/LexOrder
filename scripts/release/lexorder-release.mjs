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
import { createRequire } from "node:module";
import { LEXORDER_APP_NAME, LEXORDER_RELEASE_CONFIG, LEXORDER_SOURCE_REPOSITORY } from "../../apps/desktop/electron/lexorder-distribution.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// Use the desktop workspace's existing YAML dependency, including with pnpm isolation.
const { parse: parseYaml } = createRequire(new URL("../../apps/desktop/package.json", import.meta.url))("yaml");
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
// Hash each selected file once. A blockmap is distributed but is not an installer.
const artifactDetails = new Map();
for (const name of installers) {
  const bytes = await readFile(path.join(assetsDir, name));
  artifactDetails.set(name, {
    sha256: createHash("sha256").update(bytes).digest("hex"),
    sha512: createHash("sha512").update(bytes).digest("base64"),
    size: bytes.length,
  });
}
function validateAssetReference(manifestName, field, reference, sha512, size) {
  if (typeof reference !== "string" || !reference) {
    throw new Error(`${manifestName}: ${field} must name a selected release asset.`);
  }
  let name;
  try {
    name = decodeURIComponent(reference);
  } catch {
    throw new Error(`${manifestName}: ${field} is not a valid encoded asset name.`);
  }
  // electron-builder emits release-local basenames. Never accept another URL or directory
  // merely because its last path segment happens to match a local package.
  const asset = artifactDetails.get(name);
  if (!asset || name.includes("/") || name.includes("\\") || name.endsWith(".blockmap")) {
    throw new Error(`${manifestName}: ${field} does not name an installer selected for ${tag}: ${reference}`);
  }
  if (typeof sha512 !== "string" || sha512 !== asset.sha512) {
    throw new Error(`${manifestName}: ${field} sha512 does not match ${name}.`);
  }
  if (size !== undefined && (!Number.isSafeInteger(size) || size !== asset.size)) {
    throw new Error(`${manifestName}: ${field} size does not match ${name}.`);
  }
  return name;
}
// A shared output directory can still contain another platform's older manifest.
// Reject invalid matching manifests before writing any release output.
const manifests = [];
for (const entry of entries) {
  if (!entry.isFile() || !/^latest(?:-[a-z0-9-]+)?\.yml$/.test(entry.name)) continue;
  const bytes = await readFile(path.join(assetsDir, entry.name));
  let manifest;
  try {
    manifest = parseYaml(bytes.toString("utf8"));
  } catch (error) {
    throw new Error(`Invalid update manifest ${entry.name}.`, { cause: error });
  }
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)
    || typeof manifest.version !== "string" || !manifest.version) {
    throw new Error(`${entry.name}: a manifest version is required.`);
  }
  if (manifest.version !== tag.slice(1)) continue;
  const referenced = new Set();
  if (manifest.files !== undefined) {
    if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
      throw new Error(`${entry.name}: files must contain update assets.`);
    }
    for (const [index, file] of manifest.files.entries()) {
      if (!file || typeof file !== "object" || Array.isArray(file)) {
        throw new Error(`${entry.name}: files[${index}] must describe an update asset.`);
      }
      referenced.add(validateAssetReference(entry.name, `files[${index}].url`, file.url, file.sha512, file.size));
    }
  }
  if (manifest.path !== undefined) {
    const name = validateAssetReference(entry.name, "path", manifest.path, manifest.sha512, manifest.size);
    if (manifest.files !== undefined && !referenced.has(name)) {
      throw new Error(`${entry.name}: path must also appear in files.`);
    }
    referenced.add(name);
  } else if (manifest.sha512 !== undefined) {
    throw new Error(`${entry.name}: a top-level sha512 requires path.`);
  }
  if (!referenced.size) throw new Error(`${entry.name}: no update asset references were found.`);
  artifactDetails.set(entry.name, { sha256: createHash("sha256").update(bytes).digest("hex") });
  manifests.push(entry.name);
}
manifests.sort();
const files = [...installers, ...manifests];
const sums = files.map((name) => `${artifactDetails.get(name).sha256}  ${name}`);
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
  `Source repository: https://github.com/${LEXORDER_SOURCE_REPOSITORY}`,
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
  sourceRepository: LEXORDER_SOURCE_REPOSITORY,
  feedUrl: LEXORDER_RELEASE_CONFIG.feedUrl || null,
  assetPrefix: LEXORDER_RELEASE_CONFIG.assetPrefix,
  files: listedFiles,
  published: false,
}, null, 2) + "\n");
console.log(`Prepared ${LEXORDER_APP_NAME} release metadata in ${assetsDir}; no release was published.`);
