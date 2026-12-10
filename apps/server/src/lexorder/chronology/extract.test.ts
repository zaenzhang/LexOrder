import { expect, test } from "bun:test";
import type { CorpusText } from "../../corpus/extract.js";
import { extractChronologyCandidates } from "./extract.js";

test("a line that opens with a full date is dated by it, and native and OCR readings of one sentence make one candidate", () => {
  const native = "2026-08-03 09:30 林澄：7 月底已经过了，剩下的什么时候付？\n到货日期：2026 年 4 月 18 日";
  const document: CorpusText = {
    text: native, hash: "a".repeat(64), extraction: "native", complete: true,
    pages: [
      { page: 1, text: native, status: "complete", source: "native" },
      { page: 1, text: "到货日期：2026年4月18日", status: "complete", source: "ocr" },
    ],
  };
  const events = extractChronologyCandidates("聊天.pdf", document, "2026-12-10T00:00:00.000Z");
  expect(events.map((event) => event.date.start)).toEqual(["2026-08-03", "2026-04-18"]);
});

test("a table cell that holds only a partial date or an amount is not an event", () => {
  const document: CorpusText = { text: "", pages: [{ page: 1, text: "9月12日\n3518.60\n6545.02\n2024年3月5日，甲公司交付第一批货物。", source: "native", status: "complete" }], complete: true, extraction: "native", hash: "a".repeat(64) };
  const events = extractChronologyCandidates("ledger.pdf", document, "2026-01-01T00:00:00.000Z");
  expect(events.map(event => event.date.text)).toEqual(["2024年3月5日"]);
});

test("a party's date of birth is not an event", () => {
  const text = "原告：甲某，男，1980年1月2日出生，住某市某区。\n乙某，女，出生1981年2月3日\n出生日期：1982年3月4日 民族：汉族\n生1983年4月5日\n2024年3月5日，甲某向乙公司交付货物。";
  const document: CorpusText = { text, pages: [{ page: 1, text, source: "native", status: "complete" }], complete: true, extraction: "native", hash: "a".repeat(64) };
  expect(extractChronologyCandidates("complaint.pdf", document, "2026-01-01T00:00:00.000Z").map(event => event.date.text)).toEqual(["2024年3月5日"]);
});
