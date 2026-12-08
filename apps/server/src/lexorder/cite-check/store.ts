import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { isMissingFile, projectLexorderPath, readJson, writeJson } from "../json-store.js";
import { MultiJurisdictionCiteCheckReportSchema, type MultiJurisdictionCiteCheckReport } from "../multi-jurisdiction-schema.js";
import type { CiteCheckWorkspace } from "./input.js";

type Report = MultiJurisdictionCiteCheckReport;
const sessionKey = (sessionId: string) => createHash("sha256").update(sessionId).digest("hex");
const reportIdSchema = z.uuid();

export function citeCheckLatestPath(root: string, sessionId: string) {
  return projectLexorderPath(root, "lexorder", "cite-check", sessionKey(sessionId) + ".json");
}

function historyPath(root: string, sessionId: string, reportId: string) {
  if (!reportIdSchema.safeParse(reportId).success) throw new ApiError(400, "lexorder_cite_check_report_id", "请选择有效的核对报告。");
  return projectLexorderPath(root, "lexorder", "cite-check", "history", sessionKey(sessionId), reportId + ".json");
}

export function citeCheckInputReference(sessionId: string, reportId: string, kind: "text" | "docx") {
  if (!reportIdSchema.safeParse(reportId).success) throw new ApiError(400, "lexorder_cite_check_report_id", "请选择有效的核对报告。");
  return `.legalwork/lexorder/cite-check/inputs/${sessionKey(sessionId)}/${reportId}.${kind === "docx" ? "docx" : "txt"}`;
}

function assertScope(report: Report, workspace: CiteCheckWorkspace, key: string, id?: string): Report {
  if (report.status !== "unchecked") {
    if (id !== undefined && report.id !== id || report.inputSnapshot && (report.inputSnapshot.workspaceId !== workspace.id
      || sessionKey(report.inputSnapshot.sessionId) !== key || report.inputSnapshot.kind !== report.source)) {
      throw new ApiError(500, "lexorder_cite_check_record", "核对报告的案件、对话或版本归属不一致，请保留记录并检查文件。");
    }
  }
  return report;
}

async function savedReport(path: string, workspace: CiteCheckWorkspace, key: string, id?: string): Promise<Report | undefined> {
  const saved = await readJson(path);
  return saved === undefined ? undefined : assertScope(MultiJurisdictionCiteCheckReportSchema.parse(saved), workspace, key, id);
}

export async function readStoredCiteCheck(workspace: CiteCheckWorkspace, sessionId: string, reportId?: string): Promise<Report> {
  const key = sessionKey(sessionId);
  if (reportId !== undefined) {
    const archived = await savedReport(await historyPath(workspace.path, sessionId, reportId), workspace, key, reportId);
    if (archived && archived.status !== "unchecked") return archived;
  }
  const latest = await savedReport(await citeCheckLatestPath(workspace.path, sessionId), workspace, key);
  // The original session JSON is a real legacy record, with no invented provenance.
  if (latest && (reportId === undefined || latest.status !== "unchecked" && latest.id === reportId)) return latest;
  if (reportId !== undefined) throw new ApiError(404, "lexorder_cite_check_report", "本案这段对话中找不到这份核对报告。");
  return { status: "unchecked", rows: [] };
}

export async function saveStoredCiteCheck(workspace: CiteCheckWorkspace, sessionId: string, report: Report) {
  if (report.status === "unchecked") return;
  await archiveCiteCheckReport(workspace, sessionId, report);
  await writeJson(await citeCheckLatestPath(workspace.path, sessionId), report);
}

export async function archiveCiteCheckReport(workspace: CiteCheckWorkspace, sessionId: string, report: Report) {
  if (report.status !== "unchecked") await writeJson(await historyPath(workspace.path, sessionId, report.id), report);
}

/** Serialize saves and row marks in the same session, including its legacy file. */
export async function withCiteCheckSession<T>(workspace: CiteCheckWorkspace, sessionId: string, action: () => Promise<T>): Promise<T> {
  return withFileWriteLock(await citeCheckLatestPath(workspace.path, sessionId), action);
}

export async function saveCiteCheckRowReport(workspace: CiteCheckWorkspace, sessionId: string, report: Report) {
  if (report.status === "unchecked") return;
  const latest = await readStoredCiteCheck(workspace, sessionId);
  await writeJson(await historyPath(workspace.path, sessionId, report.id), report);
  if (latest.status !== "unchecked" && latest.id === report.id) {
    await writeJson(await citeCheckLatestPath(workspace.path, sessionId), report);
  }
}

async function entries(path: string) {
  return readdir(path, { withFileTypes: true }).catch((error: unknown) => {
    if (!isMissingFile(error)) throw error;
    return [];
  });
}

export async function listCiteCheckSessionReports(workspace: CiteCheckWorkspace, sessionId: string): Promise<Report[]> {
  const directory = await projectLexorderPath(workspace.path, "lexorder", "cite-check", "history", sessionKey(sessionId));
  const reports: Report[] = [];
  for (const entry of await entries(directory)) {
    if (!entry.isFile() || !entry.name.endsWith(".json") || !reportIdSchema.safeParse(entry.name.slice(0, -5)).success) continue;
    const report = await readStoredCiteCheck(workspace, sessionId, entry.name.slice(0, -5));
    if (report.status !== "unchecked") reports.push(report);
  }
  const latest = await readStoredCiteCheck(workspace, sessionId);
  if (latest.status !== "unchecked" && !reports.some(report => report.status !== "unchecked" && report.id === latest.id)) reports.push(latest);
  return reports.sort((a, b) => a.status === "unchecked" || b.status === "unchecked" ? 0 : b.checkedAt.localeCompare(a.checkedAt));
}

/** Trial progress consumes only reports whose stored input ownership can be verified. */
export async function listCiteCheckReports(workspace: CiteCheckWorkspace): Promise<Report[]> {
  const directory = await projectLexorderPath(workspace.path, "lexorder", "cite-check", "history");
  const reports: Report[] = [];
  for (const session of await entries(directory)) {
    if (!session.isDirectory() || !/^[a-f0-9]{64}$/u.test(session.name)) continue;
    for (const file of await entries(await projectLexorderPath(workspace.path, "lexorder", "cite-check", "history", session.name))) {
      if (!file.isFile() || !file.name.endsWith(".json") || !reportIdSchema.safeParse(file.name.slice(0, -5)).success) continue;
      const path = await projectLexorderPath(workspace.path, "lexorder", "cite-check", "history", session.name, file.name);
      const report = await savedReport(path, workspace, session.name, file.name.slice(0, -5));
      if (report && report.status !== "unchecked" && report.inputSnapshot) reports.push(report);
    }
  }
  return reports.sort((a, b) => a.status === "unchecked" || b.status === "unchecked" ? 0 : b.checkedAt.localeCompare(a.checkedAt));
}
