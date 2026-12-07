import { isAbsolute } from "node:path";
import { z } from "zod";
import { DEFAULT_MODEL_MIRROR, type ModelSourceSettings } from "./schema.js";
import { withFileWriteLock } from "../file-write-lock.js";
import type { ServerConfig } from "../types.js";
import { readJson, writeJson } from "./json-store.js";
import { offlineModelResponse } from "./model-offline-import.js";
import { lexorderSettingsPath } from "./settings-path.js";

const mirrorUrl = z.string().trim().transform(value => {
  const input = value || DEFAULT_MODEL_MIRROR;
  const url = URL.parse(input.includes("://") ? input : "https://" + input);
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return "";
  return url.href.replace(/\/+$/, "");
}).pipe(z.string().min(1, "Enter a mirror domain or an HTTP(S) URL."));

export const ModelSourceSchema = z.strictObject({
  mode: z.enum(["official", "mirror", "local"]),
  mirror: mirrorUrl,
  directory: z.string().trim(),
}).refine(value => value.mode !== "local" || isAbsolute(value.directory), {
  path: ["directory"], message: "Enter the full path of a local model directory.",
});

const configFile = (config: Pick<ServerConfig, "configPath">) => lexorderSettingsPath(config, "model-source.json");
const defaultSource: ModelSourceSettings = { mode: "official", mirror: DEFAULT_MODEL_MIRROR, directory: "" };

export async function readModelSource(config: Pick<ServerConfig, "configPath">): Promise<ModelSourceSettings> {
  const saved = await readJson(configFile(config));
  if (saved === undefined) return defaultSource;
  const source = ModelSourceSchema.parse(saved);
  return { mode: source.mode, mirror: source.mirror, directory: source.directory };
}

export async function writeModelSource(config: Pick<ServerConfig, "configPath">, source: ModelSourceSettings) {
  const path = configFile(config);
  return withFileWriteLock(path, async () => {
    await writeJson(path, source);
    return source;
  });
}

/** Read the persisted source at transfer time for both desktop and standalone OCR. */
export function lexorderModelFetch(
  config: Pick<ServerConfig, "configPath">,
  networkFetch: (url: string, init: RequestInit & { signal: AbortSignal }) => Promise<Response> = fetch,
) {
  return async (url: string, init: RequestInit & { signal: AbortSignal }): Promise<Response> => {
    const source = await readModelSource(config);
    const original = new URL(url);
    if (source.mode === "local") return offlineModelResponse(source.directory, original, init);
    const address = source.mode === "mirror" && original.origin === "https://huggingface.co"
      ? source.mirror + original.pathname + original.search
      : url;
    return networkFetch(address, { ...init, credentials: "omit" });
  };
}
