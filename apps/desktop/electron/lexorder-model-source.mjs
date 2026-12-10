// The speech-model download source chosen in Settings → models (official, a
// Hugging Face mirror or a local folder), for the main process. The server now
// runs in its own process, so the main process must not import the embedded
// server bundle just for this: the logic lives here with Node built-ins only.
//
// Keep in step with apps/server/src/lexorder/model-mirrors.ts (settings file,
// defaults, validation) and model-offline-import.ts (local folder layout). The
// app parses "Local model file missing: <path>" (modelSourceProblem in
// packages/types/src/lexorder-model-source.ts), so that text must not change.
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";

/** Same value as DEFAULT_MODEL_MIRROR in packages/types/src/lexorder-model-source.ts (checked by a test). */
export const DEFAULT_MODEL_MIRROR = "https://hf-mirror.com";

/** @typedef {{ mode: "official" | "mirror" | "local", mirror: string, directory: string }} ModelSourceSettings */

/** @param {string | undefined} configPath the server's server.json */
export function modelSourcePath(configPath) {
  const directory = configPath ? path.dirname(path.resolve(configPath)) : path.join(os.homedir(), ".config", "legalwork");
  return path.join(directory, "lexorder", "model-source.json");
}

/** @param {unknown} value @returns {string} "" when it is not a usable HTTP(S) origin/path */
function mirrorUrl(value) {
  const input = String(value).trim() || DEFAULT_MODEL_MIRROR;
  let url;
  try {
    url = new URL(input.includes("://") ? input : "https://" + input);
  } catch {
    return "";
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return "";
  return url.href.replace(/\/+$/, "");
}

/**
 * @param {string | undefined} configPath
 * @returns {Promise<ModelSourceSettings>}
 */
export async function readModelSource(configPath) {
  const file = modelSourcePath(configPath);
  let saved;
  try {
    saved = JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error instanceof Error && Reflect.get(error, "code") === "ENOENT") {
      return { mode: "official", mirror: DEFAULT_MODEL_MIRROR, directory: "" };
    }
    throw error;
  }
  const invalid = () => new Error("Invalid model source settings in " + file);
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw invalid();
  const keys = Object.keys(saved);
  if (keys.length !== 3 || !["mode", "mirror", "directory"].every((key) => keys.includes(key))) throw invalid();
  const { mode, mirror, directory } = saved;
  if (!["official", "mirror", "local"].includes(mode) || typeof mirror !== "string" || typeof directory !== "string") throw invalid();
  const source = { mode, mirror: mirrorUrl(mirror), directory: directory.trim() };
  if (!source.mirror || (source.mode === "local" && !path.isAbsolute(source.directory))) throw invalid();
  return source;
}

/**
 * A model file from the local folder, streamed so the installer still checks its size and SHA-256.
 * @param {string} directory @param {URL} url @param {RequestInit} [init]
 * @returns {Promise<Response>}
 */
export async function offlineModelResponse(directory, url, init) {
  const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const name = segments.at(-1);
  if (!name || segments.some((segment) => segment === "." || segment === ".." || /[\\/:]/.test(segment))) {
    throw new Error("Invalid model asset path");
  }
  const paths = [path.join(directory, url.hostname, ...segments)];
  if (url.hostname === "huggingface.co" && segments[2] === "resolve") {
    const [owner, repository] = segments;
    paths.push(path.join(directory, owner, repository, name), path.join(directory, repository, name));
  }
  // Several OCR repositories publish a different file named inference.onnx.
  if (name !== "inference.onnx") paths.push(path.join(directory, name));

  for (const candidate of paths) {
    const file = await stat(candidate).catch((error) => {
      if (error instanceof Error && Reflect.get(error, "code") === "ENOENT") return undefined;
      throw error;
    });
    if (!file?.isFile()) continue;
    const signal = init?.signal ?? undefined;
    signal?.throwIfAborted();
    const body = init?.method === "HEAD" ? null : /** @type {ReadableStream<Uint8Array>} */ (/** @type {unknown} */ (
      Readable.toWeb(createReadStream(candidate, { signal }), {
        strategy: { highWaterMark: 64 * 1024, size: (chunk) => chunk.byteLength },
      })));
    return new Response(body, { headers: { "Content-Length": String(file.size) } });
  }
  throw new Error("Local model file missing: " + segments.join("/"));
}

/**
 * Reads the saved source at transfer time: a local folder answers from disk, the mirror
 * replaces huggingface.co, anything else goes out unchanged.
 * @param {{ configPath?: string }} config
 * @param {(url: string, init: RequestInit & { signal: AbortSignal }) => Promise<Response>} [networkFetch]
 */
export function lexorderModelFetch(config, networkFetch = fetch) {
  return async (/** @type {string} */ url, /** @type {RequestInit & { signal: AbortSignal }} */ init) => {
    const source = await readModelSource(config.configPath);
    const original = new URL(url);
    if (source.mode === "local") return offlineModelResponse(source.directory, original, init);
    const address = source.mode === "mirror" && original.origin === "https://huggingface.co"
      ? source.mirror + original.pathname + original.search
      : url;
    return networkFetch(address, { ...init, credentials: "omit" });
  };
}
