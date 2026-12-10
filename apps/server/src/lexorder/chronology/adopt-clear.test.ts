import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { DocumentPreparation } from "../../document-preparation/service.js";
import { OcrManager } from "../../ocr/manager.js";
import { adoptClearChronologyEvents, extractChronology } from "./store.js";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) {
  if (resolve(dirname(root)) !== resolve(tmpdir()) || !basename(root).startsWith("lexorder-adopt-")) throw new Error("Unsafe cleanup");
  await rm(root, { recursive: true, force: true });
} });

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-adopt-")); roots.push(root);
  const workspace = { path: join(root, "case") }; await mkdir(workspace.path);
  const files: Record<string, string> = {
    "甲.txt": "2026年10月16日：合成甲公司交付23台设备。",
    "乙.txt": "2026年10月18日：合成乙公司支付首期款项。",
    "丙.txt": "2026年10月16日计划交付，2026年10月17日对方称交付。",
  };
  for (const [name, text] of Object.entries(files)) await writeFile(join(workspace.path, name), text);
  const view = await extractChronology(workspace, { revision: 0, paths: Object.keys(files) }, new DocumentPreparation(new OcrManager(join(root, "ocr"))), new AbortController().signal);
  return { workspace, view };
}

test("adopts only clear pending events, one history entry each, and leaves the rest pending", async () => {
  const f = await fixture();
  expect(f.view.record.events).toHaveLength(3);
  const result = await adoptClearChronologyEvents(f.workspace, f.view.record.revision);
  expect(result.adopted).toBe(2);
  const decided = result.view.record.events.filter(event => event.decision === "included");
  expect(decided.map(event => event.date.start).sort()).toEqual(["2026-10-16", "2026-10-18"]);
  expect(result.view.record.events.filter(event => event.decision === "pending").map(event => event.date.precision)).toEqual(["unknown"]);
  expect((result.view.record.history ?? []).map(entry => entry.action)).toEqual(["extract", "review", "review"]);
  expect((await adoptClearChronologyEvents(f.workspace, result.view.record.revision)).adopted).toBe(0);
});

test("a stale revision is rejected and nothing is adopted", async () => {
  const f = await fixture();
  await expect(adoptClearChronologyEvents(f.workspace, f.view.record.revision + 1)).rejects.toMatchObject({ status: 409 });
  await expect(adoptClearChronologyEvents(f.workspace, f.view.record.revision - 1)).rejects.toMatchObject({ status: 409 });
});
