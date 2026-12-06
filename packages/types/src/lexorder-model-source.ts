export const DEFAULT_MODEL_MIRROR = "https://hf-mirror.com";
export type ModelSourceMode = "official" | "mirror" | "local";

type ModelSourceProblem = { kind: "checksum" } | { kind: "missing"; name: string };

export function modelSourceProblem(message: string): ModelSourceProblem | undefined {
  if (/model checksum mismatch|OCR model exceeds download limit/i.test(message)) return { kind: "checksum" };
  const missing = "Local model file missing: ";
  if (message.startsWith(missing)) return { kind: "missing", name: message.slice(missing.length) };
}

export type ModelSourceSettings = {
  mode: ModelSourceMode;
  mirror: string;
  directory: string;
};
