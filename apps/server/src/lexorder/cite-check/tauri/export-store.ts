import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, rename, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { ApiError } from "../../../errors.js";
import { withFileWriteLock } from "../../../file-write-lock.js";
import { resolveWorkspaceFile } from "../../../project-storage-paths.js";
import { markGeneratedDocx } from "../../drafting/service.js";
import { projectLexorderPath, readJson, writeJson } from "../../json-store.js";
import type { CiteCheckWorkspace } from "../input.js";
import { listWorkbenchHistory, readWorkbenchReport, workbenchSessionKey } from "../workbench-store.js";
import { CiteCheckActorIdentitySchema, type CiteCheckActorIdentity } from "../workbench-schema.js";
import { readTauriExport } from "./service.js";
import { writeCiteReport } from "./export.js";
import { exportCiteCheckWorkbook } from "../export.js";
import type { CiteCheckLawyerMark } from "../workbench-schema.js";

const digest = z.string().regex(/^[a-f0-9]{64}$/u);
export const CiteSavedExportSchema = z.strictObject({ version: z.literal(1), id: z.uuid(), workspaceId: z.string().min(1), sessionId: z.string().min(1), reportId: z.uuid(),
  documentId: digest, inputSha256: digest.nullable(), snapshotSha256: digest, sha256: digest, byteLength: z.int().positive().max(64 * 1024 * 1024),
  title: z.string().min(1).max(100).regex(/^[^\\/:*?"<>|\u0000-\u001f]+$/u), format: z.enum(["docx", "csv", "xlsx"]), relativePath: z.string().min(1), createdAt: z.iso.datetime(), rowCount: z.int().nonnegative(),
  sourceVersions: z.array(z.strictObject({ id: z.uuid(), sha256: digest })), entryRevisions: z.array(z.strictObject({ id: z.string(), revision: z.int().positive() })),
  reviewRevisionIds: z.array(z.uuid()), markRevisionIds: z.array(z.uuid()), lookupIds: z.array(z.uuid()), actorIdentity: CiteCheckActorIdentitySchema.optional() });
export type CiteSavedExport = z.infer<typeof CiteSavedExportSchema>;
const historySchema = z.strictObject({ version: z.literal(1), exports: z.array(CiteSavedExportSchema) });
const historyPath = (workspace: CiteCheckWorkspace, sessionId: string, reportId: string) => projectLexorderPath(workspace.path, "lexorder", "cite-check-workbench", workbenchSessionKey(sessionId), reportId, "exports.json");
function reference(receipt: Pick<CiteSavedExport, "createdAt" | "id" | "title" | "format">) { return `文书/核引/${receipt.createdAt.replace(/[.:]/gu, "-")}_${receipt.id}_${receipt.title}.${receipt.format}`; }
async function reportExports(workspace: CiteCheckWorkspace, sessionId: string, reportId: string): Promise<CiteSavedExport[]> {
  const saved = await readJson(await historyPath(workspace, sessionId, reportId));
  if (saved === undefined) return [];
  const parsed = historySchema.safeParse(saved);
  if (!parsed.success || parsed.data.exports.some(receipt => receipt.workspaceId !== workspace.id || receipt.sessionId !== sessionId || receipt.reportId !== reportId || receipt.relativePath !== reference(receipt))) throw new ApiError(503, "lexorder_cite_exports_record", "核引导出记录无法核实，已有文件保持不变。");
  return parsed.data.exports;
}
export async function listCiteSavedExports(workspace: CiteCheckWorkspace, sessionId: string): Promise<CiteSavedExport[]> {
  const history = await listWorkbenchHistory(workspace, sessionId), records: CiteSavedExport[] = [];
  for (const item of history.items) records.push(...await reportExports(workspace, sessionId, item.reportId));
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}
/** Use the existing case-files/atomic-publication pattern, without another archive. */
export async function saveCiteExport(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, format: "docx" | "csv" | "xlsx", actorIdentity?: CiteCheckActorIdentity) {
  const frozen = await readTauriExport(workspace, sessionId, reportId);
  const id = randomUUID(), createdAt = new Date().toISOString();
  let bytes: Uint8Array;
  if (format === "xlsx") {
    const marks: CiteCheckLawyerMark[] = [];
    for (const row of frozen.snapshot) {
      const record = frozen.research.entries.filter(entry => entry.id === row.id).at(-1);
      const legacy = frozen.marks.marks.find(mark => mark.rowId === row.workbenchRowId);
      const actor = legacy && (!record || legacy.revision > record.baseMarkRevision) ? legacy.actor : record?.actor;
      if (!actor) continue;
      marks.push({ rowId: row.workbenchRowId, status: row.entry.decision.state === "KEEP" ? "confirmed" : row.entry.decision.state === "CORRECT" ? "needs_change" : row.entry.decision.state === "QUERY" ? "uncertain" : null,
        note: row.entry.decision.note, revision: row.revision, updatedAt: row.savedAt.toISOString(), actor });
    }
    bytes = exportCiteCheckWorkbook(frozen.result.report, { marks, originals: frozen.result.originals, documentTitle: frozen.result.document.title, inputKind: frozen.result.document.kind, source: frozen.result.source,
      includeInputVersion: true, inputArchive: frozen.result.inputArchive, research: frozen.research, markRevisions: frozen.markRevisions });
  } else bytes = await writeCiteReport(frozen.snapshot, format, frozen);
  if (format === "docx") bytes = markGeneratedDocx(bytes, null).bytes;
  if (bytes.length > 64 * 1024 * 1024) throw new ApiError(413, "lexorder_cite_export_size", "导出超过 64 MiB，请缩小范围。");
  const title = frozen.result.document.title.replace(/\.[^.]+$/u, "").replace(/[\\/:*?"<>|\u0000-\u001f]/gu, "_").trim().slice(0, 100) || "文书核引";
  const receipt = CiteSavedExportSchema.parse({ version: 1, id, workspaceId: workspace.id, sessionId, reportId, documentId: frozen.result.document.id, inputSha256: frozen.result.inputArchive?.sha256 ?? null,
    snapshotSha256: createHash("sha256").update(JSON.stringify({ result: frozen.result, research: frozen.research, marks: frozen.markRevisions, snapshot: frozen.snapshot })).digest("hex"),
    sha256: createHash("sha256").update(bytes).digest("hex"), byteLength: bytes.length, title, format, createdAt, relativePath: reference({ createdAt, id, title, format }), rowCount: frozen.snapshot.length,
    sourceVersions: frozen.research.sources.map(source => ({ id: source.id, sha256: source.archive.sha256 })),
    entryRevisions: [...new Map(frozen.research.entries.map(entry => [entry.id, entry])).values()].map(entry => ({ id: entry.id, revision: entry.revision })),
    reviewRevisionIds: frozen.research.revisions.map(revision => revision.id), markRevisionIds: frozen.markRevisions.map(revision => revision.id), lookupIds: frozen.research.lookups.map(lookup => lookup.id), actorIdentity });
  const target = resolveWorkspaceFile(workspace, receipt.relativePath), temporary = resolveWorkspaceFile(workspace, receipt.relativePath + ".tmp");
  let staged = false;
  try {
    await mkdir(dirname(target.path), { recursive: true, mode: 0o700 });
    const handle = await open(temporary.path, "wx", 0o600); staged = true;
    try { await handle.writeFile(bytes); } finally { await handle.close(); }
    await rename(temporary.path, resolveWorkspaceFile(workspace, receipt.relativePath).path);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_cite_export_write", "核引报告未能写入本案文件，请检查权限与可用空间后重试；已有文件保持不变。");
  } finally { if (staged) { try { await rm(temporary.path, { force: true }); } catch { /* Preserve the original publication outcome. */ } } }
  const path = await historyPath(workspace, sessionId, reportId);
  try {
    await withFileWriteLock(path, async () => {
      const current = await reportExports(workspace, sessionId, reportId);
      await writeJson(path, { version: 1, exports: [...current, receipt] });
    });
  } catch { throw new ApiError(503, "lexorder_cite_export_receipt", `核引文件已保存至 ${receipt.relativePath}，但导出记录未能保存。请从本案文件打开已有文件，勿把再次导出当作原文件。`, { receipt }); }
  return { receipt, fileName: `${title}-核引报告.${format}`, mimeType: format === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : format === "csv" ? "text/csv;charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", base64: Buffer.from(bytes).toString("base64") };
}
export async function readCiteSavedExport(workspace: CiteCheckWorkspace, sessionId: string, id: string) {
  const receipt = (await listCiteSavedExports(workspace, sessionId)).find(item => item.id === id);
  if (!receipt || !await readWorkbenchReport(workspace, sessionId, receipt.reportId)) throw new ApiError(404, "lexorder_cite_export", "本会话中找不到这份导出文件。");
  const target = resolveWorkspaceFile(workspace, receipt.relativePath);
  try {
    const handle = await open(target.path, "r");
    try {
      const before = await handle.stat(), bytes = await handle.readFile(), after = await handle.stat();
      if (!before.isFile() || before.size !== receipt.byteLength || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs || createHash("sha256").update(bytes).digest("hex") !== receipt.sha256) throw new ApiError(409, "lexorder_cite_export_changed", "这份导出文件已变化，不能作为原回执的文件打开；原报告及导出记录保留。");
      return { receipt, base64: bytes.toString("base64") };
    } finally { await handle.close(); }
  } catch (error) { if (error instanceof ApiError) throw error; throw new ApiError(404, "lexorder_cite_export_missing", "这份已导出文件已不可用；原报告与导出记录仍保留，请勿用重新生成的文件代替。"); }
}
