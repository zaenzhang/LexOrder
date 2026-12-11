// Local, unsigned Windows x64 trial. Reuse an independently pinned complete
// production manifest; supply only the native archive, without recompiling the
// producer's platform matrix or weakening its existing verification contract.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { opencodeArchiveTarExecutable } from "../../packages/opencode-release/index.mjs";
import { prepareOpencodeEngine } from "../../packages/opencode-release/build/prepare.mjs";
import recipe from "../../packages/opencode-release/build/recipe.json" with { type: "json" };
import handoff from "../../packages/opencode-release/build/production-handoff.json" with { type: "json" };
import { assembleTrialDelivery, fileDigests, preservedGeneratedFiles, pruneTrialEngineResources, runRecorded, trialSourceState, verifyTrialResourceConfig } from "./trial-delivery.mjs";
import { trialOptions } from "./trial-options.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const desktop = path.join(repository, "apps/desktop");
const cache = path.join(repository, ".cache/lexorder-trial");
const distributionDirectory = path.join(cache, "production-windows-x64");
const source = {
  ...handoff.producer,
  version: handoff.version,
  manifestSha256: handoff.manifestSha256,
  wrapperSha256: handoff.wrapperSha256,
  consumerWrapperSha256: handoff.consumerWrapperSha256,
  // This digest is the independent pin printed by the successful producer's
  // "Verify all production archives and signatures" step, not a local guess.
  producerLog: `https://github.com/${handoff.producer.repository}/actions/runs/${handoff.producer.runId}/job/${handoff.producer.jobId}`,
  target: "windows-x64-baseline",
};
const { prepareOnly, reuseVerifiedUi, version } = trialOptions(process.argv.slice(2));
if (process.platform !== "win32" || process.arch !== "x64") {
  throw new Error("This local trial is built on Windows x64 only.");
}

function run(command, commandArgs, cwd = repository, env = process.env) {
  const result = spawnSync(command, commandArgs, {
    cwd, env, stdio: "inherit", windowsHide: true,
    shell: /\.(cmd|bat)$/i.test(command),
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${path.basename(command)} exited with ${result.status ?? result.signal}`);
}

const digest = (algorithm, bytes, encoding = "hex") => createHash(algorithm).update(bytes).digest(encoding);

async function prepareBun() {
  const compiler = recipe.toolchain.executables["win32-x64"];
  const root = path.join(cache, `bun-${compiler.version}`);
  const executable = path.join(root, "package/bin/bun.exe");
  try {
    if (digest("sha256", await readFile(executable)) === compiler.sha256) return executable;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const response = await fetch(compiler.tarball);
  if (!response.ok) throw new Error(`Pinned Bun download failed (${response.status}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (`sha512-${digest("sha512", bytes, "base64")}` !== compiler.integrity) {
    throw new Error("Pinned Bun archive integrity differs from the reviewed recipe.");
  }
  await mkdir(root, { recursive: true });
  const archive = path.join(root, "compiler.tgz");
  await writeFile(archive, bytes);
  run(opencodeArchiveTarExecutable(), ["-xzf", archive, "-C", root]);
  if (digest("sha256", await readFile(executable)) !== compiler.sha256) {
    throw new Error("Pinned Bun executable differs from the reviewed recipe.");
  }
  return executable;
}

// Requires derivative-release.json plus archives/<native archive>. See the
// fixed producer source above when recovering these ignored build inputs.
const prepared = await prepareOpencodeEngine({
  mode: "production", targets: recipe.targets, distributionDirectory,
  manifestSha256: source.manifestSha256, archiveTargets: [source.target],
});
const bun = await prepareBun();
await writeFile(path.join(cache, "production-source.json"), JSON.stringify({
  ...source, mode: prepared.mode, sourceKey: prepared.sourceKey,
  archiveTargets: prepared.archiveTargets, compilerSha256: recipe.toolchain.executables["win32-x64"].sha256,
}, null, 2) + "\n");
console.log(JSON.stringify({ mode: prepared.mode, manifestSha256: prepared.manifestSha256,
  archiveTargets: prepared.archiveTargets, bun, version }, null, 2));

if (!prepareOnly) {
  const env = { ...process.env,
    PATH: `${path.dirname(bun)}${path.delimiter}${process.env.PATH ?? ""}`,
    NODE_OPTIONS: "--max-old-space-size=8192",
    TARGET: "x86_64-pc-windows-msvc", CARGO_CFG_TARGET_TRIPLE: "x86_64-pc-windows-msvc",
    LEGALWORK_OPENCODE_ARCHIVES: prepared.archiveDirectory,
    LEXORDER_UPDATE_FEED_URL: "", LEXORDER_RELEASE_REPOSITORY: "",
    CSC_IDENTITY_AUTO_DISCOVERY: "false",
  };
  // With these absent, native preparation rebuilds dependencies only. The
  // optional CI cache branch would also run a SQLite query regression test.
  for (const name of ["LEGALWORK_ELECTRON_NATIVE_CACHE", "LEGALWORK_ELECTRON_NATIVE_KEY",
    "CSC_LINK", "CSC_KEY_PASSWORD", "WIN_CSC_LINK", "WIN_CSC_KEY_PASSWORD", "LEGALWORK_PREBUILT_UI"]) delete env[name];
  // The existing build verifies HEAD, environment and output digests before
  // accepting this flag. Default packaging still rebuilds both UI bundles.
  if (reuseVerifiedUi) env.LEGALWORK_PREBUILT_UI = "1";
  const output = path.join(desktop, "dist-electron", `lexorder-trial-${version}`);
  try {
    await stat(path.join(output, "delivery"));
    throw new Error("This trial version already has a delivery directory. Preserve it; select a new version before rebuilding.");
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  const review = path.join(output, "source-review");
  await mkdir(review, { recursive: true });
  await verifyTrialResourceConfig(repository);
  await pruneTrialEngineResources(repository, prepared.manifestSha256, source.target);
  const preservedBefore = await fileDigests(repository, preservedGeneratedFiles);
  await writeFile(path.join(review, "build-inputs.json"), JSON.stringify({ version, preservationScope: "build",
    capturedAt: new Date().toISOString(), source: await trialSourceState(repository), preservedBefore }, null, 2) + "\n");
  const checks = [];
  await writeFile(path.join(review, "typecheck-results.json"), JSON.stringify(checks, null, 2) + "\n");
  for (const [name, filter, command] of [["app", "@legalwork/app", "typecheck"],
    ["server", "legalwork-server", "typecheck"], ["desktop", "@legalwork/desktop", "typecheck:electron"]]) {
    const log = path.join(review, `${name}-typecheck.log`);
    await writeFile(log, "");
    checks.push(await runRecorded("pnpm.cmd", ["--filter", filter, command], { cwd: repository, env, log }));
    await writeFile(path.join(review, "typecheck-results.json"), JSON.stringify(checks, null, 2) + "\n");
  }
  const log = path.join(review, "build.log");
  await writeFile(log, "");
  await runRecorded(process.execPath, [path.join(desktop, "scripts/electron-build.mjs"), "--engine-mode", "production"], { cwd: desktop, env, log });
  await runRecorded("pnpm.cmd", ["exec", "electron-builder", "--config", "electron-builder.lexorder.yml",
    "--win", "nsis", "--x64", "--publish", "never",
    `--config.extraMetadata.version=${version}`, `--config.directories.output=${output}`], { cwd: desktop, env, log });
  const result = await assembleTrialDelivery({ repository, output, version, checks, preservedBefore,
    engine: { version: source.version, mode: prepared.mode, manifestSha256: prepared.manifestSha256, archiveTargets: prepared.archiveTargets } });
  console.log(JSON.stringify(result, null, 2));
}
