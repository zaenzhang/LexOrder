import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { strToU8, zipSync } from "fflate";
import type { MatterFacts } from "@legalwork/types/lexorder-matter";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { applyDocxStyle, docxStyleSchema } from "../drafting/apply-style.js";
import { markGeneratedDocx } from "../drafting/service.js";
import { readJson } from "../json-store.js";
import { readMatterFacts } from "../matter/store.js";
import { lexorderResources } from "../resources.js";
import { readChronology, requireChronologyRevision } from "./store.js";
import { saveChronologyExportReceipt } from "./export-history.js";
import {
  chronologyDateLabel, chronologySourceLabel, ChronologyExportInputSchema, ChronologyExportReceiptSchema,
  sortChronologyEvents, type ChronologyEvent, type ChronologyExportInput, type ChronologyExportReceipt,
} from "./schema.js";

const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const decisions = { pending: "待取舍", included: "已采用", excluded: "已排除" };

function xml(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function run(value: string): string {
  return '<w:r>' + value.split(/\r\n?|\n/u)
    .map(line => `<w:t xml:space="preserve">${xml(line)}</w:t>`).join("<w:br/>") + "</w:r>";
}

function paragraph(value: string, style = "Normal"): string {
  return `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${run(value)}</w:p>`;
}

function wordPackage(matter: MatterFacts, events: ChronologyEvent[], revision: number, createdAt: string, warnings: string[]): Uint8Array {
  const widths = [1800, 5000, 5100, 2670];
  const row = (cells: string[], header = false) => `<w:tr><w:trPr><w:cantSplit/>${header ? "<w:tblHeader/>" : ""}</w:trPr>${cells.map((cell, index) =>
    `<w:tc><w:tcPr><w:tcW w:w="${widths[index]}" w:type="dxa"/></w:tcPr>${paragraph(cell)}</w:tc>`,
  ).join("")}</w:tr>`;
  const table = `<w:tbl><w:tblPr><w:tblW w:w="14570" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(edge => `<w:${edge} w:val="single" w:sz="4" w:color="808080"/>`).join("")}</w:tblBorders></w:tblPr><w:tblGrid>${widths.map(width => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>${row(["日期", "事件", "出处", "取舍与备注"], true)}${events.map((event, index) => row([
    chronologyDateLabel(event.date) + "\n原文：" + event.date.text,
    `${index + 1}. ${event.event}`,
    chronologySourceLabel(event.source) + `\n见固定摘录 ${index + 1}`,
    decisions[event.decision] + (event.note ? "\n" + event.note : ""),
  ])).join("")}</w:tbl>`;
  const parties = matter.parties.map(party => party.type === "person" ? party.name : party.organizationName).join("、");
  const body = [
    paragraph("案件大事记（草稿）", "Title"),
    paragraph(`案号：${matter.caseNumber || "未填写"}　法院：${matter.court || "未填写"}`),
    paragraph(`当事人：${parties || "未填写"}　案由：${matter.cause || "未填写"}`),
    paragraph(`代理律师：${matter.lawyer || "未填写"}　大事记修订：${revision}`),
    paragraph(`本次导出 ${events.length} 条。日期保留原文精度；材料里的陈述、计划和推测仍须对照原件核对。`),
    ...warnings.map(warning => paragraph(warning)), table,
    paragraph("固定摘录", "Heading1"),
    ...events.flatMap((event, index) => [
      paragraph(`${index + 1}. ${chronologySourceLabel(event.source)}`, "Heading2"),
      paragraph(event.source.quote),
      paragraph(`材料版本摘要（SHA-256）：${event.source.sha256}\n提取时间：${event.extractedAt}`),
      ...("kind" in event.source ? [paragraph(`通信批次：${event.source.importId}\n记录：${event.source.recordId}\n整理稿：${event.source.transcript.path}\n整理稿摘要（SHA-256）：${event.source.transcript.sha256}`)] : []),
    ]),
    paragraph(`草稿，供律师复核。导出时间：${createdAt}`),
    '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr>',
  ].join("");
  const parts: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`${declaration}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`),
    "_rels/.rels": strToU8(`${declaration}<Relationships xmlns="${relationships}"><Relationship Id="rDocument" Type="${office}/officeDocument" Target="word/document.xml"/><Relationship Id="rCore" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`),
    "word/document.xml": strToU8(`${declaration}<w:document xmlns:w="${word}"><w:body>${body}</w:body></w:document>`),
    "docProps/core.xml": strToU8(`${declaration}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>案件大事记（草稿）</dc:title><dc:creator>律迹</dc:creator><dc:description>大事记修订 ${revision}；${events.length} 条；附固定材料摘要及原文摘录。</dc:description><dcterms:created xsi:type="dcterms:W3CDTF">${createdAt}</dcterms:created></cp:coreProperties>`),
  };
  return zipSync(parts);
}

/** Freeze the saved selection before formatting. Missing/changed sources remain visible warnings. */
export async function exportChronologyWord(workspace: WorkspaceRoots, input: ChronologyExportInput): Promise<ChronologyExportReceipt> {
  const parsed = ChronologyExportInputSchema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_chronology_export_input", "请使用当前大事记修订号并选择导出范围。");
  const view = await readChronology(workspace);
  requireChronologyRevision(view.record, parsed.data.revision);
  const events = sortChronologyEvents(view.record.events.filter(event => parsed.data.selection === "included"
    ? event.decision === "included" : event.decision !== "excluded"));
  const sourceHashes = new Map(view.sources.map(source => [source.path, source.currentSha256]));
  const warnings = [...new Set(events.flatMap(event => [
    ...(sourceHashes.get(event.source.path) !== event.source.sha256 ? [`来源已变化或无法核对：${event.source.path}。此处保留提取时的摘录。`] : []),
    ...(!event.source.complete ? [`材料读取不完整：${event.source.path}。请对照原件核对。`] : []),
  ]))];
  if (!events.length) warnings.push("本次范围没有条目，已导出空白大事记。待取舍条目可用“导出草稿”一并出件。");
  if (events.some(event => event.decision === "pending")) warnings.push("本次含待取舍条目，已在逐条状态中注明。");
  const matter = await readMatterFacts(workspace.path);
  const style = docxStyleSchema.parse(await readJson(join(lexorderResources(), "doc-styles", "court-common.json")));
  const createdAt = new Date().toISOString();
  const exportId = randomUUID();
  let bytes: Uint8Array;
  try {
    // Reuse the established font/style engine; a wide table uses landscape paper.
    const styled = await applyDocxStyle(wordPackage(matter, events, view.record.revision, createdAt, warnings), {
      ...style, paper: { ...style.paper, widthMm: 297, heightMm: 210, topMm: 20, bottomMm: 20, leftMm: 20, rightMm: 20 },
      paragraphs: { ...style.paragraphs, body: { ...style.paragraphs.body, align: "left" } },
    });
    bytes = styled.bytes;
  } catch (error) {
    throw new ApiError(422, "lexorder_chronology_word", "大事记 Word 未能生成；请减少本次选取的条目或检查文书版式资源。", {
      reason: error instanceof Error ? error.message : "render_failed",
    });
  }
  const contentId = events.some(event => event.generatedByAi) ? exportId : null;
  const labeled = markGeneratedDocx(bytes, contentId);
  if (labeled.labelStatus === "not-written") warnings.push("标识未写入");
  const reference = `文书/大事记-r${view.record.revision}-${exportId}.docx`;
  const target = resolveWorkspaceFile(workspace, reference);
  const temporary = reference + ".tmp";
  let created = false;
  try {
    await mkdir(dirname(target.path), { recursive: true, mode: 0o700 });
    const staging = resolveWorkspaceFile(workspace, temporary);
    const handle = await open(staging.path, "wx", 0o600);
    created = true;
    try { await handle.writeFile(labeled.bytes); }
    finally { await handle.close(); }
    await rename(resolveWorkspaceFile(workspace, temporary).path, resolveWorkspaceFile(workspace, reference).path);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_chronology_export_write", "大事记 Word 未能写入案件文件夹，请检查权限和可用空间后重试；原材料和历史导出保留。");
  } finally {
    if (created) {
      try { await rm(resolveWorkspaceFile(workspace, temporary).path, { force: true }); }
      catch { /* Leave an inaccessible temporary file for recovery; preserve the original error. */ }
    }
  }
  const receipt = ChronologyExportReceiptSchema.parse({
    id: exportId, eventIds: events.map(event => event.id),
    sources: [...new Map(events.map(event => [`${event.source.path}\0${event.source.sha256}`, { path: event.source.path, sha256: event.source.sha256 }])).values()],
    relativePath: target.reference, sha256: createHash("sha256").update(labeled.bytes).digest("hex"),
    revision: view.record.revision, createdAt, eventCount: events.length, selection: parsed.data.selection,
    labelStatus: labeled.labelStatus, contentId, warnings,
  });
  try { await saveChronologyExportReceipt(workspace, receipt); }
  catch { throw new ApiError(503, "lexorder_chronology_export_receipt", `Word 已保存至 ${target.reference}，但导出回执未能保存。请先从本案文件打开已有文书，再检查案件文件夹权限与空间。`, { receipt }); }
  return receipt;
}
