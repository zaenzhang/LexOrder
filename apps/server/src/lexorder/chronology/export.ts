import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, rename, rm, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { ApiError } from "../../errors.js";
import { withFileWriteLock } from "../../file-write-lock.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { markGeneratedDocx } from "../drafting/service.js";
import { compactLocalDate } from "../local-time.js";
import { readMatterFacts } from "../matter/store.js";
import { readChronology, requireChronologyRevision } from "./store.js";
import { resolveManagerExport } from "./manager-store.js";
import { saveChronologyExportReceipt } from "./export-history.js";
import { chronologyCsv, relevantHistory } from "./export-fields.js";
import { chronologyWordInput } from "./export-adapter.js";
import { writeChronologyWord } from "./chronology-word.js";
import {
  ChronologyExportInputSchema, ChronologyExportReceiptSchema,
  sortChronologyEvents, type ChronologyExportInput, type ChronologyExportReceipt, chronologyDetails,
} from "./schema.js";

/** Freeze the saved selection before formatting. Missing/changed sources remain visible warnings. */
export async function exportChronologyWord(workspace: WorkspaceRoots, input: ChronologyExportInput): Promise<ChronologyExportReceipt> {
  const parsed = ChronologyExportInputSchema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, "lexorder_chronology_export_input", "请使用当前大事记修订号并选择导出范围。");
  const view = await readChronology(workspace);
  requireChronologyRevision(view.record, parsed.data.revision);
  const topic = await resolveManagerExport(workspace, view, parsed.data);
  const events = sortChronologyEvents((topic?.events ?? view.record.events).filter(event => (parsed.data.includeOriginals || !chronologyDetails(event).replacementIds.length)
    && (parsed.data.selection === "included" ? event.decision === "included" : event.decision !== "excluded")));
  const locale = parsed.data.locale ?? "zh", format = parsed.data.format ?? "docx";
  const formatName = format === "csv" ? "CSV" : "Word";
  const history = relevantHistory(events, view.record.events, view.record.history ?? []);
  const sourceHashes = new Map(view.sources.map(source => [source.path, source.currentSha256]));
  const assertions = events.flatMap(event => chronologyDetails(event).assertions);
  const sourceVersions = [...new Map(assertions.flatMap(item => [item.source, ...("kind" in item.source ? [item.source.transcript] : [])]).map(source => [`${source.path}\0${source.sha256}`, { path: source.path, sha256: source.sha256 }])).values()];
  if (sourceVersions.length > 2000) throw new ApiError(413, "lexorder_chronology_export_sources", "本次出件超过 2000 个来源版本，请缩小导出范围；已有记录保持不变。");
  const warnings = [...new Set(assertions.flatMap(item => [
    ...(sourceHashes.get(item.source.path) !== item.source.sha256 ? [`来源已变化或无法核对：${item.source.path}。此处保留提取时的摘录。`] : []),
    ...(!item.source.complete ? [`材料读取不完整：${item.source.path}。请对照原件核对。`] : []),
    ...("kind" in item.source && sourceHashes.get(item.source.transcript.path) !== item.source.transcript.sha256 ? [`整理稿版本已变化或无法核对：${item.source.transcript.path}。保留该版本通信记录及原件出处。`] : []),
  ]))];
  if (!events.length) warnings.push("本次范围没有条目，已导出空白大事记。待取舍条目可用“导出草稿”一并出件。");
  if (events.some(event => event.decision === "pending")) warnings.push("本次含待取舍条目，已在逐条状态中注明。");
  if (topic?.events.some(event => event.decision === "excluded")) warnings.push("专题中已排除事件未纳入本次出件。");
  if (topic) warnings.push(`本次仅为专题“${topic.scope.name}”，并非全案；专题版本 ${topic.scope.viewRevision}，管理版本 ${topic.scope.managerRevision}。`);
  const matter = await readMatterFacts(workspace.path);
  const createdAt = new Date().toISOString();
  const exportId = randomUUID();
  let bytes: Uint8Array;
  let labelStatus: "written" | "not-written" | "not-applicable" = "not-applicable";
  try {
    // Keep the original Tauri report layout; document restyling is a separate action.
    if (format === "csv") bytes = chronologyCsv(events, view.record.revision, history, locale, view.record.events, topic?.scope);
    else {
      const report = chronologyWordInput(matter, events, view.record.revision, createdAt, warnings, history, locale);
      bytes = await writeChronologyWord(report.title, report.rows, report.options);
    }
  } catch (error) {
    throw new ApiError(422, "lexorder_chronology_word", "大事记未能生成；请核对来源文字格式或减少本次选取的条目，已有文件保持不变。", {
      reason: error instanceof Error ? error.message : "render_failed",
    });
  }
  const containsAi = events.some(event => event.generatedByAi)
    || history.some(entry => [...entry.before, ...entry.after].some(event => event.generatedByAi));
  const contentId = format === "docx" && containsAi ? exportId : null;
  if (format === "docx") { const labeled = markGeneratedDocx(bytes, contentId); bytes = labeled.bytes; labelStatus = ChronologyExportReceiptSchema.shape.labelStatus.parse(labeled.labelStatus); }
  if (labelStatus === "not-written") warnings.push("标识未写入");
  if (bytes.byteLength > 64 * 1024 * 1024) throw new ApiError(413, "lexorder_chronology_export_size", "本次导出超过 64 MiB，请缩小范围；已有文件保留。");
  // Named by date and revision; the receipt keeps the stable export id.
  const extension = format === "csv" ? "csv" : "docx";
  const baseName = `文书/大事记-${compactLocalDate(createdAt)}-第${view.record.revision}版`;
  const temporary = `文书/.大事记-${exportId}.${extension}.tmp`;
  let reference = "";
  let created = false;
  try {
    await mkdir(dirname(resolveWorkspaceFile(workspace, temporary).path), { recursive: true, mode: 0o700 });
    const staging = resolveWorkspaceFile(workspace, temporary);
    const handle = await open(staging.path, "wx", 0o600);
    created = true;
    try { await handle.writeFile(bytes); }
    finally { await handle.close(); }
    // Choosing a free name and taking it must not interleave with another export.
    await withFileWriteLock(resolveWorkspaceFile(workspace, "文书/.大事记命名").path, async () => {
      reference = `${baseName}.${extension}`;
      for (let number = 2; await stat(resolveWorkspaceFile(workspace, reference).path).then(() => true, () => false); number++) {
        reference = `${baseName}-${number}.${extension}`;
      }
      await rename(resolveWorkspaceFile(workspace, temporary).path, resolveWorkspaceFile(workspace, reference).path);
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "lexorder_chronology_export_write", `大事记 ${formatName} 未能写入案件文件夹，请检查权限和可用空间后重试；原材料和历史导出保留。`);
  } finally {
    if (created) {
      try { await rm(resolveWorkspaceFile(workspace, temporary).path, { force: true }); }
      catch { /* Leave an inaccessible temporary file for recovery; preserve the original error. */ }
    }
  }
  const target = resolveWorkspaceFile(workspace, reference);
  const receipt = ChronologyExportReceiptSchema.parse({
    id: exportId, eventIds: events.map(event => event.id),
    ...(topic ? { topicScope: topic.scope } : {}),
    sources: sourceVersions,
    relativePath: target.reference, sha256: createHash("sha256").update(bytes).digest("hex"),
    revision: view.record.revision, createdAt, eventCount: events.length, selection: parsed.data.selection,
    labelStatus, contentId, warnings, format,
  });
  try { await saveChronologyExportReceipt(workspace, receipt); }
  catch { throw new ApiError(503, "lexorder_chronology_export_receipt", `${formatName} 已保存至 ${target.reference}，但导出回执未能保存。请先从本案文件打开已有文书，再检查案件文件夹权限与空间。`, { receipt }); }
  return receipt;
}
