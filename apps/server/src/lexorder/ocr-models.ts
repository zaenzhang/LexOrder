import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { z } from "zod";
import { assetReady, downloadModelAsset, smallModelAssets, type ModelDownloadFetch, type ModelDownloadProgress } from "../ocr/models.js";
import type { LocalOcrRuntime } from "../ocr/local.js";
import { contentSchema, OCR_MAX_RESPONSE_BYTES, OcrError, type OcrEngine, type OcrEngineInfo } from "../ocr/types.js";
import { WorkerProcess } from "../ocr/worker-process.js";
import { lexorderModelFetch } from "./model-mirrors.js";

/** An optional recognizer, not a measured promise of improvement over the v6 small model. */
export const HIGH_ACCURACY_OCR_MODEL = "pp-ocrv5-server-rec";
export const highAccuracyLocalEngine = {
  id: "local-cn-accurate", label: "中文高精度 · 本地", kind: "local", model: HIGH_ACCURACY_OCR_MODEL,
} satisfies { id: string; label: string; kind: "local"; model: typeof HIGH_ACCURACY_OCR_MODEL };

// Official PaddlePaddle snapshot. The matching dictionary must never be replaced with v6's dictionary.
// https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec_onnx/tree/b70df217f4fd99d14f970bad092cebe7d74cc4d1
const recognizer = "https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec_onnx/resolve/b70df217f4fd99d14f970bad092cebe7d74cc4d1";
export const highAccuracyRecognitionAssets = [
  { name: "rec.onnx", url: `${recognizer}/inference.onnx`, bytes: 84503027, sha256: "d9dc333c9c7b042c6dffb8e33d72b6f65c9c1d463d0a3c2f78174fea55e94752" },
  { name: "inference.yml", url: `${recognizer}/inference.yml`, bytes: 148345, sha256: "2c719dba044c4e2228aef8ff92f5f575394d75d24c16de096a33b7cfd902f66d" },
];

const characterConfig = z.object({
  PostProcess: z.object({
    name: z.literal("CTCLabelDecode"),
    character_dict: z.array(z.string().min(1).max(64).refine(value => !/[\r\n]/.test(value))).length(18383),
  }),
});
const manifestSchema = z.strictObject({
  version: z.literal(1), model: z.literal(HIGH_ACCURACY_OCR_MODEL),
  det: z.string().min(1), rec: z.string().min(1), keys: z.string().min(1),
});

// This lookup is intentionally lazy: ocr/models.ts can re-export this module without a TDZ cycle.
function detectorAsset() {
  const asset = smallModelAssets.find(item => item.name === "det.onnx");
  if (!asset) throw new Error("缺少当前 OCR 检测模型定义。");
  return asset;
}

function modelPaths(directory: string) {
  const root = resolve(directory), assets = join(root, HIGH_ACCURACY_OCR_MODEL);
  return {
    root, assets,
    detectorDirectory: join(root, "pp-ocrv6-small"),
    manifest: join(root, `${HIGH_ACCURACY_OCR_MODEL}.json`),
    det: join(root, "pp-ocrv6-small", "det.onnx"),
    rec: join(assets, "rec.onnx"), keys: join(assets, "keys.txt"), config: join(assets, "inference.yml"),
  };
}

async function dictionaryText(config: string): Promise<string> {
  const value: unknown = parse(await readFile(config, "utf8"));
  return characterConfig.parse(value).PostProcess.character_dict.join("\n") + "\n";
}

async function publishText(path: string, value: string, signal: AbortSignal) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, value, { flag: "wx", mode: 0o600 });
    signal.throwIfAborted();
    await rename(temporary, path);
  } finally { await rm(temporary, { force: true }); }
}

/** Full cold download; an already verified detector is reused without another transfer. */
export function highAccuracyDownloadBytes(): number {
  return detectorAsset().bytes + highAccuracyRecognitionAssets.reduce((total, asset) => total + asset.bytes, 0);
}

/**
 * Pass OcrRuntime's existing download callback (lexorderModelFetch from server startup).
 * Every asset retains the upstream installer's size, SHA-256, cancellation and atomic publication checks.
 * The small recognizer and its manifest are not changed; only its identical detector is reused.
 */
export async function prepareHighAccuracyModel(
  directory: string, signal: AbortSignal, download: ModelDownloadFetch, progress?: ModelDownloadProgress,
): Promise<void> {
  signal.throwIfAborted();
  const paths = modelPaths(directory);
  await mkdir(paths.detectorDirectory, { recursive: true, mode: 0o700 });
  await mkdir(paths.assets, { recursive: true, mode: 0o700 });
  await downloadModelAsset(detectorAsset(), paths.det, signal, download, progress);
  for (const asset of highAccuracyRecognitionAssets) {
    await downloadModelAsset(asset, join(paths.assets, asset.name), signal, download, progress);
  }
  await publishText(paths.keys, await dictionaryText(paths.config), signal);
  const manifest = manifestSchema.parse({ version: 1, model: HIGH_ACCURACY_OCR_MODEL, det: paths.det, rec: paths.rec, keys: paths.keys });
  await publishText(paths.manifest, JSON.stringify(manifest) + "\n", signal);
}

/** Standalone preparation uses exactly the same saved official / mirror / local source settings. */
export function prepareHighAccuracyModelFromSource(
  config: Parameters<typeof lexorderModelFetch>[0], directory: string, signal: AbortSignal, progress?: ModelDownloadProgress,
): Promise<void> {
  return prepareHighAccuracyModel(directory, signal, lexorderModelFetch(config), progress);
}

export async function highAccuracyModelReady(directory: string, signal?: AbortSignal): Promise<boolean> {
  signal?.throwIfAborted();
  const paths = modelPaths(directory);
  try {
    const manifest = manifestSchema.parse(JSON.parse(await readFile(paths.manifest, "utf8")));
    if (manifest.det !== paths.det || manifest.rec !== paths.rec || manifest.keys !== paths.keys) return false;
    if (!await assetReady(paths.det, detectorAsset(), signal)) return false;
    for (const asset of highAccuracyRecognitionAssets) {
      if (!await assetReady(join(paths.assets, asset.name), asset, signal)) return false;
    }
    const ready = await readFile(paths.keys, "utf8") === await dictionaryText(paths.config);
    signal?.throwIfAborted();
    return ready;
  } catch { signal?.throwIfAborted(); return false; }
}

export function highAccuracyWorkerPath(): string {
  const source = fileURLToPath(new URL("../../resources/lexorder/ocr-high-accuracy-worker.cjs", import.meta.url));
  const resources = "resourcesPath" in process && typeof process.resourcesPath === "string" ? process.resourcesPath : undefined;
  const bundled = resources ? join(resources, "lexorder", "ocr-high-accuracy-worker.cjs") : undefined;
  // Resolve this worker itself: standalone OCR does not require the separate statute resource pack.
  return bundled && existsSync(bundled) ? bundled : source;
}

function workerEnvironment(moduleDirectory: string): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {};
  // Match the existing local worker: model processes do not inherit API credentials.
  for (const key of ["PATH", "HOME", "USERPROFILE", "SYSTEMROOT", "WINDIR", "TMPDIR", "TMP", "TEMP", "LANG", "LC_ALL", "LC_CTYPE"]) {
    const value = process.env[key];
    if (value !== undefined) environment[key] = value;
  }
  return { ...environment, NODE_PATH: moduleDirectory, BUN_BE_BUN: "1", HF_HUB_OFFLINE: "1", TRANSFORMERS_OFFLINE: "1", TOKENIZERS_PARALLELISM: "false", PYTHONNOUSERSITE: "1" };
}

/** Uses the existing OcrEngine and WorkerProcess contracts, including cancellation and idle cleanup. */
export function createHighAccuracyOcrEngine(
  settings: Pick<OcrEngineInfo, "id" | "label">, runtime: Pick<LocalOcrRuntime, "modelDirectory" | "native">,
): OcrEngine {
  const info: OcrEngineInfo = {
    id: settings.id, label: settings.label, model: HIGH_ACCURACY_OCR_MODEL, execution: "local", regions: true,
    languages: ["zh-Hans", "zh-Hant", "en", "ja"], warnings: ["recognition-errors-possible"], concurrentPages: 1,
  };
  let worker: WorkerProcess | undefined;
  return {
    info,
    async recognize(page, context) {
      context.signal.throwIfAborted();
      const native = runtime.native, path = highAccuracyWorkerPath();
      if (!native || !existsSync(path)) throw new OcrError("runtime-unavailable", "请先安装中文高精度 OCR 运行组件。");
      if (!await highAccuracyModelReady(runtime.modelDirectory, context.signal)) {
        throw new OcrError("runtime-unavailable", "请先下载或重新导入完整的中文高精度 OCR 模型。");
      }
      worker ??= new WorkerProcess({
        executable: native.executable, args: [path, "--model", HIGH_ACCURACY_OCR_MODEL, "--model-dir", runtime.modelDirectory],
        env: workerEnvironment(native.moduleDirectory), maxReply: OCR_MAX_RESPONSE_BYTES,
        unavailable: "中文高精度 OCR 运行组件不可用。", failed: "中文高精度 OCR 识别失败，请检查模型文件。",
      });
      const output = await worker.request({ image: Buffer.from(page.data).toString("base64"), width: page.width, height: page.height }, context.signal);
      const parsed = contentSchema.safeParse(output);
      if (!parsed.success) throw new OcrError("invalid-response", "中文高精度 OCR 返回了无效结果。");
      return parsed.data;
    },
    close() { worker?.close(); worker = undefined; },
  };
}
