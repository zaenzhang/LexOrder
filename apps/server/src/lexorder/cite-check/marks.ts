import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { CiteCheckReport } from "@legalwork/types/lexorder-cite-check";
import { ApiError } from "../../errors.js";
import { withFileWriteLocks } from "../../file-write-lock.js";
import { projectLexorderPath, readJson, writeJson } from "../json-store.js";
import {
  CiteCheckLawyerMarkInputSchema,
  CiteCheckMarksSnapshotSchema,
  type CiteCheckLawyerMark,
  type CiteCheckLawyerMarkInput,
  type CiteCheckMarkActor,
  type CiteCheckMarkRevision,
  type CiteCheckMarksSnapshot,
  type CiteCheckActorIdentity,
} from "./workbench-schema.js";

const identitySchema = z.strictObject({ documentId: z.string().regex(/^[a-f0-9]{64}$/u), reportId: z.uuid() });
const storeSchema = z.strictObject({ version: z.literal(1), reports: z.array(CiteCheckMarksSnapshotSchema) });
type MarksStore = z.infer<typeof storeSchema>;

function marksPath(root: string) {
  return projectLexorderPath(root, "lexorder", "cite-check-marks.json");
}

function requireIdentity(documentId: string, reportId: string): void {
  if (!identitySchema.safeParse({ documentId, reportId }).success) {
    throw new ApiError(400, "lexorder_cite_marks_identity", "请从当前文书的核引结果读取标记。");
  }
}

function unreadableMarks(): ApiError {
  return new ApiError(503, "lexorder_cite_marks_unreadable", "核引标记和修订记录无法读取，请检查案件文件夹权限或恢复 cite-check-marks.json。已有记录没有被覆盖。");
}

async function readStore(path: string): Promise<MarksStore> {
  try {
    const saved = await readJson(path);
    if (saved === undefined) return { version: 1, reports: [] };
    const store = storeSchema.parse(saved);
    const reports = new Set<string>();
    for (const snapshot of store.reports) {
      const key = `${snapshot.documentId}:${snapshot.reportId}`;
      if (reports.has(key) || new Set(snapshot.marks.map(mark => mark.rowId)).size !== snapshot.marks.length) {
        throw unreadableMarks();
      }
      reports.add(key);
    }
    return store;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw unreadableMarks();
  }
}

function snapshotFor(store: MarksStore, documentId: string, reportId: string): CiteCheckMarksSnapshot {
  return store.reports.find(snapshot => snapshot.documentId === documentId && snapshot.reportId === reportId)
    ?? { documentId, reportId, marks: [], revisions: [] };
}

async function readSnapshot(
  path: string,
  documentId: string,
  reportId: string,
): Promise<CiteCheckMarksSnapshot> {
  requireIdentity(documentId, reportId);
  return snapshotFor(await readStore(path), documentId, reportId);
}

async function saveMark(
  path: string,
  documentId: string,
  report: CiteCheckReport,
  rowId: string,
  input: CiteCheckLawyerMarkInput,
  actor: CiteCheckMarkActor,
  actorIdentity?: CiteCheckActorIdentity,
): Promise<CiteCheckMarksSnapshot> {
  const parsed = CiteCheckLawyerMarkInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ApiError(400, "lexorder_cite_mark_input", "请检查律师标记、备注和当前修订号。", { issues: parsed.error.issues });
  }
  const patch = parsed.data;
  requireIdentity(documentId, patch.reportId);
  if (actor !== "lawyer" && actor !== "assistant") {
    throw new ApiError(400, "lexorder_cite_mark_actor", "无法确定本次标记的发起人。");
  }
  if (patch.documentId !== documentId || report.status === "unchecked" || patch.reportId !== report.id) {
    throw new ApiError(409, "lexorder_cite_mark_report_changed", "文书或核引结果已更新，请打开最新结果后再标记。");
  }
  if (report.status !== "checked" || !report.rows.some(row => row.id === rowId)) {
    throw new ApiError(404, "lexorder_cite_mark_row", "这条引用已不存在，请重新读取核引结果。");
  }

  const store = await readStore(path);
  const current = snapshotFor(store, documentId, patch.reportId);
  const previous = current.marks.find(mark => mark.rowId === rowId);
  const revision = previous?.revision ?? 0;
  if (revision !== patch.expectedRevision) {
    throw new ApiError(409, "lexorder_cite_mark_revision", "这条引用的标记已在另一处修改。请读取最新标记后再保存；本次没有覆盖已有内容。", {
      expectedRevision: patch.expectedRevision, currentRevision: revision,
    });
  }
  const before = { status: previous?.status ?? null, note: previous?.note ?? "" };
  const after = { status: patch.status, note: patch.note };
  if (before.status === after.status && before.note === after.note) return current;
  if (revision === Number.MAX_SAFE_INTEGER) {
    throw new ApiError(422, "lexorder_cite_mark_revision_limit", "这条引用的标记修订号已达到可记录范围，请联系维护人员。");
  }

  const at = new Date().toISOString();
  const mark: CiteCheckLawyerMark = { rowId, ...after, revision: revision + 1, updatedAt: at, actor, actorIdentity };
  const change: CiteCheckMarkRevision = {
    id: randomUUID(), rowId, revision: mark.revision, at, actor, actorIdentity, before, after,
  };
  const snapshot: CiteCheckMarksSnapshot = {
    documentId, reportId: patch.reportId,
    marks: previous ? current.marks.map(item => item.rowId === rowId ? mark : item) : [...current.marks, mark],
    revisions: [...current.revisions, change],
  };
  const stored = store.reports.some(item => item.documentId === documentId && item.reportId === patch.reportId);
  const next: MarksStore = {
    version: 1,
    reports: stored
      ? store.reports.map(item => item.documentId === documentId && item.reportId === patch.reportId ? snapshot : item)
      : [...store.reports, snapshot],
  };
  try { await writeJson(path, next); }
  catch {
    throw new ApiError(503, "lexorder_cite_mark_save", "标记和修订记录未能保存，请检查案件文件夹权限和可用空间后重试。");
  }
  return snapshot;
}

/** Use only inside withCiteCheckMarks and await every requested operation. */
export type CiteCheckMarksAccess = {
  read(documentId: string, reportId: string): Promise<CiteCheckMarksSnapshot>;
  save(
    documentId: string, report: CiteCheckReport, rowId: string,
    input: CiteCheckLawyerMarkInput, actor: CiteCheckMarkActor, actorIdentity?: CiteCheckActorIdentity,
  ): Promise<CiteCheckMarksSnapshot>;
};

/**
 * Acquire the report and marks paths together in canonical order, matching
 * metadata synchronization. Access methods never reacquire those file locks.
 */
export async function withCiteCheckMarks<T>(
  root: string,
  additionalPaths: string[],
  action: (marks: CiteCheckMarksAccess) => Promise<T>,
): Promise<T> {
  const path = await marksPath(root);
  return withFileWriteLocks([path, ...additionalPaths], async () => {
    let active = true;
    let pending = Promise.resolve();
    const enqueue = <Value>(operation: () => Promise<Value>): Promise<Value> => {
      if (!active) {
        return Promise.reject(new ApiError(500, "lexorder_cite_marks_access_closed", "核引标记事务已结束，请重新读取工作屏。"));
      }
      const result = pending.then(operation);
      // Queue sibling operations within the callback without taking another lock.
      pending = result.then(() => {}, () => {});
      return result;
    };
    const marks: CiteCheckMarksAccess = {
      read: (documentId, reportId) => enqueue(() => readSnapshot(path, documentId, reportId)),
      save: (documentId, report, rowId, input, actor, actorIdentity) => enqueue(() => saveMark(path, documentId, report, rowId, input, actor, actorIdentity)),
    };
    try { return await action(marks); }
    finally {
      active = false;
      // An accidentally unawaited operation must finish before releasing the locks.
      await pending;
    }
  });
}

/** Each report keeps its own marks, so a new extraction cannot inherit an old row number. */
export function readCiteCheckMarks(
  root: string,
  documentId: string,
  reportId: string,
): Promise<CiteCheckMarksSnapshot> {
  return withCiteCheckMarks(root, [], marks => marks.read(documentId, reportId));
}

export function saveCiteCheckMark(
  root: string,
  documentId: string,
  report: CiteCheckReport,
  rowId: string,
  input: CiteCheckLawyerMarkInput,
  actor: CiteCheckMarkActor,
): Promise<CiteCheckMarksSnapshot> {
  return withCiteCheckMarks(root, [], marks => marks.save(documentId, report, rowId, input, actor));
}
