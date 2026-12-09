// Direct port of Tauri archive src/server/cite-check/export.ts; current report identity is appended by the host.
import {
  AlignmentType, Bookmark, BorderStyle, Document, Footer, HeadingLevel, InternalHyperlink, Packer, PageNumber,
  PageOrientation, Paragraph, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType,
  type FileChild,
} from "docx";
import type { citationExportSnapshot } from "./service.js";
import { excerptText } from "./contracts.js";
import type { CiteWorkbenchResult, CiteWorkbenchResearch, CiteCheckMarkRevision } from "../workbench-schema.js";
type ExportContext = { result: CiteWorkbenchResult; research: CiteWorkbenchResearch; markRevisions?: CiteCheckMarkRevision[] };
function versionFields(context?: ExportContext) {
  const archive = context?.result.inputArchive;
  return { sha256: archive?.sha256 ?? "", byteLength: archive ? String(archive.byteLength) : "", reportId: context?.result.report.id ?? "",
    statement: archive ? "本报告仅对应留存的精确原件字节，不代表后来修改的文书已经核对。" : "未记录输入版本，不能据此认定当前文书已经核对。" };
}

type Snapshot = Awaited<ReturnType<typeof citationExportSnapshot>>;
export const citeStatus = {
  UNSEARCHED: "尚未查找", NOT_FOUND: "所查范围内未找到", UNAVAILABLE: "尚缺可读原文", FIXED: "来源已固定",
  NOT_QUOTED: "未作直接引述", UNREAD: "缺原文", MATCH: "吻合", DIFFERENT: "有差异", UNCHECKED: "未核对",
  UNREVIEWED: "未判断", SUPPORTED: "支持", PARTIAL: "部分支持", UNSUPPORTED: "不支持", INSUFFICIENT: "材料不足",
  PENDING: "待处理", QUERY: "向作者核实", CORRECT: "要求修正", KEEP: "保留",
};

function csvCell(text: string) {
  const safe = /^[\t\r\n]|^\s*[=+@-]/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function citationAsWritten({ entry }: Snapshot[number]) {
  return entry.extraction ? excerptText(entry.extraction.ranges).replace(/\s+/gu, " ").replace(/\s+([,.;])/gu, "$1").trim() : entry.authority;
}

function readingPosition(row: Snapshot[number]) {
  const unit = row.readingUnit;
  if (!unit) return row.manuscript.location;
  const page = unit.page === null ? "" : `第 ${unit.page} 页，`;
  return page + (unit.kind === "BODY" ? `¶ ${unit.number}` : `脚注 ${unit.number}`);
}

function reportColumns(row: Snapshot[number]) {
  const { entry, manuscript, source, citationLocator } = row;
  const sourceRange = entry.lookup.state === "FIXED" ? entry.lookup.range : null;
  return [
    row.id, String(row.revision), manuscript.document.name, String(manuscript.document.version), manuscript.location,
    entry.manuscript.parseRunId, entry.manuscript.anchorId, String(entry.manuscript.start), String(entry.manuscript.end), manuscript.text,
    entry.authority, entry.claim, citeStatus[entry.lookup.state],
    entry.lookup.state === "FIXED" ? entry.lookup.identity.basis : "notes" in entry.lookup ? entry.lookup.notes : "",
    entry.lookup.state === "FIXED" ? entry.lookup.identity.url : "", source?.document.name ?? "",
    source ? String(source.document.version) : "", source?.location ?? "", sourceRange?.parseRunId ?? "",
    sourceRange?.anchorId ?? "", sourceRange ? String(sourceRange.start) : "", sourceRange ? String(sourceRange.end) : "",
    source?.text ?? "", source?.researchId ?? "", source?.sourceId ?? "", entry.quotedText, citeStatus[row.quote],
    citationLocator.written, entry.pin.observed, citeStatus[entry.pin.state], entry.pin.note, citeStatus[entry.support.state], entry.support.note,
    citeStatus[entry.decision.state], entry.decision.note, row.needsRecheck ? "有新版本待复核" : "当前固定版本", row.author ?? "",
    row.savedAt.toISOString(), row.formFindings.map(f => f.label).join(" / "),
    row.machineReading ? citeStatus[row.machineReading.state] : "", row.machineReading?.note ?? "", row.machineReading?.quote ?? "",
    row.machineReading?.model ?? "", row.machineReading?.provider ?? "", row.machineReading?.sessionId ?? "", row.machineReading?.runId ?? "",
    row.machineReading ? String(row.machineReading.sourceRevision) : "", row.machineReading?.finishedAt ?? "",
    row.needsSource ? "需核验" : "程序叙述中仅点名规则",
    citationLocator.section, citationLocator.inherited, citationLocator.recorded,
    row.readingUnit?.kind === "BODY" ? String(row.readingUnit.number) : "", row.readingUnit?.kind === "FOOTNOTE" ? String(row.readingUnit.number) : "",
    row.readingUnit?.page == null ? "" : String(row.readingUnit.page),
  ];
}

const columns = [
  "核引编号", "修订", "文书", "文书版本", "文书位置", "文书解析", "文书锚点", "文书选区起点", "文书选区终点", "文书原文",
  "被引法源", "所支持主张", "查找", "查询或身份依据", "公开出处", "法源文件", "法源版本", "法源位置",
  "法源解析", "法源锚点", "法源选区起点", "法源选区终点", "法源原文",
  "研究修订", "研究法源", "直接引文", "引文校对", "文书标注定位", "法源所见定位", "定位校对", "定位依据",
  "支持判断", "支持依据", "人工处理", "处理理由", "版本状态", "记录者", "保存时间", "格式发现",
  "Goose 主张判断", "Goose 理由", "Goose 核验的法源引文", "Goose 模型", "Goose 服务商", "Goose 会话", "Goose 回执", "Goose 核验来源修订", "Goose 完成时间", "法源核验范围",
  "法条条号", "承前定位", "记录定位",
  "正文段号", "脚注号", "段落起始物理页",
];

const reportGroups = ["查找范围内未找到法源", "实质问题", "格式问题", "待补或重核", "已记录核对结果", "程序叙述中仅点名规则"] as const;
const reportHeadings = ["位置", "核引", "发现", "人工处理", "处理理由"];
const reportWidths = [990, 3400, 3980, 1200, 3390];
const border = { color: "D9D9D9", size: 4, style: BorderStyle.SINGLE };

function locatorLabels({ written, section, inherited, recorded }: Snapshot[number]["citationLocator"]) {
  return [written && `文书标注 ${written}`, section && `法条条号 ${section}`, inherited && `承前定位 ${inherited}`, recorded && `记录定位 ${recorded}`].filter(Boolean);
}

function summary(row: Snapshot[number]) {
  const { entry, quote, needsRecheck } = row;
  if (!row.needsSource) return { group: 5, issues: ["只记录规则出现的位置，无须另查法源。"] };
  const issues = [
    entry.lookup.state !== "FIXED" && citeStatus[entry.lookup.state],
    quote === "DIFFERENT" && "直接引文与法源有差异",
    ...row.formFindings.map(f => f.label),
    entry.pin.state === "DIFFERENT" && ["定位有差异", ...locatorLabels(row.citationLocator), `法源所见 ${entry.pin.observed}`].join(" · "),
    row.machineReading && `Goose 对主张的判断：${citeStatus[row.machineReading.state]}`,
    entry.support.state !== "SUPPORTED" && (entry.support.state !== "UNREVIEWED" || !row.machineReading) && `人工主张判断：${citeStatus[entry.support.state]}`,
    needsRecheck && "材料已有更新，待复核",
  ].filter((value): value is string => Boolean(value));
  if (entry.lookup.state === "NOT_FOUND") return { group: 0, issues };
  if (quote === "DIFFERENT" || entry.pin.state === "DIFFERENT" || entry.support.state === "UNSUPPORTED" || entry.support.state === "PARTIAL" ||
      row.machineReading?.state === "UNSUPPORTED" || row.machineReading?.state === "PARTIAL")
    return { group: 1, issues };
  if (row.formFindings.length) return { group: 2, issues };
  if (entry.lookup.state !== "FIXED" || needsRecheck || row.machineReading?.state === "INSUFFICIENT" ||
      (entry.support.state !== "SUPPORTED" && !row.machineReading) || (entry.claimedPin && entry.pin.state === "UNCHECKED")) {
    if (entry.claimedPin && entry.pin.state === "UNCHECKED") issues.push([...locatorLabels(row.citationLocator), "定位未核对"].join(" · "));
    return { group: 3, issues };
  }
  return { group: 4, issues: issues.length ? issues : ["法源已固定，所核主张获支持"] };
}

function runs(value: string, bold = false) {
  return value.split(/\r\n?|\n/u).map((line, index) => new TextRun({ text: line, bold, ...(index > 0 && { break: 1 }) }));
}

function jump(anchor: string, text: string) {
  return new InternalHyperlink({ anchor, children: [new TextRun({ text, style: "Hyperlink" })] });
}

function cell(index: number, paragraphs: Paragraph[], header = false) {
  return new TableCell({ width: { size: reportWidths[index], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    ...(header && { shading: { fill: "EFEDE6" } }), children: paragraphs });
}

function appendixFields(row: Snapshot[number]) {
  const { id, revision, entry, manuscript, source, quote, quoteDifference, formFindings, machineReading, needsSource, needsRecheck, savedAt, author, citationLocator } = row;
  const range = entry.manuscript;
  const sourceRange = entry.lookup.state === "FIXED" ? entry.lookup.range : null;
  const inquiry = entry.lookup.state === "FIXED" ? entry.lookup.identity.basis : "notes" in entry.lookup ? entry.lookup.notes : "";
  const fields: [string, string, boolean?][] = [
    ["文书位置", `${manuscript.document.name} V${manuscript.document.version} · ${readingPosition(row)}`],
    ["文书原文", excerptText(entry.extraction?.contextRanges ?? []) || manuscript.text, true],
    ["引用原文", excerptText(entry.extraction?.ranges ?? [])],
    ["格式发现", formFindings.map(f => f.label).join(" / ")],
    ["所核主张", entry.claim],
    ["查找", !needsSource && entry.lookup.state === "UNSEARCHED" ? "程序叙述中仅点名规则，无须另查法源" : [citeStatus[entry.lookup.state], inquiry].filter(Boolean).join(" · ")],
    ["法源位置", source ? `${source.document.name} V${source.document.version} · ${source.location}` : ""],
    ["公开出处", entry.lookup.state === "FIXED" ? entry.lookup.identity.url : ""],
    ["法源原文", source?.text ?? "", true],
    ["直接引文", entry.quotedText, true],
    ["引文校对", citeStatus[quote]],
    ["定位校对", [citeStatus[entry.pin.state], ...locatorLabels(citationLocator), entry.pin.observed && `法源所见 ${entry.pin.observed}`, entry.pin.note].filter(Boolean).join(" · ")],
    ["Goose 对主张的判断", machineReading ? [citeStatus[machineReading.state], machineReading.note].join(" · ") : ""],
    ["Goose 核验的法源引文", machineReading?.quote ?? "", true],
    ["Goose 回执", machineReading ? [machineReading.provider, machineReading.model, "来源修订 V" + machineReading.sourceRevision,
      "会话 " + machineReading.sessionId, "任务 " + machineReading.runId, machineReading.finishedAt].filter(Boolean).join(" · ") : ""],
    ["人工支持判断", [citeStatus[entry.support.state], entry.support.note].filter(Boolean).join(" · ")],
    ["人工处理", [citeStatus[entry.decision.state], entry.decision.note].filter(Boolean).join(" · ")],
    ["修订与记录", ["V" + revision, needsRecheck ? "有新版本待复核" : "当前固定版本", author, savedAt.toISOString(), id].filter(Boolean).join(" · ")],
    ["文书固定选区", `${range.parseRunId} / ${range.anchorId} [${range.start}, ${range.end})`],
    ["法源固定选区", sourceRange ? `${sourceRange.parseRunId} / ${sourceRange.anchorId} [${sourceRange.start}, ${sourceRange.end})` : ""],
    ["研究来源", source ? `${source.researchId} / ${source.sourceId}` : ""],
  ];
  return fields.flatMap(([label, value, excerpt]) => {
    if (!value) return [];
    const onManuscript = label === "文书原文";
    const difference = onManuscript ? quoteDifference?.brief : label === "法源原文" ? quoteDifference?.source : undefined;
    const content = difference ? [
      ...runs(value.slice(0, difference.start)),
      new TextRun({ text: value.slice(difference.start, difference.end), bold: true,
        color: onManuscript ? "B42318" : "17643A", shading: { fill: onManuscript ? "FDE8E7" : "E1F3E8" } }),
      ...runs(value.slice(difference.end)),
    ] : runs(value);
    return [new Paragraph({
      children: [new TextRun({ text: label + "　", bold: true }), ...content],
      ...(excerpt && { shading: { fill: "FFF4DA" } }),
    })];
  });
}

function assembleWord(snapshot: Snapshot, context?: ExportContext) {
  const manuscript = snapshot[0]?.manuscript.document ?? { name: context?.result.document.title ?? "文书", version: 1 };
  const items = snapshot.map((row, index) => ({ row, ...summary(row), number: index + 1, anchor: `cite_${index + 1}` }));
  // An untouched index entry belongs in the scope count and complete CSV. The
  // Word appendix carries findings, evidence and the reviewer's actual work.
  const detailed = items.filter(({ group, row }) => {
    const { entry } = row;
    return group <= 2 || !entry.extraction || row.needsRecheck || row.machineReading ||
      entry.assignedSource || entry.lookup.state !== "UNSEARCHED" ||
      entry.support.state !== "UNREVIEWED" || entry.support.note ||
      entry.pin.state !== "UNCHECKED" || entry.pin.note ||
      entry.decision.state !== "PENDING" || entry.decision.note;
  });
  const decided = snapshot.filter(row => row.entry.decision.state !== "PENDING").length;
  const missing = snapshot.filter(row => !row.source).length;
  const required = snapshot.filter(row => row.needsSource);
  const unread = required.filter(row => row.entry.support.state === "INSUFFICIENT" ||
    row.entry.support.state === "UNREVIEWED" && (!row.machineReading || row.machineReading.state === "INSUFFICIENT")).length;
  const pinUnchecked = snapshot.filter(row => row.citationLocator.written && row.entry.pin.state === "UNCHECKED").length;
  const sections = snapshot.filter(row => row.citationLocator.section).length;
  const inherited = snapshot.filter(row => row.citationLocator.inherited).length;
  const authorities = new Map<string, { label: string; supplied: boolean; required: boolean }>();
  let indexed = 0;
  for (const { entry, source, needsSource } of snapshot) {
    if (!entry.extraction) continue;
    indexed++;
    const { authorityKey, authorityLabel } = entry.extraction;
    const existing = authorities.get(authorityKey);
    const supplied = Boolean(source || entry.assignedSource || existing?.supplied);
    authorities.set(authorityKey, { label: authorityLabel, supplied, required: needsSource || Boolean(existing?.required) });
  }
  const children: FileChild[] = [
    new Paragraph({ text: "文书核引报告", heading: HeadingLevel.TITLE }),
    ...[["报告 ID", versionFields(context).reportId], ["输入 SHA-256", versionFields(context).sha256], ["输入字节数", versionFields(context).byteLength], ["输入版本说明", versionFields(context).statement]].map(([label, value]) => new Paragraph({ text: `${label}：${value}` })),
    ...(context?.result.inputArchive ? [new Paragraph({ text: `案件 ${context.result.inputArchive.workspaceId} · 会话 ${context.result.inputArchive.sessionId} · 留存原件 ${context.result.inputArchive.path}` })] : []),
    new Paragraph({ text: `${manuscript.name}　V${manuscript.version}` }),
    new Paragraph({ children: [new Bookmark({ id: "cite_overview", children: runs(
      `案卷已登记 ${items.length} 条核引，${items.filter(item => item.group <= 2).length} 条有待复核发现，${decided} 条已有人工作出处理决定。`, true,
    ) })] }),
    new Paragraph({ text: `有固定法源 ${snapshot.length - missing} 条，${snapshot.filter(row => row.machineReading).length} 条有已核验的 Goose 回执。` }),
  ];

  function writeGroup(label: string, rows: { row: Snapshot[number]; issues: string[]; anchor?: string; location?: string }[]) {
    if (!rows.length) return;
    const title = new TableRow({ tableHeader: true, cantSplit: true, children: [
      new TableCell({ columnSpan: reportHeadings.length, children: [new Paragraph({
        text: `${label}（${rows.length}）`, heading: HeadingLevel.HEADING_1, keepNext: true,
        spacing: { before: 0, after: 35 },
      })] }),
    ] });
    children.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED, columnWidths: reportWidths,
      margins: { top: 80, bottom: 80, left: 105, right: 105 },
      borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
      rows: [title, new TableRow({ tableHeader: true, cantSplit: true, children: reportHeadings.map((heading, i) =>
        cell(i, [new Paragraph({ keepNext: true, children: runs(heading, true) })], true)) }), ...rows.map(({ row, anchor, issues, location }) => {
        const { decision } = row.entry;
        const citation = citationAsWritten(row);
        return new TableRow({ cantSplit: true, children: [
          cell(0, [new Paragraph({ text: row.readingUnit ? readingPosition(row) : location || row.manuscript.location })]),
          cell(1, [new Paragraph({ children: anchor ? [jump(anchor, citation)] : runs(citation) })]),
          cell(2, [new Paragraph({ children: runs(issues.join("\n")) })]),
          cell(3, [new Paragraph({ text: citeStatus[decision.state] })]),
          cell(4, [new Paragraph({ children: runs(decision.note) })]),
        ] });
      })],
    }));
  }

  for (const [group, label] of reportGroups.entries()) {
    if (group === 3) {
      writeGroup("值得留意", snapshot.flatMap(row => row.advisories.map(item => ({
        row, location: item.ranges[0].locationLabel, issues: [`“${excerptText(item.ranges)}”`, item.label],
      }))));
      children.push(new Paragraph({ text: "未核对范围", heading: HeadingLevel.HEADING_1, keepNext: true }));
      children.push(new Paragraph({ text: `尚无固定法源原文的引用 ${missing} 处。需查源的引用共 ${required.length} 处，其中支持材料不足或尚未判断 ${unread} 处。有文书明示定位但仍待核对 ${pinUnchecked} 处。` + (sections || inherited ? `另有法条条号 ${sections} 处、承前定位 ${inherited} 处，逐项见完整 CSV。` : "") }));
      if (authorities.size) {
        const outstanding = [...authorities.values()].filter(authority => authority.required && !authority.supplied);
        children.push(new Paragraph({ text: `索引归并 ${authorities.size} 个法源。${outstanding.length ? `其中 ${outstanding.length} 个需要查找并绑定案卷原件：${outstanding.map(authority => authority.label).join("；")}。` : "需要查找的法源均已绑定案卷原件。"}` }));
      }
      children.push(new Paragraph({ text: "文书读取方式", heading: HeadingLevel.HEADING_1, keepNext: true }));
      const scopes = new Map(snapshot.map(r => [r.entry.manuscript.parseRunId,r.readingScope]));
      for (const [parseRunId,s] of scopes) {
        if (!s) {
          children.push(new Paragraph({ text: "该固定解析暂无可核查的版面分区。正文段、脚注和略过块的数量尚未确定。" }));
          continue;
        }
        const prefix = scopes.size > 1 ? "解析 " + parseRunId + "。" : "";
        const qualification = s.state === "PARTIAL" ? `属于部分读取结果。未读页 ${s.unreadPages.join("、") || "无"}，未对齐页 ${s.unverifiedPages.join("、") || "无"}，待确认脚注区 ${s.uncertainNoteBands} 个。` : "";
        children.push(new Paragraph({ text: prefix + `按 PDF 版面识别正文 ${s.bodyParagraphs} 段、脚注 ${s.footnotes} 条，略过 ${s.skippedBlocks} 个结构块（案头 ${s.byZone.CAPTION}、目录 ${s.byZone.TOC}、法源目录 ${s.byZone.TOA}、签名 ${s.byZone.SIGNATURE}、证明 ${s.byZone.CERTIFICATE}）。另有 ${s.byZone.HEADING} 个标题。` + qualification }));
      }
      children.push(new Paragraph({ text: `本版文书有 ${indexed} 处引用来自固定文本索引，${snapshot.length - indexed} 处由人工登记。原文定位见下列逐项记录。主张的模型核查仅覆盖具有 Goose 回执的引用，人工决定另列。` }));
      children.push(new Paragraph({ text: `索引使用已解析的文字。PDF 案名字体提示依赖可辨字型，下划线、脚注完整性和法源现行效力仍须核验。附录展开 ${detailed.length} 处有主要发现、依据或审阅记录的引用。完整的 ${items.length} 条记录可从同版文书导出 CSV。` }));
    }
    writeGroup(label, detailed.filter(item => item.group === group));
  }
  if (detailed.length) children.push(new Paragraph({ text: "核引原文及审阅记录", heading: HeadingLevel.HEADING_1, keepNext: true }));
  for (const { row, anchor, number } of detailed) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, keepNext: true,
      children: [new Bookmark({ id: anchor, children: runs(`${number}. ${citationAsWritten(row)}`, true) })] }));
    children.push(...appendixFields(row));
    children.push(new Paragraph({ children: [jump("cite_overview", "返回核引总览")] }));
  }
  if (context) {
    children.push(new Paragraph({ text: "法源版本与修订留存", heading: HeadingLevel.HEADING_1, keepNext: true }),
      new Paragraph({ text: "来源身份、逐字引文、精确定位和实质支持分别核验。未判断或材料不足不表示支持。只有实际回执才列为模型分析，打开来源目录不代表检索成功。" }));
    for (const source of context.research.sources) children.push(new Paragraph({ text: source.title, heading: HeadingLevel.HEADING_2, keepNext: true }),
      new Paragraph({ text: `来源 ${source.id} · ${source.partial ? "部分原文" : "所提供全文"} · ${source.publisher} · 版本 ${source.version} · ${source.versionDate}` }),
      new Paragraph({ text: `SHA-256 ${source.archive.sha256} · ${source.archive.byteLength} 字节 · ${source.archive.path}` }),
      new Paragraph({ text: `实际出处 ${source.url ?? "未记录"} · 留存 ${source.createdAt} · ${source.actorIdentity?.clientId ?? source.actor}` }));
    for (const lookup of context.research.lookups) children.push(new Paragraph({ text: `查找记录 ${lookup.rowId} · ${lookup.at} · ${lookup.actorIdentity?.clientId ?? lookup.actor}\n${lookup.provider} · ${lookup.query} · ${lookup.outcome}\n${lookup.url ?? ""}\n${lookup.note}` }));
    for (const mark of context.markRevisions ?? []) children.push(new Paragraph({ text: `原律师标记 ${mark.rowId} · 修订 ${mark.revision} · ${mark.at} · ${mark.actorIdentity?.clientId ?? mark.actor}\n修改前：${JSON.stringify(mark.before)}\n修改后：${JSON.stringify(mark.after)}` }));
    for (const revision of context.research.entries) children.push(new Paragraph({ text: `核引 ${revision.id} · V${revision.revision} · ${revision.at} · ${revision.actorIdentity?.clientId ?? revision.actor}`, heading: HeadingLevel.HEADING_2, keepNext: true }),
      new Paragraph({ text: `主张：${revision.entry.claim}\n文稿引文：${revision.entry.quotedText}\n文稿定位：${revision.entry.claimedPin}\n法源所见定位：${revision.entry.pin.observed}\n定位依据：${revision.entry.pin.note}\n主张判断：${citeStatus[revision.entry.support.state]} · ${revision.entry.support.note}\n人工处理：${citeStatus[revision.entry.decision.state]} · ${revision.entry.decision.note}\n身份或查询依据：${revision.entry.lookup.state === "FIXED" ? revision.entry.lookup.identity.basis : "notes" in revision.entry.lookup ? revision.entry.lookup.notes : "尚未查找"}\n固定位置：${JSON.stringify(revision.entry.lookup.state === "FIXED" ? revision.entry.lookup.range : revision.entry.manuscript)}` }));
  }
  return new Document({
    styles: { default: {
      document: { run: { font: { ascii: "Calibri", hAnsi: "Calibri", eastAsia: "Microsoft YaHei" }, size: 20 },
        paragraph: { spacing: { after: 75 } } },
      heading1: { run: { color: "000000", size: 26, bold: true }, paragraph: { spacing: { before: 200, after: 85 } } },
      heading2: { run: { color: "000000", size: 23, bold: true }, paragraph: { spacing: { before: 150, after: 70 } } },
    } },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840, orientation: PageOrientation.LANDSCAPE },
        margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
        children: [new TextRun({ children: [PageNumber.CURRENT] })] })] }) },
      children,
    }],
  });
}

export async function writeCiteReport(snapshot: Snapshot, format: "csv" | "docx", context?: ExportContext) {
  const ordered = [...snapshot].sort((a, b) => {
    if (a.manuscript.page !== b.manuscript.page) return (a.manuscript.page ?? Infinity) - (b.manuscript.page ?? Infinity);
    if (a.manuscript.page !== null) return a.entry.manuscript.start - b.entry.manuscript.start;
    const left = a.entry.extraction?.ranges[0]?.textOffset ?? Number.MAX_SAFE_INTEGER;
    const right = b.entry.extraction?.ranges[0]?.textOffset ?? Number.MAX_SAFE_INTEGER;
    return left - right;
  });
  if (format === "csv") {
    const version = versionFields(context);
    const rows = [[...columns, "文书引证原貌", "值得留意", "提示原文", "报告 ID", "输入 SHA-256", "输入字节数", "输入版本说明", "调查修订记录", "查找记录"], ...ordered.map(row => [...reportColumns(row), citationAsWritten(row),
      row.advisories.map(item => item.label).join("\n"), row.advisories.map(item => excerptText(item.ranges)).join("\n"), version.reportId, version.sha256, version.byteLength, version.statement,
      JSON.stringify(context?.research.entries.filter(entry => entry.id === row.id) ?? []), JSON.stringify(context?.research.lookups.filter(lookup => lookup.rowId === row.workbenchRowId) ?? [])])];
    if (!ordered.length) rows.push([...columns.map(() => ""), "", "", "", version.reportId, version.sha256, version.byteLength, version.statement, "[]", "[]"]);
    return Buffer.from("\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n"), "utf8");
  }
  return Packer.toBuffer(assembleWord(ordered, context));
}
