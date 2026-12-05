import { applyEdits, modify, parse, printParseErrorCode } from "jsonc-parser";
import { randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { ApiError } from "./errors.js";
import { ensureDir, exists } from "./utils.js";

/** A reader (OpenCode's config watcher, a crash mid-write) never sees a
 * half-written file: the content lands in a sibling temp file first and is
 * renamed over the target. */
export async function writeFileAtomic(path: string, content: string): Promise<void> {
  const temp = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, content, "utf8");
    await rename(temp, path);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

interface ParseResult<T> {
  data: T;
  raw: string;
  invalid?: boolean;
}

export async function readJsoncFile<T>(path: string, fallback: T, options?: { allowInvalid?: boolean }): Promise<ParseResult<T>> {
  if (!(await exists(path))) {
    return { data: fallback, raw: "" };
  }
  const raw = await readFile(path, "utf8");
  const errors: { error: number; offset: number; length: number }[] = [];
  const data = parse(raw, errors, { allowTrailingComma: true }) as T;
  if (errors.length > 0) {
    if (options?.allowInvalid === true) return { data: fallback, raw, invalid: true };
    const details = errors.map((error) => ({
      code: printParseErrorCode(error.error),
      offset: error.offset,
      length: error.length,
    }));
    throw new ApiError(422, "invalid_jsonc", "Failed to parse JSONC", details);
  }
  return { data, raw };
}

export async function updateJsoncTopLevel(path: string, updates: Record<string, unknown>): Promise<void> {
  const hasFile = await exists(path);
  if (!hasFile) {
    await ensureDir(dirname(path));
    const content = JSON.stringify(updates, null, 2) + "\n";
    await writeFileAtomic(path, content);
    return;
  }

  let content = await readFile(path, "utf8");
  const formattingOptions = { insertSpaces: true, tabSize: 2, eol: "\n" };
  for (const [key, value] of Object.entries(updates)) {
    const edits = modify(content, [key], value, { formattingOptions });
    content = applyEdits(content, edits);
  }
  await writeFileAtomic(path, content.endsWith("\n") ? content : content + "\n");
}

export async function updateJsoncPath(path: string, jsonPath: (string | number)[], value: unknown): Promise<void> {
  const formattingOptions = { insertSpaces: true, tabSize: 2, eol: "\n" };
  const hasFile = await exists(path);
  if (!hasFile) {
    await ensureDir(dirname(path));
    let content = "{}\n";
    const edits = modify(content, jsonPath, value, { formattingOptions });
    content = applyEdits(content, edits);
    await writeFileAtomic(path, content.endsWith("\n") ? content : content + "\n");
    return;
  }

  let content = await readFile(path, "utf8");
  const edits = modify(content, jsonPath, value, { formattingOptions });
  content = applyEdits(content, edits);
  await writeFileAtomic(path, content.endsWith("\n") ? content : content + "\n");
}

export async function writeJsoncFile(path: string, value: unknown): Promise<void> {
  await ensureDir(dirname(path));
  const content = JSON.stringify(value, null, 2) + "\n";
  await writeFileAtomic(path, content);
}
