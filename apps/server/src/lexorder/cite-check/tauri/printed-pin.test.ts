import { describe, expect, it } from "bun:test";
import { reviewPrintedPin } from "./printed-pin.js";

const quote = "The full sentence quoted by the manuscript.";
const page = (page: number, heading: string, content = "Other text.", footer = "") =>
  ({ page, anchorId: "anchor_" + page, text: [heading, content, footer].filter(Boolean).join("\n") });

describe("reviewPrintedPin", () => {
  it("reads corroborated U.S. Reports folios below a production slug", () => {
    const slug = "547US1   Unit:   $U48   [03-16-09 20:46:47]   PAGES   PGT:   OPIN";
    const pages = [page(5, `${slug}\n224 JONES v. FLOWERS`, quote),
      page(6, `${slug}\n225 Cite as: 547 U. S. 220 (2006)`, quote),
      page(7, `${slug}\n226 JONES v. FLOWERS`), page(8, `${slug}\n227 Cite as: 547 U. S. 220 (2006)`)];
    expect(reviewPrintedPin(pages, quote, "225")).toMatchObject({ state: "MATCH", observed: "225", hit: { anchor: { page: 6 } } });
  });
  it("finds a different printed page and returns immutable raw text offsets", () => {
    const pages = [page(8, "228\nJONES v. FLOWERS"),
      page(9, "229\nJONES v. FLOWERS", "The full sentence\nquoted by the manuscript."),
      page(10, "230\nJONES v. FLOWERS")];
    const result = reviewPrintedPin(pages, quote, "230");
    expect(result).toMatchObject({ state: "DIFFERENT", observed: "229", hit: { anchor: { page: 9 } } });
    if (result.state === "UNCHECKED") throw new Error(result.note);
    expect(result.hit.anchor.text.slice(result.hit.start, result.hit.end)).toBe("The full sentence\nquoted by the manuscript.");
  });

  it("uses a unique hit on the claimed printed page ahead of a repeat elsewhere", () => {
    const pages = [page(2, "REPORT OF THE COURT 235", quote),
      page(3, "REPORT OF THE COURT 236"), page(4, "REPORT OF THE COURT 237", quote)];
    expect(reviewPrintedPin(pages, quote, "236–37")).toMatchObject({ state: "MATCH", observed: "237" });
  });

  it("keeps an unread claimed page pending even when another page contains the quote", () => {
    expect(reviewPrintedPin([page(8, "228"), page(9, "229", quote)], quote, "230")).toMatchObject({
      state: "UNCHECKED", note: "未能确认所标印刷页均已读，当前无法判定错页。",
    });
  });

  it("does not use the PDF index when printed labels are missing or conflict", () => {
    const conflicted = [page(8, "228", quote, "408"), page(9, "229", "Other text.", "409")];
    expect(reviewPrintedPin(conflicted, quote, "8")).toMatchObject({ state: "UNCHECKED" });
    expect(reviewPrintedPin([page(8, "OPINION OF THE COURT", quote)], quote, "8")).toMatchObject({ state: "UNCHECKED" });
  });

  it("leaves non-numeric pins, absent passages, and ambiguous matches for review", () => {
    const pages = [page(8, "228", quote), page(9, "229", quote + "\n" + quote), page(10, "230")];
    expect(reviewPrintedPin(pages, quote, "§ 229")).toMatchObject({ state: "UNCHECKED" });
    expect(reviewPrintedPin(pages, "A different sentence.", "228")).toMatchObject({ state: "UNCHECKED" });
    expect(reviewPrintedPin(pages, quote, "229")).toMatchObject({ state: "UNCHECKED" });
    expect(reviewPrintedPin(pages, quote, "230")).toMatchObject({ state: "UNCHECKED" });
  });
});
