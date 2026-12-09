// Ported from archive/codex/tauri-archive-20261126:src/server/evidence/chronology-word.ts.
import {
  AlignmentType, Bookmark, BorderStyle, Document, Footer, HeadingLevel, InternalHyperlink, Packer,
  PageNumber, PageOrientation, Paragraph, Table, TableCell, TableLayoutType, TableRow, TextRun,
  WidthType, type FileChild, type IParagraphOptions, type IRunOptions,
} from "docx";

export type ChronologyWordRow = {
  date: string; dateUnverified?: boolean; dateAsWritten: string; time: string; title: string; content: string; category: string;
  actors: string; tags: string; status: string; key: boolean; planned: boolean; note: string;
  details: string[];
  sources: { label: string; dates: string[]; quotes: string[]; notes: string[] }[];
};
export type ChronologyWordOptions = {
  locale: "zh" | "en" | "de"; createdAt: string;
  introduction: string[]; audit: { title: string; paragraphs: string[] }[];
};

const widths = [2050, 4500, 1500, 3650, 2140];
const border = { color: "CFD3D8", size: 6, style: BorderStyle.SINGLE };
const muted = { color: "52514E" } as const;
const warning = { color: "8E2626" } as const;

function runs(value: string, options: IRunOptions = {}) {
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.test(value)) {
    throw new Error("材料包含 Word XML 无法表达的字符；请核对来源文字后重试，已有文件保持不变。");
  }
  return value.split(/\r\n?|\n/u).map((line, index) => new TextRun({ ...options, text: line, ...(index > 0 && { break: 1 }) }));
}

function text(value: string, options?: IRunOptions, flow: Pick<IParagraphOptions, "keepNext" | "keepLines"> = {}) {
  return new Paragraph({ alignment: AlignmentType.LEFT, ...flow, children: runs(value, options) });
}

function link(anchor: string, value: string) {
  return new InternalHyperlink({
    anchor, children: runs(value, { color: "184F95", underline: {} }),
  });
}

function tableRow(cells: Paragraph[][], header = false) {
  return new TableRow({
    ...(header && { tableHeader: true }),
    cantSplit: true,
    children: cells.map((children, index) => new TableCell({
      width: { size: widths[index], type: WidthType.DXA },
      ...(header && { shading: { fill: "EBEEF2" } }),
      children: children.length ? children : [text("")],
    })),
  });
}

export async function writeChronologyWord(title: string, events: ChronologyWordRow[], options: ChronologyWordOptions) {
  const t = (zh: string, en: string, de: string) => options.locale === "zh" ? zh : options.locale === "de" ? de : en;
  const appendix: Paragraph[] = [];
  let passageNumber = 0;
  const rows = events.map((event, index) => {
    const eventAnchor = "event_" + (index + 1);
    const date = [new Paragraph({ children: [new Bookmark({ id: eventAnchor, children: runs(event.date, { bold: true }) })] })];
    if (event.time) date.push(text(t("记录时刻：", "Recorded time: ", "Erfasste Uhrzeit: ") + event.time, muted));
    if (event.dateAsWritten) date.push(text(t("日期原文：", "Date as written: ", "Datumswortlaut: ") + event.dateAsWritten, muted));
    if (event.dateUnverified) date.push(text(t("日期未能确认，请对照原文核实", "The date could not be confirmed; check the source", "Datum nicht bestätigt; bitte Quelle prüfen"), warning));
    if (event.planned) date.push(text(t("计划事项", "Planned event", "Geplantes Ereignis"), muted));

    const description = [text((event.key ? "★ " : "") + event.title, { bold: true }), text(event.content)];
    if (event.actors) description.push(text(t("人物：", "Actors: ", "Beteiligte: ") + event.actors, muted));
    if (event.tags) description.push(text(t("标签：", "Tags: ", "Schlagwörter: ") + event.tags, muted));
    for (const detail of event.details) description.push(text(detail, muted));
    const sources = event.sources.flatMap(source => {
      const label = [source.label, source.dates.length && t("（日期记载：", " (source dates: ", " (Quellendaten: ") + source.dates.join("; ") + t("）", ")", ")")].filter(Boolean).join("");
      if (!source.quotes.length) return [text(label), text(t("无已固定引文", "No fixed quotation", "Kein fixiertes Zitat"), muted)];
      return source.quotes.map(quote => {
        const number = ++passageNumber;
        const anchor = "passage_" + number;
        appendix.push(new Paragraph({
          keepNext: true, keepLines: true, spacing: { before: 140 },
          children: [
            new Bookmark({ id: anchor, children: runs(number + ". " + label, { bold: true }) }),
            ...runs("　"), link(eventAnchor, t("返回事件", "Back to event", "Zurück zum Ereignis")),
          ],
        }), text(quote, { highlight: "yellow" }, { keepNext: source.notes.length > 0, keepLines: true }),
        ...source.notes.map((note, index) => text(note, muted, { keepNext: index < source.notes.length - 1, keepLines: true })));
        return new Paragraph({ children: [link(anchor, label + "　[" + number + "]")] });
      });
    });
    const review = [text(event.status, { bold: true })];
    if (event.key) review.push(text(t("关键事实", "Key event", "Schlüsselereignis")));
    if (event.note) review.push(text(t("复核备注：", "Review note: ", "Prüfnotiz: ") + event.note));
    return tableRow([date, description, [text(event.category || t("未分类", "Unclassified", "Nicht eingeordnet"))], sources, review]);
  });

  const children: FileChild[] = [new Paragraph({ text: title, heading: HeadingLevel.TITLE }), text(t(`事实时间线，共 ${events.length} 件事件`, `Fact chronology, ${events.length} events`, `Sachverhaltschronologie, ${events.length} Ereignisse`), muted),
    ...options.introduction.map(value => text(value, muted))];
  children.push(new Table({
    width: { size: widths.reduce((sum, width) => sum + width, 0), type: WidthType.DXA },
    layout: TableLayoutType.FIXED, columnWidths: widths,
    margins: { top: 90, bottom: 90, left: 125, right: 125 },
    borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
    rows: [tableRow([t("日期", "Date", "Datum"), t("事件", "Event", "Ereignis"), t("类型", "Type", "Typ"), t("出处", "Sources", "Quellen"), t("状态", "Status", "Status")].map(title => [text(title, { bold: true })]), true), ...rows],
  }));
  if (appendix.length) children.push(new Paragraph({
    text: t("附录：固定引文", "Appendix: fixed quotations", "Anhang: fixierte Zitate"), heading: HeadingLevel.HEADING_1, pageBreakBefore: true, keepNext: true,
  }), ...appendix);
  if (options.audit.length) children.push(new Paragraph({
    text: t("修改与决定历史", "Edit and decision history", "Änderungs- und Entscheidungsverlauf"), heading: HeadingLevel.HEADING_1, pageBreakBefore: true, keepNext: true,
  }), ...options.audit.flatMap(entry => [new Paragraph({ text: entry.title, heading: HeadingLevel.HEADING_2, keepNext: true }), ...entry.paragraphs.map(value => text(value))]));
  return Packer.toBuffer(new Document({
    title, creator: "LexOrder", lastModifiedBy: "LexOrder", description: t("事实时间线草稿，附固定来源与决定历史。", "Draft chronology with fixed sources and decision history.", "Chronologieentwurf mit fixierten Quellen und Entscheidungsverlauf."),
    styles: { default: { document: {
      run: { font: { ascii: "Arial", hAnsi: "Arial", eastAsia: "Microsoft YaHei" }, size: 20 },
      paragraph: { spacing: { after: 85, line: 265 } },
    } } },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840, orientation: PageOrientation.LANDSCAPE },
        margin: { top: 950, bottom: 950, left: 1000, right: 1000, footer: 500 } } },
      footers: { default: new Footer({ children: [new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [new TextRun({ children: [t("第 ", "Page ", "Seite "), PageNumber.CURRENT, t(" 页 / 共 ", " of ", " von "), PageNumber.TOTAL_PAGES, t(" 页", "", "")] })],
      })] }) },
      children,
    }],
  }));
}
