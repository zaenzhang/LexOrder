import "./fixtures/browser-dom";
import { afterEach, expect, test } from "bun:test";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { ChronologyEventSchema, chronologyDetails, type ChronologyReviewInput, type ChronologyView } from "@legalwork/types/lexorder-chronology";
import { createLegalworkServerClient, type LegalworkWorkspaceDirectoryEntry } from "../src/app/lib/legalwork-server";
import { setLocale } from "../src/i18n";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { TauriChronology } from "../src/lexorder/chronology/tauri/chronology-workbench";
import { sourceVersionsMatch, toFactDate, toFactEvent } from "../src/lexorder/chronology/tauri/fact-chronology-data";
import { countFactTypes, emptyFactFilters, filterFactEvents } from "../src/lexorder/chronology/tauri/fact-chronology-filters";
import { clampWindow, day, dateTicks, densityBars, displayDay, hasDate, minSpan } from "../src/lexorder/chronology/tauri/fact-chronology-scale";
import { ChronologyTimeline } from "../src/lexorder/chronology/tauri/fact-chronology-timeline";
import { TimelineHoverDetails, timelineHoverRange, timelineDateTime } from "../src/lexorder/chronology/tauri/timeline-tooltip";

const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); setLocale("zh"); });
const sourcePath = "材料/合成通信.json", transcriptPath = "通信/整理稿.md";
const originalSha = "a".repeat(64), transcriptSha = "b".repeat(64);
function savedEvent() {
  return ChronologyEventSchema.parse({
    id: "c".repeat(64), date: { precision: "month", text: "2026年10月", start: "2026-10", end: null },
    event: "合成人物甲表示：本月计划交付23台设备。", decision: "pending", note: "", generatedByAi: false,
    extractedAt: "2026-12-08T09:00:00Z", reviewedAt: null,
    source: { kind: "correspondence", path: sourcePath, sha256: originalSha, page: null,
      importId: "wechat-" + "d".repeat(64), recordId: "record-a", entryIndex: 2,
      transcript: { path: transcriptPath, sha256: transcriptSha }, lineStart: 8, lineEnd: 10,
      quote: "本月计划交付23台设备。", extraction: "structured", complete: true },
  });
}
function view(): ChronologyView {
  const event = savedEvent();
  return { record: { version: 1, revision: 1, status: "draft", updatedAt: event.extractedAt, documents: [],
    events: [{ ...event, details: { ...chronologyDetails(event), nature: "statement", eventType: "communication", actors: ["合成人物甲"] } }] },
    sources: [{ path: sourcePath, currentSha256: originalSha }, { path: transcriptPath, currentSha256: transcriptSha }], exports: [] };
}
const hashes = () => new Map([[sourcePath, originalSha], [transcriptPath, transcriptSha]]);

test("the original chart adapter preserves partial dates, unknown legacy nature and per-source interpretations", () => {
  const event = savedEvent(), projected = toFactEvent(event, hashes());
  expect(projected.date.label).toBe("2026-10");
  expect(projected.date.precision).toBe("month");
  expect(projected.date.range).toEqual([Date.parse("2026-10-01T00:00:00Z"), Date.parse("2026-11-01T00:00:00Z")]);
  expect(event.date).toEqual({ precision: "month", text: "2026年10月", start: "2026-10", end: null });
  expect(projected.planned).toBe(false); expect(projected.type).toBe("unspecified"); expect(projected.actors).toEqual([]);
  expect(chronologyDetails(event).nature).toBe("uncertain");
  expect(projected.sources[0].offset).toBeNull(); expect(projected.sources[0].original).toBe(event.source);
  const unknown = toFactDate({ precision: "unknown", text: "次日（未定基准）", start: null, end: null });
  expect(unknown.range).toBeNull(); expect(unknown.label).toBe("Date unverified"); expect(unknown.text).toBe("次日（未定基准）");
  const first = chronologyDetails(event).assertions[0];
  const merged = toFactEvent({ ...event, details: { ...chronologyDetails(event), assertions: [first,
    { ...first, id: "e".repeat(64), date: { precision: "day", text: "2026年12月1日", start: "2026-12-01", end: null } }] } }, hashes());
  expect(merged.sources.map(source => source.date.label)).toEqual(["2026-10", "2026-12-01"]);
  expect(merged.dateConflict).toBe(true); expect(merged.dateChosen).toBe(false);
  expect(countFactTypes([merged], []).get("unspecified")).toBe(1);
});

test("a communication is a fixed quotation only while both original and transcript versions match", () => {
  const event = savedEvent(), changed = hashes(); changed.set(transcriptPath, "f".repeat(64));
  expect(sourceVersionsMatch(event.source, hashes())).toBe(true);
  expect(sourceVersionsMatch(event.source, changed)).toBe(false);
  expect(sourceVersionsMatch(event.source, new Map([[sourcePath, originalSha]]))).toBe(false);
  const projected = toFactEvent(event, changed);
  expect(projected.sources[0].fixed).toBe(false); expect(projected.sources[0].status).toBe("changed");
  const options = { documentLabel: (id: string) => id, typeLabel: (id: string) => id };
  const sort = { column: "date", direction: "ascending" } satisfies Parameters<typeof filterFactEvents>[2];
  expect(filterFactEvents([projected], { ...emptyFactFilters, quote: "found" }, sort, options)).toHaveLength(0);
  expect(filterFactEvents([projected], { ...emptyFactFilters, quote: "unfixed" }, sort, options)).toHaveLength(1);
  expect(projected.sources[0].quote).toBe(event.source.quote);
});

test("the transplanted time scale keeps short windows bounded and localizes German calendar labels", () => {
  const first = Date.parse("2026-10-01T00:00:00Z");
  expect(displayDay(first, "de")).toContain("Okt");
  const ticks = dateTicks([first, first + 31 * day], 720, "de");
  expect(ticks.major.some(tick => tick.label.includes("Okt"))).toBe(true);
  expect(ticks.minor.every(tick => Number.isFinite(tick.value))).toBe(true);
  const early = Date.parse("0001-01-01T00:00:00Z"), earlyTicks = dateTicks([early, early + 3 * day], 720, "en");
  expect(earlyTicks.minor.length).toBeGreaterThan(1);
  expect(earlyTicks.minor.every(tick => new Date(tick.value).getUTCFullYear() === 1)).toBe(true);
});

test("the optimized overview counts each dated event once and keeps zoom/resize within its shared domain", () => {
  const item = toFactEvent(savedEvent(), hashes());
  const events = [item, { ...item, id: "second", date: toFactDate({ precision: "year", start: "2026", end: null, text: "2026" }) },
    { ...item, id: "third", date: toFactDate({ precision: "day", start: "2026-10-16", end: null, text: "2026-10-16" }) }].filter(hasDate);
  const domain: [number, number] = [Date.parse("2026-01-01T00:00:00Z"), Date.parse("2027-01-01T00:00:00Z")];
  const bars = densityBars(events, domain, 720);
  expect(bars.reduce((sum, bar) => sum + bar.total, 0)).toBe(3);
  expect(Math.max(...bars.map(bar => bar.height))).toBe(29);
  expect(bars.every(bar => Number.isInteger(bar.total) && bar.width >= 2)).toBe(true);
  const span = 30 * day;
  expect(clampWindow([domain[0] - span, domain[0]], domain)).toEqual([domain[0], domain[0] + span]);
  expect(clampWindow([domain[1], domain[1] + span], domain)).toEqual([domain[1] - span, domain[1]]);
  expect(clampWindow([domain[0] - span, domain[1] + span], domain)).toEqual(domain);
  const tiny = clampWindow([domain[0] + day, domain[0] + day], domain);
  expect(tiny[1] - tiny[0]).toBe(minSpan);
});

async function click(label: string) {
  const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.trim() === label);
  if (!button) throw new Error("Missing button " + label);
  await act(async () => { button.click(); await new Promise(resolve => setTimeout(resolve, 20)); });
}
test.each([
  { locale: "zh", title: "本案时间线", filter: "筛选", lanes: "时间轴分组", planned: "仅为计划" },
  { locale: "en", title: "Case chronology", filter: "Filter", lanes: "Timeline lanes", planned: "Only planned" },
  { locale: "de", title: "Sachverhaltschronologie", filter: "Filter", lanes: "Zeitachsenspuren", planned: "Nur geplant" },
])("the actual Tauri workbench exposes the chart before collapsed filters and opens fixed sources ($locale)", async ({ locale, title, filter, lanes, planned }) => {
  if (locale === "zh" || locale === "en" || locale === "de") setLocale(locale);
  const saved = view(), reviewCalls: ChronologyReviewInput[] = [], opened: LegalworkWorkspaceDirectoryEntry[] = [];
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); host.remove(); });
  const unexpected = async () => { throw new Error("Unexpected operation"); };
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "synthetic", hostToken: "synthetic" });
  await act(async () => { root.render(<TooltipProvider><TauriChronology scope={{ client, workspaceId: "synthetic-case" }} view={saved} active busy={false} extracting={false} notice={null} error={null}
    onRefresh={() => { throw new Error("Unexpected refresh"); }} onStop={() => {}} onExtract={unexpected} onCreate={unexpected} onStructure={unexpected} onExport={unexpected} onOpenExport={unexpected}
    onOpenFile={entry => opened.push(entry)} onReview={async (_id, input) => { reviewCalls.push(input); return saved; }} /></TooltipProvider>); });
  expect(host.textContent).toContain(title); expect(host.querySelector(`select[aria-label="${lanes}"]`)).not.toBeNull();
  const filterButton = [...host.querySelectorAll("button")].find(button => button.textContent?.trim() === filter);
  expect(filterButton?.getAttribute("aria-expanded")).toBe("false");
  expect(document.querySelector('[data-slot="sheet-content"]') === null).toBe(true);
  expect(host.querySelector('[data-slot="fact-timeline-overview"]')).not.toBeNull();
  await click(saved.record.events[0].event);
  const drawer = document.querySelector('[data-slot="sheet-content"]');
  expect(drawer?.textContent).toContain(saved.record.events[0].source.quote);
  expect(drawer?.querySelector<HTMLDetailsElement>('[data-group="fact"]')?.open).toBe(true);
  expect(drawer?.querySelector<HTMLDetailsElement>('[data-group="sources"]')?.open).toBe(true);
  expect(drawer?.querySelector<HTMLDetailsElement>('[data-group="history"]')?.open).toBe(false);
  const openLabel = locale === "zh" ? "打开原材料" : locale === "de" ? "Originalmaterial öffnen" : "Open original material";
  await click(openLabel);
  expect(opened[0].sourceLocator).toMatchObject({ expectedSha256: originalSha, entryIndex: 2, lineStart: 8, lineEnd: 10, transcript: { path: transcriptPath, sha256: transcriptSha } });
  expect(opened[0].sourceLocator?.start).toBeUndefined();
  await click(planned);
  expect(reviewCalls).toHaveLength(1); expect(reviewCalls[0].metadata?.nature).toBe("planned");
  expect(reviewCalls[0].decision).toBe("pending"); expect(reviewCalls[0].revision).toBe(1);
  expect(saved.record.events[0].date.start).toBe("2026-10");
});

test("the optimized drawer keeps sources and its review mounted while saving, then reopens decided events with review collapsed", async () => {
  const initial = view(), original = initial.record.events[0], details = chronologyDetails(original);
  initial.record.events[0] = { ...original, details: { ...details, assertions: [...details.assertions,
    { ...details.assertions[0], id: "e".repeat(64), source: { ...original.source, path: "材料/second.json" } }] } };
  initial.sources.push({ path: "材料/second.json", currentSha256: originalSha });
  initial.record.history = [{ revision: 1, at: "2026-12-09T04:09:30.120Z", action: "review", reason: "合成核对理由",
    actor: { kind: "client", role: "owner", sessionId: "synthetic-session" }, before: [{ ...original, note: "旧备注" }], after: [original] }];
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); host.remove(); });
  const client = createLegalworkServerClient({ baseUrl: "https://synthetic.invalid", token: "synthetic", hostToken: "synthetic" });
  const unexpected = async () => { throw new Error("Unexpected operation"); };
  const calls: ChronologyReviewInput[] = [];
  const opened: LegalworkWorkspaceDirectoryEntry[] = [];
  function Harness() {
    const [saved, setSaved] = useState(initial);
    return <TooltipProvider><TauriChronology scope={{ client, workspaceId: "synthetic-case" }} view={saved} active busy={false} extracting={false} notice={null} error={null}
      onRefresh={() => {}} onStop={() => {}} onExtract={unexpected} onCreate={unexpected} onStructure={unexpected} onExport={unexpected} onOpenExport={unexpected} onOpenFile={entry => opened.push(entry)}
      onReview={async (id, input) => {
        calls.push(input);
        const note = input.note;
        if (note === undefined) throw new Error("Event review must preserve the note in its full draft");
        const next = { ...saved, record: { ...saved.record, revision: saved.record.revision + 1,
          events: saved.record.events.map(event => event.id === id ? { ...event, decision: input.decision, note } : event) } };
        setSaved(next); return next;
      }} /></TooltipProvider>;
  }
  await act(async () => root.render(<Harness />));
  await click(original.event);
  const body = document.querySelector('[data-slot="fact-drawer-body"]');
  const review = document.querySelector<HTMLDetailsElement>('[data-group="review"]');
  const sources = [...document.querySelectorAll<HTMLDetailsElement>('.fact-drawer-source')];
  expect(sources).toHaveLength(2); expect(sources[0].open).toBe(true); expect(sources[1].open).toBe(false);
  expect(review?.open).toBe(true);
  const historyGroup = document.querySelector('[data-group="history"]');
  expect(historyGroup?.textContent).toContain("合成核对理由");
  expect(historyGroup?.textContent).toContain("修改前"); expect(historyGroup?.textContent).toContain("修改后");
  for (const technical of ["SHA-256", originalSha, sourcePath, "client", "owner", "r1", "2026-12-09T04:09:30.120Z"])
    expect(historyGroup?.textContent).not.toContain(technical);
  const historySource = historyGroup?.querySelector<HTMLButtonElement>('button[id^="chronology-history-source-"]');
  if (!historySource) throw new Error("Missing readable historical source link");
  expect(historySource.textContent).toContain("合成通信.json");
  await act(async () => historySource.click());
  expect(opened[0].path).toBe(sourcePath); expect(opened[0].sourceLocator?.expectedSha256).toBe(originalSha);
  await click("采用并保存");
  expect(calls).toHaveLength(1); expect(calls[0].revision).toBe(1); expect(calls[0].decision).toBe("included");
  expect(document.querySelector('[data-slot="fact-drawer-body"]')).toBe(body);
  expect(document.querySelector('[data-group="review"]')).toBe(review); expect(review?.open).toBe(true);
  expect(document.querySelector('.fact-drawer-source')).toBe(sources[0]); expect(sources[0].open).toBe(true);
  const close = document.querySelector<HTMLButtonElement>('button[aria-label="关闭事件详情"]');
  if (!close) throw new Error("Missing drawer close");
  await act(async () => close.click()); await click(original.event);
  expect(document.querySelector<HTMLDetailsElement>('[data-group="review"]')?.open).toBe(false);
  await click("编辑事件");
  expect(document.querySelector<HTMLDetailsElement>('[data-group="review"]')?.open).toBe(true);
  expect(document.activeElement).toBe(document.querySelector('[data-slot="fact-drawer-editor"] textarea'));
});

test("cluster previews contain only member titles and original-precision dates", async () => {
  setLocale("zh");
  const projected = toFactEvent(savedEvent(), hashes());
  const events = [{ ...projected, title: "合成第一条" },
    { ...projected, id: "e".repeat(64), title: "合成第二条", date: toFactDate({ precision: "month", text: "2026年11月", start: "2026-11", end: null }), dateConflict: true },
    { ...projected, id: "f".repeat(64), title: "合成第三条", date: toFactDate({ precision: "month", text: "2026年12月", start: "2026-12", end: null }) },
  ].filter(hasDate);
  expect(timelineHoverRange(events, " 至 ")).toBe("2026-10 至 2026-12");
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); host.remove(); });
  await act(async () => root.render(<TimelineHoverDetails events={events} onSelect={() => {}} />));
  expect(host.querySelectorAll("[data-fact-tooltip-event]")).toHaveLength(3);
  for (const title of ["合成第一条", "合成第二条", "合成第三条"]) expect(host.textContent).toContain(title);
  for (const label of ["2026-10", "2026-11", "2026-12"]) expect(host.textContent).toContain(label);
  expect(host.textContent).not.toContain(sourcePath); expect(host.textContent).not.toContain(originalSha);
  expect(host.textContent).not.toContain(projected.sources[0].quote); expect(host.textContent).not.toContain("待取舍");
  expect(host.querySelector("blockquote")).toBeNull(); expect(host.textContent).not.toContain("2026-10-01");
});

test("long member lists keep every title clickable and do not render technical details", async () => {
  const item = toFactEvent(savedEvent(), hashes());
  const events = Array.from({ length: 6 }, (_, index) => ({ ...item, id: String(index).repeat(64),
    title: index === 0 ? '<img src="synthetic" onerror="synthetic">' : `synthetic-event-${index}` })).filter(hasDate);
  const selected: string[] = [], host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); host.remove(); });
  await act(async () => root.render(<TimelineHoverDetails events={events} onSelect={event => selected.push(event.id)} />));
  expect(host.querySelectorAll("[data-fact-tooltip-event] button")).toHaveLength(6);
  expect(host.textContent).toContain("synthetic-event-5"); expect(host.textContent).not.toContain("more events");
  expect(host.textContent).not.toContain(sourcePath); expect(host.textContent).not.toContain(originalSha);
  expect(host.textContent).toContain('<img src="synthetic" onerror="synthetic">'); expect(host.querySelector("img")).toBeNull();
  const last = host.querySelectorAll<HTMLButtonElement>("button")[5];
  await act(async () => last.click()); expect(selected).toEqual([events[5].id]);
});

test("timestamp display preserves written offsets and never adds a time to a partial or changed calendar date", () => {
  const event = toFactEvent(savedEvent(), hashes());
  const dated = [{ ...event, date: toFactDate({ precision: "day", start: "2026-10-16", end: null, text: "2026-10-16T10:15:00+02:00" }) }].filter(hasDate)[0];
  expect(timelineDateTime(dated)).toBe("2026-10-16 10:15 UTC+02:00");
  expect(timelineDateTime({ ...dated, date: { ...dated.date, text: "2026-10-16 10:15" } })).toBe("2026-10-16 10:15 （时区待核）");
  expect(timelineDateTime({ ...dated, date: { ...dated.date, start: "2026-10-20", label: "2026-10-20" } })).toBe("2026-10-20");
  const month = [event].filter(hasDate)[0];
  expect(timelineDateTime(month)).toBe("2026-10");
});

test("keyboard focus/Escape/blur retain their lifecycle and a cluster title opens that exact event without zoom", async () => {
  setLocale("zh");
  const base = savedEvent();
  const events = Array.from({ length: 3 }, (_, index) => {
    const path = `材料/${index}/相同文件名.json`;
    const event = { ...base, id: String(index + 1).repeat(64), event: `合成事件${index + 1}`, date: { precision: "day", start: "2026-10-16", end: null,
      text: index === 1 ? "2026-10-16T10:15:00+02:00" : index === 2 ? "2026-10-16T09:30:00" : "2026年10月16日" },
      source: { ...base.source, path }, details: { ...chronologyDetails(base), eventType: "communication", assertions: [{ ...chronologyDetails(base).assertions[0], source: { ...base.source, path } }] } };
    return toFactEvent(ChronologyEventSchema.parse(event), new Map([[path, originalSha], [transcriptPath, transcriptSha]]));
  });
  const selected: { id: string; trigger?: HTMLElement }[] = []; let clusters = 0;
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); host.remove(); });
  await act(async () => root.render(<TooltipProvider><ChronologyTimeline events={events} typeCounts={new Map([["communication", 3]])} selected={undefined}
    selectedTypes={[]} documentLabel={id => id} onType={() => {}} onSelect={(event, trigger) => selected.push({ id: event.id, trigger })} onHighlight={() => true} onCluster={() => { clusters++; }} /></TooltipProvider>));
  const mark = host.querySelector<HTMLButtonElement>('[data-fact-mark-kind="cluster"]');
  if (!mark) throw new Error("Missing synthetic cluster");
  const viewportBefore = host.querySelector('[data-slot="fact-viewport-window"]')?.getAttribute("style");
  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })); mark.focus(); await new Promise(resolve => setTimeout(resolve, 30)); });
  const popup = document.querySelector('[data-slot="fact-timeline-tooltip"]');
  expect(popup).not.toBeNull(); expect(popup?.querySelectorAll("[data-fact-tooltip-event]")).toHaveLength(3);
  for (let index = 0; index < 3; index++) expect(popup?.textContent).toContain(`合成事件${index + 1}`);
  expect(popup?.textContent).toContain("2026-10-16 10:15 UTC+02:00"); expect(popup?.textContent).toContain("2026-10-16 09:30 （时区待核）");
  expect(popup?.textContent).not.toContain("相同文件名.json"); expect(popup?.textContent).not.toContain(originalSha);
  expect(popup?.textContent).not.toContain(base.source.quote); expect(popup?.textContent).not.toContain("待取舍");
  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await new Promise(resolve => setTimeout(resolve, 200)); });
  expect(document.querySelector('[data-slot="fact-timeline-tooltip"]') === null).toBe(true);
  await act(async () => { mark.blur(); mark.focus(); await new Promise(resolve => setTimeout(resolve, 30)); });
  expect(document.querySelector('[data-slot="fact-timeline-tooltip"]')).not.toBeNull();
  const outside = document.createElement("button"); outside.textContent = "outside chronology"; document.body.append(outside);
  cleanups.push(() => outside.remove());
  await act(async () => { outside.focus(); await new Promise(resolve => setTimeout(resolve, 200)); });
  expect(document.querySelector('[data-slot="fact-timeline-tooltip"]') === null).toBe(true);
  await act(async () => { mark.focus(); await new Promise(resolve => setTimeout(resolve, 30)); });
  const title = document.querySelectorAll<HTMLButtonElement>('[data-fact-tooltip-event] button')[1];
  if (!title) throw new Error("Missing second member title");
  await act(async () => { title.focus(); await new Promise(resolve => setTimeout(resolve, 30)); });
  expect(document.querySelector('[data-slot="fact-timeline-tooltip"]')).not.toBeNull();
  await act(async () => { title.click(); await new Promise(resolve => setTimeout(resolve, 200)); });
  expect(selected.map(item => item.id)).toEqual([events[1].id]); expect(selected[0]?.trigger === mark).toBe(true); expect(clusters).toBe(0);
  expect(host.querySelector('[data-slot="fact-viewport-window"]')?.getAttribute("style")).toBe(viewportBefore);
  expect(document.querySelector('[data-slot="fact-timeline-tooltip"]') === null).toBe(true);
});

test.each(["point", "bar"])("a %s popup uses the same direct title action", async kind => {
  // happy-dom has no layout. Give the real plot a 720px viewport so a month is
  // rendered as its original range bar instead of collapsing into a 1px point.
  if (kind === "bar") {
    for (const property of ["clientWidth", "offsetWidth"]) {
      const previous = Object.getOwnPropertyDescriptor(HTMLElement.prototype, property);
      Object.defineProperty(HTMLElement.prototype, property, { configurable: true, get: () => 720 });
      cleanups.push(() => { if (previous) Object.defineProperty(HTMLElement.prototype, property, previous); else Reflect.deleteProperty(HTMLElement.prototype, property); });
    }
  }
  const saved = savedEvent(), event = { ...saved, event: "合成简短标题", date: kind === "point"
    ? { precision: "day", start: "2026-10-16", end: null, text: "2026-10-16T10:15:00+02:00" }
    : { precision: "month", start: "2026-10", end: null, text: "2026年10月" } };
  const projected = toFactEvent(ChronologyEventSchema.parse(event), hashes()), selected: string[] = [];
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  cleanups.push(async () => { await act(async () => root.unmount()); host.remove(); });
  await act(async () => root.render(<TooltipProvider><ChronologyTimeline events={[projected]} typeCounts={new Map([["unspecified", 1]])} selected={undefined}
    selectedTypes={[]} documentLabel={id => id} onType={() => {}} onSelect={event => selected.push(event.id)} onHighlight={() => true} onCluster={() => { throw new Error("Must open the event directly"); }} /></TooltipProvider>));
  const mark = host.querySelector<HTMLButtonElement>(`[data-fact-mark-kind="${kind}"]`);
  if (!mark) throw new Error("Missing " + kind);
  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })); mark.focus(); await new Promise(resolve => setTimeout(resolve, 30)); });
  expect(document.querySelector('[data-slot="fact-timeline-tooltip"]')?.textContent).toContain(kind === "point" ? "2026-10-16 10:15 UTC+02:00" : "2026-10");
  const title = document.querySelector<HTMLButtonElement>('[data-fact-tooltip-event] button');
  if (!title) throw new Error("Missing brief title");
  await act(async () => { title.click(); await new Promise(resolve => setTimeout(resolve, 200)); });
  expect(selected).toEqual([projected.id]); expect(document.querySelector('[data-slot="fact-timeline-tooltip"]') === null).toBe(true);
});
