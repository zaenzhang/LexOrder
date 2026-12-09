import { MAINLAND_JURISDICTION } from "../mainland.js";
import type { CnTranscriptionChunk, CnTranscriptionResult } from "@legalwork/types/lexorder-transcription";
import { ApiError } from "../../errors.js";

export const DASHSCOPE_TRANSCRIPTION_MODEL_ID = "lexorder-dashscope-asr";
export const DASHSCOPE_ASR_MODEL = "qwen3-asr-flash";
export const DASHSCOPE_MAX_BASE64_BYTES = 10_000_000;
export const DASHSCOPE_DEFAULT_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1";

export type DashscopeConnection = { baseURL: string; apiKey: string };

/** Preserve the configured destination. This is URL validation, not a region gate. */
export function dashscopeEndpoint(baseURL: string): URL {
  let url: URL;
  try { url = new URL(baseURL); }
  catch { throw new ApiError(400, "transcription_endpoint_invalid", "百炼模型地址无效，请在模型连接设置中修改。"); }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new ApiError(400, "transcription_endpoint_invalid", "百炼模型地址须为不含账号、查询参数或片段的 HTTP(S) 地址。");
  }
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/chat/completions`;
  return url;
}

export function dashscopeRegion(hostname: string): typeof MAINLAND_JURISDICTION | "unknown" {
  return hostname === "dashscope.aliyuncs.com" || /^[a-z0-9-]+\.cn-beijing\.maas\.aliyuncs\.com$/i.test(hostname)
    ? MAINLAND_JURISDICTION : "unknown";
}

/** Validate the actual sample count instead of trusting a client duration claim. */
function wavDurationMs(base64: string): number {
  if (!base64 || base64.length > DASHSCOPE_MAX_BASE64_BYTES - 64 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) {
    throw new ApiError(400, "transcription_audio_invalid", "录音片段不是有效的 Base64 WAV，或编码后超过 10 MB。");
  }
  const wav = Buffer.from(base64, "base64");
  if (wav.toString("base64") !== base64) throw new ApiError(400, "transcription_audio_invalid", "录音片段的 Base64 编码无效。");
  // The recorder writes a canonical PCM WAV header; compressed/imported files
  // must be decoded through the existing capture pipeline before this route.
  if (wav.length <= 44 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.readUInt32LE(4) !== wav.length - 8
    || wav.toString("ascii", 8, 12) !== "WAVE" || wav.toString("ascii", 12, 16) !== "fmt "
    || wav.readUInt32LE(16) !== 16 || wav.readUInt16LE(20) !== 1 || wav.readUInt16LE(22) !== 1
    || wav.readUInt32LE(24) !== 16000 || wav.readUInt32LE(28) !== 32000 || wav.readUInt16LE(32) !== 2
    || wav.readUInt16LE(34) !== 16 || wav.toString("ascii", 36, 40) !== "data"
    || wav.readUInt32LE(40) !== wav.length - 44 || (wav.length - 44) % 2 !== 0) {
    throw new ApiError(400, "transcription_audio_invalid", "请使用录音页生成的 16 kHz 单声道 PCM WAV 片段。");
  }
  const durationMs = (wav.length - 44) / 32;
  if (durationMs > 300_000) throw new ApiError(400, "transcription_audio_too_long", "单次百炼转写片段不能超过 5 分钟。");
  return durationMs;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function readResult(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new ApiError(502, "transcription_response_invalid", "百炼未返回转写结果。");
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 512_000) {
        await reader.cancel();
        throw new ApiError(502, "transcription_response_invalid", "百炼转写结果过大，请缩短录音片段。");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, "transcription_response_invalid", "百炼返回的转写结果无法读取。");
  } finally { reader.releaseLock(); }
}

/** One paid request per chunk; no hidden retry, alternative provider or upload host. */
export async function transcribeDashscope(
  connection: DashscopeConnection,
  input: CnTranscriptionChunk,
  signal?: AbortSignal,
): Promise<CnTranscriptionResult> {
  if (input.modelId !== DASHSCOPE_TRANSCRIPTION_MODEL_ID || input.provider !== "dashscope") {
    throw new ApiError(400, "transcription_model_invalid", "请选择阿里云百炼转写服务。");
  }
  const durationMs = wavDurationMs(input.audioBase64);
  const url = dashscopeEndpoint(connection.baseURL);
  if (!connection.apiKey.trim()) throw new ApiError(409, "transcription_key_missing", "请先在模型连接中配置阿里云百炼 API 密钥。");
  const requestSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(35_000)]) : AbortSignal.timeout(35_000);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${connection.apiKey.trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: DASHSCOPE_ASR_MODEL,
        messages: [{ role: "user", content: [{ type: "input_audio", input_audio: { data: `data:audio/wav;base64,${input.audioBase64}` } }] }],
        stream: false,
        asr_options: { enable_itn: false, ...(input.language === "auto" ? {} : { language: input.language }) },
      }),
      signal: requestSignal,
      redirect: "error",
    });
  } catch {
    if (signal?.aborted) throw new ApiError(499, "transcription_cancelled", "转写已取消，录音仍保存在本机。");
    throw new ApiError(502, "transcription_request_failed", "百炼转写请求失败或超时，录音仍保存在本机。");
  }
  if (!response.ok) {
    await response.body?.cancel();
    const message = response.status === 401 || response.status === 403 ? "百炼密钥或模型权限不可用，请检查模型连接设置。"
      : response.status === 429 ? "百炼请求频率或账户额度已达上限，请稍后重试。"
      : "百炼转写未完成，录音仍保存在本机。";
    // Never echo a provider body, signed URL, Authorization header or key.
    throw new ApiError(502, "transcription_provider_error", message);
  }
  const data = await readResult(response);
  const first = record(data) && Array.isArray(data.choices) ? data.choices[0] : null;
  if (record(first) && (first.finish_reason === "length" || first.finish_reason === "content_filter")) {
    throw new ApiError(502, "transcription_response_incomplete", "百炼返回的转写不完整，请保留音频并重试较短片段。");
  }
  const message = record(first) && record(first.message) ? first.message : null;
  if (!message || typeof message.content !== "string") {
    throw new ApiError(502, "transcription_response_invalid", "百炼未返回可用的转写文本。");
  }
  signal?.throwIfAborted();
  return { modelId: DASHSCOPE_TRANSCRIPTION_MODEL_ID, text: message.content.trim(), startMs: input.startMs,
    endMs: input.startMs + durationMs, timing: "audio-chunk" };
}
