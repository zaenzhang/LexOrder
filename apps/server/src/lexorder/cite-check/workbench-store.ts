import { createHash } from "node:crypto";
import { mkdir, open, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import type { CiteCheckWorkspace } from "./input.js";
import {
  CITE_WORKBENCH_DOCX_MIME, CiteWorkbenchArchiveSchema, CiteWorkbenchResultSchema,
  type CiteWorkbenchArchive, type CiteWorkbenchArchiveFile, type CiteWorkbenchHistory, type CiteWorkbenchResult,
} from "./workbench-schema.js";
import type { CiteWorkbenchDocumentRead } from "./workbench-document.js";

const uuid = z.uuid();
const headSchema = z.object({ version: z.literal(2), result: CiteWorkbenchResultSchema, reportIds: z.array(uuid) });
export const workbenchSessionKey = (sessionId: string) => createHash("sha256").update(sessionId).digest("hex");
export const workbenchHeadPath = (root: string, sessionId: string) => projectLexorderPath(root, "lexorder", "cite-check-workbench", workbenchSessionKey(sessionId) + ".json");
export function workbenchReportPath(root: string, sessionId: string, reportId: string) {
  uuid.parse(reportId);
  return projectLexorderPath(root, "lexorder", "cite-check-workbench", workbenchSessionKey(sessionId), reportId + ".json");
}
export function workbenchResearchPath(root: string, sessionId: string, reportId: string) {
  uuid.parse(reportId);
  return projectLexorderPath(root, "lexorder", "cite-check-workbench", workbenchSessionKey(sessionId), reportId, "research.json");
}
export function workbenchSourcePath(root: string, sessionId: string, reportId: string, sourceId: string) {
  uuid.parse(reportId); uuid.parse(sourceId);
  return projectLexorderPath(root, "lexorder", "cite-check-workbench", workbenchSessionKey(sessionId), reportId, "sources", sourceId + ".json");
}
function assertScope(workspace: CiteCheckWorkspace, sessionId: string, result: CiteWorkbenchResult) {
  const archive = result.inputArchive;
  if (archive && (archive.workspaceId !== workspace.id || archive.sessionId !== sessionId || archive.reportId !== result.report.id)) {
    throw new ApiError(409, "lexorder_cite_workbench_scope", "核引报告的案件或会话归属不一致，请保留记录并检查。");
  }
  return result;
}
export async function readWorkbenchHead(workspace: CiteCheckWorkspace, sessionId: string): Promise<{ result: CiteWorkbenchResult | null; reportIds: string[] }> {
  const value = await readJson(await workbenchHeadPath(workspace.path, sessionId));
  if (value === undefined) return { result: null, reportIds: [] };
  const head = headSchema.safeParse(value);
  if (head.success) {
    if (new Set(head.data.reportIds).size !== head.data.reportIds.length || !head.data.reportIds.includes(head.data.result.report.id)) {
      throw new ApiError(503, "lexorder_cite_workbench_history", "核引历史索引无法核实，已有报告未被覆盖。");
    }
    return { result: assertScope(workspace, sessionId, head.data.result), reportIds: head.data.reportIds };
  }
  // The previous workbench retained only one result. Preserve that actual result,
  // without inventing original bytes or metadata that were never saved.
  const legacy = CiteWorkbenchResultSchema.safeParse(value);
  if (legacy.success) return { result: assertScope(workspace, sessionId, legacy.data), reportIds: [legacy.data.report.id] };
  throw new ApiError(503, "lexorder_cite_workbench_record", "核引工作台记录无法读取，请保留案件记录并检查文件。");
}
export async function readWorkbenchReport(workspace: CiteCheckWorkspace, sessionId: string, reportId?: string): Promise<CiteWorkbenchResult | null> {
  const head = await readWorkbenchHead(workspace, sessionId);
  if (!reportId || head.result?.report.id === reportId) return head.result;
  if (!uuid.safeParse(reportId).success || !head.reportIds.includes(reportId)) {
    throw new ApiError(404, "lexorder_cite_workbench_report", "本案这段会话中找不到这份核引报告。");
  }
  const saved = CiteWorkbenchResultSchema.safeParse(await readJson(await workbenchReportPath(workspace.path, sessionId, reportId)));
  if (!saved.success || saved.data.report.id !== reportId) throw new ApiError(503, "lexorder_cite_workbench_history", "这份历史核引报告无法读取，已有记录未被覆盖。");
  return assertScope(workspace, sessionId, saved.data);
}
export async function commitWorkbenchReport(workspace: CiteCheckWorkspace, sessionId: string, result: CiteWorkbenchResult) {
  const head = await readWorkbenchHead(workspace, sessionId);
  if (head.result) {
    const previous = await workbenchReportPath(workspace.path, sessionId, head.result.report.id);
    const saved = await readJson(previous);
    if (saved === undefined) await writeJson(previous, head.result);
    else {
      const parsed = CiteWorkbenchResultSchema.safeParse(saved);
      if (!parsed.success || JSON.stringify(parsed.data) !== JSON.stringify(head.result)) throw new ApiError(409, "lexorder_cite_workbench_history_changed", "当前报告与历史留存不一致，未覆盖原记录。请保留案件文件后检查。");
    }
  }
  const reportPath = await workbenchReportPath(workspace.path, sessionId, result.report.id);
  if (await readJson(reportPath) !== undefined) throw new ApiError(409, "lexorder_cite_workbench_report_exists", "该核引报告已保存，不能覆盖。");
  await writeJson(reportPath, result);
  // The atomic head write is the visibility boundary. A failed/cancelled run
  // cannot expose an incomplete report merely because a file was created.
  await writeJson(await workbenchHeadPath(workspace.path, sessionId), { version: 2, result, reportIds: [...head.reportIds, result.report.id] });
}
export async function listWorkbenchHistory(workspace: CiteCheckWorkspace, sessionId: string): Promise<CiteWorkbenchHistory> {
  const head = await readWorkbenchHead(workspace, sessionId);
  const items: CiteWorkbenchHistory["items"] = [];
  for (const id of [...head.reportIds].reverse()) {
    const saved = id === head.result?.report.id ? head.result : CiteWorkbenchResultSchema.parse(await readJson(await workbenchReportPath(workspace.path, sessionId, id)));
    const result = assertScope(workspace, sessionId, saved);
    items.push({ reportId: id, documentId: result.document.id, title: result.document.title, kind: result.document.kind,
      checkedAt: result.report.checkedAt, asOf: result.report.asOf, rowCount: result.report.rows.length, inputArchive: result.inputArchive });
  }
  return { latestReportId: head.result?.report.id ?? null, items };
}
function archiveReference(sessionId: string, id: string, kind: CiteWorkbenchArchive["kind"]) {
  uuid.parse(id);
  return `.legalwork/lexorder/cite-check/inputs/${workbenchSessionKey(sessionId)}/${id}.${kind === "text" ? "txt" : kind}`;
}
export async function saveWorkbenchArchive(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, id: string, source: CiteWorkbenchDocumentRead): Promise<CiteWorkbenchArchive> {
  const reference = archiveReference(sessionId, id, source.document.kind);
  const path = await projectLexorderPath(workspace.path, ...reference.split("/").slice(1));
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const handle = await open(path, "wx", 0o600);
  try { await handle.writeFile(source.bytes); await handle.chmod(0o400); }
  catch (error) { await handle.close(); await rm(path, { force: true }); throw error; }
  await handle.close();
  return CiteWorkbenchArchiveSchema.parse({ version: 1, workspaceId: workspace.id, sessionId, reportId, id,
    kind: source.document.kind, path: reference, sha256: source.document.id, byteLength: source.bytes.length, createdAt: new Date().toISOString() });
}
export async function readWorkbenchArchiveFile(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, value: CiteWorkbenchArchive): Promise<CiteWorkbenchArchiveFile> {
  const archive = CiteWorkbenchArchiveSchema.parse(value);
  const reference = archiveReference(sessionId, archive.id, archive.kind);
  if (archive.workspaceId !== workspace.id || archive.sessionId !== sessionId || archive.reportId !== reportId || archive.path !== reference) {
    throw new ApiError(409, "lexorder_cite_workbench_archive_scope", "原件的案件、会话或报告版本不一致。");
  }
  const path = await projectLexorderPath(workspace.path, ...reference.split("/").slice(1));
  try {
    const handle = await open(path, "r");
    try {
      const before = await handle.stat();
      if (!before.isFile() || before.size !== archive.byteLength) throw new Error("Changed input size");
      const bytes = await handle.readFile();
      const after = await handle.stat();
      if (before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs || createHash("sha256").update(bytes).digest("hex") !== archive.sha256) throw new Error("Changed input bytes");
      return { path: reference, sha256: archive.sha256, byteLength: archive.byteLength,
        mimeType: archive.kind === "pdf" ? "application/pdf" : archive.kind === "docx" ? CITE_WORKBENCH_DOCX_MIME : "text/plain;charset=utf-8", base64: bytes.toString("base64") };
    } finally { await handle.close(); }
  } catch {
    throw new ApiError(409, "lexorder_cite_workbench_archive_changed", "留存原件已变化或无法读取；当前文书不能代替核引时的版本。");
  }
}
