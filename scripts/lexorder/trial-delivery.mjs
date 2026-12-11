import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { copyTrialSamples, trialSampleFiles } from "./trial-samples.mjs";

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const json = value => JSON.stringify(value, null, 2) + "\n";
export const preservedGeneratedFiles = [
  "apps/server/src/agent-sandbox/raw-http-node-code.ts",
  "apps/server/src/agent-sandbox/web-worker-code.ts",
  "apps/server/src/calendar/calculator-code.ts",
  "apps/server/src/tool-image-raster-code.ts",
];

export async function fileDigests(root, files) {
  return Object.fromEntries(await Promise.all(files.map(async file => [file, sha256(await readFile(path.join(root, file)))])));
}

// Record actual exit status and output. These are typechecks/builds only; this
// entry never invokes a test runner or publishes a package.
export async function runRecorded(command, args, { cwd, env, log }) {
  const startedAt = new Date().toISOString();
  const stream = createWriteStream(log, { flags: "a" });
  stream.write(`$ ${command} ${args.join(" ")}\n`);
  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, windowsHide: true,
      shell: /\.(cmd|bat)$/i.test(command), stdio: ["ignore", "pipe", "pipe"] });
    child.stdout.on("data", chunk => { process.stdout.write(chunk); stream.write(chunk); });
    child.stderr.on("data", chunk => { process.stderr.write(chunk); stream.write(chunk); });
    child.on("error", reject);
    child.on("close", resolve);
  });
  await new Promise((resolve, reject) => { stream.on("error", reject); stream.end(resolve); });
  const record = { command, args, exitCode, startedAt, finishedAt: new Date().toISOString(),
    log: path.basename(log), logSha256: sha256(await readFile(log)) };
  if (exitCode !== 0) throw new Error(`${command} exited with ${exitCode}; see ${log}`);
  return record;
}

async function allFiles(directory, prefix = "") {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) result.push(...await allFiles(path.join(directory, entry.name), relative + "/"));
    else if (entry.isFile()) result.push(relative);
    else throw new Error(`Unexpected linked resource: ${relative}`);
  }
  return result.sort();
}

export async function verifyTrialResourceConfig(repository) {
  const require = createRequire(new URL("../../apps/server/package.json", import.meta.url));
  const desktop = path.join(repository, "apps/desktop");
  const parse = require("yaml").parse;
  const config = parse(await readFile(path.join(desktop, "electron-builder.lexorder.yml"), "utf8"));
  if (config.extends !== "./electron-builder.yml") throw new Error("Trial packaging must extend the shared desktop configuration.");
  const base = parse(await readFile(path.join(desktop, "electron-builder.yml"), "utf8"));
  // electron-builder concatenates the base and overlay resource arrays.
  const entries = [...base.extraResources, ...config.extraResources];
  const samples = entries.filter(entry => entry.to === "lexorder/samples/trial-case");
  const resources = entries.filter(entry => entry.to === "lexorder");
  if (config.appId !== "com.lexorder.app" || config.productName !== "Lexorder" || config.publish !== null
    || resources.length !== 1 || !resources[0].filter?.includes("!samples{,/**/*}")
    || samples.length !== 1 || JSON.stringify(samples[0].filter) !== JSON.stringify(trialSampleFiles)) {
    throw new Error("Trial identity/resource configuration differs from the fixed delivery contract.");
  }
}

export async function pruneTrialEngineResources(repository, manifestSha256, target) {
  const root = path.resolve(repository, "apps/desktop/resources/opencode-engine");
  await mkdir(root, { recursive: true });
  const resolvedRoot = await realpath(root);
  async function removeEntry(parent, entry) {
    const absolute = path.resolve(parent, entry.name);
    const resolved = await realpath(absolute);
    if (!entry.isDirectory() || !absolute.startsWith(root + path.sep)
      || !resolved.startsWith(resolvedRoot + path.sep)) throw new Error(`Unexpected engine staging path: ${absolute}`);
    console.log(`Removing obsolete generated engine staging: ${absolute}`);
    await rm(absolute, { recursive: true });
  }
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.name !== manifestSha256) await removeEntry(root, entry);
    else for (const platform of await readdir(path.join(root, entry.name), { withFileTypes: true })) {
      if (platform.name !== target) await removeEntry(path.join(root, entry.name), platform);
    }
  }
}

export function inspectTrialServerBundle(entries, extract) {
  const require = createRequire(new URL("../../apps/server/package.json", import.meta.url));
  const ts = require("typescript");
  const manifest = "server/dist/bundle/package-files.json";
  const files = JSON.parse(extract(manifest));
  if (!Array.isArray(files) || !files.length || new Set(files).size !== files.length
    || files.some(file => typeof file !== "string" || file.includes("\\") || path.posix.isAbsolute(file)
      || path.posix.normalize(file) !== file || file.startsWith("../") || !entries.has(`server/dist/${file}`))) {
    throw new Error("Invalid or incomplete packaged server bundle manifest.");
  }
  const declared = new Set(files.map(file => `server/dist/${file}`));
  const entryPoints = ["server/dist/embedded.js", "server/dist/host-process.js"];
  const reachable = new Map(), imports = new Map(), queue = [...entryPoints];
  while (queue.length) {
    const file = queue.pop();
    if (reachable.has(file)) continue;
    if (!declared.has(file)) throw new Error(`Packaged server entry or dependency is not declared: ${file}`);
    const code = extract(file), specifiers = [];
    const tree = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
    function visit(node) {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
        specifiers.push(node.moduleSpecifier.text);
      } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
        || (ts.isIdentifier(node.expression) && node.expression.text === "require"))
        && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
        specifiers.push(node.arguments[0].text);
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
    reachable.set(file, code);
    imports.set(file, specifiers);
    for (const specifier of specifiers.filter(value => value.startsWith("."))) {
      const target = path.posix.join(path.posix.dirname(file), specifier);
      if (!entries.has(target)) throw new Error(`Packaged server dependency is missing: ${file} -> ${specifier}`);
      if (target.endsWith(".js")) queue.push(target);
    }
  }
  const bundlesBySource = new Map();
  for (const [file, code] of reachable) {
    if (!file.startsWith("server/dist/bundle/")) continue;
    const link = /^\/\/# sourceMappingURL=(\S+)\s*$/m.exec(code);
    const mapFile = link && path.posix.join(path.posix.dirname(file), link[1]);
    if (!mapFile || !declared.has(mapFile)) throw new Error(`Packaged server bundle has no declared source map: ${file}`);
    const map = JSON.parse(extract(mapFile));
    if (!Array.isArray(map.sources) || map.sources.some(source => typeof source !== "string")
      || (map.sourceRoot !== undefined && typeof map.sourceRoot !== "string")) throw new Error(`Invalid server source map: ${mapFile}`);
    for (const source of map.sources) {
      const original = path.posix.join(path.posix.dirname(mapFile), map.sourceRoot ?? "", source);
      if (!bundlesBySource.has(original)) bundlesBySource.set(original, []);
      bundlesBySource.get(original).push(file);
    }
  }
  const modules = ["schema", "evidence/store", "evidence/sources", "evidence/bundle", "evidence/catalog-export",
    "deadlines/service", "drafting/service", "review-packs", "cite-check/service", "sms/parser", "ledger/matters", "watch/daily-check"];
  const packagedModules = modules.map(name => {
    const original = `server/dist/lexorder/${name}.js`, bundles = bundlesBySource.get(original) ?? [];
    return { path: original, present: bundles.length > 0, bundles };
  });
  const routeBundles = bundlesBySource.get("server/dist/routes/lexorder.js") ?? [];
  const routes = routeBundles.map(file => reachable.get(file)).join("\n");
  return { packagedModules,
    routeMarkers: ["evidence/export", "document-draft", "review-packs/import", "cite-check", "sms/parse", "ledger", "watch/settings", "deadline/"].map(name => ({ name, present: routes.includes(name) })),
    sharedTypesRuntimeImports: [...imports].filter(([, specifiers]) => specifiers.some(name => name.startsWith("@legalwork/types/"))).map(([file]) => file).sort(),
    serverBundle: { manifest, entryPoints, reachableModules: [...reachable.keys()].sort(), routeBundles } };
}

export async function inspectPackage(repository, output, version, samples, engine) {
  const require = createRequire(path.join(repository, "apps/desktop/package.json"));
  const builderRequire = createRequire(require.resolve("electron-builder"));
  const asar = createRequire(builderRequire.resolve("app-builder-lib"))("@electron/asar");
  const resources = path.join(output, "win-unpacked/resources");
  const archive = path.join(resources, "app.asar");
  const entries = new Set(asar.listPackage(archive).map(file => file.replaceAll("\\", "/").replace(/^\//, "")));
  const packagedTests = [...entries].filter(file => /^(?:electron|server)\/.*\.test\.[^/]+$/.test(file)).sort();
  const extract = file => asar.extractFile(archive, file.split("/").join(path.sep)).toString("utf8");
  const server = inspectTrialServerBundle(entries, extract);
  const plugin = await readFile(path.join(resources, "opencode-plugins/lexorder-tools/index.js"), "utf8");
  const toolNames = [...(await readFile(path.join(repository, "apps/server/src/opencode-plugins/lexorder-tools.ts"), "utf8"))
    .matchAll(/name:\s*"(lexorder_[^"]+)"/g)].map(match => match[1]);
  const missingTools = toolNames.filter(name => !plugin.includes(name));
  const packageVersion = JSON.parse(extract("package.json")).version;
  const actualSamples = await allFiles(path.join(resources, "lexorder/samples/trial-case"));
  if (JSON.stringify(actualSamples) !== JSON.stringify([...trialSampleFiles].sort())) throw new Error("Packaged sample contains missing or extra files.");
  const packagedSampleDigests = await fileDigests(path.join(resources, "lexorder/samples/trial-case"), actualSamples);
  for (const file of samples) if (packagedSampleDigests[file.path] !== file.sha256) throw new Error(`Packaged sample changed: ${file.path}`);
  // The mainland practice pack of lexorder-law-data must have been placed in the installer; see law-data-prepare.mjs.
  const requiredResources = ["jurisdictions/index.json", "skills", "law-data/cn-mainland/pack.json", ...["statutes/index.json", "templates", "review-packs", "research-sources"]
    .map(name => "law-data/cn-mainland/" + name)];
  for (const name of requiredResources) await stat(path.join(resources, "lexorder", name));
  const registry = JSON.parse(await readFile(path.join(resources, "lexorder/jurisdictions/index.json"), "utf8"));
  const resourceRoot = path.resolve(resources, "lexorder");
  for (const profile of registry.profiles) {
    for (const location of Object.values(profile.resources)) {
      if (typeof location !== "string") throw new Error("Invalid jurisdiction resource location.");
      const target = path.resolve(resourceRoot, location);
      const relative = path.relative(resourceRoot, target);
      if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Jurisdiction resource is outside the package.");
      await stat(target);
    }
  }
  const engineDirectories = await readdir(path.join(resources, "opencode-engine"));
  if (engineDirectories.length !== 1 || engineDirectories[0] !== engine.manifestSha256) throw new Error("Unexpected engine distribution in package.");
  const engineTargets = await readdir(path.join(resources, "opencode-engine", engine.manifestSha256));
  if (JSON.stringify(engineTargets) !== JSON.stringify(engine.archiveTargets)) throw new Error("Unexpected engine platform archive.");
  const runtime = extract("electron/lexorder-distribution.mjs");
  const updater = extract("electron/updater.mjs");
  const result = { kind: "static-package-content-inspection", executedApplication: false, version: packageVersion,
    ...server, packagedTests, toolCount: toolNames.length, missingTools,
    identity: { appId: "com.lexorder.app", productName: "Lexorder", protocol: "lexorder",
      runtimeConstantsPresent: runtime.includes('"com.lexorder.app"') && runtime.includes('"lexorder"'),
      updaterUsesLexorderSwitch: updater.includes("lexorderUpdateEnabled") },
    samples: samples.map(file => ({ ...file, packagedSha256: packagedSampleDigests[file.path] })),
    resources: requiredResources, engineMode: engine.mode, manifestSha256: engine.manifestSha256, engineTargets };
  // Shared types now ship with the server and resolve at runtime (packaged-startup-regression starts it); the list stays in the record.
  if (packageVersion !== version || packagedTests.length || missingTools.length
    || result.packagedModules.some(file => !file.present) || result.routeMarkers.some(item => !item.present)
    || !result.identity.runtimeConstantsPresent || !result.identity.updaterUsesLexorderSwitch) {
    throw new Error(`Static package inspection failed: ${json(result)}`);
  }
  return result;
}

async function snapshotSource(repository, review, source) {
  const git = args => execFileSync("git", ["-c", "core.quotepath=false", ...args], { cwd: repository, maxBuffer: 128 * 1024 * 1024 });
  const changed = git(["diff", "--name-only", "-z", "HEAD"]).toString().split("\0").filter(Boolean);
  const added = git(["ls-files", "--others", "--exclude-standard", "-z"]).toString().split("\0").filter(Boolean);
  const included = [...new Set([...changed, ...added])].filter(file => !preservedGeneratedFiles.includes(file)
    && !file.startsWith(".planning/") && (/^(apps|packages|scripts|docs)\//.test(file) || file === ".gitignore")).sort();
  const require = createRequire(path.join(repository, "apps/server/package.json"));
  const entries = {};
  const manifest = { ...source, files: [], deleted: [], excluded: [...preservedGeneratedFiles, ".planning/**"] };
  for (const file of included) {
    try { const bytes = await readFile(path.join(repository, file)); entries[file] = bytes;
      manifest.files.push({ path: file, bytes: bytes.length, sha256: sha256(bytes) });
    } catch (error) { if (error.code !== "ENOENT") throw error; manifest.deleted.push(file); }
  }
  entries["SOURCE-STATE.json"] = Buffer.from(json(manifest));
  const bytes = require("fflate").zipSync(entries, { level: 6 });
  await writeFile(path.join(review, "source-snapshot.zip"), bytes);
  await writeFile(path.join(review, "source-snapshot.json"), json(manifest));
  const exclusions = [...preservedGeneratedFiles, ".planning"].map(file => `:(exclude)${file}`);
  // A binary patch must use repository bytes, never host textconv helpers
  // (Git for Windows' astextplain cannot convert these DOCX templates).
  await writeFile(path.join(review, "source-delta.patch"), git(["diff", "HEAD", "--binary", "--no-textconv", "--no-ext-diff", "--", ".", ...exclusions]));
  return { file: "source-snapshot.zip", sha256: sha256(bytes), includedFiles: manifest.files.length };
}

export async function trialSourceState(repository) {
  const gitText = args => execFileSync("git", args, { cwd: repository, encoding: "utf8" }).trim();
  const source = { branch: gitText(["branch", "--show-current"]), baseCommit: gitText(["rev-parse", "HEAD"]),
    state: gitText(["status", "--porcelain=v1"]) ? "worktree-changes" : "clean" };
  try {
    source.mergeParent = (await readFile(path.resolve(repository, gitText(["rev-parse", "--git-path", "MERGE_HEAD"])), "utf8")).trim();
    source.state = "pending-merge";
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  return source;
}

export function trialPreservationRecord(before, after, scope = "build") {
  if (scope !== "build" && scope !== "assembly") throw new Error(`Unknown preservation scope: ${scope}`);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`Existing generated-file edits changed during ${scope}.`);
  return { scope, before, after, unchanged: true, buildBeforeVerified: scope === "build",
    note: scope === "build" ? "已核验构建前后保留文件摘要一致。"
      : "仅验证本次重新组装；原构建前基线未持久化，构建期间保留文件是否变化未核验。" };
}

export async function assembleTrialDelivery({ repository, output, version, engine, checks, preservedBefore, preservationScope = "build" }) {
  const finalDelivery = path.join(output, "delivery");
  try {
    await stat(finalDelivery);
    throw new Error("This trial version already has a delivery directory. Preserve it; select a new version before rebuilding.");
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  if (checks.length !== 3 || checks.some(check => check.exitCode !== 0)) throw new Error("Trial delivery requires three successful typecheck records.");
  const delivery = await mkdtemp(path.join(output, "delivery-staging-")), review = path.join(output, "source-review");
  const samples = await copyTrialSamples(path.join(repository, "apps/server/resources/lexorder/samples/trial-case"), path.join(delivery, "trial-case"));
  const inspection = await inspectPackage(repository, output, version, samples, engine);
  const installer = `lexorder-win-x64-${version}.exe`;
  const installerPath = path.join(output, installer);
  const installerBytes = (await stat(installerPath)).size;
  const installerSha256 = sha256(await readFile(installerPath));
  const source = await trialSourceState(repository);
  const preservedAfter = await fileDigests(repository, preservedGeneratedFiles);
  const preservation = trialPreservationRecord(preservedBefore, preservedAfter, preservationScope);
  await writeFile(path.join(review, "package-inspection.json"), json(inspection));
  await writeFile(path.join(review, "typecheck-results.json"), json(checks));
  await writeFile(path.join(review, "preserved-worktree.json"), json(preservation));
  await copyFile(path.join(repository, ".cache/lexorder-trial/production-source.json"), path.join(review, "engine-production-source.json"));
  await copyFile(path.join(repository, "apps/server/resources/agent-sandbox/runtime/manifest.json"), path.join(review, "sandbox-manifest.json"));
  const sourceDescription = `${source.branch || "detached"}@${source.baseCommit}；${source.state}${source.mergeParent ? `；合并来源 ${source.mergeParent.replaceAll("\n", ", ")}` : ""}`;
  const checkRecoveryNote = checks.some(check => check.recordRecovery) ? "；检查记录从原日志和后续成功阶段恢复，未补造原执行起止时间" : "";
  const block = `<!-- trial-artifact:start -->\n\n| 本次产物 | 实际记录 |\n| --- | --- |\n| 版本 | ${version}；Windows x64 NSIS；未签名 |\n| 安装器 | ${installer} |\n| 大小 | ${installerBytes.toLocaleString("en-US")} 字节 |\n| SHA-256 | \`${installerSha256}\` |\n| 交付目录 | \`apps/desktop/dist-electron/lexorder-trial-${version}/delivery/\` |\n| 三端 typecheck | app、server、desktop 均退出 0${checkRecoveryNote}；记录 source-review/typecheck-results.json 和对应日志 |\n| 保留文件校验 | ${preservation.note}记录 source-review/preserved-worktree.json |\n| 封包检查 | 静态通过；${inspection.toolCount} 个助手工具、阶段服务和固定 ${trialSampleFiles.length} 文件样例齐全；未执行应用 |\n| 源码状态 | ${sourceDescription}；此命令不提交或推送 |\n\n<!-- trial-artifact:end -->`;
  for (const relative of ["docs/lexorder/release.md"]) {
    const file = path.join(repository, relative), content = await readFile(file, "utf8");
    if (!content.includes("<!-- trial-artifact:start -->")) throw new Error(`Missing artifact record marker: ${relative}`);
    await writeFile(file, content.replace(/<!-- trial-artifact:start -->[\s\S]*?<!-- trial-artifact:end -->/, block));
  }
  await copyFile(path.join(repository, "docs/lexorder/VERIFICATION.md"), path.join(review, "VERIFICATION.md"));
  const snapshot = await snapshotSource(repository, review, source);
  const assembledAt = new Date().toISOString();
  const versionRecord = { product: "律迹 / Lexorder", version, platform: "Windows x64", installer, installerBytes, installerSha256,
    signed: false, automaticUpdatesConfigured: false, source, sourceSnapshot: snapshot, engine,
    checked: checks.map(check => ({ command: [check.command, ...check.args].join(" "), exitCode: check.exitCode, log: `../source-review/${check.log}`, logSha256: check.logSha256, recordRecovery: check.recordRecovery })),
    preservation: { scope: preservation.scope, buildBeforeVerified: preservation.buildBeforeVerified, note: preservation.note, record: "../source-review/preserved-worktree.json" },
    staticInspection: "../source-review/package-inspection.json", sampleManifest: samples,
    pending: ["本安装版普通入口与保存重开", "两轮实际 Word/PDF 页码、书签与逐项对应", "Word/WPS 整篇渲染及编辑", "替换来源和界面竞态操作", "干净 Windows 安装启动、隔离及实际更新行为", "本安装版业务界面、外部服务及法律内容验收"],
    testsRun: false, uploaded: false, assembledAt, ...(preservationScope === "build" ? { builtAt: assembledAt } : {}) };
  // A later cleanup can remove the builder's intermediate installer copy.
  await copyFile(installerPath, path.join(delivery, installer));
  await copyFile(path.join(repository, "docs/lexorder/first-trial-guide.md"), path.join(delivery, "first-trial-guide.md"));
  await writeFile(path.join(delivery, "VERSION.json"), json(versionRecord));
  const sums = [`${installerSha256}  ${installer}`];
  for (const file of ["first-trial-guide.md", "VERSION.json"]) sums.push(`${sha256(await readFile(path.join(delivery, file)))}  ${file}`);
  sums.push(...samples.map(file => `${file.sha256}  trial-case/${file.path}`));
  await writeFile(path.join(delivery, "SHA256SUMS.txt"), sums.join("\n") + "\n");
  await rename(delivery, finalDelivery);
  return { delivery: finalDelivery, installer, installerBytes, installerSha256, snapshot };
}
