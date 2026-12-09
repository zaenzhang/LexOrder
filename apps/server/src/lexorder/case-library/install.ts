import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import { CaseIndexSchema } from "@legalwork/types/lexorder-case-library";
import { writeJson } from "../json-store.js";
import { buildCaseSearchIndex } from "./search-index.js";
import type { MarkdownEntry } from "../statute-sources/archive.js";

const manifest = z.object({ version: z.string().min(1) });
const safePart = /^[^\\/:*?"<>|]+$/u;

/** Writes cases/ from a prebuilt archive into stage, keeping only index entries whose files arrived. */
export async function installPrebuiltCases(
  stage: string, entries: AsyncIterable<MarkdownEntry> | Iterable<MarkdownEntry>, signal: AbortSignal, onEntry: () => void,
): Promise<{ count: number; version: string | null }> {
  let indexText: string | undefined, manifestText: string | undefined;
  const written = new Set<string>();
  for await (const entry of entries) {
    signal.throwIfAborted();
    onEntry();
    if (entry.path === "manifest.json") { manifestText = entry.text; continue; }
    const relative = entry.path.slice("cases/".length);
    if (relative === "index.json") { indexText = entry.text; continue; }
    const parts = relative.split("/");
    if (!entry.path.startsWith("cases/") || !parts.every(part => safePart.test(part) && part !== "..")) continue;
    const target = join(stage, ...parts);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, entry.text);
    written.add(relative);
  }
  if (!indexText) throw new Error("The download has no cases/index.json");
  const index = CaseIndexSchema.parse(JSON.parse(indexText));
  const cases = index.cases.filter(item => written.has(item.file.replace(/^cases\//u, "")));
  if (!cases.length) throw new Error("No cases could be imported from this source");
  const installed = cases.map(item => ({ ...item, file: item.file.replace(/^cases\//u, "") }));
  await writeJson(join(stage, "index.json"), { ...index, cases: installed });
  await buildCaseSearchIndex(stage, installed, signal);
  const version = manifestText ? manifest.safeParse(JSON.parse(manifestText)).data?.version ?? null : null;
  return { count: cases.length, version };
}
