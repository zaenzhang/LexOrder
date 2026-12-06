import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { isMissingFile } from "./json-store.js";

/** Stream the source file through the normal installer's size and SHA-256 checks. */
export async function offlineModelResponse(directory: string, url: URL, init?: RequestInit): Promise<Response> {
  const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const name = segments.at(-1);
  if (!name || segments.some(segment => segment === "." || segment === ".." || /[\\/:]/.test(segment))) {
    throw new Error("Invalid model asset path");
  }
  const paths = [join(directory, url.hostname, ...segments)];
  if (url.hostname === "huggingface.co" && segments[2] === "resolve") {
    const [owner, repository] = segments;
    paths.push(join(directory, owner, repository, name), join(directory, repository, name));
  }
  // Several OCR repositories publish a different file named inference.onnx.
  if (name !== "inference.onnx") paths.push(join(directory, name));

  for (const path of paths) {
    const file = await stat(path).catch((error: unknown) => {
      if (isMissingFile(error)) return undefined;
      throw error;
    });
    if (!file?.isFile()) continue;
    const signal = init?.signal ?? undefined;
    signal?.throwIfAborted();
    // Node's stream/web declarations differ from the DOM Response body type.
    const body = init?.method === "HEAD" ? null : Readable.toWeb(createReadStream(path, { signal }), {
      strategy: { highWaterMark: 64 * 1024, size: chunk => chunk.byteLength },
    }) as unknown as ReadableStream<Uint8Array>;
    return new Response(body, { headers: { "Content-Length": String(file.size) } });
  }
  throw new Error("Local model file missing: " + segments.join("/"));
}
