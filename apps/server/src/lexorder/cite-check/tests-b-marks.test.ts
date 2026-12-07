import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CiteCheckReport } from "@legalwork/types/lexorder-cite-check";
import type { CiteCheckLawyerMarkInput } from "@legalwork/types/lexorder-cite-workbench";
import { readCiteCheckMarks, saveCiteCheckMark, withCiteCheckMarks, type CiteCheckMarksAccess } from "./marks.js";

const documentId = "a".repeat(64);
const reportId = "10000000-0000-4000-8000-000000000001";
const secondReportId = "10000000-0000-4000-8000-000000000002";
let root: string;

beforeEach(async () => { root = await mkdtemp(join(tmpdir(), "lexorder-tests-b-marks-")); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

function report(id = reportId): Extract<CiteCheckReport, { status: "checked" }> {
  return {
    id, status: "checked", checkedAt: "2026-12-07T00:00:00.000Z", asOf: "2026-12-07", source: "text",
    rows: [{
      id: "1", citation: { kind: "statute", law: "合成程序法", article: 1,
        raw: "《合成程序法》第一条", location: { paragraph: 1, start: 0, end: "《合成程序法》第一条".length } },
      verification: { lawStatus: "law_not_found", articleStatus: "unresolved",
        quote: { status: "not_quoted" }, relevance: "待律师判断", notes: ["仅为合成测试材料。"] },
      misidentified: false,
    }],
  };
}

function mark(overrides: Partial<CiteCheckLawyerMarkInput> = {}): CiteCheckLawyerMarkInput {
  return { documentId, reportId, expectedRevision: 0, status: "confirmed", note: "合成律师备注", ...overrides };
}

function storePath(caseRoot = root): string {
  return join(caseRoot, ".legalwork", "lexorder", "cite-check-marks.json");
}

test("a first read is empty and does not create a marks file", async () => {
  expect(await readCiteCheckMarks(root, documentId, reportId)).toEqual({ documentId, reportId, marks: [], revisions: [] });
  await expect(readFile(storePath())).rejects.toMatchObject({ code: "ENOENT" });
});

test("lawyer and assistant changes persist ordered before/after revisions when reopened", async () => {
  const first = await saveCiteCheckMark(root, documentId, report(), "1", mark(), "lawyer");
  expect(first.marks).toHaveLength(1);
  expect(first.revisions[0]).toMatchObject({ rowId: "1", revision: 1, actor: "lawyer",
    before: { status: null, note: "" }, after: { status: "confirmed", note: "合成律师备注" } });
  const second = await saveCiteCheckMark(root, documentId, report(), "1",
    mark({ expectedRevision: 1, status: "needs_change", note: "按律师指示修改合成引文" }), "assistant");
  expect(second.marks[0]).toMatchObject({ rowId: "1", revision: 2, actor: "assistant",
    status: "needs_change", note: "按律师指示修改合成引文" });
  expect(second.revisions[1]).toMatchObject({ revision: 2, actor: "assistant",
    before: first.revisions[0].after, after: { status: "needs_change", note: "按律师指示修改合成引文" } });
  expect(new Set(second.revisions.map(revision => revision.id)).size).toBe(2);
  expect(await readCiteCheckMarks(root, documentId, reportId)).toEqual(second);
});

test("an identical save is a no-op while clearing a mark remains an auditable revision", async () => {
  const first = await saveCiteCheckMark(root, documentId, report(), "1", mark(), "lawyer");
  const bytes = await readFile(storePath(), "utf8");
  expect(await saveCiteCheckMark(root, documentId, report(), "1", mark({ expectedRevision: 1 }), "assistant")).toEqual(first);
  expect(await readFile(storePath(), "utf8")).toBe(bytes);
  const cleared = await saveCiteCheckMark(root, documentId, report(), "1",
    mark({ expectedRevision: 1, status: null, note: "" }), "lawyer");
  expect(cleared.marks[0]).toMatchObject({ status: null, note: "", revision: 2 });
  expect(cleared.revisions[1]).toMatchObject({ before: first.revisions[0].after, after: { status: null, note: "" } });
});

test("same-revision concurrent writers cannot both overwrite the row", async () => {
  const results = await Promise.allSettled([
    saveCiteCheckMark(root, documentId, report(), "1", mark({ note: "合成甲" }), "lawyer"),
    saveCiteCheckMark(root, documentId, report(), "1", mark({ note: "合成乙" }), "assistant"),
  ]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  const failure = results.find(result => result.status === "rejected");
  if (!failure || failure.status !== "rejected") throw new Error("Expected a stale-revision rejection");
  expect(failure.reason).toMatchObject({ status: 409, code: "lexorder_cite_mark_revision" });
  const saved = await readCiteCheckMarks(root, documentId, reportId);
  expect(saved.revisions).toHaveLength(1);
  expect(saved.marks[0].revision).toBe(1);
  expect(["合成甲", "合成乙"]).toContain(saved.marks[0].note);
});

test("an old report, a different document and a missing row leave the existing snapshot unchanged", async () => {
  const saved = await saveCiteCheckMark(root, documentId, report(), "1", mark(), "lawyer");
  await expect(saveCiteCheckMark(root, documentId, report(secondReportId), "1", mark(), "lawyer"))
    .rejects.toMatchObject({ status: 409, code: "lexorder_cite_mark_report_changed" });
  await expect(saveCiteCheckMark(root, documentId, report(), "1", mark({ documentId: "b".repeat(64) }), "lawyer"))
    .rejects.toMatchObject({ status: 409, code: "lexorder_cite_mark_report_changed" });
  await expect(saveCiteCheckMark(root, documentId, report(), "missing", mark(), "lawyer"))
    .rejects.toMatchObject({ status: 404, code: "lexorder_cite_mark_row" });
  expect(await readCiteCheckMarks(root, documentId, reportId)).toEqual(saved);
});

test("document, report and case roots each isolate marks even when row ids are identical", async () => {
  const saved = await saveCiteCheckMark(root, documentId, report(), "1", mark(), "lawyer");
  const otherCase = join(root, "synthetic-other-case");
  for (const [caseRoot, doc, id] of [
    [otherCase, documentId, reportId], [root, "b".repeat(64), reportId], [root, documentId, secondReportId],
  ]) {
    expect(await readCiteCheckMarks(caseRoot, doc, id)).toEqual({ documentId: doc, reportId: id, marks: [], revisions: [] });
  }
  await saveCiteCheckMark(otherCase, documentId, report(), "1", mark({ note: "另案合成备注" }), "assistant");
  expect(await readCiteCheckMarks(root, documentId, reportId)).toEqual(saved);
});

test("the 4000-character note boundary is accepted and 4001 is rejected without a write", async () => {
  const note = "字".repeat(4000);
  const saved = await saveCiteCheckMark(root, documentId, report(), "1", mark({ note }), "lawyer");
  expect(saved.marks[0].note).toBe(note);
  await expect(saveCiteCheckMark(root, documentId, report(), "1",
    mark({ expectedRevision: 1, note: note + "字" }), "lawyer"))
    .rejects.toMatchObject({ status: 400, code: "lexorder_cite_mark_input" });
  expect(await readCiteCheckMarks(root, documentId, reportId)).toEqual(saved);
});

test("invalid read identities are rejected before creating storage", async () => {
  await expect(readCiteCheckMarks(root, "../other-case", reportId))
    .rejects.toMatchObject({ status: 400, code: "lexorder_cite_marks_identity" });
  await expect(readCiteCheckMarks(root, documentId, "not-a-report-id"))
    .rejects.toMatchObject({ status: 400, code: "lexorder_cite_marks_identity" });
  await expect(readFile(storePath())).rejects.toMatchObject({ code: "ENOENT" });
});

test("a corrupt or ambiguous store is reported without replacing its bytes", async () => {
  const saved = await saveCiteCheckMark(root, documentId, report(), "1", mark(), "lawyer");
  for (const content of [
    "{broken-json",
    JSON.stringify({ version: 1, reports: [saved, saved] }),
    JSON.stringify({ version: 1, reports: [{ ...saved, marks: [...saved.marks, saved.marks[0]] }] }),
  ]) {
    await writeFile(storePath(), content);
    await expect(readCiteCheckMarks(root, documentId, reportId))
      .rejects.toMatchObject({ status: 503, code: "lexorder_cite_marks_unreadable" });
    await expect(saveCiteCheckMark(root, documentId, report(), "1", mark({ expectedRevision: 1 }), "lawyer"))
      .rejects.toMatchObject({ status: 503, code: "lexorder_cite_marks_unreadable" });
    expect(await readFile(storePath(), "utf8")).toBe(content);
  }
});

test("sibling operations use one transaction queue and access cannot escape its lifetime", async () => {
  const { retained, snapshots } = await withCiteCheckMarks(root, [], async access => {
    const saved = await Promise.all([
      access.save(documentId, report(), "1", mark(), "lawyer"),
      access.save(documentId, report(), "1", mark({ expectedRevision: 1, status: "uncertain" }), "assistant"),
    ]);
    return { retained: access, snapshots: saved };
  });
  expect(snapshots.map(snapshot => snapshot.revisions.length)).toEqual([1, 2]);
  await expect(retained.read(documentId, reportId))
    .rejects.toMatchObject({ status: 500, code: "lexorder_cite_marks_access_closed" });
  expect((await readCiteCheckMarks(root, documentId, reportId)).marks[0].status).toBe("uncertain");
});

test("an unawaited operation finishes before the transaction releases its lock", async () => {
  const operations: ReturnType<CiteCheckMarksAccess["save"]>[] = [];
  await withCiteCheckMarks(root, [], async access => {
    operations.push(access.save(documentId, report(), "1", mark(), "lawyer"));
  });
  const pending = operations[0];
  if (!pending) throw new Error("Expected the queued save");
  const saved = await pending;
  expect(await readCiteCheckMarks(root, documentId, reportId)).toEqual(saved);
  expect(saved.revisions).toHaveLength(1);
});
