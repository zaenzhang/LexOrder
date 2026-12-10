import { readdirSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { z } from "zod";
import { lexorderResources } from "../resources.js";

/** Pack layouts this version reads; a pack with another schemaVersion is not installed. */
export const practiceSchemaVersion = 1;

const PackFileSchema = z.object({
  schemaVersion: z.number().int(), id: z.string(), jurisdiction: z.string(), version: z.string().min(1),
  counts: z.record(z.string(), z.unknown()).default({}),
});
export type PracticePackFile = z.infer<typeof PackFileSchema>;

function packFile(directory: string): PracticePackFile | null {
  try {
    return PackFileSchema.parse(JSON.parse(readFileSync(join(directory, "pack.json"), "utf8")));
  } catch {
    return null;
  }
}

/** Practice packs that came with the installer, read at startup and for the settings view. */
export function bundledPracticePacks(): PracticePackFile[] {
  const root = join(lexorderResources(), "law-data");
  let names: string[];
  try { names = readdirSync(root); } catch { return []; }
  return names.flatMap(name => packFile(join(root, name)) ?? []);
}

/**
 * Whether a downloaded version replaces the installer's copy. Versions are release dates (2026.12.10) and compare
 * as text; a developer's copy from a checkout is "local" and sorts after every date, so it is never replaced.
 */
export const replacesBundled = (version: string, jurisdiction: string) => {
  const bundled = bundledPracticePacks().find(pack => pack.jurisdiction === jurisdiction);
  return !bundled || version > bundled.version;
};

/** Unpacks the plain ustar archive of a practice pack; every path sits under "<jurisdiction>/". */
export async function extractPracticePack(tar: string, jurisdiction: string, destination: string, signal: AbortSignal): Promise<void> {
  const bytes = await readFile(tar, { signal });
  const text = (from: number, to: number) => bytes.subarray(from, to).toString("utf8").replace(/\0.*$/su, "");
  const root = jurisdiction + "/";
  for (let offset = 0; offset + 512 <= bytes.length;) {
    signal.throwIfAborted();
    const name = text(offset, offset + 100);
    if (!name) break;
    const size = Number.parseInt(text(offset + 124, offset + 136).trim() || "0", 8);
    const type = bytes[offset + 156], prefix = text(offset + 345, offset + 500);
    const path = prefix ? prefix + "/" + name : name;
    if (!Number.isSafeInteger(size) || size < 0 || type !== 0 && type !== 48 && type !== 53) throw new Error("办案资料包的格式无法识别，未安装。");
    if (type !== 53) {
      const target = resolve(destination, path.startsWith(root) ? path.slice(root.length) : "\0");
      if (!target.startsWith(resolve(destination) + sep)) throw new Error("办案资料包含有包外路径，未安装。");
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, bytes.subarray(offset + 512, offset + 512 + size));
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  if (packFile(destination)?.jurisdiction !== jurisdiction) throw new Error("办案资料包缺少说明文件，未安装。");
}
