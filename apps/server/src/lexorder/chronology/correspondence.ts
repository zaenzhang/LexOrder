import { createHash } from "node:crypto";
import { open } from "node:fs/promises";
import { ApiError } from "../../errors.js";
import { resolveWorkspaceFile, type WorkspaceRoots } from "../../project-storage-paths.js";
import { readCorrespondenceImport } from "../mail/materials.js";
import type { CorrespondenceImportResult } from "../mail/schema.js";
import { chronologyDetails, type ChronologyDocument, type ChronologyEvent } from "./schema.js";

const transcriptPath = /^(?:微信导入|邮件导入)\/((?:wechat|mail)-[a-f0-9]{64})\/整理稿（草稿）\.(?:md|html|pdf)$/u;
const maxFileBytes = 64 * 1024 * 1024;
const timeWarning = "此条记录的是通信发言或邮件内容。消息时间不证明内容所述交付、送达或其他事实发生于该日；仍需律师对照原件核对。";

function messageDay(instant: string, raw: string, mail: boolean): string {
  // Mail's stored instant is UTC; retain the explicit source header's day rather than silently shifting it.
  const offset = mail ? /([+-])(\d{2})(\d{2})(?:\s*\([^\r\n]*\))?\s*$/u.exec(raw) : null;
  if (!offset) return instant.slice(0, 10);
  const minutes = (offset[1] === "-" ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3]));
  return new Date(Date.parse(instant) + minutes * 60_000).toISOString().slice(0, 10);
}

/** A chat time without a zone is no instant, but the day it shows is still what the record says. */
function writtenDay(raw: string): string | undefined {
  const match = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?=[ T]|$)/u.exec(raw.trim());
  if (!match) return undefined;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : undefined;
}

/** Recognize only our indexed transcript paths. An unavailable or edited batch must never fall through to date scanning. */
export function correspondenceChronologyReader(workspace: WorkspaceRoots, signal: AbortSignal, budget: { remaining: number }) {
  const hashes = new Map<string, { sha256: string; byteLength: number }>();
  async function verify(file: { path: string; sha256: string; byteLength: number }) {
    const location = resolveWorkspaceFile(workspace, file.path);
    let current = hashes.get(location.path);
    if (!current) {
      const handle = await open(location.path, "r").catch(() => {
        throw new ApiError(409, "lexorder_chronology_correspondence_source", `通信来源缺失或无法读取：${file.path}。请核对该版本原件，已有事件和导出保留。`);
      });
      try {
        const before = await handle.stat();
        if (!before.isFile() || before.size > maxFileBytes || before.size > budget.remaining) {
          throw new ApiError(413, "lexorder_chronology_correspondence_size", "通信材料超过读取预算（单份 64 MiB、合计 256 MiB），请分批选择。");
        }
        let length = 0;
        const hash = createHash("sha256");
        for await (const chunk of handle.createReadStream({ autoClose: false })) {
          signal.throwIfAborted();
          const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          length += bytes.length;
          if (length > maxFileBytes || length > budget.remaining) throw new ApiError(413, "lexorder_chronology_correspondence_size", "通信材料在读取时超过预算，请保存完成后重试。");
          hash.update(bytes);
        }
        budget.remaining -= length;
        const after = await handle.stat();
        if (length !== after.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) {
          throw new ApiError(409, "lexorder_chronology_correspondence_source", "通信来源正在变化，请保存完成后重试；已有事件和导出保留。");
        }
        current = { sha256: hash.digest("hex"), byteLength: length };
        hashes.set(location.path, current);
      } finally { await handle.close(); }
    }
    if (current.sha256 !== file.sha256 || current.byteLength !== file.byteLength) {
      throw new ApiError(409, "lexorder_chronology_correspondence_source", `通信来源与导入时版本不符：${file.path}。未把修改后的整理稿当作原记录；请核对原件并重新导入，已有事件和导出保留。`);
    }
  }

  return async (path: string, extractedAt: string): Promise<{ events: ChronologyEvent[]; document: ChronologyDocument } | null> => {
    const matched = transcriptPath.exec(path);
    if (!matched) return null;
    const imported = await readCorrespondenceImport(workspace, matched[1]);
    const transcript = imported.generatedFiles.find(file => file.path === path);
    if (!transcript || ![imported.transcriptPath, imported.htmlPath, imported.transcriptPdfPath].includes(path)) {
      throw new ApiError(409, "lexorder_chronology_correspondence_source", "整理稿不属于这次通信导入的已保存版本，请核对来源清单。");
    }
    await verify(transcript);
    const originals = new Map(imported.originals.map(original => [original.path, original]));
    const records = new Map(imported.records.map(record => [record.id + ":chronology", record]));
    const events: ChronologyEvent[] = [];
    for (const candidate of imported.chronologyCandidates) {
      signal.throwIfAborted();
      const record = records.get(candidate.id);
      if (!record) throw new ApiError(409, "lexorder_chronology_correspondence_source", "通信候选找不到对应记录，请核对来源清单；已有事件和导出保留。");
      if (record.extraction === "unread" || record.needsOcr) continue;
      if (candidate.excerpt !== record.text.slice(0, 4000) || JSON.stringify(candidate.source) !== JSON.stringify(record.source)) {
        throw new ApiError(409, "lexorder_chronology_correspondence_source", "通信候选与已保存的逐条记录不一致，请核对来源清单；已有事件和导出保留。");
      }
      if (!candidate.excerpt.trim()) continue;
      const original = originals.get(candidate.source.path);
      if (!original || original.sha256 !== candidate.source.sha256) {
        throw new ApiError(409, "lexorder_chronology_correspondence_source", "通信候选缺少对应版本的原件，请核对来源清单；已有事件和导出保留。");
      }
      await verify(original);
      events.push(correspondenceEvent(imported, candidate, { ...record, extraction: record.extraction }, transcript, extractedAt));
      if (events.length > 2000) throw new ApiError(413, "lexorder_chronology_count", "通信记录超过 2000 条候选，请拆分材料后再加入时间线。");
    }
    const unread = imported.records.filter(record => record.needsOcr || record.extraction === "unread").length;
    return { events, document: { path, sha256: transcript.sha256, extractedAt, status: unread ? "partial" : "complete", eventCount: events.length,
      notes: ["已从该版本通信记录加入发言／邮件候选，未扫描整理稿的生成时间等技术字段。", timeWarning,
        ...(unread ? [`另有 ${unread} 条原图记录尚无可用转录，未生成事件；配置 OCR 后可从既有导入记录重试。`] : [])] } };
  };
}

function correspondenceEvent(imported: CorrespondenceImportResult,
  candidate: CorrespondenceImportResult["chronologyCandidates"][number],
  record: { id: string; text: string; extraction: Exclude<CorrespondenceImportResult["records"][number]["extraction"], "unread"> },
  transcript: { path: string; sha256: string }, extractedAt: string): ChronologyEvent {
  const id = createHash("sha256").update(JSON.stringify(["correspondence-record-v1", candidate.source, candidate.excerpt,
    candidate.occurredAt, candidate.occurredAtText, candidate.speaker, record.extraction])).digest("hex");
  const dateText = (candidate.occurredAtText.trim() || candidate.occurredAt || "消息时间未提供").slice(0, 500);
  const written = candidate.occurredAt ? undefined : writtenDay(candidate.occurredAtText);
  const date: ChronologyEvent["date"] = candidate.occurredAt
    ? { precision: "day", start: messageDay(candidate.occurredAt, candidate.occurredAtText, imported.kind === "mail"), end: null, text: dateText }
    : written ? { precision: "day", start: written, end: null, text: dateText }
      : { precision: "unknown", start: null, end: null, text: dateText };
  const event: ChronologyEvent = {
    id, date, event: `${imported.kind === "mail" ? "邮件记录" : "发言记录"}（${(candidate.speaker || "发言人待核").slice(0, 200)}）：${candidate.excerpt}`,
    source: { ...candidate.source, kind: "correspondence", page: candidate.source.page ?? null, importId: imported.importId,
      recordId: record.id, transcript: { path: transcript.path, sha256: transcript.sha256 },
      quote: candidate.excerpt, extraction: record.extraction, complete: record.text.length <= candidate.excerpt.length },
    decision: "pending", note: [timeWarning, ...candidate.notes, ...(written ? ["日期按原文所写记录，未作时区换算。"] : [])].join("\n").slice(0, 4000), extractedAt, reviewedAt: null, generatedByAi: false,
  };
  event.details = { ...chronologyDetails(event), nature: "statement", eventType: "communication",
    actors: candidate.speaker?.trim() ? [candidate.speaker.trim().slice(0, 200)] : [],
    assertions: [{ id, source: event.source, date, nature: "statement", basis: candidate.occurredAt || written ? "stated" : "unknown", note: timeWarning }] };
  return event;
}
