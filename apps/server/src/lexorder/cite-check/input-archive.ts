import { createHash } from "node:crypto";
import { mkdir, open, rm } from "node:fs/promises";
import { dirname } from "node:path";
import type { CiteCheckInputSource } from "@legalwork/types/lexorder-cite-check";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile } from "../../project-storage-paths.js";
import { projectLexorderPath } from "../json-store.js";
import { CITE_CHECK_MAX_DOCX_BYTES, CITE_CHECK_MAX_TEXT, type CiteCheckInputSnapshot } from "../schema.js";
import type { CiteCheckWorkspace, PreparedCiteCheckInput } from "./input.js";
import { citeCheckInputReference, readStoredCiteCheck } from "./store.js";

/** Store the already checked bytes once. New report IDs never replace an older input. */
export async function archiveCiteCheckInput(workspace: CiteCheckWorkspace, sessionId: string, reportId: string, input: PreparedCiteCheckInput): Promise<string> {
  const reference = citeCheckInputReference(sessionId, reportId, input.kind);
  const path = await projectLexorderPath(workspace.path, ...reference.split("/").slice(1));
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const handle = await open(path, "wx", 0o600);
  try { await handle.writeFile(input.bytes); await handle.chmod(0o400); }
  catch (error) { await handle.close(); await rm(path, { force: true }); throw error; }
  await handle.close();
  return reference;
}

async function matchesInput(path: string, snapshot: CiteCheckInputSnapshot): Promise<boolean> {
  const handle = await open(path, "r");
  try {
    const before = await handle.stat();
    const limit = snapshot.kind === "docx" ? CITE_CHECK_MAX_DOCX_BYTES : CITE_CHECK_MAX_TEXT * 4;
    if (!before.isFile() || before.size !== snapshot.byteLength || before.size > limit) return false;
    const bytes = await handle.readFile();
    const after = await handle.stat();
    return before.size === after.size && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs
      && bytes.length === snapshot.byteLength && createHash("sha256").update(bytes).digest("hex") === snapshot.sha256;
  } finally { await handle.close(); }
}

export async function readCiteCheckInputSource(workspace: CiteCheckWorkspace, sessionId: string, reportId: string): Promise<CiteCheckInputSource> {
  const report = await readStoredCiteCheck(workspace, sessionId, reportId);
  if (report.status === "unchecked") throw new ApiError(404, "lexorder_cite_check_report", "找不到这份核对报告。");
  const snapshot = report.inputSnapshot;
  const unavailable: CiteCheckInputSource = { status: "unavailable", message: "原版本未保存；当前文件不能代替这份报告核对时的原文。" };
  if (!snapshot) return unavailable;
  if (snapshot.archivePath) {
    const expected = citeCheckInputReference(sessionId, report.id, snapshot.kind);
    if (snapshot.archivePath !== expected) throw new ApiError(409, "lexorder_cite_check_input_archive", "核对原文的留存位置与报告不一致，请保留记录并检查。");
    const path = await projectLexorderPath(workspace.path, ...expected.split("/").slice(1));
    try {
      if (await matchesInput(path, snapshot)) return { status: "available", source: "archive", path: expected, sha256: snapshot.sha256 };
    } catch { /* Missing or altered copies must not be replaced with current source bytes. */ }
    return { status: "unavailable", message: "留存的核对原文已变化或无法读取；当前文件不能代替原版本。" };
  }
  if (snapshot.source.kind !== "project_file") return unavailable;
  try {
    const target = resolveWorkspaceFile(workspace, snapshot.source.path);
    if (await matchesInput(target.path, snapshot)) return { status: "available", source: "current_match", path: target.reference, sha256: snapshot.sha256 };
  } catch { /* An old path, including a moved file, does not identify another version. */ }
  return unavailable;
}
