import assert from "node:assert/strict";
import { createRequire, isBuiltin } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
import { HOST_MODULES } from "../../server/scripts/host-modules.mjs";

const require = createRequire(import.meta.url);
const builderRequire = createRequire(require.resolve("electron-builder"));
const libRequire = createRequire(builderRequire.resolve("app-builder-lib"));
const { extractFile, listPackage } = libRequire("@electron/asar");
const serverRequire = createRequire(new URL("../../server/package.json", import.meta.url));
const ts = serverRequire("typescript");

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

function staticImports(source, file) {
  const imports = [];
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      imports.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require")) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      imports.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return imports;
}

export function findMissingServerImports(archive) {
  const files = new Set(listPackage(archive).map(file => file.replaceAll("\\", "/").replace(/^\//, "")));
  const missing = [];
  for (const file of files) {
    if (!file.startsWith("server/dist/") || file.startsWith("server/dist/opencode-plugins/") || !file.endsWith(".js") || file.endsWith(".test.js")) continue;
    // ASAR looks up entries using the host separator, including on Windows.
    const source = extractFile(archive, file.split("/").join(path.sep)).toString("utf8");
    for (const specifier of staticImports(source, file)) {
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

const serverSrc = new URL("../../server/src/", import.meta.url);

// Server modules the desktop loads by path (host-modules.mjs) that are not inside the archive, and the
// npm packages they need that would not resolve from there (koffi for the Windows API layer, from
// app.asar/node_modules; its native file is unpacked). `sourceExists` limits the list to this branch.
export function findMissingHostModules(archive, sourceExists = (module) => existsSync(new URL(module.replace(/\.js$/, ".ts"), serverSrc))) {
  const files = new Set(listPackage(archive).map(file => file.replaceAll("\\", "/").replace(/^\//, "")));
  const missing = HOST_MODULES.filter(module => sourceExists(module) && !files.has(`server/dist/${module}`)).map(module => `server/dist/${module}`);
  if (files.has("server/dist/windows-native/index.js") && !files.has("node_modules/koffi/package.json")) missing.push("node_modules/koffi/package.json");
  return missing;
}

export function assertPackagedServerImports(archive) {
  const missing = findMissingServerImports(archive);
  assert.deepEqual(missing, [], `Packaged server imports missing files or packages: ${JSON.stringify(missing)}`);
  console.log("PASS: packaged server imports resolve inside app.asar");
  const hostModules = findMissingHostModules(archive);
  assert.deepEqual(hostModules, [], `Server modules the desktop loads by path are missing from app.asar: ${JSON.stringify(hostModules)}`);
  console.log("PASS: server modules the desktop loads by path exist inside app.asar");
}
