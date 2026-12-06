/**
 * Chinese sherpa-onnx models. URLs remain official identities: the existing
 * phase-1B fetcher applies the currently selected mirror/local source and
 * verifies every file against LEXORDER_SPEECH_SNAPSHOTS below.
 * Metadata: https://huggingface.co/api/models/csukuangfj/<repo>?blobs=true
 * ONNX digests are official LFS SHA-256; token digests were calculated from the
 * exact revision bytes on 2026-12-06. No ONNX weights are bundled here.
 */

/** @typedef {"sense-voice" | "paraformer"} LexorderAudioModelKind */
/** @typedef {Omit<import("@legalwork/types/audio").AudioModelCatalogEntry, "kind"> & {kind: LexorderAudioModelKind}} LexorderAudioModel */

/** @type {Record<string, { revision: string, files: Record<string, {bytes: number, sha256: string}> }>} */
export const LEXORDER_SPEECH_SNAPSHOTS = {
  "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17": {
    revision: "2365baeacb507f821a0c8120fcee3d484dba7a07",
    files: {
      "model.int8.onnx": { bytes: 239233841, sha256: "c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51" },
      "tokens.txt": { bytes: 315894, sha256: "f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc" },
    },
  },
  "sherpa-onnx-paraformer-zh-2024-03-09": {
    revision: "906992d326ebf0c5171cde675aa0902be9e5bc6c",
    files: {
      "model.int8.onnx": { bytes: 227330205, sha256: "90bc03034ae1bef9575f8cc798cd1519c8be8aa9e8b458a033e32017ff4d584c" },
      "tokens.txt": { bytes: 75354, sha256: "6c0e3b35cece259829e6cb5b8d90d13db88f61ea3a2953d11898e4b2bfd7a2e2" },
    },
  },
};

/** @param {string} repository */
function modelFiles(repository) {
  const snapshot = LEXORDER_SPEECH_SNAPSHOTS[repository];
  if (!snapshot) throw new Error("未登记的中文语音模型版本。");
  const base = `https://huggingface.co/csukuangfj/${repository}/resolve/${snapshot.revision}`;
  return ["model.int8.onnx", "tokens.txt"].map(name => ({ name, url: `${base}/${name}` }));
}

/** @type {LexorderAudioModel[]} */
export const LEXORDER_AUDIO_MODEL_CATALOG = [
  {
    id: "sensevoice-zh", label: "SenseVoice 中文",
    description: "本机识别普通话、粤语、英语、日语和韩语，带标点和数字归一。音频留在本机。",
    kind: "sense-voice", tier: "balanced", plan: "free", languages: "multilingual",
    approxSizeBytes: 239549735,
    files: modelFiles("sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17"),
  },
  {
    id: "paraformer-zh", label: "Paraformer 中文",
    description: "本机识别中文与夹杂的英语；不自动补入未识别的标点或事实。音频留在本机。",
    kind: "paraformer", tier: "balanced", plan: "free", languages: "multilingual",
    approxSizeBytes: 227405559,
    files: modelFiles("sherpa-onnx-paraformer-zh-2024-03-09"),
  },
];

/**
 * Feed this config to the existing VAD/offline recognizer worker. Other model
 * kinds return null so upstream Whisper/Parakeet behavior stays intact.
 * @param {{kind: string, files: Record<string, string>}} model
 * @param {string} language
 * @param {number} numThreads
 */
export function lexorderRecognizerConfig(model, language, numThreads) {
  if (model.kind !== "sense-voice" && model.kind !== "paraformer") return null;
  if (model.kind === "sense-voice" && !["auto", "zh", "en", "yue", "ja", "ko"].includes(language)) {
    throw new Error("SenseVoice 不支持所选语言，请选择中文、英语或自动识别。");
  }
  if (model.kind === "paraformer" && !["auto", "zh", "en"].includes(language)) {
    throw new Error("Paraformer 中文模型不支持所选语言，请选择中文或自动识别。");
  }
  const file = model.files["model.int8.onnx"];
  const tokens = model.files["tokens.txt"];
  if (!file || !tokens) throw new Error("中文语音模型文件不完整，请在模型管理中重新下载。");
  const common = { tokens, numThreads: Math.max(1, Math.min(16, Math.floor(numThreads) || 2)), provider: "cpu", debug: 0 };
  const featConfig = { sampleRate: 16000, featureDim: 80 };
  return model.kind === "sense-voice" ? {
    featConfig,
    modelConfig: { ...common, senseVoice: { model: file, language, useInverseTextNormalization: 1 } },
  } : {
    featConfig,
    modelConfig: { ...common, paraformer: { model: file } },
  };
}
