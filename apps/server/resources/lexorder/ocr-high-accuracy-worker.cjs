// @ts-check
// Same JSONL contract as resources/ocr/native-worker.cjs; no model downloads or application settings writes.
// Keep the v6-small detector and preprocessing fixed. Only the recognizer and matching dictionary change.
const { readFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { createRequire } = require("node:module");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const ort = require("onnxruntime-node");
const { imageSize } = require("image-size");
// Packaged workers receive native modules through NODE_PATH; ESM import ignores that path.
// paddleocr ships a CJS require export with ESM type declarations, so select its type resolution explicitly.
const loadDependency = createRequire(__filename);
/** @type {typeof import("paddleocr", { with: { "resolution-mode": "import" } })} */
const { PaddleOcrService, getModelPreset } = loadDependency("paddleocr");

globalThis.fetch = async () => { throw new Error("OCR 模型应已保存在本机。"); };
console.log = () => {};
console.error = () => {};

/** @type {Awaited<ReturnType<typeof load>> | undefined} */
let engine;

/** @param {string} flag */
function argument(flag) {
  const index = process.argv.indexOf(flag), value = process.argv[index + 1];
  if (index < 0 || !value || value.startsWith("--")) throw new Error("Missing worker argument");
  return value;
}

async function load() {
  if (argument("--model") !== "pp-ocrv5-server-rec") throw new Error("Invalid model");
  const directory = resolve(argument("--model-dir"));
  /** @type {unknown} */
  const manifest = JSON.parse(readFileSync(join(directory, "pp-ocrv5-server-rec.json"), "utf8"));
  if (!manifest || typeof manifest !== "object" || !("version" in manifest) || manifest.version !== 1 ||
      !("model" in manifest) || manifest.model !== "pp-ocrv5-server-rec" ||
      !("det" in manifest) || manifest.det !== join(directory, "pp-ocrv6-small", "det.onnx") ||
      !("rec" in manifest) || manifest.rec !== join(directory, "pp-ocrv5-server-rec", "rec.onnx") ||
      !("keys" in manifest) || manifest.keys !== join(directory, "pp-ocrv5-server-rec", "keys.txt")) throw new Error("Invalid manifest");
  // The paths above are host-prepared; the installer verifies SHA-256 and exact sizes before publication.
  /** @param {string} path */
  const modelBuffer = path => Uint8Array.from(readFileSync(path)).buffer;
  const dictionary = readFileSync(manifest.keys, "utf8").replace(/\r/g, "").split("\n");
  if (dictionary.at(-1) === "") dictionary.pop();
  if (dictionary.length !== 18383 || dictionary.some(value => !value)) throw new Error("Invalid dictionary");
  // The exported CTC dictionary excludes blank (inserted by paddleocr) and space.
  dictionary.push(" ");
  return PaddleOcrService.createInstance({
    ort: { Tensor: ort.Tensor, InferenceSession: { create: async buffer => {
      const session = await ort.InferenceSession.create(buffer, {
        executionProviders: ["cpu"], intraOpNumThreads: 4, interOpNumThreads: 1,
      });
      // ORT also supports non-tensor values. Paddle's interface only describes tensors.
      // Adapt that boundary explicitly instead of casting either library's declarations.
      return {
        inputNames: session.inputNames, outputNames: session.outputNames,
        inputMetadata: session.inputMetadata.map(metadata => ({ shape: metadata.isTensor ? metadata.shape : undefined })),
        /** @param {Record<string, unknown>} feeds */
        async run(feeds) {
          /** @type {Record<string, import("onnxruntime-node").Tensor>} */
          const tensors = {};
          for (const [name, value] of Object.entries(feeds)) {
            if (!(value instanceof ort.Tensor)) throw new Error("Invalid inference tensor");
            tensors[name] = value;
          }
          return session.run(tensors);
        },
        release: () => session.release(),
      };
    } } },
    modelPreset: "PP-OCRv5_server",
    // The v5 preset must not accidentally change detection's channel order, normalization or thresholds.
    detection: { ...getModelPreset("PP-OCRv6_small").detection, modelBuffer: modelBuffer(manifest.det), maxSideLength: 960, limitType: "max" },
    recognition: { modelBuffer: modelBuffer(manifest.rec), charactersDictionary: dictionary },
  });
}

/** @param {unknown} input */
async function recognize(input) {
  if (!input || typeof input !== "object" || !("width" in input) || !("height" in input) || !("image" in input) ||
      typeof input.width !== "number" || typeof input.height !== "number" || typeof input.image !== "string") throw new Error("Invalid image");
  const { width, height, image: encoded } = input;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > 20000 || height > 20000 || width * height > 40000000 || encoded.length > 28 * 1024 * 1024) throw new Error("Invalid dimensions");
  const bytes = Buffer.from(encoded, "base64");
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp = bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!bytes.length || bytes.length > 20 * 1024 * 1024 || !(png || jpeg || webp)) throw new Error("Unsupported image");
  const dimensions = imageSize(bytes);
  if (dimensions.width !== width || dimensions.height !== height) throw new Error("Invalid dimensions");
  const image = await loadImage(bytes);
  if (image.width !== width || image.height !== height) throw new Error("Invalid dimensions");
  const canvas = createCanvas(width, height), context = canvas.getContext("2d");
  context.fillStyle = "white"; context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, width, height).data;
  engine ??= await load();
  const source = { width, height, data: new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength) };
  const regions = (await engine.recognize(source)).filter(item => item.confidence >= 0.5 && item.text.trim()).flatMap(item => {
    const x = Math.max(0, item.box.x / width), y = Math.max(0, item.box.y / height);
    const right = Math.min(1, (item.box.x + item.box.width) / width), bottom = Math.min(1, (item.box.y + item.box.height) / height);
    return right > x && bottom > y ? [{ text: item.text, confidence: item.confidence, box: { x, y, width: right - x, height: bottom - y } }] : [];
  });
  const result = JSON.stringify({ text: regions.map(item => item.text).join("\n"), regions, truncated: false });
  if (Buffer.byteLength(result) > 4 * 1024 * 1024) throw new Error("Output too large");
  return result;
}

/** @param {string} line */
async function reply(line) {
  /** @type {number | string | null} */
  let id = null;
  try {
    /** @type {unknown} */
    const request = JSON.parse(line);
    if (!request || typeof request !== "object" || !("id" in request) ||
        (typeof request.id !== "number" && typeof request.id !== "string")) throw new Error("Invalid request");
    id = request.id;
    process.stdout.write(`{"id":${JSON.stringify(id)},"result":${await recognize(request)}}\n`);
  } catch { process.stdout.write(JSON.stringify({ id, error: "failed" }) + "\n"); }
}

// Process one bounded input line at a time; the parent already serializes requests.
/** @type {string[]} */
let parts = [];
let size = 0, queue = Promise.resolve();
process.stdin.setEncoding("utf8");
process.stdin.on("data", /** @param {string} chunk */ chunk => {
  let start = 0;
  for (let newline = chunk.indexOf("\n"); newline >= 0; newline = chunk.indexOf("\n", start)) {
    const part = chunk.slice(start, newline);
    size += Buffer.byteLength(part);
    if (size > 30 * 1024 * 1024) process.exit(4);
    parts.push(part);
    const line = parts.join("");
    parts = []; size = 0; start = newline + 1;
    queue = queue.then(() => reply(line));
  }
  const remaining = chunk.slice(start);
  parts.push(remaining); size += Buffer.byteLength(remaining);
  if (size > 30 * 1024 * 1024) process.exit(4);
});
process.stdin.on("end", () => { void queue.then(() => engine?.destroy()).finally(() => process.exit(0)); });
