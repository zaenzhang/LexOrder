import { stat } from "node:fs/promises";
import { extname } from "node:path";
import { CORPUS_EXTENSIONS, CorpusNeedsOcrError } from "../../corpus/extract.js";
import type { DocumentPreparation } from "../../document-preparation/service.js";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { extractChronology, readChronologyRecord, recordAutomaticChronology } from "./store.js";
import type { ChronologyHistory } from "./schema.js";

/** Turns off reading new matter material into the chronology. Manual extraction stays available. */
export const AUTO_EXTRACT_CHRONOLOGY = true;

const MAX_FILE_BYTES = 64 * 1024 * 1024;
const RETRIES = 3;
const DEBOUNCE_MS = 1500;
const actor: ChronologyHistory["actor"] = { kind: "client", role: "automatic", sessionId: null };
// The app's own outputs: drafts and chronology exports (文书/), evidence exports (证据导出/), and support or temporary files (.legalwork/, .大事记-….tmp).
const OUTPUT = /^(?:文书|证据导出)(?:\/|$)|(?:^|\/)\./u;
// Mail and WeChat imports keep originals and three renderings; only the Markdown transcript is read, through its import record.
const IMPORT = /^(?:微信导入|邮件导入)\//u;
const TRANSCRIPT = /^(?:微信导入|邮件导入)\/(?:wechat|mail)-[a-f0-9]{64}\/整理稿（草稿）\.md$/u;

/** Whether a matter file is material for automatic reading. Outputs, import internals and unsupported types are left out silently. */
export function automaticChronologyMaterial(relativePath: string): boolean {
  if (OUTPUT.test(relativePath)) return false;
  if (IMPORT.test(relativePath)) return TRANSCRIPT.test(relativePath);
  return CORPUS_EXTENSIONS.has(extname(relativePath).toLowerCase());
}

/** Reads files one at a time into pending chronology events. Never throws; each file's outcome is recorded. */
export async function runAutomaticChronology(workspace: WorkspaceRoots, paths: readonly string[], preparation: DocumentPreparation, signal = new AbortController().signal) {
  for (const path of paths) {
    let reference: string;
    try {
      const location = resolveWorkspaceFile(workspace, path);
      if (!automaticChronologyMaterial(location.relativePath)) continue;
      const info = await stat(location.path).catch(() => undefined);
      if (!info?.isFile()) continue;
      reference = location.reference;
      if (info.size > MAX_FILE_BYTES) { await recordAutomaticChronology(workspace, reference, { reason: "too_large" }); continue; }
    } catch { continue; }
    try { await recordAutomaticChronology(workspace, reference, await extractOne(workspace, reference, preparation, signal)); }
    catch { /* The status file is unwritable; the next file still runs. */ }
  }
}

async function extractOne(workspace: WorkspaceRoots, path: string, preparation: DocumentPreparation, signal: AbortSignal): Promise<Parameters<typeof recordAutomaticChronology>[2]> {
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    const record = await readChronologyRecord(workspace).catch(() => undefined);
    if (!record) return { reason: "unreadable" };
    if (record.events.length >= 2000 || record.documents.length >= 200 && !record.documents.some(document => document.path === path)) return { reason: "cap" };
    try {
      const view = await extractChronology(workspace, { revision: record.revision, paths: [path] }, preparation, signal, actor, true);
      return { eventCount: view.record.documents.find(document => document.path === path)?.eventCount ?? 0 };
    } catch (error) {
      if (error instanceof CorpusNeedsOcrError) return { reason: "needs_ocr" };
      if (!(error instanceof ApiError)) return { reason: "unreadable" };
      if (error.code === "lexorder_chronology_material_excluded") return { reason: "excluded" };
      if (error.code === "lexorder_chronology_size" || error.code === "lexorder_chronology_count") return { reason: "cap" };
      if (error.code !== "lexorder_chronology_revision") return { reason: "unreadable" };
    }
  }
  return { reason: "busy" };
}

let preparation: DocumentPreparation | undefined;
/** Called once with the server's preparation service; until then nothing is queued. */
export function enableAutomaticChronology(value: DocumentPreparation) { preparation = value; }

const queues = new Map<string, { paths: string[]; timer?: ReturnType<typeof setTimeout>; running: Promise<void> }>();
/** Off the request path: a short pause gathers a burst of files, then one matter's files run in order. */
export function queueAutomaticChronology(workspace: WorkspaceRoots, paths: readonly string[]): void {
  const service = preparation;
  if (!AUTO_EXTRACT_CHRONOLOGY || !service || !paths.length) return;
  const queue = queues.get(workspace.path) ?? { paths: [], running: Promise.resolve() };
  queues.set(workspace.path, queue);
  queue.paths.push(...paths);
  clearTimeout(queue.timer);
  queue.timer = setTimeout(() => {
    const batch = [...new Set(queue.paths.splice(0))];
    queue.running = queue.running.then(() => runAutomaticChronology(workspace, batch, service)).catch(() => undefined);
  }, DEBOUNCE_MS);
  queue.timer.unref?.();
}
