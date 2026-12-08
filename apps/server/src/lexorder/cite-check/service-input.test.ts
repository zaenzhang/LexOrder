import { afterEach, expect, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { writeLegalContext } from "../legal-context-store.js";
import { writeJson } from "../json-store.js";
import { archiveCiteCheckReport, citeCheckInputReference, citeCheckLatestPath } from "./store.js";
import { readCiteCheckInputSource } from "./input-archive.js";
import { exportCiteCheck, listCiteCheckReports, listCiteCheckSessionReports, markCiteCheckRow, readCiteCheck, runCiteCheck } from "./service.js";
import type { CiteCheckWorkspace } from "./input.js";
import { CiteCheckInputSchema } from "../schema.js";

const roots: string[] = [];
const sessionId = "synthetic-session";
const body = "合成文书依据《中华人民共和国民法典》第五百零九条。";
const digest = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });

async function fixture(): Promise<CiteCheckWorkspace> {
  const root = await mkdtemp(join(tmpdir(), "lexorder-cite-input-"));
  roots.push(root);
  const workspace = { id: randomUUID(), path: join(root, "engine"), contentPath: join(root, "documents") };
  await Promise.all([mkdir(workspace.path), mkdir(workspace.contentPath)]);
  await writeLegalContext(workspace.path, { forum: "cn-mainland", governingLaw: [], comparative: [] });
  return workspace;
}

test("the actual saved input version survives file edits, another report and reopening its Excel export", async () => {
  const workspace = await fixture();
  const path = join(workspace.contentPath ?? workspace.path, "合成文书.md");
  await writeFile(path, body);
  const first = await runCiteCheck(workspace, sessionId, { kind: "project_file", path, expectedSha256: digest(body) });
  if (first.status !== "checked") throw new Error("Actual citation library must recognize the fixture citation");
  expect(first.inputSnapshot).toEqual({ schemaVersion: 1, workspaceId: workspace.id, sessionId,
    kind: "text", sha256: digest(body), byteLength: Buffer.byteLength(body), source: { kind: "project_file", path: "合成文书.md" },
    archivePath: citeCheckInputReference(sessionId, first.id, "text") });
  await writeFile(path, body + "\n合成第二版。");
  await expect(runCiteCheck(workspace, sessionId, { kind: "project_file", path, expectedSha256: digest(body) }))
    .rejects.toMatchObject({ status: 409, code: "lexorder_cite_check_input_changed" });
  expect((await listCiteCheckSessionReports(workspace, sessionId)).length).toBe(1);
  const second = await runCiteCheck(workspace, sessionId, { kind: "project_file", path });
  expect(second.status).toBe("checked");
  if (second.status === "unchecked") throw new Error("Report required");
  expect(second.inputSnapshot?.sha256).not.toBe(first.inputSnapshot?.sha256);
  expect(await readCiteCheck(workspace, sessionId, first.id)).toEqual(first);
  expect(await readCiteCheck(workspace, sessionId)).toEqual(second);
  const exported = await exportCiteCheck(workspace, sessionId, first.id);
  const summary = strFromU8(unzipSync(Buffer.from(exported.base64, "base64"))["xl/worksheets/sheet1.xml"]);
  expect(summary).toContain(first.id);
  expect(summary).toContain(digest(body));
  expect(summary).toContain("合成文书.md");
  expect(summary).not.toContain("未记录输入版本");
  expect(summary).not.toContain(second.id);
  expect(exported.fileName).toContain(first.id.slice(0, 8));
  expect((await listCiteCheckReports(workspace)).length).toBe(2);
  const original = await readCiteCheckInputSource(workspace, sessionId, first.id);
  expect(original.status).toBe("available");
  if (original.status !== "available") throw new Error("First report must retain its actual input");
  expect(original.source).toBe("archive");
  expect(await readFile(join(workspace.path, original.path), "utf8")).toBe(body);
  const next = await readCiteCheckInputSource(workspace, sessionId, second.id);
  if (next.status !== "available") throw new Error("Second report must retain its independent input");
  expect(next.path).not.toBe(original.path);
  expect(await readFile(join(workspace.path, next.path), "utf8")).toBe(body + "\n合成第二版。");
});

test("identical case names or text never allow report IDs to cross case or session ownership", async () => {
  const [a, b] = await Promise.all([fixture(), fixture()]);
  const report = await runCiteCheck(a, sessionId, { kind: "text", text: body });
  if (report.status === "unchecked") throw new Error("Report required");
  await expect(readCiteCheck(b, sessionId, report.id)).rejects.toMatchObject({ status: 404 });
  await expect(readCiteCheck(a, "another-session", report.id)).rejects.toMatchObject({ status: 404 });
  await expect(markCiteCheckRow(b, sessionId, "1", { reportId: report.id, misidentified: true })).rejects.toMatchObject({ status: 404 });
  await expect(exportCiteCheck(a, "another-session", report.id)).rejects.toMatchObject({ status: 404 });
  await expect(readCiteCheckInputSource(b, sessionId, report.id)).rejects.toMatchObject({ status: 404 });
  await expect(readCiteCheckInputSource(a, "another-session", report.id)).rejects.toMatchObject({ status: 404 });
  expect(await readCiteCheck(a, sessionId, report.id)).toEqual(report);
});

test("concurrent runs and marks preserve each report ID and every independent row mark", async () => {
  const workspace = await fixture();
  const [first, second] = await Promise.all([
    runCiteCheck(workspace, sessionId, { kind: "text", text: body + "\n" + body }),
    runCiteCheck(workspace, sessionId, { kind: "text", text: body + "\n合成第二稿" }),
  ]);
  if (first.status !== "checked" || second.status !== "checked") throw new Error("Actual checked reports required");
  const [third] = await Promise.all([
    runCiteCheck(workspace, sessionId, { kind: "text", text: body + "\n合成第三稿" }),
    markCiteCheckRow(workspace, sessionId, first.rows[0].id, { reportId: first.id, misidentified: true }),
    markCiteCheckRow(workspace, sessionId, first.rows[1].id, { reportId: first.id, misidentified: true }),
    markCiteCheckRow(workspace, sessionId, second.rows[0].id, { reportId: second.id, misidentified: true }),
  ]);
  const savedFirst = await readCiteCheck(workspace, sessionId, first.id);
  expect(savedFirst.rows.map(row => row.misidentified)).toEqual([true, true]);
  expect((await readCiteCheck(workspace, sessionId, second.id)).rows[0].misidentified).toBe(true);
  expect(await readCiteCheck(workspace, sessionId)).toEqual(third);
  expect(third.rows.every(row => !row.misidentified)).toBe(true);
  expect((await listCiteCheckSessionReports(workspace, sessionId)).length).toBe(3);
});

test("legacy reports remain readable and archived without invented input provenance", async () => {
  const workspace = await fixture();
  const current = await runCiteCheck(workspace, "seed", { kind: "text", text: body });
  if (current.status === "unchecked") throw new Error("Report required");
  const { inputSnapshot: omittedSnapshot, ...oldFields } = current;
  const legacy = { ...oldFields, id: randomUUID() };
  expect(omittedSnapshot).toBeDefined();
  await writeJson(await citeCheckLatestPath(workspace.path, sessionId), legacy);
  expect(await readCiteCheck(workspace, sessionId, legacy.id)).toEqual(legacy);
  const exported = await exportCiteCheck(workspace, sessionId, legacy.id);
  expect(strFromU8(unzipSync(Buffer.from(exported.base64, "base64"))["xl/worksheets/sheet1.xml"])).toContain("未记录输入版本，不能据此认定当前文书已经核对。");
  await runCiteCheck(workspace, sessionId, { kind: "text", text: body + "新版" });
  expect(await readCiteCheck(workspace, sessionId, legacy.id)).toEqual(legacy);
  expect((await listCiteCheckReports(workspace)).some(report => report.status !== "unchecked" && report.id === legacy.id)).toBe(false);
});

test("project_file rejects another case, traversal and a junction outside its allowed roots", async () => {
  const [a, b] = await Promise.all([fixture(), fixture()]);
  const outside = join(b.contentPath ?? b.path, "other.md");
  await writeFile(outside, body);
  await expect(runCiteCheck(a, sessionId, { kind: "project_file", path: outside })).rejects.toMatchObject({ status: 403 });
  await expect(runCiteCheck(a, sessionId, { kind: "project_file", path: "../other.md" })).rejects.toMatchObject({ status: 400 });
  await symlink(b.contentPath ?? b.path, join(a.contentPath ?? a.path, "linked"), "junction");
  await expect(runCiteCheck(a, sessionId, { kind: "project_file", path: "linked/other.md" })).rejects.toMatchObject({ status: 403 });
  expect(await readCiteCheck(a, sessionId)).toEqual({ status: "unchecked", rows: [] });
});

test("a host's saved-path claim cannot turn an edited buffer into verified project_file input", async () => {
  const workspace = await fixture();
  const path = join(workspace.contentPath ?? workspace.path, "saved.md");
  await writeFile(path, "磁盘上的合成旧正文");
  const source = { kind: "host_body", host: "wps", documentKey: "file:" + path, documentPath: path } satisfies NonNullable<Extract<Parameters<typeof runCiteCheck>[2], { kind: "text" }>["source"]>;
  const report = await runCiteCheck(workspace, sessionId, { kind: "text", text: body, source });
  if (report.status === "unchecked") throw new Error("Report required");
  expect(report.inputSnapshot?.source).toEqual(source);
  expect(report.inputSnapshot?.sha256).toBe(digest(body));
  expect(report.inputSnapshot?.sha256).not.toBe(digest(await readFile(path)));
  expect(await readCiteCheck(workspace, sessionId, report.id)).toEqual(report);
});

test("uploaded and project DOCX inputs keep the exact checked bytes and independent provenance", async () => {
  const workspace = await fixture();
  const bytes = Buffer.from(zipSync({ "word/document.xml": strToU8(`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${body}</w:t></w:r></w:p></w:body></w:document>`) }));
  const path = join(workspace.contentPath ?? workspace.path, "合成.docx");
  await writeFile(path, bytes);
  const saved = await runCiteCheck(workspace, sessionId, { kind: "project_file", path, expectedSha256: digest(bytes) });
  const upload = await runCiteCheck(workspace, sessionId, { kind: "docx", base64: bytes.toString("base64"), fileName: "上传副本.docx" });
  if (saved.status !== "checked" || upload.status !== "checked") throw new Error("Actual DOCX extraction must find the fixture citation");
  expect(saved.inputSnapshot?.sha256).toBe(digest(bytes));
  expect(upload.inputSnapshot?.sha256).toBe(digest(bytes));
  expect(upload.inputSnapshot?.source).toEqual({ kind: "uploaded_docx", fileName: "上传副本.docx" });
  expect(saved.inputSnapshot?.source).toEqual({ kind: "project_file", path: "合成.docx" });
  for (const report of [saved, upload]) {
    const archived = await readCiteCheckInputSource(workspace, sessionId, report.id);
    if (archived.status !== "available") throw new Error("DOCX input copy required");
    expect(await readFile(join(workspace.path, archived.path))).toEqual(bytes);
  }
  expect(saved.rows[0].citation).toEqual(upload.rows[0].citation);
  expect(CiteCheckInputSchema.safeParse({ kind: "text", text: body, inputSnapshot: saved.inputSnapshot }).success).toBe(false);
  expect(CiteCheckInputSchema.safeParse({ kind: "text", text: body, source: { kind: "project_file", path } }).success).toBe(false);
  await expect(runCiteCheck(workspace, sessionId, { kind: "docx", base64: Buffer.from("invalid DOCX").toString("base64") })).rejects.toMatchObject({ status: 400 });
  expect((await listCiteCheckSessionReports(workspace, sessionId)).length).toBe(2);
});

test("older reports open a current source only when its saved digest still matches, and never replace a missing or corrupted archive", async () => {
  const workspace = await fixture();
  const path = join(workspace.contentPath ?? workspace.path, "older.md");
  await writeFile(path, body);
  const current = await runCiteCheck(workspace, sessionId, { kind: "project_file", path });
  if (current.status === "unchecked" || !current.inputSnapshot) throw new Error("Actual snapshot required");
  const { archivePath, ...oldSnapshot } = current.inputSnapshot;
  const legacy = { ...current, id: randomUUID(), inputSnapshot: oldSnapshot };
  await archiveCiteCheckReport(workspace, sessionId, legacy);
  expect(await readCiteCheckInputSource(workspace, sessionId, legacy.id)).toEqual({ status: "available", source: "current_match", path: "older.md", sha256: digest(body) });
  await writeFile(path, body + "v2");
  expect(await readCiteCheckInputSource(workspace, sessionId, legacy.id)).toMatchObject({ status: "unavailable", message: expect.stringContaining("原版本未保存") });
  if (!archivePath) throw new Error("New report input archive required");
  await chmod(join(workspace.path, archivePath), 0o600);
  await writeFile(join(workspace.path, archivePath), "altered archive bytes");
  expect(await readCiteCheckInputSource(workspace, sessionId, current.id)).toMatchObject({ status: "unavailable", message: expect.stringContaining("已变化") });
});
