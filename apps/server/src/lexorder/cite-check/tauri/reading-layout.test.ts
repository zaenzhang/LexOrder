import { expect, it } from "bun:test";
import { classifyLayout, readingUnitFor } from "./reading-layout.js";

type Row = { s: string; h?: number; sup?: [number, number][]; refs?: number };
function fixture(input: (string | Row)[][]) {
  const anchors: { anchorId: string; text: string; location: { kind: "PAGE"; page: number } }[] = [];
  const pages = input.map((values, index) => {
    const page = index + 1,
      anchor = { anchorId: "p" + page, text: "", location: { kind: "PAGE" as const, page } };
    const lines = values.map((raw) => {
      const v = typeof raw === "string" ? { s: raw } : raw,
        start = anchor.text.length;
      anchor.text += v.s + "\n";
      return {
        s: v.s,
        h: v.h ?? 12,
        sup: v.sup ?? [],
        refs: v.refs,
        ranges: v.s ? [{ anchorId: anchor.anchorId, start, end: start + v.s.length }] : [],
      };
    });
    anchors.push(anchor);
    return { page, status: "read" as "read" | "unread", lines };
  });
  return { pages, anchors, layout: () => classifyLayout(pages, anchors, pages.length) };
}
const opening =
  "The body of this filing contains a verifiable proposition with enough words to establish ordinary narrative.";

it("gives one global paragraph number to an original selection continuing on the next physical page", () => {
  const f = fixture([
    ["1", "ARGUMENT", opening + " The decision in"],
    ["2", "Example v. Example, 450 U.S. 123 (1981), applies."],
  ]);
  const result = f.layout(),
    [left, right] = [f.pages[0].lines.at(-1)!, f.pages[1].lines.at(-1)!];
  expect(result.scope).toMatchObject({
    state: "READY",
    bodyParagraphs: 1,
    footnotes: 0,
    skippedBlocks: 0,
    byZone: { HEADING: 1 },
  });
  expect(readingUnitFor(result, [...left.ranges, ...right.ranges])).toEqual({ kind: "BODY", number: 1, page: 1 });
  expect(readingUnitFor(result, f.pages[0].lines[0].ranges)).toBeNull();
});
it("recovers a geometrically verified footnote, distinguishes a small block with no actual mark", () => {
  const body = opening + "1",
    mark = body.length - 1;
  const f = fixture([
    [
      "ARGUMENT",
      { s: body, sup: [[mark, mark + 1]] as [number, number][] },
      { s: "1 Small type with the supporting material.", h: 8 },
    ],
  ]);
  const result = f.layout();
  expect(result.scope).toMatchObject({ state: "READY", bodyParagraphs: 1, footnotes: 1 });
  expect(readingUnitFor(result, f.pages[0].lines[2].ranges)).toEqual({ kind: "FOOTNOTE", number: 1, page: 1 });
  f.pages[0].lines[1].sup = [];
  expect(f.layout().scope).toMatchObject({ state: "PARTIAL", footnotes: 0, uncertainNoteBands: 1 });
});
it("retains confirmed sequential footnotes in a same-size text layer", () => {
  const f = fixture([
    ["ARGUMENT", opening + "1 A second statement.2 Another.3", "1 First note.", "2 Second note.", "3 Third note."],
  ]);
  expect(f.layout().scope).toMatchObject({ state: "READY", footnotes: 3 });
});
it("identifies undotted table entries using repeated right-aligned page numbers", () => {
  const rows = ["Previously decided cases 4", "Earlier hearing record 6"];
  const f = fixture([
    ["TABLE OF AUTHORITIES", ...rows.map((s) => ({ s, refs: s.lastIndexOf(" ") + 1 })), "ARGUMENT", opening],
  ]);
  expect(f.layout().scope).toMatchObject({ byZone: { TOA: 3, BODY: 1, HEADING: 1 } });
});
it("rejects wrong text, stale anchors, duplicate positions, missing or mislabeled pages", () => {
  const f = fixture([["ARGUMENT", opening], ["Another finding."]]);
  expect(() => classifyLayout(f.pages, f.anchors, 3)).toThrow("全部物理页");
  const text = f.pages[0].lines[1];
  text.s = "Other";
  expect(f.layout).toThrow("文字与固定文书");
  text.s = opening;
  const r = text.ranges[0];
  r.anchorId = "p2";
  expect(f.layout).toThrow("物理页");
  r.anchorId = "p1";
  r.start = 0;
  expect(f.layout).toThrow("顺序");
});
it("marks unsupported and unanchored coverage explicitly and suppresses affected ordinals", () => {
  const f = fixture([["ARGUMENT", opening], ["A second full paragraph."]]);
  f.pages[0].lines[1].ranges = [];
  const missing = f.layout();
  expect(missing.scope).toMatchObject({ state: "PARTIAL", unmappedLines: 1, unverifiedPages: [1] });
  expect(readingUnitFor(missing, f.pages[1].lines[0].ranges)).toBeNull();
  f.pages[0].status = "unread";
  f.pages[0].lines = [];
  expect(f.layout().scope).toMatchObject({ state: "PARTIAL", unreadPages: [1] });
});
