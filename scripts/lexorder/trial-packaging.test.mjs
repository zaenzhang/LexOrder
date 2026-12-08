import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { trialSourceState, verifyTrialResourceConfig } from "./trial-delivery.mjs";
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
    ["server/dist/lexorder/deadlines/service.js", true], ["server/dist/lexorder/evidence/bundle.js", true],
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
