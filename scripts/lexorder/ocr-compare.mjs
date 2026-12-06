#!/usr/bin/env node
// @ts-check
/**
 * Opt-in OCR data collection, never part of tests or application startup.
 * Uses the shipped JSONL workers and already prepared model directories.
 * Run only when the operator chooses to measure the synthetic corpus.
 */
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { arch, cpus, platform, release, totalmem } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** @typedef {{id:string, category:string, title:string, manifest:string, image:string, truth:string, width:number, height:number, imageSha256:string, truthSha256:string}} Sample */
/** @typedef {{schemaVersion:1, datasetId:string, synthetic:true, status:string, samples:Sample[]}} Dataset */
/** @typedef {{referenceCharacters:number, recognizedCharacters:number, substitutions:number, deletions:number, insertions:number, distance:number, cer:number, accuracy:number}} Score */
/** @typedef {{code:string, message:string}} Failure */
/** @typedef {{id:string, label:string, model:string, worker:string, directory:string}} ModelSpec */
/** @typedef {{sampleId:string, category:string, modelId:string, status:"success"|"failed"|"skipped", durationMs:number|null, score:Score|null, error:Failure|null, rawJson:string|null, rawText:string|null, truncated:boolean, skipReason:string|null}} PageResult */
/** @typedef {{sampleIds:string[], pages:number, summary:ReturnType<typeof summarize>[], categories:Record<string,ReturnType<typeof summarize>[]>}} Paired */
/** @typedef {{schemaVersion:1, runId:string, startedAt:string, finishedAt:string, interrupted:boolean, warnings:string[], dataset:Record<string,unknown>, configuration:Record<string,unknown>, environment:Record<string,unknown>, models:Record<string,unknown>[], normalization:Record<string,unknown>, results:PageResult[], summary:ReturnType<typeof summarize>[], categories:Record<string,ReturnType<typeof summarize>[]>, paired:Paired}} Report */
/** @typedef {{id:number, resolve:(value:{raw:string, value:unknown})=>void, reject:(error:Error)=>void, timeout:NodeJS.Timeout, signal:AbortSignal, onAbort:()=>void}} Pending */

const root = fileURLToPath(new URL("../../", import.meta.url));
const maxPageBytes = 20 * 1024 * 1024;
const maxReplyBytes = 4 * 1024 * 1024;
const maxAlignmentCells = 25_000_000;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const normalization = {
  unicode: "NFC", characters: "Unicode code points", whitespace: "Remove Unicode White_Space only",
  punctuation: "Preserved", digits: "Preserved", case: "Preserved", width: "Preserved (no NFKC)",
  cer: "(substitutions + deletions + insertions) / referenceCharacters",
  accuracy: "1 - CER; may be negative; never clamped",
  tieBreak: "Equal-cost alignments prefer substitution, then deletion, then insertion",
  aggregation: "Micro-average over successful pages; failures and skips remain in coverage counts",
  maxAlignmentCells,
};

class CollectionError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) { super(message); this.code = code; }
}
/** @param {unknown} value @returns {value is Record<string,unknown>} */
function record(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
/** @param {unknown} error @returns {Failure} */
function failure(error) {
  return error instanceof CollectionError
    ? { code: error.code, message: error.message }
    : { code: "io-error", message: "文件或进程操作失败，请检查目录、模型文件及依赖。" };
}
/** @param {Buffer|string} bytes */
function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
/** @param {string} path */
async function fileDigest(path) {
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  return digest.digest("hex");
}
/** @param {string} path @param {number} limit */
async function boundedRead(path, limit) {
  const info = await stat(path);
  if (!info.isFile() || info.size > limit) throw new CollectionError("invalid-file", "文件类型或大小不符合样张约定。");
  const bytes = await readFile(path);
  if (bytes.length > limit) throw new CollectionError("file-changed", "读取时文件大小发生变化，请重试。");
  return bytes;
}
/** @param {string} base @param {string} path */
function inside(base, path) {
  const part = relative(base, path);
  return part === "" || (!isAbsolute(part) && part !== ".." && !part.startsWith(".." + sep));
}
/** @param {string} base @param {string} path */
async function sampleFile(base, path) {
  if (!path || isAbsolute(path) || path.includes("\\") || path.split("/").some(part => part === ".." || part === "")) {
    throw new CollectionError("invalid-sample-path", "样张路径必须是样张目录内的相对路径。");
  }
  const actual = await realpath(resolve(base, path));
  if (!inside(base, actual)) throw new CollectionError("outside-samples", "样张路径指向样张目录以外。");
  return actual;
}

/** @param {string[]} args */
function options(args) {
  /** @type {Record<string,string>} */
  const values = {};
  const accepted = new Set(["model-dir", "candidate-model-dir", "samples", "output", "timeout-ms", "categories", "node", "module-dir", "current-worker", "candidate-worker"]);
  for (let index = 0; index < args.length; index++) {
    const key = args[index];
    if (key === "--help") return null;
    if (!key?.startsWith("--") || !accepted.has(key.slice(2))) throw new CollectionError("invalid-option", `未知参数：${key}`);
    const value = args[++index];
    if (!value || value.startsWith("--") || values[key.slice(2)] !== undefined) throw new CollectionError("invalid-option", `参数缺少值或重复：${key}`);
    values[key.slice(2)] = value;
  }
  if (!values["model-dir"]) throw new CollectionError("model-directory-required", "请用 --model-dir 指定已安装 OCR 模型的 models 目录。");
  const timeoutMs = values["timeout-ms"] === undefined ? 120_000 : Number(values["timeout-ms"]);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 600_000) throw new CollectionError("invalid-timeout", "每页超时必须在 1000～600000 毫秒之间。");
  const runId = new Date().toISOString().replaceAll(":", "-") + "-" + randomUUID().slice(0, 8);
  return {
    runId, timeoutMs,
    samples: resolve(values.samples ?? join(root, "apps/server/resources/lexorder/ocr-samples")),
    output: resolve(values.output ?? join(root, "artifacts/lexorder/ocr-compare", runId)),
    node: values.node === undefined ? process.execPath : resolve(values.node),
    moduleDirectory: resolve(values["module-dir"] ?? join(root, "apps/server/node_modules")),
    categories: values.categories === undefined ? null : new Set(values.categories.split(",").map(item => item.trim()).filter(Boolean)),
    models: [
      { id: "current", label: "当前轻量模型", model: "pp-ocrv6-small", worker: resolve(values["current-worker"] ?? join(root, "apps/server/resources/ocr/native-worker.cjs")), directory: resolve(values["model-dir"]) },
      { id: "candidate", label: "候选服务器版识别模型", model: "pp-ocrv5-server-rec", worker: resolve(values["candidate-worker"] ?? join(root, "apps/server/resources/lexorder/ocr-high-accuracy-worker.cjs")), directory: resolve(values["candidate-model-dir"] ?? values["model-dir"]) },
    ],
  };
}

/** @param {unknown} value @returns {Sample} */
function parseSample(value) {
  if (!record(value)) throw new CollectionError("invalid-manifest", "样张条目不是对象。");
  const { id, category, title, manifest, image, truth, width, height, imageSha256, truthSha256 } = value;
  if (typeof id !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(id) ||
      typeof category !== "string" || !category || typeof title !== "string" ||
      typeof manifest !== "string" || typeof image !== "string" || typeof truth !== "string" ||
      typeof width !== "number" || typeof height !== "number" || !Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1 || width > 20000 || height > 20000 || width * height > 40_000_000 ||
      typeof imageSha256 !== "string" || !/^[a-f0-9]{64}$/.test(imageSha256) ||
      typeof truthSha256 !== "string" || !/^[a-f0-9]{64}$/.test(truthSha256)) throw new CollectionError("invalid-manifest", "样张清单字段、尺寸或 SHA-256 不合法。");
  return { id, category, title, manifest, image, truth, width, height, imageSha256, truthSha256 };
}
/** @param {string} directory */
async function readDataset(directory) {
  const base = await realpath(directory);
  const manifestPath = await sampleFile(base, "manifest.json");
  const bytes = await boundedRead(manifestPath, 2 * 1024 * 1024);
  /** @type {unknown} */
  const value = JSON.parse(bytes.toString("utf8"));
  if (!record(value) || value.schemaVersion !== 1 || value.synthetic !== true || typeof value.datasetId !== "string" ||
      typeof value.status !== "string" || !Array.isArray(value.samples) || value.samples.length < 1 || value.samples.length > 500) {
    throw new CollectionError("invalid-manifest", "需要 schemaVersion=1、synthetic=true 且含 1～500 页的样张清单。");
  }
  const samples = value.samples.map(parseSample);
  if (new Set(samples.map(sample => sample.id)).size !== samples.length) throw new CollectionError("duplicate-sample", "样张编号重复。");
  return { base, manifestSha256: sha256(bytes), datasetId: value.datasetId, status: value.status, samples };
}
/** @param {string} base @param {Sample} sample */
async function loadSample(base, sample) {
  const manifestPath = await sampleFile(base, sample.manifest);
  /** @type {unknown} */
  const pageManifest = JSON.parse((await boundedRead(manifestPath, 1024 * 1024)).toString("utf8"));
  if (!record(pageManifest) || pageManifest.id !== sample.id || pageManifest.category !== sample.category ||
      pageManifest.width !== sample.width || pageManifest.height !== sample.height ||
      pageManifest.imageSha256 !== sample.imageSha256 || pageManifest.truthSha256 !== sample.truthSha256) {
    throw new CollectionError("page-manifest-mismatch", "单页清单和总清单不一致。");
  }
  const image = await boundedRead(await sampleFile(base, sample.image), maxPageBytes);
  const truth = await boundedRead(await sampleFile(base, sample.truth), 1024 * 1024);
  if (sha256(image) !== sample.imageSha256 || sha256(truth) !== sample.truthSha256) throw new CollectionError("sample-hash-mismatch", "图片或标准文本的 SHA-256 与清单不一致。");
  if (image.length < 33 || !image.subarray(0, 8).equals(pngSignature) || image.toString("ascii", 12, 16) !== "IHDR" ||
      image.readUInt32BE(16) !== sample.width || image.readUInt32BE(20) !== sample.height) throw new CollectionError("invalid-png", "PNG 图片尺寸与清单不一致。");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(truth);
  if (!normalized(text).length) throw new CollectionError("empty-reference", "标准文本归一化后为空，无法计算 CER。");
  return { image, truth: text };
}

/** @param {string} output @param {string} samples */
async function createOutput(output, samples) {
  if (inside(samples, output)) throw new CollectionError("output-in-samples", "报告目录必须位于样张目录以外。");
  let ancestor = dirname(output);
  for (;;) {
    try {
      const actual = await realpath(ancestor);
      if (inside(samples, actual)) throw new CollectionError("output-in-samples", "报告目录的链接指向样张目录。");
      break;
    } catch (error) {
      if (error instanceof CollectionError) throw error;
      if (!record(error) || error.code !== "ENOENT" || dirname(ancestor) === ancestor) throw error;
      ancestor = dirname(ancestor);
    }
  }
  await mkdir(dirname(output), { recursive: true });
  const parent = await realpath(dirname(output));
  if (inside(samples, parent)) throw new CollectionError("output-in-samples", "报告目录不能指向样张目录。");
  try { await mkdir(output, { recursive: false }); }
  catch (error) {
    if (record(error) && error.code === "EEXIST") throw new CollectionError("output-exists", "报告目录已存在。请换一个新目录，原有报告不会被覆盖。");
    throw error;
  }
}

/** @param {ModelSpec} spec */
async function modelProvenance(spec) {
  const manifestPath = join(spec.directory, spec.model + ".json");
  const bytes = await boundedRead(manifestPath, 1024 * 1024);
  /** @type {unknown} */
  const manifest = JSON.parse(bytes.toString("utf8"));
  if (!record(manifest) || manifest.version !== 1 || manifest.model !== spec.model) throw new CollectionError("invalid-model-manifest", "模型清单的版本或模型编号不匹配。请先完成对应模型安装。");
  /** @type {{role:string, path:string, bytes:number, sha256:string}[]} */
  const assets = [];
  for (const role of ["det", "rec", "keys"]) {
    const path = manifest[role];
    if (typeof path !== "string" || !isAbsolute(path)) throw new CollectionError("invalid-model-asset", "模型清单必须提供已准备好的绝对资源路径。");
    const info = await stat(path);
    if (!info.isFile()) throw new CollectionError("missing-model-asset", "模型资源不是普通文件。");
    assets.push({ role, path, bytes: info.size, sha256: await fileDigest(path) });
  }
  return { ...spec, manifestPath, manifestSha256: sha256(bytes), workerSha256: await fileDigest(spec.worker), assets };
}

/** @param {Record<string,unknown>|undefined} model @param {string} role */
function modelAssetDigest(model, role) {
  if (!model || !Array.isArray(model.assets)) return null;
  for (const asset of model.assets) {
    if (record(asset) && asset.role === role && typeof asset.sha256 === "string") return asset.sha256;
  }
  return null;
}

/** One outstanding request per worker; no shell, downloads, or persistent settings writes. */
class WorkerChannel {
  /** @type {import("node:child_process").ChildProcessWithoutNullStreams|undefined} */
  child;
  /** @type {Pending|undefined} */
  pending;
  buffer = "";
  sequence = 0;
  /** @param {ModelSpec} spec @param {string} executable @param {string} moduleDirectory */
  constructor(spec, executable, moduleDirectory) { this.spec = spec; this.executable = executable; this.moduleDirectory = moduleDirectory; }
  start() {
    if (this.child) return this.child;
    const child = spawn(this.executable, [this.spec.worker, "--model", this.spec.model, "--model-dir", this.spec.directory], {
      stdio: ["pipe", "pipe", "pipe"], windowsHide: true,
      env: { ...process.env, NODE_PATH: this.moduleDirectory, BUN_BE_BUN: "1", HF_HUB_OFFLINE: "1", TRANSFORMERS_OFFLINE: "1" },
    });
    this.child = child;
    this.buffer = "";
    child.stdout.setEncoding("utf8");
    child.stderr.resume(); // Worker diagnostics may include paths; reports use stable error codes.
    child.stdin.on("error", () => { if (this.child === child) this.fail(new CollectionError("worker-input-failed", "无法发送页面到 OCR 进程。")); });
    child.stdout.on("data", chunk => {
      if (this.child !== child) return;
      this.buffer += chunk;
      if (Buffer.byteLength(this.buffer) > maxReplyBytes + 1024) return this.fail(new CollectionError("worker-output-too-large", "OCR 进程输出超过上限。"));
      const newline = this.buffer.indexOf("\n");
      if (newline < 0) return;
      const raw = this.buffer.slice(0, newline);
      this.buffer = this.buffer.slice(newline + 1);
      const pending = this.pending;
      if (!pending) return this.fail(new CollectionError("unexpected-worker-output", "OCR 进程返回了无对应请求的输出。"));
      try {
        /** @type {unknown} */
        const value = JSON.parse(raw);
        if (!record(value) || value.id !== pending.id) throw new CollectionError("worker-protocol-mismatch", "OCR 进程响应编号不匹配。");
        this.clearPending();
        pending.resolve({ raw, value });
      } catch (error) { this.fail(error instanceof CollectionError ? error : new CollectionError("invalid-worker-json", "OCR 进程未返回有效 JSON。")); }
    });
    child.on("error", () => { if (this.child === child) this.fail(new CollectionError("worker-start-failed", "无法启动 OCR 进程，请检查 Node 可执行文件和依赖。")); });
    child.on("close", () => {
      if (this.child !== child) return;
      this.child = undefined;
      this.fail(new CollectionError("worker-exited", "OCR 进程提前退出，请检查模型和依赖。"));
    });
    return child;
  }
  clearPending() {
    if (this.pending) { clearTimeout(this.pending.timeout); this.pending.signal.removeEventListener("abort", this.pending.onAbort); }
    this.pending = undefined;
  }
  /** @param {Error} error */
  fail(error) {
    const pending = this.pending;
    this.clearPending();
    this.close();
    pending?.reject(error);
  }
  /** @param {Buffer} image @param {Sample} sample @param {number} timeoutMs @param {AbortSignal} signal */
  request(image, sample, timeoutMs, signal) {
    signal.throwIfAborted();
    if (this.pending) throw new CollectionError("worker-busy", "同一个 OCR 进程仍有未完成页面。");
    const child = this.start();
    const id = ++this.sequence;
    return new Promise((/** @type {(value:{raw:string,value:unknown})=>void} */ resolveReply, reject) => {
      const onAbort = () => this.fail(new CollectionError("cancelled", "用户中止了本次采集。"));
      const timeout = setTimeout(() => this.fail(new CollectionError("page-timeout", "本页识别超时；下一页会重新启动该模型进程。")), timeoutMs);
      this.pending = { id, resolve: resolveReply, reject, timeout, signal, onAbort };
      signal.addEventListener("abort", onAbort, { once: true });
      child.stdin.write(JSON.stringify({ id, image: image.toString("base64"), width: sample.width, height: sample.height }) + "\n");
      if (signal.aborted) onAbort();
    });
  }
  close() {
    const child = this.child;
    this.child = undefined;
    this.buffer = "";
    if (child) { child.stdin.destroy(); child.kill(); }
  }
}

/** @param {string} text */
function normalized(text) { return Array.from(text.normalize("NFC").replace(/\p{White_Space}/gu, "")); }
/** O(recognized characters) memory; deterministic equal-cost Levenshtein tie breaking. */
/** @param {string} truth @param {string} text @returns {Score} */
function measure(truth, text) {
  const expected = normalized(truth), actual = normalized(text);
  if (expected.length < 1 || expected.length * actual.length > maxAlignmentCells) throw new CollectionError("alignment-limit", "字符对齐超出上限；已保留原始输出，本页不计入成功统计。");
  let previous = new Uint32Array(actual.length + 1), current = new Uint32Array(actual.length + 1);
  let prevS = new Uint32Array(actual.length + 1), curS = new Uint32Array(actual.length + 1);
  let prevD = new Uint32Array(actual.length + 1), curD = new Uint32Array(actual.length + 1);
  let prevI = new Uint32Array(actual.length + 1), curI = new Uint32Array(actual.length + 1);
  for (let j = 0; j <= actual.length; j++) { previous[j] = j; prevI[j] = j; }
  for (let i = 1; i <= expected.length; i++) {
    current[0] = i; curS[0] = 0; curD[0] = i; curI[0] = 0;
    for (let j = 1; j <= actual.length; j++) {
      const substitution = expected[i - 1] === actual[j - 1] ? 0 : 1;
      const diagonal = previous[j - 1] + substitution;
      const deletion = previous[j] + 1, insertion = current[j - 1] + 1;
      if (diagonal <= deletion && diagonal <= insertion) {
        current[j] = diagonal; curS[j] = prevS[j - 1] + substitution; curD[j] = prevD[j - 1]; curI[j] = prevI[j - 1];
      } else if (deletion <= insertion) {
        current[j] = deletion; curS[j] = prevS[j]; curD[j] = prevD[j] + 1; curI[j] = prevI[j];
      } else {
        current[j] = insertion; curS[j] = curS[j - 1]; curD[j] = curD[j - 1]; curI[j] = curI[j - 1] + 1;
      }
    }
    [previous, current] = [current, previous]; [prevS, curS] = [curS, prevS]; [prevD, curD] = [curD, prevD]; [prevI, curI] = [curI, prevI];
  }
  const substitutions = prevS[actual.length], deletions = prevD[actual.length], insertions = prevI[actual.length];
  const distance = substitutions + deletions + insertions;
  return { referenceCharacters: expected.length, recognizedCharacters: actual.length, substitutions, deletions, insertions, distance, cer: distance / expected.length, accuracy: 1 - distance / expected.length };
}

/** @param {PageResult[]} results @param {string} modelId */
function summarize(results, modelId) {
  const pages = results.filter(result => result.modelId === modelId);
  const successful = pages.filter(result => result.status === "success");
  let referenceCharacters = 0, recognizedCharacters = 0, substitutions = 0, deletions = 0, insertions = 0, durationMs = 0;
  for (const page of successful) {
    if (!page.score) continue;
    referenceCharacters += page.score.referenceCharacters; recognizedCharacters += page.score.recognizedCharacters;
    substitutions += page.score.substitutions; deletions += page.score.deletions; insertions += page.score.insertions;
  }
  for (const page of pages) durationMs += page.durationMs ?? 0;
  const distance = substitutions + deletions + insertions;
  const failed = pages.filter(result => result.status === "failed").length;
  const skipped = pages.filter(result => result.status === "skipped").length;
  return { modelId, total: pages.length, successful: successful.length, failed, skipped,
    complete: successful.length === pages.length && pages.length > 0,
    coverage: pages.length ? successful.length / pages.length : 0,
    referenceCharacters, recognizedCharacters, substitutions, deletions, insertions, distance,
    cer: referenceCharacters ? distance / referenceCharacters : null,
    accuracy: referenceCharacters ? 1 - distance / referenceCharacters : null,
    durationMs, meanSuccessfulPageMs: successful.length ? successful.reduce((total, page) => total + (page.durationMs ?? 0), 0) / successful.length : null,
  };
}

/** @param {Sample} sample @param {ModelSpec} model @returns {PageResult} */
function initialResult(sample, model) {
  return { sampleId: sample.id, category: sample.category, modelId: model.id, status: "failed", durationMs: null, score: null, error: null, rawJson: null, rawText: null, truncated: false, skipReason: null };
}
/** @param {string} output @param {Sample} sample @param {ModelSpec} model @param {WorkerChannel} worker @param {{image:Buffer,truth:string}} input @param {number} timeoutMs @param {AbortSignal} signal */
async function collect(output, sample, model, worker, input, timeoutMs, signal) {
  const result = initialResult(sample, model);
  const started = performance.now();
  try {
    const reply = await worker.request(input.image, sample, timeoutMs, signal);
    result.durationMs = performance.now() - started;
    const rawJson = `raw/${model.id}/${sample.id}.json`;
    await writeFile(join(output, rawJson), reply.raw + "\n", { flag: "wx" });
    result.rawJson = rawJson;
    if (!record(reply.value) || reply.value.error !== undefined) throw new CollectionError("recognition-failed", "OCR 进程报告本页识别失败。");
    const content = reply.value.result;
    if (!record(content) || typeof content.text !== "string" || typeof content.truncated !== "boolean" || !Array.isArray(content.regions)) {
      throw new CollectionError("invalid-ocr-content", "OCR 输出不符合 {text, regions, truncated} 约定。");
    }
    const rawText = `raw/${model.id}/${sample.id}.txt`;
    await writeFile(join(output, rawText), content.text, { flag: "wx" });
    result.rawText = rawText;
    result.truncated = content.truncated;
    if (content.truncated) throw new CollectionError("truncated-output", "OCR 输出被截断；本页保留原始结果，不当作完整成功页。");
    result.score = measure(input.truth, content.text);
    result.status = "success";
  } catch (error) {
    result.durationMs ??= performance.now() - started;
    result.error = signal.aborted ? { code: "cancelled", message: "用户中止了本次采集。" } : failure(error);
  }
  return result;
}

/** @param {unknown} value */
function cell(value) { return String(value).replaceAll("|", "\\|").replace(/[\r\n]/g, " "); }
/** @param {number|null} value */
function percent(value) { return value === null ? "—" : (value * 100).toFixed(2) + "%"; }
/** @param {Report} report */
function markdown(report) {
  const lines = ["# 中文 OCR 样张对比", "", `采集时间：${report.startedAt} ～ ${report.finishedAt}`, "",
    "仅衡量这批虚构样张。手写为程序合成，不代表真实笔迹、真实证件或真实案件材料的效果。", "",
    "签名、批注和印章常只占整页少数字符；整页高分仍可能掩盖漏掉整个字段。请结合样张与 raw 原始输出逐项核对这些内容。", "",
    "字符按 Unicode 码点计算；先 NFC，再只去 Unicode 空白。保留中文标点、大小写、数字、全半角差异。CER=(替换+删除+插入)/标准字符数；字符准确率=1−CER，可为负，不截成零。", "",
    "耗时包含首张的模型加载；两进程常驻，逐页交替先运行的模型。没有预热页；不是纯推理性能测试。模型不在脚本内下载或更换。", "",
    ...report.warnings.flatMap(warning => [`**对比条件提示：${warning}**`, ""]),
    "## 全部样张的覆盖情况与成功页微平均", "",
    "失败与跳过页不进入 CER 分母，也不伪装成识别为空。只有成功页时的均值不能代表整套样张；须同时看覆盖率及共同成功页。", "",
    "| 模型 | 成功/总页数 | 失败 | 跳过 | 覆盖率 | 标准字符 | 替换 | 删除 | 插入 | CER | 字符准确率 | 累计耗时(ms) |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"];
  for (const item of report.summary) lines.push(`| ${cell(item.modelId)} | ${item.successful}/${item.total} | ${item.failed} | ${item.skipped} | ${percent(item.coverage)} | ${item.referenceCharacters} | ${item.substitutions} | ${item.deletions} | ${item.insertions} | ${percent(item.cer)} | ${percent(item.accuracy)} | ${item.durationMs.toFixed(1)} |`);
  lines.push("", "## 分类微平均", "", "| 类别 | 模型 | 成功/总页数 | 失败 | 跳过 | CER | 字符准确率 |", "| --- | --- | ---: | ---: | ---: | ---: | ---: |");
  for (const [category, summaries] of Object.entries(report.categories)) {
    for (const item of summaries) lines.push(`| ${cell(category)} | ${cell(item.modelId)} | ${item.successful}/${item.total} | ${item.failed} | ${item.skipped} | ${percent(item.cer)} | ${percent(item.accuracy)} |`);
  }
  lines.push("", "## 两模型共同成功的同一批页面", "", `共同成功 ${report.paired.pages} 页。配对页编号与各分类配对统计见 report.json 的 paired 字段。未在两个模型都成功的页面不参与配对。`, "",
    "| 模型 | 配对页数 | 标准字符 | 替换 | 删除 | 插入 | CER | 字符准确率 |", "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const item of report.paired.summary) lines.push(`| ${cell(item.modelId)} | ${item.successful} | ${item.referenceCharacters} | ${item.substitutions} | ${item.deletions} | ${item.insertions} | ${percent(item.cer)} | ${percent(item.accuracy)} |`);
  const baseline = report.paired.summary.find(item => item.modelId === "current")?.accuracy;
  const candidate = report.paired.summary.find(item => item.modelId === "candidate")?.accuracy;
  if (typeof baseline === "number" && typeof candidate === "number") lines.push("", `共同成功页的候选模型准确率差：${((candidate - baseline) * 100).toFixed(2)} 个百分点（候选减当前）。`);
  lines.push("",
    "## 逐页结果", "", "| 样张 | 类别 | 模型 | 状态 | 标准字符 | 替换 | 删除 | 插入 | CER | 字符准确率 | 耗时(ms) | 原始输出 | 备注 |",
    "| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |");
  for (const item of report.results) {
    const score = item.score;
    lines.push(`| ${cell(item.sampleId)} | ${cell(item.category)} | ${cell(item.modelId)} | ${item.status} | ${score?.referenceCharacters ?? "—"} | ${score?.substitutions ?? "—"} | ${score?.deletions ?? "—"} | ${score?.insertions ?? "—"} | ${percent(score?.cer ?? null)} | ${percent(score?.accuracy ?? null)} | ${item.durationMs?.toFixed(1) ?? "—"} | ${item.rawJson ? `[JSON](${item.rawJson})` : "—"}${item.rawText ? ` [文本](${item.rawText})` : ""} | ${cell(item.error ? item.error.code + "：" + item.error.message : item.skipReason ?? "")} |`);
  }
  lines.push("", "## 可追溯信息", "", "report.json 保存样张清单、图片与标准文本摘要、实际模型资源摘要、worker 摘要、采集进程环境和请求的配置。模型名称来自 manifest，内容以实际 SHA-256 为准；脚本不宣称更大模型必然更准确。", "",
    "collectorNode 和 collectorExecutable 记录采集脚本自身的运行时；requestedWorkerExecutable 是请求启动的可执行文件路径。requestedModuleDirectoryDependencyVersions 只读取指定依赖目录的版本，没有探测 worker 实际加载的版本。NODE_PATH 是回退路径，worker 所在目录的 node_modules 可能优先。", "",
    `本次${report.interrupted ? "已中止，结果不完整" : report.summary.every(item => item.complete) ? "全部页面采集成功" : "有失败或跳过，结果不完整"}。`, "");
  return lines.join("\n");
}

/** @param {string} directory */
async function dependencyVersions(directory) {
  /** @type {Record<string,string|null>} */
  const versions = {};
  for (const name of ["@napi-rs/canvas", "onnxruntime-node", "paddleocr", "image-size"]) {
    try {
      /** @type {unknown} */
      const value = JSON.parse((await boundedRead(join(directory, name, "package.json"), 1024 * 1024)).toString("utf8"));
      versions[name] = record(value) && typeof value.version === "string" ? value.version : null;
    } catch { versions[name] = null; }
  }
  return versions;
}

async function main() {
  const settings = options(process.argv.slice(2));
  if (!settings) {
    process.stdout.write("用法：node scripts/lexorder/ocr-compare.mjs --model-dir <已安装的 models 目录> [--output <新的报告目录>] [--samples <样张目录>] [--categories print,table] [--timeout-ms 120000]\n高级参数：--candidate-model-dir、--node、--module-dir、--current-worker、--candidate-worker。默认比较 pp-ocrv6-small 与 pp-ocrv5-server-rec，不自动下载。\n");
    return;
  }
  const startedAt = new Date().toISOString();
  const dataset = await readDataset(settings.samples);
  const categories = [...new Set(dataset.samples.map(sample => sample.category))];
  if (settings.categories && (!settings.categories.size || [...settings.categories].some(category => !categories.includes(category)))) throw new CollectionError("unknown-category", "--categories 含有清单中不存在的类别，或没有选择类别。");
  await createOutput(settings.output, dataset.base);
  for (const spec of settings.models) await mkdir(join(settings.output, "raw", spec.id), { recursive: true });
  const controller = new AbortController();
  const abort = () => controller.abort();
  process.on("SIGINT", abort); process.on("SIGTERM", abort);
  /** @type {PageResult[]} */
  const results = [];
  /** @type {Map<string,Failure>} */
  const modelErrors = new Map();
  /** @type {Record<string,unknown>[]} */
  const models = [];
  const workers = new Map(settings.models.map(spec => [spec.id, new WorkerChannel(spec, settings.node, settings.moduleDirectory)]));
  try {
    for (const spec of settings.models) {
      try { models.push(await modelProvenance(spec)); }
      catch (error) { const problem = failure(error); modelErrors.set(spec.id, problem); models.push({ ...spec, preparationError: problem }); }
    }
    for (const [index, sample] of dataset.samples.entries()) {
      const excluded = settings.categories !== null && !settings.categories.has(sample.category);
      const skipped = excluded || controller.signal.aborted;
      /** @type {{image:Buffer,truth:string}|undefined} */
      let input;
      /** @type {Failure|undefined} */
      let sampleError;
      if (!skipped) {
        try { input = await loadSample(dataset.base, sample); }
        catch (error) { sampleError = failure(error); }
      }
      const order = index % 2 ? [...settings.models].reverse() : settings.models;
      for (const spec of order) {
        let result = initialResult(sample, spec);
        if (excluded || controller.signal.aborted) {
          result.status = "skipped"; result.skipReason = excluded ? "未选此类别" : "用户中止后尚未运行";
        } else if (sampleError || modelErrors.has(spec.id)) {
          result.error = sampleError ?? modelErrors.get(spec.id) ?? { code: "model-unavailable", message: "模型不可用。" };
        } else {
          const worker = workers.get(spec.id);
          if (!input || !worker) throw new CollectionError("internal-state", "比较脚本内部状态不完整。");
          result = await collect(settings.output, sample, spec, worker, input, settings.timeoutMs, controller.signal);
        }
        results.push(result);
        process.stdout.write(`${sample.id} / ${spec.id}: ${result.status}${result.score ? ` CER=${percent(result.score.cer)}` : ""}\n`);
      }
    }
  } finally {
    for (const worker of workers.values()) worker.close();
    process.removeListener("SIGINT", abort); process.removeListener("SIGTERM", abort);
  }
  const modelIds = settings.models.map(spec => spec.id);
  /** @type {string[]} */
  const warnings = [];
  const currentDetector = modelAssetDigest(models.find(model => model.id === "current"), "det");
  const candidateDetector = modelAssetDigest(models.find(model => model.id === "candidate"), "det");
  if (currentDetector && candidateDetector && currentDetector !== candidateDetector) {
    warnings.push("当前与候选模型使用的检测器 SHA-256 不同。这次结果包含检测器差异，不能把准确率差异仅归于识别模型；采集继续进行，具体摘要见 models.assets。");
  }
  const pairedIds = dataset.samples.filter(sample => modelIds.every(modelId => results.some(result => result.sampleId === sample.id && result.modelId === modelId && result.status === "success"))).map(sample => sample.id);
  const pairedSet = new Set(pairedIds), pairedResults = results.filter(result => pairedSet.has(result.sampleId));
  /** @type {Report} */
  const report = {
    schemaVersion: 1, runId: settings.runId, startedAt, finishedAt: new Date().toISOString(), interrupted: controller.signal.aborted, warnings,
    dataset: { id: dataset.datasetId, directory: dataset.base, manifestSha256: dataset.manifestSha256, synthetic: true, status: dataset.status, samples: dataset.samples },
    configuration: { timeoutMs: settings.timeoutMs, selectedCategories: settings.categories ? [...settings.categories] : categories, requestedWorkerExecutable: settings.node, requestedModuleDirectory: settings.moduleDirectory, modelDownload: false, firstPageIncludesModelLoad: true, warmupPages: 0, order: "Alternate first model by sample index; workers persist until failure or completion" },
    environment: { collectorNode: process.version, collectorExecutable: process.execPath, collectorPlatform: platform(), collectorArchitecture: arch(), osRelease: release(), cpu: cpus()[0]?.model ?? null, logicalCpus: cpus().length, memoryBytes: totalmem(), requestedWorkerExecutable: settings.node, requestedModuleDirectoryDependencyVersions: await dependencyVersions(settings.moduleDirectory), workerRuntimeProbed: false, dependencyResolutionNote: "Versions are read from the requested module directory only. NODE_PATH is a fallback; worker-relative node_modules may take precedence." },
    models, normalization, results,
    summary: modelIds.map(id => summarize(results, id)),
    categories: Object.fromEntries(categories.map(category => [category, modelIds.map(id => summarize(results.filter(result => result.category === category), id))])),
    paired: { sampleIds: pairedIds, pages: pairedIds.length, summary: modelIds.map(id => summarize(pairedResults, id)), categories: Object.fromEntries(categories.map(category => [category, modelIds.map(id => summarize(pairedResults.filter(result => result.category === category), id))])) },
  };
  await writeFile(join(settings.output, "report.json"), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  await writeFile(join(settings.output, "report.md"), markdown(report), { flag: "wx" });
  process.stdout.write(`报告已保存：${settings.output}\n`);
  process.exitCode = controller.signal.aborted ? 130 : results.some(result => result.status === "failed") ? 2 : 0;
}

await main().catch(error => {
  const problem = failure(error);
  process.stderr.write(`${problem.code}：${problem.message}\n`);
  process.exitCode = 1;
});
