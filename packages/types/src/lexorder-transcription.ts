import type { AudioTranscribeLanguage } from "./audio.js";

/** Keep this additive contract usable before the shared audio entrypoint is wired. */
export type LexorderTranscribeLanguage = AudioTranscribeLanguage | "zh";

/** Host-only credentials are deliberately absent from every renderer contract. */
export type CnTranscriptionProviderId = "dashscope" | "iflytek" | "tencent";

export type CnTranscriptionService = {
  id: CnTranscriptionProviderId;
  modelId: string;
  name: string;
  endpoint: string | null;
  domain: string | null;
  region: "cn-mainland" | "unknown";
  configured: boolean;
  available: boolean;
  reason: string | null;
};

export type CnTranscriptionStatus = { services: CnTranscriptionService[]; error: string | null };

/** WAV is produced from the recorder's existing 16 kHz, mono Float32 stream. */
export type CnTranscriptionChunk = {
  provider: CnTranscriptionProviderId;
  modelId: string;
  language: LexorderTranscribeLanguage;
  audioBase64: string;
  startMs: number;
};

export type CnTranscriptionResult = {
  modelId: string;
  text: string;
  startMs: number;
  endMs: number;
  /** The API returns text, not word timestamps or speaker identities. */
  timing: "audio-chunk";
};
