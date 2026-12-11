import { LEXORDER_SPEECH_SNAPSHOTS } from "./audio/lexorder-models.mjs";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
// The server runs in its own process: read the model source here instead of importing the server bundle.
import { lexorderModelFetch } from "./lexorder-model-source.mjs";
import { resolveLegalworkServerConfigPath } from "./runtime.mjs";

// Hugging Face Model Hub metadata for the exact Sherpa snapshots. LFS provides
// the ONNX SHA-256 values; token files were hashed from their Git blob bytes.
/** @type {Record<string, { revision: string, files: Record<string, { bytes: number, sha256: string }> }>} */
const snapshots = {
  ...LEXORDER_SPEECH_SNAPSHOTS,
  "sherpa-onnx-whisper-tiny": {
    revision: "65176e2deb88badc814a94058666cadccc29b61c",
    files: {
      "tiny-encoder.int8.onnx": { bytes: 12937772, sha256: "d24fb083ae3b1041fc24e97971d60e280c9342201fbb67b0ab428a8b4a51a434" },
      "tiny-decoder.int8.onnx": { bytes: 89855401, sha256: "d2fece8dd42771f1df975c6c0445770d0c292bf7547c2cae04a6c0cc57540925" },
      "tiny-tokens.txt": { bytes: 816730, sha256: "b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126" },
    },
  },
  "sherpa-onnx-whisper-small": {
    revision: "8f3c18b358db4d1f2fc1eae49d75cd20989e4309",
    files: {
      "small-encoder.int8.onnx": { bytes: 112442483, sha256: "4cbe7b22fa9026b843b60a68640c747de05bafb1a11b57edc0e66c232d9f33a9" },
      "small-decoder.int8.onnx": { bytes: 262226114, sha256: "acad50b5c782696e91b55914cc5ab4f756f1532f76e22aa6fc615f39fb69a8ee" },
      "small-tokens.txt": { bytes: 816730, sha256: "b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126" },
    },
  },
  "sherpa-onnx-whisper-large-v3": {
    revision: "2a6507094dd6020d939d78e3f1834a1d06267fca",
    files: {
      "large-v3-encoder.int8.onnx": { bytes: 766671985, sha256: "d531cf17248acc43e8c09b472a0877055e770877857a5332fc1304b36534ec85" },
      "large-v3-decoder.int8.onnx": { bytes: 1008265203, sha256: "ebc6bfd88e162a46cb3edee8a7e727e1dcbc65cabecb19e2573695e4d495e1af" },
      "large-v3-tokens.txt": { bytes: 816730, sha256: "b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126" },
    },
  },
  "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8": {
    revision: "ed5d745623472f97cfc2e6c2916ee248798fc5a8",
    files: {
      "encoder.int8.onnx": { bytes: 652282294, sha256: "1afbe69c1ffdabee94755f42e4daf1d93549131a3da11356bda84fcef0f2c479" },
      "decoder.int8.onnx": { bytes: 11845274, sha256: "0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5" },
      "joiner.int8.onnx": { bytes: 6355277, sha256: "cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98" },
      "tokens.txt": { bytes: 93939, sha256: "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d" },
    },
  },
  vad: {
    revision: "fba88cd2e921609e7675c3aaf51e0b9b295da4bc",
    files: {
      "silero_vad.onnx": { bytes: 1807522, sha256: "a35ebf52fd3ce5f1469b2a36158dba761bc47b973ea3382b3186ca15b1f5af28" },
    },
  },
  "sherpa-onnx-pyannote-segmentation-3-0": {
    revision: "9403a6902bb58e3d5ae8c7e77c3422de279db2e0",
    files: {
      "model.onnx": { bytes: 5992913, sha256: "220ad67ca923bef2fa91f2390c786097bf305bceb5e261d4af67b38e938e1079" },
    },
  },
  "speaker-embedding-models": {
    revision: "a8055d6daef723a6a4ecf4de233708575bf4994f",
    files: {
      "3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx": { bytes: 29596979, sha256: "98daf9bcf1c8abf3db374fec4c27a5eda7c58705bb3f180d057b085a72a88bb5" },
    },
  },
};

/** @param {string} url */
function speechAsset(url) {
  const original = new URL(url);
  const [, owner, repo, resolvePath, , name] = original.pathname.split("/");
  const snapshot = snapshots[repo];
  const file = snapshot?.files[name];
  if (original.origin !== "https://huggingface.co" || owner !== "csukuangfj" || resolvePath !== "resolve" || !file) {
    throw new Error("Missing official speech model checksums for " + url);
  }
  original.pathname = "/" + owner + "/" + repo + "/resolve/" + snapshot.revision + "/" + name;
  return { ...file, url: original.href };
}

/**
 * Verify the body in the download stream so the existing installer publishes
 * only complete files. A cancelled or failed transfer still cleans up its .part file.
 * @param {string} url
 * @param {RequestInit & { signal: AbortSignal }} init
 * @returns {Promise<Response>}
 */
export async function fetchLexorderSpeechAsset(url, init) {
  const asset = speechAsset(url);
  if (init.method === "HEAD") {
    return new Response(null, { headers: { "Content-Length": String(asset.bytes) } });
  }
  const response = await lexorderModelFetch({ configPath: resolveLegalworkServerConfigPath() })(asset.url, init);
  if (!response.ok || !response.body) return response;
  const digest = createHash("sha256");
  let size = 0;
  const invalid = () => new Error("Speech model checksum mismatch");
  const checked = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > asset.bytes) throw invalid();
      digest.update(chunk);
      controller.enqueue(chunk);
    },
    flush() {
      if (size !== asset.bytes || digest.digest("hex") !== asset.sha256) throw invalid();
    },
  }));
  return new Response(checked, { status: response.status, headers: response.headers });
}

/** @param {string} url @param {string} file @param {AbortSignal} signal */
export async function verifiedSpeechAssetOnDisk(url, file, signal) {
  const expected = speechAsset(url);
  const info = await stat(file);
  if (!info.isFile() || info.size !== expected.bytes) return false;
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(file, { signal })) digest.update(chunk);
  return digest.digest("hex") === expected.sha256;
}
