import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { strFromU8, unzipSync } from "fflate";
import { DocumentPreparation } from "../../document-preparation/service.js";
import { OcrManager } from "../../ocr/manager.js";
import { chronologyDetails, chronologyDateConflict, type ChronologyDate } from "./schema.js";
import { extractChronology, readChronology, reviewChronologyEvent } from "./store.js";
import { createChronologyEvent, structureChronology } from "./workbench.js";
import { exportChronologyWord } from "./export.js";
import { verifyChronologyExport } from "./export-history.js";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) {
  if (resolve(dirname(root)) !== resolve(tmpdir()) || !basename(root).startsWith("lexorder-workbench-")) throw new Error("Unsafe cleanup");
  await rm(root, { recursive: true, force: true });
} });
const digest = (text: string | Uint8Array) => createHash("sha256").update(text).digest("hex");
const date = (value: string): ChronologyDate => ({ precision: "day", start: value, end: null, text: value });
const metadata = { nature: "uncertain", eventType: "unspecified", actors: [], disputed: false, key: false, confidence: "unknown", issues: [] } satisfies Parameters<typeof createChronologyEvent>[1]["metadata"];
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "lexorder-workbench-")); roots.push(root);
  const workspace = { path: join(root, "case") }; await mkdir(workspace.path);
  const preparation = new DocumentPreparation(new OcrManager(join(root, "ocr")));
  const paths = ["计划.txt", "记录.txt"];
  await writeFile(join(workspace.path, paths[0]), "2026年10月16日：计划交付23台，人员与性质待核。");
  await writeFile(join(workspace.path, paths[1]), "2026年10月17日：对方称已经交付23台。");
  const view = await extractChronology(workspace, { revision: 0, paths }, preparation, new AbortController().signal);
  return { workspace, preparation, view };
}

test("mechanical extraction keeps a multi-date passage as one uncertain candidate with separate date mentions", async () => {
  const f = await fixture();
  await writeFile(join(f.workspace.path, "多日期.txt"), "2026年10月16日计划交付，2026年10月17日对方称交付。");
  const result = await extractChronology(f.workspace, { revision: f.view.record.revision, paths: ["多日期.txt"] }, f.preparation, new AbortController().signal);
  const added = result.record.events.filter(event => !f.view.record.events.some(old => old.id === event.id));
  expect(added).toHaveLength(1);
  expect(added[0].date.precision).toBe("unknown");
  expect(chronologyDetails(added[0])).toMatchObject({ nature: "uncertain", eventType: "unspecified", actors: [], issues: ["classification_pending", "multiple_dates"] });
  expect(chronologyDetails(added[0]).assertions.map(item => item.date.start)).toEqual(["2026-10-16", "2026-10-17"]);
});

test("merge retains both source dates and originals, re-review/split keep immutable decision history and refuse stale writes", async () => {
  const f = await fixture();
  const [a, b] = f.view.record.events;
  const first = await reviewChronologyEvent(f.workspace, a.id, { revision: f.view.record.revision, decision: "included", metadata: { ...metadata, nature: "planned", eventType: "performance", actors: ["合成甲"], key: true } });
  const second = await reviewChronologyEvent(f.workspace, b.id, { revision: first.record.revision, decision: "included", metadata: { ...metadata, nature: "statement", eventType: "performance", actors: ["合成乙"], disputed: true } });
  const merged = await structureChronology(f.workspace, { action: "merge", revision: second.record.revision, requestId: "9aaaf6fb-c670-48f1-afca-a254dcedfe11", eventIds: [a.id, b.id], event: "同一交付事实的两种说法", reason: "按来源对照，尚不认定实际交付日" });
  const event = merged.record.events.find(item => chronologyDetails(item).originIds.length === 2);
  if (!event) throw new Error("Missing merged record");
  expect(event.date.precision).toBe("unknown");
  expect(chronologyDetails(event)).toMatchObject({ nature: "uncertain", actors: ["合成甲", "合成乙"], disputed: true });
  expect(chronologyDateConflict(event)).toBe(true);
  expect(chronologyDetails(event).assertions.map(item => [item.source.sha256, item.date.start])).toEqual([[a.source.sha256, "2026-10-16"], [b.source.sha256, "2026-10-17"]]);
  for (const original of [a, b]) expect(chronologyDetails(merged.record.events.find(item => item.id === original.id) ?? original).replacementIds).toEqual([event.id]);
  await expect(reviewChronologyEvent(f.workspace, event.id, { revision: second.record.revision, decision: "included" })).rejects.toMatchObject({ status: 409 });
  const reviewed = await reviewChronologyEvent(f.workspace, event.id, { revision: merged.record.revision, decision: "included", date: date("2026-10-18"), metadata: { ...metadata, nature: "occurred", eventType: "performance", actors: ["合成甲", "合成乙"] } });
  expect(chronologyDetails(reviewed.record.events.find(item => item.id === event.id) ?? event).assertions[0].date.start).toBe("2026-10-16");
  const parts = chronologyDetails(event).assertions.map((item, index) => ({ event: index === 0 ? "计划交付" : "对方陈述", date: item.date, nature: item.nature, eventType: chronologyDetails(event).eventType, actors: [], assertionIds: [item.id] }));
  const split = await structureChronology(f.workspace, { action: "split", revision: reviewed.record.revision, requestId: "891ed2e1-4d02-4027-ad62-547a5e04fc49", eventId: event.id, parts, reason: "分开计划与陈述，原认定保留在历史" });
  expect(chronologyDetails(split.record.events.find(item => item.id === event.id) ?? event).replacementIds).toHaveLength(2);
  const history = split.record.history ?? [];
  expect(history.map(item => item.action)).toEqual(["extract", "review", "review", "merge", "review", "split"]);
  expect(history[3].after.find(item => item.id === event.id)?.date.precision).toBe("unknown");
  expect(history[4].after[0].date.start).toBe("2026-10-18");
  expect(history[0].after[0].decision).toBe("pending");
});

test("manual structure requires a fixed unique quote, survives retries and links without merging evidence", async () => {
  const f = await fixture();
  const text = "合成无日期材料。\n甲说会付款，具体时间未定。";
  await writeFile(join(f.workspace.path, "无日期.txt"), text);
  const input = { revision: f.view.record.revision, requestId: "31f62343-9ecd-470f-986c-f3378bdf5420", path: "无日期.txt", expectedSha256: digest(text), quote: "甲说会付款，具体时间未定。", event: "=1+2", date: { precision: "unknown", start: null, end: null, text: "具体时间未定" }, metadata: { ...metadata, nature: "statement", actors: ["甲"] } } satisfies Parameters<typeof createChronologyEvent>[1];
  const created = await createChronologyEvent(f.workspace, input, f.preparation, new AbortController().signal);
  const event = created.record.events.find(item => item.event === "=1+2"); if (!event) throw new Error("Missing manual record");
  expect(event.source.quote).toBe(input.quote);
  await writeFile(join(f.workspace.path, "无日期.txt"), "后续人工改稿");
  expect((await createChronologyEvent(f.workspace, input, f.preparation, new AbortController().signal)).record.events).toEqual(created.record.events);
  await expect(createChronologyEvent(f.workspace, { ...input, event: "改为另一内容" }, f.preparation, new AbortController().signal)).rejects.toMatchObject({ status: 409 });
  const linked = await structureChronology(f.workspace, { action: "link", revision: created.record.revision, eventIds: [event.id, f.view.record.events[0].id], relation: "related", reason: "仅关联，不主张同一事实" });
  expect(linked.record.events).toHaveLength(3);
  expect(chronologyDetails(linked.record.events.find(item => item.id === event.id) ?? event).relations[0].kind).toBe("related");
  const csv = await exportChronologyWord(f.workspace, { revision: linked.record.revision, selection: "active", format: "csv", locale: "en" });
  const bytes = await readFile(join(f.workspace.path, csv.relativePath));
  expect(bytes.toString("utf8")).toContain('"\'=1+2"');
  expect(bytes.toString("utf8")).toContain("source_sha256");
  expect(bytes.toString("utf8")).toContain(digest(text));
  expect(bytes.toString("utf8")).toContain("decision_history");
  expect(await verifyChronologyExport(f.workspace, csv.id)).toEqual(csv);
  const word = await exportChronologyWord(f.workspace, { revision: linked.record.revision, selection: "active", format: "docx", locale: "en" });
  const xml = strFromU8(unzipSync(await readFile(join(f.workspace.path, word.relativePath)))["word/document.xml"]);
  expect(xml).toContain("Fact chronology (draft)");
  expect(xml).toContain("Statement");
  expect(xml).not.toContain(digest(text));
  expect((await readChronology(f.workspace)).exports.map(item => item.id)).toContain(csv.id);
});

test("unknown legacy nature stays unknown and invalid source assertions or self links cannot rewrite fixed provenance", async () => {
  const f = await fixture();
  const event = f.view.record.events[0];
  const legacy = { ...event, details: undefined };
  expect(chronologyDetails(legacy).nature).toBe("uncertain");
  await expect(reviewChronologyEvent(f.workspace, event.id, { revision: f.view.record.revision, decision: "included", assertions: [{ id: "f".repeat(64), date: date("2026-10-20"), nature: "occurred", basis: "reviewer", note: "" }] })).rejects.toMatchObject({ status: 409 });
  await expect(structureChronology(f.workspace, { action: "link", revision: f.view.record.revision, eventIds: [event.id, event.id], relation: "same_fact", reason: "合成错误" })).rejects.toMatchObject({ status: 400 });
  expect((await readChronology(f.workspace)).record).toEqual(f.view.record);
});
