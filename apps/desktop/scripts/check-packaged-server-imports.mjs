import assert from "node:assert/strict";
import { createRequire, isBuiltin } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const builderRequire = createRequire(require.resolve("electron-builder"));
const libRequire = createRequire(builderRequire.resolve("app-builder-lib"));
const { extractFile, listPackage } = libRequire("@electron/asar");
const serverRequire = createRequire(new URL("../../server/package.json", import.meta.url));
const { preProcessFile } = serverRequire("typescript");

// Compiled to dist but only run from the worker bundle that scripts/gen-web-worker-code.ts generates.
const bundledElsewhere = new Set(["server/dist/agent-sandbox/web-worker.js"]);

function packageName(specifier) {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

// Node looks for a package in node_modules next to the importing file and in every folder above it.
function shipsPackage(files, file, name) {
  for (let dir = path.posix.dirname(file); ; dir = path.posix.dirname(dir)) {
    if (files.has(path.posix.join(dir, "node_modules", name, "package.json"))) return true;
    if (dir === ".") return false;
  }
}

export function findMissingServerImports(archive) {
  const files = new Set(listPackage(archive).map(file => file.replaceAll("\\", "/").replace(/^\//, "")));
  const missing = [];
  for (const file of files) {
    if (!file.startsWith("server/dist/") || file.startsWith("server/dist/opencode-plugins/") || !file.endsWith(".js") || file.endsWith(".test.js")) continue;
    // ASAR looks up entries using the host separator, including on Windows.
    const source = extractFile(archive, file.split("/").join(path.sep)).toString("utf8");
    for (const { fileName: specifier } of preProcessFile(source, true, true).importedFiles) {
      if (!specifier.startsWith(".")) {
        // Bun-only modules are imported only when the server runs under Bun.
        if (isBuiltin(specifier) || specifier.startsWith("bun:") || bundledElsewhere.has(file)) continue;
        if (!shipsPackage(files, file, packageName(specifier))) missing.push({ file, specifier });
        continue;
      }
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
      if (!files.has(target)) missing.push({ file, specifier });
    }
  }
  return missing;
}

export function assertPackagedServerImports(archive) {
  const missing = findMissingServerImports(archive);
  assert.deepEqual(missing, [], `Packaged server imports missing files or packages: ${JSON.stringify(missing)}`);
  console.log("PASS: packaged server imports resolve inside app.asar");
}
