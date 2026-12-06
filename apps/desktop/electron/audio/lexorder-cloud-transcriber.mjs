// @ts-check
import { EventEmitter } from "node:events";

const RATE = 16000;
const CHUNK_SAMPLES = RATE * 15;
const MAX_WAITING_SAMPLES = RATE * 30;
export const LEXORDER_DASHSCOPE_MODEL_ID = "lexorder-dashscope-asr";

/** @param {unknown} modelId */
export function isLexorderCloudTranscriptionModel(modelId) {
  return modelId === LEXORDER_DASHSCOPE_MODEL_ID;
}

/** @typedef {{ audio: Buffer, startMs: number, endMs: number }} Chunk */
/** @typedef {{ id: string, pending: Buffer[], pendingSamples: number, quietSamples: number,
 * offsetSamples: number, waitingSamples: number, queue: Chunk[], busy: boolean,
 * ending: boolean, cancelled: boolean, finalized: boolean, count: number, abort: AbortController }} Stream */
/** @typedef {{ type: 'load' } | { type: 'begin', streamId: string, ephemeral?: boolean, diarize?: boolean }
 * | { type: 'pcm', streamId: string, buffer: ArrayBuffer } | { type: 'finalize' | 'drop', streamId: string }
 * | { type: 'stop' }} WorkerMessage */

/** @param {Buffer} pcm */
function wav(pcm) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(pcm.length + 36, 4); header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24); header.writeUInt32LE(RATE * 2, 28); header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34); header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function record(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }

/** Worker-compatible cloud adapter. The existing recorder owns local audio files,
 * event fanout and transcripts; this class only turns PCM into bounded ASR requests.
 * Quiet frames are preferred boundaries, never removed from the recording timeline.
 */
export class LexorderCloudTranscriber extends EventEmitter {
  /** @param {{ modelId: string, language: import('@legalwork/types/lexorder-transcription').LexorderTranscribeLanguage,
   * requestChunk: (input: import('@legalwork/types/lexorder-transcription').CnTranscriptionChunk, signal: AbortSignal) => Promise<unknown> }} options */
  constructor(options) {
    super();
    this.modelId = options.modelId;
    this.language = options.language;
    this.requestChunk = options.requestChunk;
    /** @type {Map<string, Stream>} */
    this.streams = new Map();
    this.stopped = false;
  }

  /** @param {WorkerMessage} message */
  postMessage(message) {
    if (this.stopped) return;
    if (message.type === "stop") { this.kill(); return; }
    if (message.type === "load") {
      queueMicrotask(() => { if (!this.stopped) this.emit("message", { type: "ready" }); });
      return;
    }
    if (message.type === "begin") {
      if (this.streams.has(message.streamId)) this.drop(message.streamId);
      this.streams.set(message.streamId, { id: message.streamId, pending: [], pendingSamples: 0, quietSamples: 0,
        offsetSamples: 0, waitingSamples: 0, queue: [], busy: false, ending: false, cancelled: false,
        finalized: false, count: 0, abort: new AbortController() });
      return;
    }
    const stream = this.streams.get(message.streamId);
    if (!stream || stream.cancelled || stream.finalized) return;
    if (message.type === "drop") { this.drop(stream.id); return; }
    if (message.type === "finalize") {
      stream.ending = true;
      this.enqueue(stream);
      void this.drain(stream);
      return;
    }
    if (stream.ending || message.type !== "pcm") return;
    if (message.buffer.byteLength % 4 !== 0) {
      this.fail(stream, "音频片段格式无效，录音已保留在本机。");
      return;
    }
    const samples = new Float32Array(message.buffer);
    for (let offset = 0; offset < samples.length && !stream.cancelled; offset += 320) {
      const frame = samples.subarray(offset, Math.min(offset + 320, samples.length));
      const pcm = Buffer.alloc(frame.length * 2);
      let energy = 0;
      for (let index = 0; index < frame.length; index++) {
        const value = Number.isFinite(frame[index]) ? Math.max(-1, Math.min(1, frame[index])) : 0;
        energy += value * value;
        pcm.writeInt16LE(Math.round(value * (value < 0 ? 32768 : 32767)), index * 2);
      }
      stream.pending.push(pcm);
      stream.pendingSamples += frame.length;
      stream.quietSamples = energy / frame.length < 0.0001 ? stream.quietSamples + frame.length : 0;
      if (stream.pendingSamples + stream.waitingSamples > MAX_WAITING_SAMPLES) {
        this.fail(stream, "百炼转写未能跟上录音速度，已停止转写；音频保留在本机。");
        return;
      }
      if (stream.pendingSamples >= CHUNK_SAMPLES || (stream.pendingSamples >= RATE * 3 && stream.quietSamples >= RATE * 0.8)) {
        this.enqueue(stream);
      }
    }
    void this.drain(stream);
  }

  /** @param {Stream} stream */
  enqueue(stream) {
    if (!stream.pendingSamples) return;
    const pcm = Buffer.concat(stream.pending);
    stream.queue.push({ audio: wav(pcm), startMs: stream.offsetSamples * 1000 / RATE,
      endMs: (stream.offsetSamples + stream.pendingSamples) * 1000 / RATE });
    stream.waitingSamples += stream.pendingSamples;
    stream.offsetSamples += stream.pendingSamples;
    stream.pending = [];
    stream.pendingSamples = 0;
    stream.quietSamples = 0;
    if (stream.queue.length > 2) this.fail(stream, "百炼转写响应较慢，已停止转写；音频保留在本机。");
  }

  /** @param {Stream} stream */
  async drain(stream) {
    if (stream.busy || stream.cancelled || stream.finalized || this.stopped) return;
    stream.busy = true;
    try {
      while (stream.queue.length && !stream.cancelled && !this.stopped) {
        const chunk = stream.queue.shift();
        if (!chunk) break;
        stream.waitingSamples -= (chunk.audio.length - 44) / 2;
        const result = await this.requestChunk({ provider: "dashscope", modelId: this.modelId, language: this.language,
          audioBase64: chunk.audio.toString("base64"), startMs: chunk.startMs },
        AbortSignal.any([stream.abort.signal, AbortSignal.timeout(38_000)]));
        if (stream.cancelled || this.stopped) return;
        if (!record(result) || result.modelId !== this.modelId || result.timing !== "audio-chunk"
          || typeof result.text !== "string" || result.text.length > 200_000
          || typeof result.startMs !== "number" || typeof result.endMs !== "number"
          || !Number.isFinite(result.startMs) || !Number.isFinite(result.endMs)
          || Math.abs(result.startMs - chunk.startMs) > 1 || Math.abs(result.endMs - chunk.endMs) > 1) {
          throw new Error("invalid-transcription-response");
        }
        if (result.text.trim()) this.emit("message", { type: "segment", streamId: stream.id,
          id: `cn-asr-${++stream.count}`, startMs: chunk.startMs, endMs: chunk.endMs,
          text: result.text.trim(), speaker: null });
      }
      if (stream.ending && !stream.cancelled && !this.stopped && !stream.queue.length && !stream.pendingSamples) {
        stream.finalized = true;
        this.emit("message", { type: "finalized", streamId: stream.id, speakers: [] });
        this.streams.delete(stream.id);
      }
    } catch {
      if (!stream.cancelled && !this.stopped) this.fail(stream, "百炼转写未完成，请检查连接、密钥或账户额度；录音保留在本机。");
    } finally { stream.busy = false; }
  }

  /** @param {Stream} stream @param {string} message */
  fail(stream, message) {
    this.drop(stream.id);
    this.emit("message", { type: "stream-error", streamId: stream.id, error: message });
  }

  /** @param {string} id */
  drop(id) {
    const stream = this.streams.get(id);
    if (!stream) return;
    stream.cancelled = true;
    stream.abort.abort();
    stream.pending = [];
    stream.queue = [];
    stream.pendingSamples = 0;
    stream.waitingSamples = 0;
    this.streams.delete(id);
  }

  kill() {
    this.stopped = true;
    for (const id of this.streams.keys()) this.drop(id);
  }
}
