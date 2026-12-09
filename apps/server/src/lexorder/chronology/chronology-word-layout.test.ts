import { expect, test } from "bun:test";
import { DOMParser } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { writeChronologyWord, type ChronologyWordRow } from "./chronology-word.js";

const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const notes = (name: string) => [
  "来源身份：" + name + " / " + "a".repeat(64), "原件摘要：" + "b".repeat(64),
  "原件位置：材料/合成.txt，第 2 段", "日期性质：发言时间，内容所述发生日待核", "版本：本次固定记录",
  "提取时间：2026-12-09T09:30:00Z", "复核时间：尚未复核",
];
function row(sources: ChronologyWordRow["sources"]): ChronologyWordRow {
  return { date: "2026-10-16", dateAsWritten: "2026年10月16日", time: "10:15 UTC+02:00", title: "合成交付陈述",
    content: "合成人物讨论交付，实际发生日待核。", category: "通信", actors: "合成甲", tags: "", status: "待复核",
    key: false, planned: false, note: "保留原始时间与来源。", details: [], sources };
}
async function documentFor(sources: ChronologyWordRow["sources"]) {
  const buffer = await writeChronologyWord("合成时间线", [row(sources)], { locale: "zh", createdAt: "2026-12-09T10:00:00Z",
    introduction: ["合成版式回归，不作事实认定。"], audit: [{ title: "本次决定", paragraphs: ["仍待人工复核。"] }] });
  const parts = unzipSync(buffer), document = new DOMParser().parseFromString(strFromU8(parts["word/document.xml"]), "application/xml");
  const paragraphs = Array.from(document.getElementsByTagNameNS(word, "p")).filter(paragraph => paragraph.parentNode?.nodeName === "w:body");
  const history = paragraphs.findIndex(paragraph => paragraph.textContent === "修改与决定历史");
  const starts = paragraphs.flatMap((paragraph, index) => Array.from(paragraph.getElementsByTagNameNS(word, "bookmarkStart"))
    .some(bookmark => bookmark.getAttributeNS(word, "name")?.startsWith("passage_")) ? [index] : []);
  return { document, parts, paragraphs, blocks: starts.map((start, index) => paragraphs.slice(start, starts[index + 1] ?? history)) };
}
type WordParagraph = Awaited<ReturnType<typeof documentFor>>["paragraphs"][number];
function flag(paragraph: WordParagraph, name: string) {
  const property = paragraph.getElementsByTagNameNS(word, name).item(0);
  return property !== null && !["0", "false", "off"].includes(property.getAttributeNS(word, "val") ?? "");
}
function assertPassageFlow(block: WordParagraph[]) {
  expect(block.length).toBeGreaterThanOrEqual(2);
  expect(block.map(paragraph => flag(paragraph, "keepNext"))).toEqual(block.map((_, index) => index < block.length - 1));
  expect(block.every(paragraph => flag(paragraph, "keepLines"))).toBe(true);
  expect(block.some(paragraph => flag(paragraph, "pageBreakBefore"))).toBe(false);
}

test("short fixed-source blocks keep quotation and final extraction/review metadata together without joining the next source or history", async () => {
  const sources = ["合成聊天记录", "合成签收单"].map((label, index) => ({ label, dates: ["2026-10-16"], quotes: ["合成固定引文 " + (index + 1)], notes: notes(label) }));
  const { document, parts, paragraphs, blocks } = await documentFor(sources);
  expect(blocks).toHaveLength(2);
  for (const [index, block] of blocks.entries()) {
    assertPassageFlow(block);
    expect(block[1].textContent).toBe(sources[index].quotes[0]);
    expect(block.slice(2).map(paragraph => paragraph.textContent)).toEqual(sources[index].notes);
    expect(block.at(-2)?.textContent).toBe("提取时间：2026-12-09T09:30:00Z");
    expect(block.at(-1)?.textContent).toBe("复核时间：尚未复核");
  }
  const rows = Array.from(document.getElementsByTagNameNS(word, "tr"));
  expect(rows).toHaveLength(2); expect(rows.every(row => row.getElementsByTagNameNS(word, "tc").length === 5)).toBe(true);
  expect(rows.every(row => row.getElementsByTagNameNS(word, "cantSplit").length === 1)).toBe(true);
  expect(rows[0].getElementsByTagNameNS(word, "tblHeader").length).toBe(1);
  const bookmarks = new Set(Array.from(document.getElementsByTagNameNS(word, "bookmarkStart")).map(node => node.getAttributeNS(word, "name")));
  const anchors = Array.from(document.getElementsByTagNameNS(word, "hyperlink")).map(node => node.getAttributeNS(word, "anchor"));
  expect(anchors.sort()).toEqual(["event_1", "event_1", "passage_1", "passage_2"]);
  for (const anchor of anchors) expect(bookmarks.has(anchor)).toBe(true);
  expect(paragraphs.filter(paragraph => flag(paragraph, "pageBreakBefore")).map(paragraph => paragraph.textContent)).toEqual(["附录：固定引文", "修改与决定历史"]);
  expect(strFromU8(parts["word/styles.xml"])).toContain('w:sz w:val="20"');
  expect(document.getElementsByTagNameNS(word, "pgSz").item(0)?.getAttributeNS(word, "orient")).toBe("landscape");
});

test("a source without metadata ends its keep-next chain at the quotation", async () => {
  const { blocks } = await documentFor([{ label: "无附加记录的合成材料", dates: [], quotes: ["完整的短引文。"], notes: [] }]);
  expect(blocks).toHaveLength(1); expect(blocks[0]).toHaveLength(2);
  assertPassageFlow(blocks[0]);
});

test("multiple quotations from one source have separate bounded passage chains and preserve their own return links", async () => {
  const { blocks } = await documentFor([{ label: "同一合成材料", dates: [], quotes: ["第一条固定引文。", "第二条固定引文。"], notes: notes("同一材料") }]);
  expect(blocks).toHaveLength(2);
  for (const block of blocks) {
    assertPassageFlow(block);
    expect(block[0].getElementsByTagNameNS(word, "hyperlink").item(0)?.getAttributeNS(word, "anchor")).toBe("event_1");
  }
  expect(blocks.map(block => block[1].textContent)).toEqual(["第一条固定引文。", "第二条固定引文。"]);
});

test("an over-page quotation retains every line as flowing body content without a fixed-height container or forced internal page break", async () => {
  const lines = Array.from({ length: 160 }, (_, index) => `合成长引文第 ${index + 1} 行，逐字保留完整材料。`);
  const { document, blocks } = await documentFor([{ label: "合成长材料", dates: [], quotes: [lines.join("\n")], notes: notes("长材料") }]);
  expect(blocks).toHaveLength(1); assertPassageFlow(blocks[0]);
  const quote = blocks[0][1];
  expect(Array.from(quote.getElementsByTagNameNS(word, "t")).map(node => node.textContent)).toEqual(lines);
  const breaks = Array.from(quote.getElementsByTagNameNS(word, "br"));
  expect(breaks).toHaveLength(lines.length - 1); expect(breaks.some(node => node.getAttributeNS(word, "type") === "page")).toBe(false);
  expect(blocks[0].every(paragraph => paragraph.parentNode?.nodeName === "w:body")).toBe(true);
  expect(document.getElementsByTagNameNS(word, "trHeight").length).toBe(0);
  expect(document.getElementsByTagNameNS(word, "sectPr").length).toBe(1);
});
