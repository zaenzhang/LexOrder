import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { atomicPrivateFile, missingFile as isMissingFile } from "../connectors/storage-state.js";
import { ApiError } from "../errors.js";

export { isMissingFile };

export async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (isMissingFile(error)) return undefined;
    throw error;
  }
}

export function writeJson(path: string, value: unknown): Promise<void> {
  return atomicPrivateFile(path, JSON.stringify(value, null, 2) + "\n");
}

export async function projectLexorderPath(root: string, ...segments: string[]): Promise<string> {
  let path = root;
  for (const segment of [".legalwork", ...segments]) {
    path = join(path, segment);
    const info = await lstat(path).catch((error: unknown) => {
      if (!isMissingFile(error)) throw error;
      return undefined;
    });
    if (info?.isSymbolicLink()) {
      throw new ApiError(400, "lexorder_linked_metadata", "Case metadata cannot use a linked file or folder.");
    }
  }
  return path;
}
