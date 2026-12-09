type SourceAnchor = { anchorId: string; text: string; sourceLocation?: { kind: string; page?: number } };
import { whitespaceQuoteMatcher } from "./fixed-text-range.js";

type PageAnchor = Pick<SourceAnchor, "anchorId" | "text"> & { page: number };
type PageEdge = { page: number; number: number; line: string; key: string };
type PageHit = { anchor: PageAnchor; start: number; end: number };

function citationPageRange(pin: string) {
  const match = /^(?:at\s+)?([1-9]\d{0,5})(?:\s*[-–—]\s*(\d{1,6}))?$/iu.exec(pin.trim());
  if (!match) return null;
  const [, first, last = first] = match;
  const from = Number(first);
  const to = Number(first.slice(0, Math.max(0, first.length - last.length)) + last);
  return to >= from ? { from, to } : null;
}

function pageEdges(anchor: PageAnchor): PageEdge[] {
  const lines = anchor.text.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
  // The U.S. Reports text layer can contain a production slug above the actual printed folio.
  if (/^\d+US\d+\s+Unit:\s+\$\w+\s+\[[\d:\s-]+\]\s+PAGES\s+PGT:\s+\w+$/u.test(lines[0] ?? "")) lines.shift();
  return [lines[0], lines.at(-1)].flatMap((line, index) => {
    if (!line || line.length > 110) return [];
    const digits = /^([1-9]\d{0,5})$/u.exec(line);
    const head = /^([1-9]\d{0,5})\s+(\p{L}.*)$/u.exec(line);
    const tail = /^(\p{L}.*?)\s+([1-9]\d{0,5})$/u.exec(line);
    const number = digits?.[1] ?? head?.[1] ?? tail?.[2];
    if (!number) return [];
    const caption = head?.[2] ?? tail?.[1];
    const key = caption ? index + ":" + caption.replace(/\s+/gu, " ").toLowerCase() : "";
    return [{ page: anchor.page, number: Number(number), line, key }];
  });
}

function printedLabels(pages: PageAnchor[]) {
  const counts = new Map<number, number>();
  for (const { page } of pages) counts.set(page, (counts.get(page) ?? 0) + 1);
  const edges = pages.filter(({ page }) => counts.get(page) === 1).flatMap(pageEdges);
  const captions = new Map<string, Set<number>>();
  for (const { key, page } of edges) {
    if (key && !captions.has(key)) captions.set(key, new Set());
    captions.get(key)?.add(page);
  }
  const valid = edges.filter(edge => !edge.key || captions.get(edge.key)!.size > 1);
  const positions = new Set(valid.map(edge => edge.page + ":" + edge.number));
  const labels = new Map<number, PageEdge>();
  const conflicts = new Set<number>();
  for (const edge of valid) {
    const { page, number } = edge;
    if (!positions.has((page - 1) + ":" + (number - 1)) && !positions.has((page + 1) + ":" + (number + 1))) continue;
    const earlier = labels.get(page);
    if (earlier && earlier.number !== number) conflicts.add(page);
    labels.set(page, earlier ?? edge);
  }
  for (const page of conflicts) labels.delete(page);
  return labels;
}

export function reviewPrintedPin(pages: PageAnchor[], quote: string, pin: string) {
  const claimed = citationPageRange(pin);
  if (!claimed) return { state: "UNCHECKED", note: "当前只能自动核对印刷页号或连续页码范围。" } as const;
  const labels = printedLabels(pages);
  const claimedPages = new Set([...labels.values()].filter(label => label.number >= claimed.from && label.number <= claimed.to)
    .map(label => label.number));
  const matcher = whitespaceQuoteMatcher(quote);
  const hits: PageHit[] = [];
  const onClaimedPage: PageHit[] = [];
  for (const anchor of pages) {
    for (const match of anchor.text.matchAll(matcher)) {
      const hit = { anchor, start: match.index, end: match.index + match[0].length };
      hits.push(hit);
      const label = labels.get(anchor.page);
      if (label && claimedPages.has(label.number)) onClaimedPage.push(hit);
    }
  }
  if (!hits.length) return { state: "UNCHECKED", note: "所读固定法源没有命中完整引文，定位仍待核对。" } as const;
  const hit = onClaimedPage.length === 1 ? onClaimedPage[0] : hits.length === 1 ? hits[0] : undefined;
  if (!hit) return { state: "UNCHECKED", note: "所读固定法源有多处引文命中，当前无法唯一固定位置。" } as const;
  const label = labels.get(hit.anchor.page);
  if (!label) return { state: "UNCHECKED", note: "找到引文，但缺少可核对的印刷页证据。" } as const;
  const matchesClaim = claimedPages.has(label.number);
  if (!matchesClaim && claimedPages.size !== claimed.to - claimed.from + 1) {
    return { state: "UNCHECKED", note: "未能确认所标印刷页均已读，当前无法判定错页。" } as const;
  }
  return { state: matchesClaim ? "MATCH" : "DIFFERENT", observed: String(label.number),
    note: "逐字引文位于 PDF 第 " + hit.anchor.page + " 页，印刷页标记「" + label.line +
      "」。" + (matchesClaim ? "" : "已核对本版法源的所标印刷页。"), hit } as const;
}

/** A printed page is usable as reading context only when the surrounding folios corroborate it. */
export function uniquePrintedPage(pages: PageAnchor[], pin: string) {
  const numbers = citationPageRange(pin);
  if (!numbers || numbers.from !== numbers.to) return;
  const labels = [...printedLabels(pages).values()].filter(label => label.number === numbers.from);
  if (labels.length === 1) return pages.find(page => page.page === labels[0].page);
}
