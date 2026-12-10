import { afterEach, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { DocumentPreparation } from "../../document-preparation/service.js";
import { OcrManager } from "../../ocr/manager.js";
import { projectLexorderPath, writeJson } from "../json-store.js";
import { enableAutomaticChronology, queueAutomaticChronology, runAutomaticChronology } from "./automatic.js";
import { exportChronologyWord } from "./export.js";
import { ChronologyExportInputSchema } from "./schema.js";
import { extractChronology, readChronology, reviewChronologyEvent } from "./store.js";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) {
  if (resolve(dirname(root)) !== resolve(tmpdir()) || !basename(root).startsWith("lexorder-auto-chronology-")) throw new Error("Unsafe cleanup");
  await rm(root, { recursive: true, force: true });
} });
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-auto-chronology-")); roots.push(root);
  const workspace = { path: join(root, "case") }; await mkdir(workspace.path);
  const preparation = new DocumentPreparation(new OcrManager(join(root, "ocr")));
  // Any OCR start is a failure of the automatic path; the manual control below proves this spy is reached.
  const ocr = spyOn(preparation, "start").mockImplementation(() => { throw new Error("OCR started"); });
  return { workspace, preparation, ocr };
}

test("a native-text file written into a matter becomes pending events without an extraction request", async () => {
  const f = await fixture();
  enableAutomaticChronology(f.preparation);
  await writeFile(join(f.workspace.path, "合成函件.txt"), "2026年11月3日，甲公司向乙公司发出催告函。");
  queueAutomaticChronology(f.workspace, ["合成函件.txt"]);
  let view = await readChronology(f.workspace);
  // Events are saved before the automatic status records the extraction; wait for both.
  for (let wait = 0; wait < 100 && !(view.record.events.length && view.automatic?.extracted.length); wait++) { await Bun.sleep(50); view = await readChronology(f.workspace); }
  expect(view.record.events).toHaveLength(1);
  expect(view.record.events[0]).toMatchObject({ decision: "pending", date: { start: "2026-11-03" } });
  expect(view.automatic?.extracted).toMatchObject([{ path: "合成函件.txt", eventCount: 1 }]);
  expect(f.ocr).not.toHaveBeenCalled();
});

test("a file that needs OCR is listed as skipped and OCR is never started; a lawyer's manual extraction may still use it", async () => {
  const f = await fixture();
  await writeFile(join(f.workspace.path, "合成扫描.png"), new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));
  await writeFile(join(f.workspace.path, "合成笔录.txt"), "2026年11月5日双方会面。");
  await runAutomaticChronology(f.workspace, ["合成扫描.png", "合成笔录.txt"], f.preparation);
  const view = await readChronology(f.workspace);
  expect(f.ocr).not.toHaveBeenCalled();
  expect(view.automatic?.skipped).toMatchObject([{ path: "合成扫描.png", reason: "needs_ocr" }]);
  expect(view.record.documents.map(document => document.path)).toEqual(["合成笔录.txt"]);
  const manual = await extractChronology(f.workspace, { revision: view.record.revision, paths: ["合成扫描.png"] }, f.preparation, new AbortController().signal);
  expect(f.ocr).toHaveBeenCalled();
  expect(manual.automatic?.skipped).toEqual([]);
});

test("an excluded file is skipped and recorded without stopping the next file", async () => {
  const f = await fixture();
  const excluded = "2026年10月1日的合成材料已排除。";
  await writeFile(join(f.workspace.path, "排除.txt"), excluded);
  await writeFile(join(f.workspace.path, "保留.txt"), "2026年10月2日合成交付。");
  const sha256 = createHash("sha256").update(excluded).digest("hex");
  await writeJson(await projectLexorderPath(f.workspace.path, "lexorder", "chronology-manager.json"), {
    version: 1, revision: 1, topics: [], acknowledgements: [], history: [],
    scopes: [{ material: { materialId: "排除.txt", versionId: sha256, sha256 }, included: false, reason: "合成排除", at: "2026-12-08T09:00:00.000Z", actor: { kind: "client", role: "local", sessionId: null } }],
  });
  await runAutomaticChronology(f.workspace, ["排除.txt", "保留.txt"], f.preparation);
  const view = await readChronology(f.workspace);
  expect(view.automatic?.skipped).toMatchObject([{ path: "排除.txt", reason: "excluded" }]);
  expect(view.record.events.map(event => event.source.path)).toEqual(["保留.txt"]);
});

test("the app's own outputs and support files are not read", async () => {
  const f = await fixture();
  for (const path of ["文书/大事记-20261208-第1版.csv", "文书/备忘-合成.md", "证据导出/合成/证据目录（草稿）.md", ".legalwork/合成.txt", "邮件导入/合成.txt"]) {
    await mkdir(dirname(join(f.workspace.path, path)), { recursive: true });
    await writeFile(join(f.workspace.path, path), "2026年9月9日合成输出。");
  }
  await runAutomaticChronology(f.workspace, ["文书/大事记-20261208-第1版.csv", "文书/备忘-合成.md", "证据导出/合成/证据目录（草稿）.md", ".legalwork/合成.txt", "邮件导入/合成.txt"], f.preparation);
  const view = await readChronology(f.workspace);
  expect(view.record.events).toEqual([]);
  expect(view.automatic).toEqual({ extracted: [], skipped: [] });
});

test("a second automatic run keeps the lawyer's decision", async () => {
  const f = await fixture();
  await writeFile(join(f.workspace.path, "合成合同.txt"), "2026年8月8日双方签订合成合同。");
  await runAutomaticChronology(f.workspace, ["合成合同.txt"], f.preparation);
  const first = await readChronology(f.workspace);
  await reviewChronologyEvent(f.workspace, first.record.events[0].id, { revision: first.record.revision, decision: "included", note: "合成律师已采用" });
  await runAutomaticChronology(f.workspace, ["合成合同.txt"], f.preparation);
  const second = await readChronology(f.workspace);
  expect(second.record.events).toHaveLength(1);
  expect(second.record.events[0]).toMatchObject({ decision: "included", note: "合成律师已采用" });
});

test("the default export contains adopted events only", async () => {
  const f = await fixture();
  await writeFile(join(f.workspace.path, "合成两事.txt"), "2026年7月1日合成签约。\n2026年7月2日合成付款。");
  await runAutomaticChronology(f.workspace, ["合成两事.txt"], f.preparation);
  const view = await readChronology(f.workspace);
  const adopted = await reviewChronologyEvent(f.workspace, view.record.events[0].id, { revision: view.record.revision, decision: "included" });
  const receipt = await exportChronologyWord(f.workspace, ChronologyExportInputSchema.parse({ revision: adopted.record.revision, format: "csv" }));
  expect(receipt.eventIds).toEqual([view.record.events[0].id]);
  expect(receipt.selection).toBe("included");
});
