import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import type { CiteCheckRow } from "@legalwork/types/lexorder-cite-check";
import type { CiteWorkbenchDocument } from "@legalwork/types/lexorder-cite-workbench";
import { referenceTitle, WorkbenchReader } from "../src/lexorder/cite-check/workbench-reader";

const raw = "《合成程序法》第一条";
const firstText = "甲🙂" + raw;
const secondText = "乙🙂" + raw;
const source: CiteWorkbenchDocument = {
  id: "a".repeat(64), title: "合成文书 <标题>", kind: "pdf", pageCount: 3,
  blocks: [
    { id: "paragraph-1", paragraph: 1, section: 0, page: 1, text: firstText },
    { id: "paragraph-2", paragraph: 2, section: 0, page: 2, text: secondText },
    { id: "paragraph-3", paragraph: 3, section: 0, page: 3, text: "" },
  ], notes: ["合成说明：第三页为空白页。"],
};

function row(): CiteCheckRow {
  return {
    id: "synthetic-row", citation: { kind: "statute", law: "合成程序法", article: 1, raw,
      location: { paragraph: 2, page: 2, start: 3, end: 3 + raw.length } },
    verification: { lawStatus: "law_not_found", articleStatus: "unresolved", quote: { status: "not_quoted" },
      relevance: "待律师判断", notes: [] }, misidentified: false,
  };
}

function render(selected: CiteCheckRow | undefined, document = source) {
  const dom = new Window();
  dom.document.body.innerHTML = renderToStaticMarkup(<WorkbenchReader document={document} selected={selected} selection={0} />);
  return dom.document.body;
}

test("the reader highlights only the exact UTF-16 span on the selected physical page", () => {
  const body = render(row());
  const highlights = body.querySelectorAll("mark");
  expect(highlights.length).toBe(1);
  expect(highlights[0].textContent).toBe(raw);
  expect(highlights[0].parentElement?.textContent).toBe(secondText);
  expect(body.querySelectorAll("p[tabindex='-1']")[0].textContent).toBe(firstText);
  expect(body.querySelector("[role='status']")).toBeNull();
});

const invalidLocations: { label: string; change: Partial<CiteCheckRow["citation"]["location"]> }[] = [
  { label: "a different page", change: { page: 1 } },
  { label: "a different document part", change: { part: "footnotes" } },
  { label: "a negative offset", change: { start: -1 } },
  { label: "an offset past the block", change: { end: 4 + raw.length } },
  { label: "an empty span", change: { end: 3 } },
];

for (const { label, change } of invalidLocations) test(`the reader does not guess a location for ${label}`, () => {
  const selected = row();
  const body = render({ ...selected, citation: { ...selected.citation,
    location: { ...selected.citation.location, ...change } } });
  expect(body.querySelector("mark")).toBeNull();
  expect(body.querySelector("[role='status']")).not.toBeNull();
  expect(body.textContent).toContain(firstText);
  expect(body.textContent).toContain(secondText);
});

test("a stale quotation cannot highlight a coincidentally matching offset in a newer snapshot", () => {
  const selected = row();
  const body = render({ ...selected, citation: { ...selected.citation, raw: "另一份合成文书的旧引文" } });
  expect(body.querySelector("mark")).toBeNull();
  expect(body.querySelector("[role='status']")).not.toBeNull();
});

test("an unselected reader preserves page breaks, empty paragraphs, title and extraction notes", () => {
  const body = render(undefined);
  expect(body.querySelector("mark")).toBeNull();
  expect(body.querySelector("[role='status']")).toBeNull();
  expect(body.querySelectorAll("h3").length).toBe(3);
  const paragraphs = body.querySelectorAll("p[tabindex='-1']");
  expect(paragraphs.length).toBe(3);
  expect(paragraphs[2].textContent).toBe("\u00a0");
  expect(body.textContent).toContain(source.title);
  expect(body.textContent).toContain(source.notes[0]);
  expect(body.innerHTML).toContain("&lt;标题&gt;");
});

test("reference titles retain article suffix, original paragraph and item or the literal unresolved citation", () => {
  const selected = row();
  expect(referenceTitle({ ...selected, citation: { kind: "statute", law: "合成程序法", article: 10,
    articleSuffix: 2, paragraph: 3, item: 4, raw, location: selected.citation.location } }))
    .toBe("《合成程序法》第10条之2第3款第4项");
  expect(referenceTitle({ ...selected, citation: { kind: "statute", raw: "合成待确认引文", location: selected.citation.location } }))
    .toBe("合成待确认引文");
  expect(referenceTitle({ ...selected, citation: { kind: "case_number", caseNumber: "（2026）合成案号001号",
    raw: "合成案号", location: selected.citation.location } })).toBe("（2026）合成案号001号");
});
