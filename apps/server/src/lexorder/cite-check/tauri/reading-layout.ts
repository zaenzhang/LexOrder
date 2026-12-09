import { z } from "zod";
import { ApiError } from "../../../errors.js";
class ActionError extends ApiError { constructor(message: string) { super(400, "lexorder_cite_layout", message); } }
type SourceAnchor = { anchorId: string; text: string; location: {kind:"PAGE";page:number}|{kind:"PARAGRAPH"} };

const span = z.strictObject({
  anchorId: z.string().min(1).max(512),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
});
const line = z.strictObject({
  s: z.string().max(100000),
  h: z.number().nonnegative(),
  sup: z.array(z.tuple([z.number().int().nonnegative(), z.number().int().positive()])),
  refs: z.number().int().nonnegative().optional(),
  ranges: z.array(span),
});
export const saveReadingLayoutInput = z.strictObject({
  documentId: z.string().min(1).max(512),
  parseRunId: z.string().min(1).max(512),
  pages: z
    .array(
      z.strictObject({
        page: z.number().int().positive(),
        status: z.enum(["read", "unread"]),
        lines: z.array(line).max(20000),
      }),
    )
    .min(1)
    .max(1500),
});
type Pages = z.infer<typeof saveReadingLayoutInput>["pages"];
type Span = z.infer<typeof span>;
type Line = z.infer<typeof line> & { page: number };
type Zone = "BODY" | "HEADING" | "CAPTION" | "TOC" | "TOA" | "SIGNATURE" | "CERTIFICATE" | "FOOTNOTE";
type Block = { zone: Zone; number: number; page: number; ranges: Span[] };
type TextBlock = { text: string; lines: Line[] };
export const CITE_LAYOUT_VERSION = 1;
export type ReadingUnit = { kind: "BODY" | "FOOTNOTE"; number: number; page: number | null };
export type ReadingLayout = ReturnType<typeof classifyLayout>;
const compact = (s: string) => s.normalize("NFKC").replace(/\s/gu, "");
const terminal = /[.!?:]["’”'\])]*$/u;
const endSentence = (s: string) =>
  terminal.test(s) &&
  !/(?:\b(?:v|vs|Supp|Civ|Crim|Cir|Evid|Bankr|Dist|App|U\.S\.C|C\.F\.R)|\b\d+\s+(?:F|Fed|U\.S|S\.\s?Ct)|\b(?:Fed|Civ|Crim|App|Evid)\.\s+[RP])\.$/u.test(
    s,
  );
const tableLine = /(?:\.{3,}|…|\s{3,}|\t)\s*(?:\d{1,4}|passim)(?:\s*[,\-–]\s*\d{1,4})*$/iu;
const tablePart =
  /^(?:table of (?:contents|authorities)|cases|statutes|rules|regulations|constitutional provisions|statutes and rules|other authorities|secondary (?:sources|authorities)|federal cases|state cases|treatises)\s*:?$/iu;
const opener =
  /^(?:introduction|preliminary statement|statement of (?:the )?(?:case|facts|issues?|jurisdiction)|questions? presented|issues? presented|summary of (?:the )?argument|argument|background|facts|discussion|standard of review|legal standard|conclusion|jurisdictional statement)\b/iu;
const enumHead = /^(?:[IVXLC]+\.|[A-Z]\.|\d{1,2}\.|\(\d{1,2}\)|\([a-z]\))\s+/u;
const certificate =
  /^(?:certificate|certification|declaration) of (?:service|compliance|word count|conformance|interested|counsel|filing)/iu;
const signature = /^(?:respectfully submitted|dated:|date:|\/s\/|by:\s*\/s\/|signed:)/iu;
const tableHead = /^table of (?:contents|authorities)\b/iu;
const statutory =
  /\b\d+\s+(?:U\.\s?S\.\s?C|C\.\s?F\.\s?R)|§|\b\d+\s+[A-Z][\w.']*(?:\s+[\w.']+){0,3}\s+(?:at\s+)?\d+\b/u;
const isCaps = (s: string) => {
  const letters = s.replace(/[^\p{L}]/gu, "");
  return letters.length >= 3 && letters.toUpperCase() === letters;
};
const capsHeading = (s: string) => {
  const letters = s.replace(/\(\w{1,4}\)|\b(?:at|v|vs|et seq|id)\b/gu, "").replace(/[^\p{L}]/gu, "");
  return letters.length >= 8 && letters.replace(/[^\p{Lu}]/gu, "").length >= letters.length * 0.9;
};

function pageLines(pages: Pages): Line[][] {
  const result = pages.map((p) =>
    p.lines
      .filter((l) => !/^Case:?\s+\d.{0,150}\b(?:Document|DktEntry):?.*\bPage:?\s*\d/iu.test(l.s))
      .map((l) => ({ ...l, page: p.page })),
  );
  if (result.length < 2) return result;
  const key = (s: string) => s.trim().replace(/\d+/gu, "#").toLowerCase();
  const edges = result.map((lines) => ({
    head: lines.find((l) => l.s.trim()),
    foot: [...lines].reverse().find((l) => l.s.trim()),
  }));
  for (const side of ["head", "foot"] as const) {
    const counts = new Map<string, number>(),
      folios: { page: number; printed: number }[] = [];
    for (const [i, pair] of edges.entries()) {
      const s = pair[side]?.s.trim();
      if (!s || s.length > 110) continue;
      if (/^\d{1,5}$/u.test(s)) folios.push({ page: i, printed: Number(s) });
      else if (/\p{L}{5}/u.test(s)) counts.set(key(s), (counts.get(key(s)) ?? 0) + 1);
    }
    for (const [i, pair] of edges.entries()) {
      const edge = pair[side];
      if (!edge) continue;
      const s = edge.s.trim(),
        repeated = (counts.get(key(s)) ?? 0) > 1;
      const numbered = /^\d{1,5}$/u.test(s) && folios.some((f) => f.page !== i && f.printed - Number(s) === f.page - i);
      if (repeated || numbered) result[i] = result[i].filter((l) => l !== edge);
    }
  }
  return result;
}

// A small-type block is a note only when an actual raised body mark agrees with its number.
// With three or more sequential notes, ordinary inline marks can also establish the series.
function noteBands(pages: Line[][]) {
  const tally = new Map<number, number>();
  for (const l of pages.flat())
    if (l.h > 0 && l.s.trim()) {
      const size = Math.round(l.h * 4) / 4;
      tally.set(size, (tally.get(size) ?? 0) + l.s.trim().length);
    }
  const total = [...tally.values()].reduce((a, b) => a + b, 0);
  const bodySize = Math.max(0, ...[...tally].filter(([, weight]) => weight >= total * 0.15).map(([size]) => size));
  const notes: { number: number; lines: Line[]; raised: boolean; matched: boolean }[] = [];
  const noteLabel = /^\s*(\d{1,3})(?:[.)]\s+|\s+|(?=[\p{Lu}“"'(]))(?=\S)/u;
  for (const [p, lines] of pages.entries()) {
    let start = lines.length;
    while (start && (!lines[start - 1].s.trim() || (lines[start - 1].h > 0 && lines[start - 1].h < bodySize * 0.95)))
      start--;
    const hasSmallType = lines.slice(start).some((l) => l.s.trim() && l.h > 0 && l.h < bodySize * 0.95);
    if (!hasSmallType) {
      const expected = (notes.at(-1)?.number ?? 0) + 1;
      const mark = new RegExp("[.?!:’”)]" + expected + "(?![\\p{L}\\p{N}])", "u");
      const inline = lines.findIndex(
        (l, i) =>
          Number(noteLabel.exec(l.s)?.[1]) === expected &&
          [...(p ? pages[p - 1] : []), ...lines.slice(0, i)].some((b) => mark.test(b.s)),
      );
      if (inline >= 0) start = inline;
    }
    const previous = notes.at(-1);
    let note = previous && !terminal.test(previous.lines.at(-1)!.s.trim()) ? previous : undefined;
    for (const l of lines.slice(start)) {
      const m = noteLabel.exec(l.s);
      if (m) {
        const number = Number(m[1]);
        const before = [...(p ? pages[p - 1] : []), ...lines.slice(0, start)];
        const raised = hasSmallType && before.some((b) => b.sup.some(([a, e]) => b.s.slice(a, e) === m[1]));
        const mark = new RegExp("[.?!:’”)]" + number + "(?![\\p{L}\\p{N}])", "u");
        note = { number, raised, matched: raised || before.some((b) => mark.test(b.s)), lines: [] };
        notes.push(note);
      }
      if (note && l.s.trim()) note.lines.push(l);
    }
  }
  const series =
    notes.length >= 3 &&
    notes[0].number === 1 &&
    notes.every((n, i) => !i || n.number === notes[i - 1].number + 1) &&
    notes.filter((n) => n.matched).length >= Math.ceil(notes.length * 0.6);
  const confirmed = notes.filter((n) => n.raised || (series && n.matched));
  return { confirmed, uncertain: notes.length - confirmed.length };
}

function paragraphBlocks(lines: Line[], court: boolean) {
  const measured = lines
    .filter((l) => l.s.trim())
    .map((l) => l.s.trim().length)
    .sort((a, b) => a - b);
  const median = measured[measured.length >> 1] ?? 0;
  const blanks = lines.some((l, i) => !l.s.trim() && lines[i - 1]?.page === l.page && lines[i + 1]?.page === l.page);
  const blocks: TextBlock[] = [];
  let current: Line[] = [];
  const flush = () => {
    if (current.length)
      blocks.push({
        text: current
          .map((l) => l.s.trim())
          .join(" ")
          .replace(/(\p{Ll})- (?=\p{Ll})/gu, "$1"),
        lines: current,
      });
    current = [];
  };
  for (const [i, l] of lines.entries()) {
    const t = l.s.trim(),
      last = current.at(-1),
      prev = last?.s.trim() || "",
      next = lines[i + 1]?.s.trim() ?? "";
    if (!t) {
      if (blanks && lines[i + 1]?.page === l.page) flush();
      continue;
    }
    if (!blanks && last && last.page !== l.page && endSentence(prev) && prev.length < median * 0.8) flush();
    if (court && !blanks) {
      if (
        tableLine.test(t) ||
        (current.length && /^(?:\d+|passim)(?:\s*[,–-]\s*\d+)*$/iu.test(t) && /(?:\.{3,}|…|\t).*,\s*$/u.test(prev))
      ) {
        current.push(l);
        flush();
        continue;
      }
      if (
        /^[\p{Lu}/]/u.test(t) &&
        (certificate.test(t) || signature.test(t) || tableHead.test(t) || /^judge:/iu.test(t))
      )
        flush();
      if (tablePart.test(t)) {
        flush();
        current.push(l);
        flush();
        continue;
      }
      const afterSentence = !current.length || terminal.test(current.at(-1)!.s.trim());
      if (
        afterSentence &&
        !terminal.test(t) &&
        !tableLine.test(next) &&
        ((t.length < median * 0.7 && (isCaps(t) || enumHead.test(t))) ||
          (enumHead.test(t) && capsHeading(t) && !lines.slice(i + 1, i + 4).some((n) => tableLine.test(n.s))))
      ) {
        flush();
        current.push(l);
        flush();
        continue;
      }
    }
    current.push(l);
    if (
      !blanks &&
      ((t.length < median * 0.75 && endSentence(t)) ||
        (t.length < median * 0.6 &&
          current.length === 1 &&
          !terminal.test(t) &&
          /^[\p{Lu}“"(]/u.test(next) &&
          !(court && tableLine.test(next))))
    )
      flush();
  }
  flush();
  return blocks;
}

function classifyBlocks(blocks: TextBlock[]) {
  let mode: "FRONT" | Zone = "FRONT",
    courtCover = false;
  return blocks.map(({ text }, i): Zone => {
    const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.\-]*/gu) ?? [],
      caps = isCaps(text);
    const hasCitation = statutory.test(text),
      table = tableLine.test(text);
    const heading =
      words.length <= 16 &&
      text.length <= 110 &&
      !table &&
      (!/[.!?]["’”')]*$/u.test(text) || caps) &&
      (!hasCitation || (enumHead.test(text) && capsHeading(text))) &&
      (caps || enumHead.test(text) || opener.test(text) || text.endsWith(":"));
    const opens = opener.test(text.replace(enumHead, ""));
    if (certificate.test(text)) return (mode = "CERTIFICATE");
    if (mode === "SIGNATURE" || mode === "CERTIFICATE") {
      if (
        tableHead.test(text) ||
        (heading && opens) ||
        (caps && /\b(?:MOTION|BRIEF|MEMORANDUM|PETITION|OPPOSITION|REPLY|RESPONSE)\b/u.test(text)) ||
        (hasCitation && words.length >= 12)
      )
        mode = "BODY";
      else return mode;
    }
    if (signature.test(text) && i > blocks.length / 2) return (mode = "SIGNATURE");
    if (tableHead.test(text)) return (mode = /^table of authorities/iu.test(text) ? "TOA" : "TOC");
    if (mode === "TOC" || mode === "TOA") {
      const long = words.length > 30 && !table;
      if (!long && (tablePart.test(text) || table || hasCitation || (mode === "TOC" && !heading && words.length <= 20)))
        return mode;
      if (!heading && !long) return mode;
      mode = "BODY";
    }
    if (mode === "FRONT") {
      if (heading && (opens || enumHead.test(text))) {
        mode = "BODY";
        return "HEADING";
      }
      const court = /\b(?:court of appeals|united states court|(?:district|supreme|circuit|appeals) court)\b/iu.test(
        text,
      );
      if (court && words.length <= 15) courtCover = true;
      if (
        courtCover &&
        (/,\s*(?:plaintiff|defendant|appellant|appellee|petitioner|respondent)s?(?:[-–]\w+)*[,.]?(?:\s+v\.)?$/iu.test(
          text,
        ) ||
          (/\b(?:on appeal from|appeal from the|honorable|district judge)\b/iu.test(text) &&
            (!terminal.test(text) || /\b(?:attorneys?|counsel) for [^.]+\.$/iu.test(text))))
      )
        return "CAPTION";
      if ((words.length >= 18 && !caps) || /respectfully submit/iu.test(text)) {
        mode = "BODY";
        return "BODY";
      }
      if (court || caps || words.length <= 12 || /^(?:no\.|v\.|case no\.|hon\.|in re\b)/iu.test(text)) return "CAPTION";
      mode = "BODY";
    }
    return heading ? "HEADING" : "BODY";
  });
}

function joinedRanges(lines: Line[]) {
  const ranges: Span[] = [];
  for (const line of lines)
    for (const span of line.ranges) {
      const last = ranges.at(-1);
      if (last?.anchorId === span.anchorId && last.end <= span.start) last.end = span.end;
      else ranges.push({ ...span });
    }
  return ranges;
}

export function classifyLayout(
  pages: Pages,
  anchors: Pick<SourceAnchor, "anchorId" | "text" | "location">[],
  totalPages: number,
) {
  if (pages.length !== totalPages || pages.some((p, i) => p.page !== i + 1))
    throw new ActionError("须按顺序提交该固定文书的全部物理页");
  const anchorsById = new Map(anchors.map((a) => [a.anchorId, a]));
  const order = new Map(anchors.map((a, i) => [a.anchorId, i]));
  const last = new Map<string, number>(),
    gaps = new Set<number>(),
    unreadPages: number[] = [];
  let unmappedLines = 0,
    chars = 0;
  for (const p of pages) {
    let lastAnchor = -1;
    if (p.status === "unread") {
      if (p.lines.length) throw new ActionError("未读页不能带有已读布局");
      unreadPages.push(p.page);
    }
    for (const l of p.lines) {
      chars += l.s.length;
      if (chars > 2000000 || l.sup.some(([a, e]) => e <= a || e > l.s.length) || (l.refs ?? 0) > l.s.length)
        throw new ActionError("版面大小或字符标记超出范围");
      if (!l.ranges.length) {
        if (l.s.trim()) {
          unmappedLines++;
          gaps.add(p.page);
        }
        continue;
      }
      let selected = "";
      for (const r of l.ranges) {
        const a = anchorsById.get(r.anchorId),
          old = last.get(r.anchorId) ?? 0;
        const position = order.get(r.anchorId) ?? -1;
        if (
          !a ||
          a.location.kind !== "PAGE" ||
          a.location.page !== p.page ||
          position < lastAnchor ||
          r.end > a.text.length ||
          r.start < old ||
          r.end <= r.start
        )
          throw new ActionError("版面行的物理页、顺序或固定选区无效");
        lastAnchor = position;
        if (a.text.slice(old, r.start).trim()) gaps.add(p.page);
        selected += a.text.slice(r.start, r.end);
        last.set(r.anchorId, r.end);
      }
      if (compact(selected) !== compact(l.s)) throw new ActionError("版面行文字与固定文书不吻合");
    }
  }
  for (const a of anchors)
    if (a.location.kind === "PAGE" && a.text.slice(last.get(a.anchorId) ?? 0).trim()) gaps.add(a.location.page);
  const source = pageLines(pages),
    { confirmed, uncertain } = noteBands(source);
  const noteLines = new Set(confirmed.flatMap((n) => n.lines));
  const lines = source.flat().filter((l) => !noteLines.has(l));
  const court = lines.some((l) =>
    /^(?:table of authorities|certificate of service|respectfully submitted,?)$/iu.test(l.s.trim()),
  );
  if (court) {
    const tabStops = new Set<number>();
    lines.forEach((l, i) => {
      if (
        l.refs &&
        /\s$/u.test(l.s.slice(0, l.refs)) &&
        /^(?:\d{1,4}|passim)(?:\s*[,–-]\s*\d{1,4})*,?$/iu.test(l.s.slice(l.refs).trim())
      )
        tabStops.add(i);
    });
    for (const i of tabStops)
      if ([-3, -2, -1, 1, 2, 3].some((d) => tabStops.has(i + d))) {
        const l = lines[i],
          at = l.refs!;
        lines[i] = { ...l, s: l.s.slice(0, at).trimEnd() + "\t" + l.s.slice(at) };
      }
  }
  const paragraphs = paragraphBlocks(lines, court),
    zones = classifyBlocks(paragraphs);
  const byZone: Record<Zone, number> = {
    BODY: 0,
    HEADING: 0,
    CAPTION: 0,
    TOC: 0,
    TOA: 0,
    SIGNATURE: 0,
    CERTIFICATE: 0,
    FOOTNOTE: 0,
  };
  const units: Block[] = [];
  for (const [i, p] of paragraphs.entries()) {
    const zone = zones[i],
      number = ++byZone[zone];
    if (zone === "BODY") units.push({ zone, number, page: p.lines[0].page, ranges: joinedRanges(p.lines) });
  }
  for (const n of confirmed) {
    byZone.FOOTNOTE++;
    units.push({ zone: "FOOTNOTE", number: n.number, page: n.lines[0].page, ranges: joinedRanges(n.lines) });
  }
  const state = unreadPages.length || gaps.size || uncertain ? "PARTIAL" : "READY";
  return {
    scope: {
      version: CITE_LAYOUT_VERSION,
      state: state as "PARTIAL" | "READY",
      bodyParagraphs: byZone.BODY,
      footnotes: byZone.FOOTNOTE,
      skippedBlocks: paragraphs.length - byZone.BODY - byZone.HEADING,
      byZone,
      unreadPages,
      unmappedLines,
      unverifiedPages: [...gaps].sort((a, b) => a - b),
      uncertainNoteBands: uncertain,
    },
    units,
  };
}

const layoutsByAnchor = new WeakMap<ReadingLayout, Map<string, { span: Span; block: Block }[]>>();

export function readingUnitFor(layout: ReadingLayout | null, selection: Span[]): ReadingUnit | null {
  if (!layout || !selection.length) return null;
  let index = layoutsByAnchor.get(layout);
  if (!index) {
    index = new Map();
    for (const block of layout.units)
      for (const span of block.ranges) {
        const at = index.get(span.anchorId);
        if (at) at.push({ span, block });
        else index.set(span.anchorId, [{ span, block }]);
      }
    for (const group of index.values()) group.sort((a, b) => a.span.start - b.span.start);
    layoutsByAnchor.set(layout, index);
  }
  let found: Block | undefined;
  for (const r of selection) {
    const parts = index.get(r.anchorId);
    if (!parts) return null;
    let lo = 0,
      hi = parts.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (parts[mid].span.start <= r.start) lo = mid + 1;
      else hi = mid;
    }
    const hit = parts[lo - 1];
    if (!hit || hit.span.end < r.end || (found && found !== hit.block)) return null;
    found = hit.block;
  }
  if (!found || (found.zone !== "BODY" && found.zone !== "FOOTNOTE")) return null;
  const firstGap = Math.min(...layout.scope.unreadPages, ...layout.scope.unverifiedPages);
  if (firstGap <= found.page || layout.scope.uncertainNoteBands) return null;
  return { kind: found.zone, number: found.number, page: found.page };
}
