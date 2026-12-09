import { afterEach, expect, spyOn, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { DocumentPreparation } from "../../document-preparation/service.js";
import { OcrManager } from "../../ocr/manager.js";
import type { WorkspaceInfo } from "../../types.js";
import type { ServerConfig } from "../../types.js";
import { z } from "zod";
import { ApiError } from "../../errors.js";
import { matchRoute, type RequestContext, type Route } from "../../routes/registry.js";
import { registerChronologyRoutes } from "./routes.js";
import { readChronology, extractChronology, reviewChronologyEvent } from "./store.js";
import { structureChronology } from "./workbench.js";
import { exportChronologyWord } from "./export.js";
import { verifyChronologyExport } from "./export-history.js";
import { readChronologyManager, putChronologyTopic, deleteChronologyTopic, chronologyManagerEvents, scopeChronologyMaterials, acknowledgeChronologyReview, registerChronologyMaterials } from "./manager.js";
import { writeEvidenceList } from "../evidence/store.js";
import { importWechat } from "../wechat/import.js";
import * as filesystem from "node:fs/promises";
import { projectLexorderPath, writeJson } from "../json-store.js";
import { chronologyDetails, type ChronologyEvent } from "./schema.js";
import { readManagerState } from "./manager-store.js";
import { topicEvents } from "./manager-rules.js";
import { ChronologyViewDraftSchema, type ChronologyViewDraft } from "./manager-schema.js";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) {
  if (resolve(dirname(root)) !== resolve(tmpdir()) || !basename(root).startsWith("lexorder-manager-")) throw new Error("Unsafe fixture cleanup");
  await rm(root, { recursive: true, force: true });
} });
const digest = (text: string | Uint8Array) => createHash("sha256").update(text).digest("hex");
const draft = (ids: string[]): ChronologyViewDraft => ({ name: "手选设备专题", focus: "", mode: "manual", match: "all", rules: [], includeEventIds: ids, excludeEventIds: [] });
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-manager-")); roots.push(root);
  const workspace: WorkspaceInfo = { id: "synthetic-manager-a", name: "合成管理案件", workspaceType: "local", preset: "default", path: join(root, "case") };
  const other: WorkspaceInfo = { ...workspace, id: "synthetic-manager-b", path: join(root, "other") };
  await Promise.all([mkdir(workspace.path), mkdir(other.path)]);
  const aText = "2026年12月1日签收合成设备甲。", bText = "2026年12月2日付款合成款项乙。";
  await Promise.all([writeFile(join(workspace.path, "甲.txt"), aText), writeFile(join(workspace.path, "乙.txt"), bText), writeFile(join(workspace.path, "未读.txt"), "2026年12月3日合成未读材料。")]);
  const preparation = new DocumentPreparation(new OcrManager(join(root, "ocr")));
  let view = await extractChronology(workspace, { revision: 0, paths: ["甲.txt", "乙.txt"] }, preparation, new AbortController().signal);
  for (const event of view.record.events) view = await reviewChronologyEvent(workspace, event.id, { revision: view.record.revision, decision: "included" });
  const a = view.record.events.find(event => event.source.path === "甲.txt"), b = view.record.events.find(event => event.source.path === "乙.txt");
  if (!a || !b) throw new Error("Actual extraction did not retain both synthetic sources");
  return { workspace, other, preparation, view, a, b, aText, bText };
}

test("pending facts are counted once: ten stored pending and three confirmed facts have no independent preview drafts", async () => {
  const f = await fixture();
  const events = Array.from({ length: 13 }, (_, index): ChronologyEvent => ({ ...f.a, id: digest("synthetic-count-event-" + index),
    decision: index < 10 ? "pending" : "included", reviewedAt: index < 10 ? null : f.a.reviewedAt }));
  await writeJson(await projectLexorderPath(f.workspace.path, "lexorder", "chronology.json"), { ...f.view.record, events, history: [] });
  const snapshot = await readChronologyManager(f.workspace, f.workspace.id);
  const totals = snapshot.primary.timelines[0].allCounts;
  expect(totals).toMatchObject({ total: 13, pending: 10, needsReview: 10, confirmed: 3 });
  expect(snapshot.drafts).toBe(0);
  expect(totals.needsReview + snapshot.drafts).toBe(10);
  expect((await readChronology(f.workspace)).record.events).toEqual(events);
});

test("default preview, pages, topics and exports share active unrejected facts while originals and explicit rejected choices remain available", async () => {
  const f = await fixture();
  const seed = Array.from({ length: 18 }, (_, index): ChronologyEvent => ({ ...(index % 2 ? f.b : f.a), id: digest("synthetic-live-scope-" + index),
    event: "合成范围事实 " + index, decision: index >= 13 ? "excluded" : index < 3 ? "included" : "pending" }));
  await writeJson(await projectLexorderPath(f.workspace.path, "lexorder", "chronology.json"), { ...f.view.record, events: seed, history: [] });
  const merged = await structureChronology(f.workspace, { action: "merge", revision: f.view.record.revision, requestId: randomUUID(), eventIds: [seed[0].id, seed[1].id], event: "合成合并记录", reason: "合成来源合并，原记录必须保留。" });
  const original = merged.record.events.find(event => chronologyDetails(event).originIds.length === 2);
  if (!original) throw new Error("Actual merge did not produce its retained lineage");
  let view = await structureChronology(f.workspace, { action: "split", revision: merged.record.revision, requestId: randomUUID(), eventId: original.id, reason: "分别核对两份固定出处。",
    parts: chronologyDetails(original).assertions.map((assertion, index) => ({ event: "合成拆分记录 " + index, date: assertion.date, nature: assertion.nature, eventType: "other", actors: [], assertionIds: [assertion.id] })) });
  const parts = view.record.events.filter(event => chronologyDetails(event).originIds.includes(original.id));
  expect(parts).toHaveLength(2);
  for (const part of parts) {
    const { nature, eventType, actors, key, confidence, issues } = chronologyDetails(part);
    view = await reviewChronologyEvent(f.workspace, part.id, { revision: view.record.revision, decision: "included", metadata: { nature, eventType, actors, key, confidence, issues, disputed: false } });
  }
  const originals = [seed[0].id, seed[1].id, original.id];
  const activeIds = [...seed.slice(2, 13).map(event => event.id), ...parts.map(event => event.id)].sort();
  expect(view.record.events).toHaveLength(21);
  expect(view.record.events.filter(event => chronologyDetails(event).replacementIds.length).map(event => event.id).sort()).toEqual(originals.sort());
  const snapshot = await readChronologyManager(f.workspace, f.workspace.id), totals = snapshot.primary.timelines[0].allCounts;
  expect(totals).toMatchObject({ total: 18, rejected: 5, pending: 10, needsReview: 10, confirmed: 3 });
  expect(totals.total - totals.rejected).toBe(13);
  const allRules: ChronologyViewDraft = { ...draft([]), name: "全部活跃事实专题", mode: "rules" };
  const preview = await chronologyManagerEvents(f.workspace, { draft: allRules, allIds: true, limit: 100 });
  expect(preview.total).toBe(13); expect(preview.eventIds.sort()).toEqual(activeIds);
  const list = await chronologyManagerEvents(f.workspace, { allIds: true, limit: 100 });
  expect(list.total).toBe(13); expect(list.items.map(row => row.eventId).sort()).toEqual(activeIds);
  const pages: string[] = []; let cursor: string | undefined;
  do { const page = await chronologyManagerEvents(f.workspace, { limit: 4, cursor }); pages.push(...page.items.map(row => row.eventId)); cursor = page.nextCursor ?? undefined; } while (cursor);
  expect(pages.sort()).toEqual(activeIds);
  const id = randomUUID(), saved = await putChronologyTopic(f.workspace, f.workspace.id, id, { managerRevision: 0, expectedViewRevision: 0, view: allRules });
  expect(saved.views.views[0].counts.total).toBe(13); expect(saved.views.outsideCount).toBe(0);
  const detail = await chronologyManagerEvents(f.workspace, { viewId: id, allIds: true, limit: 100 });
  expect(detail.eventIds.sort()).toEqual(activeIds); expect(detail.total).toBe(13);
  const exported = await exportChronologyWord(f.workspace, { revision: view.record.revision, selection: "active", format: "csv", viewId: id, managerRevision: saved.revision, viewRevision: 1 });
  expect(exported.eventIds.sort()).toEqual(activeIds); expect(exported.eventCount).toBe(13);
  const withOriginals = await exportChronologyWord(f.workspace, { revision: view.record.revision, selection: "active", includeOriginals: true, format: "csv", viewId: id, managerRevision: saved.revision, viewRevision: 1 });
  expect(withOriginals.eventIds.sort()).toEqual([...activeIds, ...originals].sort());
  const rejectedId = seed[13].id, manualId = randomUUID();
  const manual = await putChronologyTopic(f.workspace, f.workspace.id, manualId, { managerRevision: saved.revision, expectedViewRevision: 0, view: draft([rejectedId]) });
  expect(manual.views.views.find(topic => topic.viewId === manualId)?.counts.total).toBe(1);
  expect((await chronologyManagerEvents(f.workspace, { viewId: manualId, allIds: true, limit: 20 })).eventIds).toEqual([rejectedId]);
  const explicit = await exportChronologyWord(f.workspace, { revision: view.record.revision, selection: "active", format: "csv", viewId: manualId, managerRevision: manual.revision, viewRevision: 1 });
  expect(explicit.eventIds).toEqual([]); expect(explicit.eventCount).toBe(0);
  expect(explicit.warnings).toContain("专题中已排除事件未纳入本次出件。");
  const rejected = await chronologyManagerEvents(f.workspace, { draft: { ...allRules, rules: [{ field: "reviewState", op: "in", values: ["rejected"] }] }, allIds: true, limit: 100 });
  expect(rejected.total).toBe(5); expect(rejected.eventIds.sort()).toEqual(seed.slice(13).map(event => event.id).sort());
  expect((await readChronology(f.workspace)).record).toEqual(view.record);
});

test("a real manual topic persists, exports only its bound facts, and later edits never rewrite either earlier output", async () => {
  const f = await fixture(), id = randomUUID();
  const all = await exportChronologyWord(f.workspace, { revision: f.view.record.revision, selection: "included", format: "csv" });
  const allBytes = await readFile(join(f.workspace.path, all.relativePath));
  expect(allBytes.toString()).not.toContain('"topic_name"');
  const saved = await putChronologyTopic(f.workspace, f.workspace.id, id, { managerRevision: 0, expectedViewRevision: 0, view: draft([f.a.id]) });
  expect(saved.views.views[0]).toMatchObject({ viewId: id, viewRevision: 1, counts: { total: 1 } });
  expect((await readChronologyManager(f.workspace, f.workspace.id)).views.views).toEqual(saved.views.views);
  const one = await exportChronologyWord(f.workspace, { revision: f.view.record.revision, selection: "included", format: "csv", viewId: id, managerRevision: saved.revision, viewRevision: 1 });
  const oneBytes = await readFile(join(f.workspace.path, one.relativePath));
  expect(one.eventIds).toEqual([f.a.id]); expect(one.topicScope).toMatchObject({ viewId: id, name: "手选设备专题", viewRevision: 1, managerRevision: saved.revision });
  expect(oneBytes.toString()).toContain(f.aText); expect(oneBytes.toString()).not.toContain(f.bText);
  expect(oneBytes.toString()).toContain('"topic_name","topic_revision","manager_revision"');
  expect(oneBytes.toString()).toContain('"手选设备专题","1","1"');
  const changed = await putChronologyTopic(f.workspace, f.workspace.id, id, { managerRevision: saved.revision, expectedViewRevision: 1, view: draft([f.b.id]) });
  await expect(exportChronologyWord(f.workspace, { revision: f.view.record.revision, selection: "included", format: "csv", viewId: id, managerRevision: saved.revision, viewRevision: 1 })).rejects.toMatchObject({ status: 409 });
  const two = await exportChronologyWord(f.workspace, { revision: f.view.record.revision, selection: "included", format: "csv", viewId: id, managerRevision: changed.revision, viewRevision: 2 });
  expect(two.eventIds).toEqual([f.b.id]); expect(two.relativePath).not.toBe(one.relativePath);
  expect(await readFile(join(f.workspace.path, one.relativePath))).toEqual(oneBytes);
  expect(await readFile(join(f.workspace.path, all.relativePath))).toEqual(allBytes);
  expect(await verifyChronologyExport(f.workspace, one.id)).toEqual(one);
  await expect(exportChronologyWord(f.workspace, { revision: f.view.record.revision, selection: "included", managerRevision: changed.revision })).rejects.toMatchObject({ status: 400 });
  await expect(exportChronologyWord(f.other, { revision: 0, selection: "included", viewId: id, managerRevision: 0, viewRevision: 1 })).rejects.toMatchObject({ status: 404 });
});

test("rules, explicit inclusion/exclusion, outside selection, live paging and both optimistic revisions preserve real membership", async () => {
  const f = await fixture(), id = randomUUID();
  const rules: ChronologyViewDraft = { ...draft([f.b.id]), mode: "rules", rules: [{ field: "keyword", op: "contains", value: "设备甲" }], excludeEventIds: [f.a.id] };
  expect(topicEvents(f.view.record.events, rules).map(event => event.id)).toEqual([f.b.id]);
  const saved = await putChronologyTopic(f.workspace, f.workspace.id, id, { managerRevision: 0, expectedViewRevision: 0, view: rules });
  const page = await chronologyManagerEvents(f.workspace, { viewId: id, limit: 20, allIds: true });
  expect(page.eventIds).toEqual([f.b.id]); expect(page.items.map(row => row.eventId)).toEqual([f.b.id]); expect(page.recordRevision).toBe(f.view.record.revision);
  const outside = await chronologyManagerEvents(f.workspace, { outside: true, limit: 20, allIds: true }); expect(outside.eventIds).toEqual([f.a.id]);
  const first = await chronologyManagerEvents(f.workspace, { limit: 1 }); expect(first.nextCursor).toBeTruthy();
  await expect(putChronologyTopic(f.workspace, f.workspace.id, id, { managerRevision: 0, expectedViewRevision: 1, view: draft([f.a.id]) })).rejects.toMatchObject({ status: 409 });
  await expect(putChronologyTopic(f.workspace, f.workspace.id, id, { managerRevision: saved.revision, expectedViewRevision: 0, view: draft([f.a.id]) })).rejects.toMatchObject({ status: 409 });
  await expect(putChronologyTopic(f.workspace, f.workspace.id, randomUUID(), { managerRevision: saved.revision, expectedViewRevision: 0, view: draft(["f".repeat(64)]) })).rejects.toMatchObject({ status: 409 });
  await expect(putChronologyTopic(f.workspace, f.workspace.id, randomUUID(), { managerRevision: saved.revision, expectedViewRevision: 0, view: { ...draft([]), mode: "focus_pick" } })).rejects.toMatchObject({ status: 409 });
  const deleted = await deleteChronologyTopic(f.workspace, f.workspace.id, id, { managerRevision: saved.revision, expectedViewRevision: 1 }); expect(deleted.views.views).toEqual([]);
  await expect(chronologyManagerEvents(f.workspace, { cursor: first.nextCursor ?? undefined, limit: 1 })).rejects.toMatchObject({ status: 409 });
  await expect(chronologyManagerEvents(f.workspace, { viewId: id, limit: 20 })).rejects.toMatchObject({ status: 404 });
  expect(ChronologyViewDraftSchema.safeParse({ ...draft([]), rules: Array.from({ length: 13 }, () => ({ field: "keyword", op: "contains", value: "甲" })) }).success).toBe(false);
});

test("material inclusion records the real version and reason, blocks excluded extraction, and never deletes existing facts", async () => {
  const f = await fixture(), before = (await readChronology(f.workspace)).record;
  const initial = await readChronologyManager(f.workspace, f.workspace.id);
  expect(initial.materials.some(row => row.path === "未读.txt")).toBe(false);
  const registered = await registerChronologyMaterials(f.workspace, f.workspace.id, { managerRevision: initial.revision, recordRevision: before.revision, paths: ["未读.txt"], reason: "从本案文件明确纳入。" });
  const unread = registered.materials.find(row => row.path === "未读.txt"), a = initial.materials.find(row => row.path === "甲.txt");
  if (!unread || !a) throw new Error("Manager did not list actual case files");
  expect(unread).toMatchObject({ inclusion: "included", readState: "unread", generation: 0 });
  const excluded = await scopeChronologyMaterials(f.workspace, f.workspace.id, { managerRevision: registered.revision, recordRevision: before.revision, changes: [{ material: a.material, included: false, reason: "本轮不参与抽取；固定事实保留。" }] });
  expect(excluded.materials.find(row => row.path === "甲.txt")).toMatchObject({ inclusion: "excluded", reason: "本轮不参与抽取；固定事实保留。" });
  expect((await readChronology(f.workspace)).record).toEqual(before);
  await expect(extractChronology(f.workspace, { revision: before.revision, paths: ["甲.txt"] }, f.preparation, new AbortController().signal)).rejects.toMatchObject({ status: 409 });
  await expect(scopeChronologyMaterials(f.workspace, f.workspace.id, { managerRevision: excluded.revision, recordRevision: before.revision, changes: [{ material: { ...a.material, materialId: "../outside.txt" }, included: true, reason: "拒绝跨案引用" }] })).rejects.toMatchObject({ status: 409 });
  await writeFile(join(f.workspace.path, "甲.txt"), "2026年12月4日另一版合成设备记录。");
  await expect(scopeChronologyMaterials(f.workspace, f.workspace.id, { managerRevision: excluded.revision, recordRevision: before.revision, changes: [{ material: a.material, included: true, reason: "旧版本不能代替当前原件" }] })).rejects.toMatchObject({ status: 409 });
  const latest = await readChronologyManager(f.workspace, f.workspace.id), newA = latest.materials.find(row => row.path === "甲.txt" && row.material.sha256 === row.currentSha256);
  if (!newA) throw new Error("Manager did not expose the new actual byte version");
  const included = await scopeChronologyMaterials(f.workspace, f.workspace.id, { managerRevision: latest.revision, recordRevision: before.revision, changes: [{ material: newA.material, included: true, reason: "已核对当前原件后重新纳入。" }] });
  expect(included.materials.find(row => row.material.sha256 === newA.material.sha256)?.inclusion).toBe("included");
  expect((await readChronology(f.workspace)).record).toEqual(before);
});

test("the manager uses actual registrations, never auto-ingests its own Word exports or arbitrary case files", async () => {
  const f = await fixture();
  const receipt = await exportChronologyWord(f.workspace, { revision: f.view.record.revision, selection: "included" });
  await writeFile(join(f.workspace.path, "普通未注册.docx"), "这不是登记材料，不能自动作为事实来源。");
  const before = await readChronologyManager(f.workspace, f.workspace.id);
  expect(before.materials.map(row => row.path).sort()).toEqual(["乙.txt", "甲.txt"].sort());
  expect(before.materials.some(row => row.path === receipt.relativePath)).toBe(false);
  await writeFile(join(f.workspace.path, "未读登记.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=", "base64"));
  await writeEvidenceList(f.workspace, { revision: 0, pageNumberPosition: "center", items: [{ id: "registered-unread", path: "未读登记.png", name: "明确登记的未读材料", source: "合成材料", purpose: "人工登记", isOriginal: true, group: "" }] });
  const after = await readChronologyManager(f.workspace, f.workspace.id);
  expect(after.materials.find(row => row.path === "未读登记.png")).toMatchObject({ inclusion: "not_yet", readState: "unread" });
  expect(after.materials.some(row => row.path === "普通未注册.docx" || row.path === receipt.relativePath)).toBe(false);
  await rm(join(f.workspace.path, "未读登记.png"));
  const missing = await readChronologyManager(f.workspace, f.workspace.id);
  expect(missing.unavailableMaterials.some(item => item.path === "未读登记.png")).toBe(true);
  await expect(registerChronologyMaterials(f.workspace, f.workspace.id, { managerRevision: 0, recordRevision: f.view.record.revision, paths: [".legalwork/lexorder/chronology.json"], reason: "禁止把支持元数据作为来源" })).rejects.toMatchObject({ status: 400 });
});

test("excluding one byte version does not silently exclude a replacement; returning the original bytes still respects its retained policy", async () => {
  const f = await fixture();
  const initial = await readChronologyManager(f.workspace, f.workspace.id), a = initial.materials.find(row => row.path === "甲.txt");
  if (!a) throw new Error("Missing initial registered version");
  const excluded = await scopeChronologyMaterials(f.workspace, f.workspace.id, { managerRevision: 0, recordRevision: f.view.record.revision, changes: [{ material: a.material, included: false, reason: "只排除此已核对原件版本。" }] });
  await expect(extractChronology(f.workspace, { revision: f.view.record.revision, paths: ["甲.txt"] }, f.preparation, new AbortController().signal)).rejects.toMatchObject({ status: 409 });
  await writeFile(join(f.workspace.path, "甲.txt"), "2026年12月6日新版合成设备甲。");
  const replacement = await readChronologyManager(f.workspace, f.workspace.id);
  const newVersion = replacement.materials.find(row => row.path === "甲.txt" && row.material.sha256 === row.currentSha256);
  expect(newVersion?.inclusion).toBe("not_yet");
  const read = await extractChronology(f.workspace, { revision: f.view.record.revision, paths: ["甲.txt"] }, f.preparation, new AbortController().signal);
  expect(read.record.events.some(event => event.source.sha256 === newVersion?.material.sha256)).toBe(true);
  expect(read.record.events.some(event => event.id === f.a.id)).toBe(true);
  expect((await readManagerState(f.workspace)).scopes).toContainEqual(expect.objectContaining({ material: a.material, included: false }));
  expect((await readManagerState(f.workspace)).revision).toBe(excluded.revision);
  await writeFile(join(f.workspace.path, "甲.txt"), f.aText);
  await expect(extractChronology(f.workspace, { revision: read.record.revision, paths: ["甲.txt"] }, f.preparation, new AbortController().signal)).rejects.toMatchObject({ status: 409 });
});

test("registered communication contributes its reader-backed transcript, not raw message JSON or self-generated manifests", async () => {
  const f = await fixture();
  const imported = await importWechat(f.workspace, { text: "合成甲 2026-10-16 10:15 +02:00: 这是一条合成陈述。" });
  const before = await readChronologyManager(f.workspace, f.workspace.id);
  expect(before.materials.find(row => row.path === imported.transcriptPath)).toMatchObject({ readState: "unread", inclusion: "not_yet" });
  expect(before.materials.some(row => row.path === imported.manifestPath || row.path === imported.htmlPath || imported.originals.some(original => original.path === row.path))).toBe(false);
  const read = await extractChronology(f.workspace, { revision: f.view.record.revision, paths: [imported.transcriptPath] }, f.preparation, new AbortController().signal);
  expect(read.record.events.some(event => event.source.quote === "这是一条合成陈述。")).toBe(true);
  const after = await readChronologyManager(f.workspace, f.workspace.id);
  expect(after.materials.some(row => imported.originals.some(original => original.path === row.path))).toBe(false);
  expect(after.materials.find(row => row.path === imported.transcriptPath)).toMatchObject({ readState: "processed_unproposed", inclusion: "included" });
});

test("registration returns its complete updated snapshot while hashing an already pinned source once", async () => {
  const f = await fixture(), opened = spyOn(filesystem, "open");
  try {
    const snapshot = await registerChronologyMaterials(f.workspace, f.workspace.id, { managerRevision: 0, recordRevision: f.view.record.revision, paths: ["甲.txt", "甲.txt"], reason: "显式纳入本案原文件" });
    expect(snapshot.revision).toBe(1); expect(snapshot.materials.find(row => row.path === "甲.txt")?.inclusion).toBe("included");
    expect(opened.mock.calls.filter(call => String(call[0]) === join(f.workspace.path, "甲.txt"))).toHaveLength(1);
    expect((await readManagerState(f.workspace)).scopes).toHaveLength(1);
  } finally { opened.mockRestore(); }
});

test("an already cancelled manager read or file registration does not start hashing or persist a partial inclusion", async () => {
  const f = await fixture(), controller = new AbortController(); controller.abort();
  const opened = spyOn(filesystem, "open");
  try {
    await expect(readChronologyManager(f.workspace, f.workspace.id, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    await expect(registerChronologyMaterials(f.workspace, f.workspace.id, { managerRevision: 0, recordRevision: f.view.record.revision, paths: ["未读.txt"], reason: "已取消" }, undefined, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(opened).not.toHaveBeenCalled(); expect((await readManagerState(f.workspace)).revision).toBe(0);
  } finally { opened.mockRestore(); }
});

test("source review acknowledgements bind actual bytes and content; only saved relations produce event-pair notices", async () => {
  const f = await fixture();
  expect((await readChronologyManager(f.workspace, f.workspace.id)).reviews).toEqual([]);
  await writeFile(join(f.workspace.path, "甲.txt"), "2026年12月4日改版合成甲。");
  const changed = await readChronologyManager(f.workspace, f.workspace.id), item = changed.reviews.find(item => item.eventId === f.a.id);
  if (!item) throw new Error("Changed actual source did not require review");
  expect(item.flag).toBe("source_superseded"); expect(changed.reviews.some(item => item.flag === "possible_conflict")).toBe(false);
  const input = { managerRevision: changed.revision, recordRevision: changed.recordRevision, eventId: item.eventId, flag: item.flag, contentHash: item.contentHash,
    materialVersionId: item.materialVersionId, comparisonDigest: item.comparisonDigest, reason: "已复看合成新版本；旧摘录保留。" };
  await expect(acknowledgeChronologyReview(f.workspace, f.workspace.id, { ...input, comparisonDigest: "0".repeat(64) })).rejects.toMatchObject({ status: 409 });
  const confirmed = await acknowledgeChronologyReview(f.workspace, f.workspace.id, input); expect(confirmed.reviews).toEqual([]);
  expect((await readManagerState(f.workspace)).history.at(-1)?.actor).toEqual({ kind: "client", role: "local", sessionId: null });
  await writeFile(join(f.workspace.path, "甲.txt"), "2026年12月5日再次改版合成甲。");
  expect((await readChronologyManager(f.workspace, f.workspace.id)).reviews.some(item => item.eventId === f.a.id)).toBe(true);
  await expect(acknowledgeChronologyReview(f.workspace, f.workspace.id, { ...input, managerRevision: confirmed.revision })).rejects.toMatchObject({ status: 409 });
  const linked = await structureChronology(f.workspace, { action: "link", revision: f.view.record.revision, eventIds: [f.a.id, f.b.id], relation: "contradicts", reason: "人工保存的合成矛盾关系。" });
  const pairs = (await readChronologyManager(f.workspace, f.workspace.id)).reviews.filter(item => item.flag === "possible_conflict");
  expect(pairs.length).toBeGreaterThan(0); expect(pairs.every(item => item.basis.includes("已保存") && item.relatedEventIds.length > 0)).toBe(true);
  expect(linked.record.events.find(event => event.id === f.a.id)?.source.sha256).toBe(digest(f.aText));
});

test("manager reads and topic preview use the viewer boundary; writes remain collaborator/read-only gated and foreign agents cannot inspect a matter", async () => {
  const f = await fixture();
  const config: ServerConfig = { host: "127.0.0.1", port: 0, token: "synthetic", hostToken: "synthetic-host", configPath: join(f.workspace.path, "server.json"),
    approval: { mode: "auto", timeoutMs: 1000 }, corsOrigins: [], workspaces: [f.workspace, f.other], authorizedRoots: [], readOnly: true,
    startedAt: Date.now(), tokenSource: "cli", hostTokenSource: "cli", logFormat: "json", logRequests: false };
  const routes: Route[] = [], scopes: string[] = [];
  let writeChecks = 0;
  registerChronologyRoutes({ routes, config, preparation: f.preparation, jsonResponse: value => Response.json(value),
    readJsonBodyLimited: async request => z.record(z.string(), z.unknown()).parse(await request.json()),
    ensureWritable: current => { writeChecks++; if (current.readOnly) throw new ApiError(403, "read_only", "Synthetic read only"); },
    requireClientScope: (ctx, required) => { scopes.push(required); if (required !== "viewer" && ctx.actor?.scope === "viewer") throw new ApiError(403, "scope", "Synthetic viewer"); },
    resolveWorkspace: async (_current, id) => { const workspace = [f.workspace, f.other].find(workspace => workspace.id === id); if (!workspace) throw new Error("Unknown fixture workspace"); return workspace; },
  });
  async function request(method: "GET" | "POST" | "PUT", suffix: string, value?: unknown, collaborator = false, foreignAgent = false) {
    const url = new URL(`/lexorder/workspaces/${f.workspace.id}/chronology${suffix}`, "http://127.0.0.1");
    const matched = matchRoute(routes, method, url.pathname); if (!matched) throw new Error("Missing actual manager route");
    expect(matched.auth).toBe("client");
    const actor = { type: "remote", scope: collaborator ? "collaborator" : "viewer" } satisfies NonNullable<RequestContext["actor"]>;
    const ctx: RequestContext = { config, url, params: matched.params, actor, request: new Request(url, { method, ...(value === undefined ? {} : { body: JSON.stringify(value) }) }),
      ...(foreignAgent ? { agentAccess: { actor, workspace: f.other, directory: f.other.path, sessionId: "synthetic-b-chat", originSessionId: "synthetic-b-chat", generation: "synthetic" } } : {}),
      get approvals(): never { throw new Error("No external approval"); }, get reloadEvents(): never { throw new Error("No reload"); }, get tokens(): never { throw new Error("Outer authentication owns token validation"); } };
    return matched.handler(ctx);
  }
  const snapshot = await request("GET", "/manager"); expect(snapshot.headers.get("Cache-Control")).toBe("no-store");
  const preview = await request("POST", "/manager/events", { draft: draft([f.a.id]), allIds: true });
  expect(await preview.json()).toMatchObject({ eventIds: [f.a.id], managerRevision: 0, recordRevision: f.view.record.revision });
  expect(scopes).toEqual(["viewer", "viewer"]); expect(writeChecks).toBe(0);
  await expect(request("POST", "/manager/events", { draft: draft([]), outside: true })).rejects.toMatchObject({ status: 400 });
  await expect(request("PUT", "/manager/topics/" + randomUUID(), { managerRevision: 0, expectedViewRevision: 0, view: draft([f.a.id]) })).rejects.toMatchObject({ status: 403, code: "scope" });
  await expect(request("PUT", "/manager/topics/" + randomUUID(), { managerRevision: 0, expectedViewRevision: 0, view: draft([f.a.id]) }, true)).rejects.toMatchObject({ status: 403, code: "read_only" });
  await expect(request("GET", "/manager", undefined, false, true)).rejects.toMatchObject({ status: 403, code: "lexorder_chronology_scope" });
  await expect(request("POST", "/manager/events", {}, false, true)).rejects.toMatchObject({ status: 403, code: "lexorder_chronology_scope" });
  expect((await readManagerState(f.workspace)).revision).toBe(0);
});
