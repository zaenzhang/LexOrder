import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { createGunzip } from "node:zlib";
import { unzipSync } from "fflate";
import { sourceMarkdownPath } from "./registry.js";

export type MarkdownEntry = { path: string; text: string };
/** Maps an archive member name to the path kept for import, or null to skip it. */
export type ArchiveSelect = (name: string) => string | null;

function tarText(bytes: Buffer): string {
  return bytes.toString("utf8").replace(/\0.*$/su, "");
}

function paxFields(bytes: Buffer): Map<string, string> {
  const fields = new Map<string, string>();
  let offset = 0;
  while (offset < bytes.length) {
    const space = bytes.indexOf(32, offset);
    if (space < 0) break;
    const length = Number(bytes.subarray(offset, space).toString("ascii"));
    if (!Number.isSafeInteger(length) || length <= space - offset + 1 || offset + length > bytes.length) break;
    const entry = bytes.subarray(space + 1, offset + length - 1).toString("utf8");
    const equal = entry.indexOf("=");
    if (equal >= 0) fields.set(entry.slice(0, equal), entry.slice(equal + 1));
    offset += length;
  }
  return fields;
}

/** Read tar headers and selected Markdown only, without extracting archive paths to disk. */
export async function* tarMarkdown(
  archive: string, signal: AbortSignal, includeText: boolean, onCommit: (commit: string) => void,
  select: ArchiveSelect = sourceMarkdownPath,
): AsyncGenerator<MarkdownEntry> {
  const input = createReadStream(archive);
  const stream = input.pipe(createGunzip());
  input.on("error", error => stream.destroy(error));
  stream.on("error", () => undefined);
  const abort = () => { input.destroy(); stream.destroy(new Error("Import cancelled")); };
  signal.addEventListener("abort", abort, { once: true });
  const iterator: AsyncIterator<unknown> = stream[Symbol.asyncIterator]();
  let buffered: Buffer = Buffer.alloc(0);
  const take = async (size: number, keep: boolean): Promise<Buffer | null> => {
    const parts: Buffer[] = [];
    let remaining = size;
    while (remaining > 0) {
      signal.throwIfAborted();
      if (!buffered.length) {
        const next = await iterator.next();
        if (next.done) {
          if (remaining === size) return null;
          throw new Error("Truncated tar archive");
        }
        if (!Buffer.isBuffer(next.value)) throw new Error("Invalid tar stream");
        buffered = next.value;
      }
      const length = Math.min(remaining, buffered.length);
      if (keep) parts.push(buffered.subarray(0, length));
      buffered = buffered.subarray(length);
      remaining -= length;
    }
    return keep ? Buffer.concat(parts, size) : Buffer.alloc(0);
  };
  let nextPath: string | undefined;
  try {
    while (true) {
      const header = await take(512, true);
      if (!header || header.every(byte => byte === 0)) break;
      const sizeText = tarText(header.subarray(124, 136)).trim();
      const size = Number.parseInt(sizeText || "0", 8);
      if (!Number.isSafeInteger(size) || size < 0) throw new Error("Invalid tar entry size");
      const prefix = tarText(header.subarray(345, 500));
      const name = nextPath ?? [prefix, tarText(header.subarray(0, 100))].filter(Boolean).join("/");
      nextPath = undefined;
      const type = header[156];
      const metadata = type === 103 || type === 120 || type === 76;
      const path = type === 0 || type === 48 ? select(name) : null;
      const bytes = await take(size, metadata || Boolean(path && includeText));
      if (size && !bytes) throw new Error("Truncated tar entry");
      const padding = (512 - size % 512) % 512;
      if (padding && !await take(padding, false)) throw new Error("Truncated tar padding");
      if (metadata && bytes) {
        if (type === 76) nextPath = tarText(bytes).trimEnd();
        else {
          const fields = paxFields(bytes);
          const comment = fields.get("comment");
          if (comment && /^[a-f0-9]{40,64}$/iu.test(comment)) onCommit(comment.toLowerCase());
          if (type === 120) nextPath = fields.get("path");
        }
      } else if (path) yield { path, text: includeText && bytes ? bytes.toString("utf8") : "" };
    }
  } finally {
    signal.removeEventListener("abort", abort);
    stream.destroy();
    input.destroy();
  }
}

export async function zipMarkdown(
  archive: string, signal: AbortSignal, onCommit: (commit: string) => void, select: ArchiveSelect = sourceMarkdownPath,
): Promise<MarkdownEntry[]> {
  signal.throwIfAborted();
  const bytes = await readFile(archive);
  // GitHub ZIPs carry their exact repository commit in the archive comment.
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65_557); offset -= 1) {
    if (bytes.readUInt32LE(offset) !== 0x06054b50) continue;
    const length = bytes.readUInt16LE(offset + 20);
    const comment = bytes.subarray(offset + 22, offset + 22 + length).toString("utf8").trim();
    if (/^[a-f0-9]{40,64}$/iu.test(comment)) onCommit(comment.toLowerCase());
    break;
  }
  const unpacked = unzipSync(bytes, { filter: entry => select(entry.name) !== null });
  signal.throwIfAborted();
  return Object.entries(unpacked).flatMap(([name, text]) => {
    const path = select(name);
    return path ? [{ path, text: Buffer.from(text).toString("utf8") }] : [];
  });
}
