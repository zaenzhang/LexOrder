import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { assembleTrialDelivery, inspectTrialServerBundle, trialPreservationRecord, trialSourceState, verifyTrialResourceConfig } from "./trial-delivery.mjs";
import { trialOptions } from "./trial-options.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const yaml = createRequire(new URL("../../apps/server/package.json", import.meta.url))("yaml");
const desktopRequire = createRequire(new URL("../../apps/desktop/package.json", import.meta.url));
const builderRequire = createRequire(desktopRequire.resolve("electron-builder"));
const { FileMatcher } = builderRequire("app-builder-lib/out/fileMatcher.js");

test("the actual trial overlay inherits one versioned resource tree and its fixed sample", async () => {
  await verifyTrialResourceConfig(root);
});

test("the actual electron-builder filter ships runtime entries and excludes nested server and Electron tests", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "lexorder-runtime-filter-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config = yaml.parse(await readFile(path.join(root, "apps/desktop/electron-builder.yml"), "utf8"));
  const filter = new FileMatcher(directory, directory + "-output", value => value, config.files).createFilter();
  for (const [file, included] of [
    ["package.json", true], ["electron/main.mjs", true], ["electron/lexorder-distribution.mjs", true],
    ["server/dist/embedded.js", true], ["server/dist/bundle/chunk-synthetic.js", true],
    ["server/dist/bundle/chunk-synthetic.js.map", true], ["server/dist/bundle/package-files.json", true],
    ["electron/runtime.test.mjs", false], ["electron/nested/startup.test.mjs", false],
    ["server/dist/lexorder/deadlines/contentb.test.js", false], ["server/dist/lexorder/deadlines/service-tests-b.test.js", false],
    ["server/dist/lexorder/evidence/export-budget.test.js", false], ["server/dist/reviews/service.test.js.map", false],
  ]) {
    const target = path.join(directory, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, "synthetic package entry\n");
    assert.equal(filter(target, await stat(target)), included, file);
  }
});

function syntheticServerBundle() {
  const chunk = "server/dist/bundle/chunk-synthetic.js", map = `${chunk}.map`;
  const modules = ["schema", "evidence/store", "evidence/sources", "evidence/bundle", "evidence/catalog-export",
    "deadlines/service", "drafting/service", "review-packs", "cite-check/service", "sms/parser", "ledger/matters", "watch/daily-check"];
  const files = new Map([
    ["server/dist/embedded.js", 'export * from "./bundle/embedded.js";'],
    ["server/dist/host-process.js", 'export * from "./bundle/host-process.js";'],
    ["server/dist/bundle/embedded.js", 'import "./chunk-synthetic.js";\n//# sourceMappingURL=embedded.js.map'],
    ["server/dist/bundle/embedded.js.map", JSON.stringify({ sources: ["../embedded.js"] })],
    ["server/dist/bundle/host-process.js", 'import "./chunk-synthetic.js";\n//# sourceMappingURL=host-process.js.map'],
    ["server/dist/bundle/host-process.js.map", JSON.stringify({ sources: ["../host-process.js"] })],
    [chunk, 'import "@legalwork/types/runtime";\nconst worker = `import("./not-a-runtime-import.js")`;\n'
      + JSON.stringify(["evidence/export", "document-draft", "review-packs/import", "cite-check", "sms/parse", "ledger", "watch/settings", "deadline/"])
      + ';\n//# sourceMappingURL=chunk-synthetic.js.map'],
    [map, JSON.stringify({ sources: [...modules.map(name => `../lexorder/${name}.js`), "../routes/lexorder.js"] })],
  ]);
  files.set("server/dist/bundle/package-files.json", JSON.stringify([...files.keys(), "server/dist/bundle/package-files.json"].map(file => file.slice("server/dist/".length))));
  return { files, chunk, map, inspect: () => inspectTrialServerBundle(new Set(files.keys()), file => {
    assert.ok(files.has(file), `Expected packaged entry: ${file}`);
    return files.get(file);
  }) };
}

test("trial inspection follows actual host entries and linked source maps into hashed chunks", () => {
  const fixture = syntheticServerBundle(), result = fixture.inspect();
  assert.equal(result.packagedModules.length, 12);
  assert.ok(result.packagedModules.every(module => module.present && module.bundles.includes(fixture.chunk)));
  assert.ok(result.routeMarkers.every(marker => marker.present));
  assert.deepEqual(result.serverBundle.routeBundles, [fixture.chunk]);
  assert.deepEqual(result.sharedTypesRuntimeImports, [fixture.chunk]);
  assert.ok(!fixture.files.has("server/dist/routes/lexorder.js"));
  assert.ok(!fixture.files.has("server/dist/lexorder/evidence/store.js"));
});

test("trial inspection rejects missing declared files, dependencies and linked source maps", () => {
  const missingFile = syntheticServerBundle();
  missingFile.files.delete(missingFile.map);
  assert.throws(missingFile.inspect, /incomplete.*manifest/);
  const missingDependency = syntheticServerBundle();
  missingDependency.files.set(missingDependency.chunk, 'import "./missing.js";');
  assert.throws(missingDependency.inspect, /dependency is missing/);
  const missingMapLink = syntheticServerBundle();
  missingMapLink.files.set(missingMapLink.chunk, 'export const present = true;');
  assert.throws(missingMapLink.inspect, /no declared source map/);
});

test("trial inspection detects missing logical modules and route markers in reachable code", () => {
  const fixture = syntheticServerBundle();
  const map = JSON.parse(fixture.files.get(fixture.map));
  map.sources = map.sources.filter(source => source !== "../lexorder/evidence/store.js");
  fixture.files.set(fixture.map, JSON.stringify(map));
  fixture.files.set(fixture.chunk, fixture.files.get(fixture.chunk).replace("evidence/export", "removed-route"));
  const result = fixture.inspect();
  assert.equal(result.packagedModules.find(module => module.path.endsWith("/evidence/store.js")).present, false);
  assert.equal(result.routeMarkers.find(marker => marker.name === "evidence/export").present, false);
});

test("unreferenced chunks cannot satisfy trial module or route inspection", () => {
  const fixture = syntheticServerBundle();
  for (const entry of ["embedded", "host-process"]) fixture.files.set(`server/dist/bundle/${entry}.js`, `export const entry = true;\n//# sourceMappingURL=${entry}.js.map`);
  const result = fixture.inspect();
  assert.ok(result.packagedModules.every(module => !module.present));
  assert.ok(result.routeMarkers.every(marker => !marker.present));
  assert.deepEqual(result.serverBundle.routeBundles, []);
});

test("assembly-only preservation cannot certify a missing build baseline or accept changed files", () => {
  const before = { "synthetic-generated.ts": "original-digest" };
  const normal = trialPreservationRecord(before, { ...before });
  assert.equal(normal.scope, "build");
  assert.equal(normal.buildBeforeVerified, true);
  const resumed = trialPreservationRecord(before, { ...before }, "assembly");
  assert.equal(resumed.unchanged, true);
  assert.equal(resumed.buildBeforeVerified, false);
  assert.match(resumed.note, /原构建前基线未持久化.*未核验/);
  for (const scope of ["build", "assembly"]) assert.throws(() => trialPreservationRecord(before, { "synthetic-generated.ts": "changed" }, scope), /changed during/);
  assert.throws(() => trialPreservationRecord(before, before, "unknown"), /Unknown preservation scope/);
});

test("direct delivery assembly preserves an already completed version", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "lexorder-completed-delivery-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(path.join(directory, "delivery"));
  await writeFile(path.join(directory, "delivery/receipt.txt"), "existing delivery");
  await assert.rejects(assembleTrialDelivery({ output: directory }), /already has a delivery/);
  assert.equal(await readFile(path.join(directory, "delivery/receipt.txt"), "utf8"), "existing delivery");
});

test("trial verification rejects a missing, duplicated or unbounded inherited resource tree", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "lexorder-trial-config-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const desktop = path.join(directory, "apps/desktop");
  await mkdir(desktop, { recursive: true });
  const base = yaml.parse(await readFile(path.join(root, "apps/desktop/electron-builder.yml"), "utf8"));
  const overlay = await readFile(path.join(root, "apps/desktop/electron-builder.lexorder.yml"), "utf8");
  await writeFile(path.join(desktop, "electron-builder.lexorder.yml"), overlay);
  const original = base.extraResources;
  const resource = original.find(entry => entry.to === "lexorder");
  for (const entries of [original.filter(entry => entry !== resource), [...original, resource], original.map(entry => entry !== resource ? entry : { ...entry, filter: ["**/*"] })]) {
    await writeFile(path.join(desktop, "electron-builder.yml"), yaml.stringify({ ...base, extraResources: entries }));
    await assert.rejects(verifyTrialResourceConfig(directory), /fixed delivery contract/);
  }
});

test("each trial package selects an explicit new version without changing historical deliveries", () => {
  assert.deepEqual(trialOptions(["--version", "0.1.0-trial.3"]), { prepareOnly: false, reuseVerifiedUi: false, version: "0.1.0-trial.3" });
  assert.equal(trialOptions(["--prepare-only", "--version", "0.1.0-trial.4"]).prepareOnly, true);
  assert.equal(trialOptions(["--version", "0.1.0-trial.4", "--reuse-verified-ui"]).reuseVerifiedUi, true);
  for (const version of ["", "../0.1.0", "v0.1.0", "01.0.0", "0.1.0-trial/3"]) {
    assert.throws(() => trialOptions(["--version", version]), /version|incomplete/);
  }
  assert.throws(() => trialOptions([]), /version/);
  assert.throws(() => trialOptions(["--version", "0.1.0", "--version", "0.2.0"]), /Duplicate/);
  assert.throws(() => trialOptions(["--version", "0.1.0", "--prepare-only", "--reuse-verified-ui"]), /cannot be combined/);
});

test("delivery source records work after a completed merge and distinguish clean, edited and pending-merge inputs", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "lexorder-trial-source-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const git = args => execFileSync("git", ["-c", "user.name=Synthetic Packaging Test", "-c", "user.email=synthetic@example.invalid", ...args], { cwd: directory, stdio: "pipe", encoding: "utf8" }).trim();
  git(["init", "-b", "main"]);
  await writeFile(path.join(directory, "source.txt"), "synthetic source\n");
  git(["add", "source.txt"]); git(["commit", "-m", "synthetic base"]);
  const original = await trialSourceState(directory);
  assert.equal(original.state, "clean");
  assert.equal(original.branch, "main");
  assert.equal(original.mergeParent, undefined);
  await writeFile(path.join(directory, "source.txt"), "synthetic edit\n");
  assert.equal((await trialSourceState(directory)).state, "worktree-changes");
  git(["add", "source.txt"]); git(["commit", "-m", "synthetic edit"]);
  git(["switch", "-c", "integration"]);
  await writeFile(path.join(directory, "other.txt"), "synthetic integration\n");
  git(["add", "other.txt"]); git(["commit", "-m", "synthetic integration"]);
  const other = git(["rev-parse", "HEAD"]);
  git(["switch", "main"]); git(["merge", "--no-ff", "--no-commit", "integration"]);
  const pending = await trialSourceState(directory);
  assert.equal(pending.state, "pending-merge");
  assert.equal(pending.mergeParent, other);
  git(["commit", "-m", "synthetic merge"]);
  const completed = await trialSourceState(directory);
  assert.equal(completed.state, "clean");
  assert.equal(completed.mergeParent, undefined);
  assert.notEqual(completed.baseCommit, original.baseCommit);
});
