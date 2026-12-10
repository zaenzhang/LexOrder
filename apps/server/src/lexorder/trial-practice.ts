import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import type { TrialPracticeProgress, TrialPracticeReference, TrialPracticeStep, TrialPracticeStepId } from "@legalwork/types/lexorder-trial-practice";
import { calendarStore } from "../calendar/store.js";
import { ApiError } from "../errors.js";
import { resolveWorkspaceFile } from "../project-storage-paths.js";
import type { ServerConfig, WorkspaceInfo } from "../types.js";
import { listCiteCheckReports } from "./cite-check/service.js";
import { reviewCandidateStates } from "./deadlines/candidates.js";
import { listDocumentDrafts } from "./drafting/service.js";
import { evidenceExportNames } from "./evidence/bundle-map.js";
import { readEvidenceView } from "./evidence/store.js";
import { isMissingFile } from "./json-store.js";
import { listServiceRecords } from "./service-records/store.js";
import { parseSingleCourtSms } from "./sms/parser.js";
import { listCourtSms, listCourtSmsCandidates } from "./sms/suggestions.js";
import { assertTrialWorkspace } from "./trial-case.js";

export const trialSmsText = "【合成演练法院】（2026）合成民初0001号，现向你直接送达民事判决书，请查收。此为合成演练短信，实际送达日期请核对送达回证。";
export const trialServiceDate = "2026-12-07";
const originals = ["01-设备买卖合同（合成）.pdf", "02-三次付款记录（合成）.pdf", "03-货物签收单（合成）.pdf", "04-业务聊天记录（合成）.png", "05-交付现场示意（合成）.png"];
const procedure = ["06-民事判决书（合成）.pdf", "07-送达回证（合成）.pdf"];
type FileSnapshot = { path: string; sha256: string };

export async function readTrialPractice(config: ServerConfig, workspace: WorkspaceInfo): Promise<TrialPracticeProgress> {
  await assertTrialWorkspace(config, workspace);
  const snapshots = new Map<string, Promise<FileSnapshot | null>>();
  const exists = async (path: string) => {
    try { return (await stat(resolveWorkspaceFile(workspace, path).path)).isFile(); }
    catch (error) { if (isMissingFile(error)) return false; throw error; }
  };
  const snapshot = (path: string) => {
    const saved = snapshots.get(path); if (saved) return saved;
    const pending = (async () => {
      const file = resolveWorkspaceFile(workspace, path);
      const info = await stat(file.path).catch((error: unknown) => { if (!isMissingFile(error)) throw error; return null; });
      if (!info?.isFile()) return null;
      if (info.size > 64 * 1024 * 1024) throw new ApiError(413, "lexorder_trial_document_size", "当前文书过大，请从项目文件打开并分卷核对。");
      const bytes = await readFile(file.path);
      return { path: file.reference, sha256: createHash("sha256").update(bytes).digest("hex") };
    })();
    snapshots.set(path, pending); return pending;
  };
  const inputs = async (names: string[]) => Promise.all(names.map(async name => ({ path: "材料/" + name, label: name, available: await exists("材料/" + name) })));
  const [evidenceFiles, procedureFiles] = await Promise.all([inputs(originals), inputs(procedure)]);
  const step = (id: TrialPracticeStepId, files: TrialPracticeStep["sourceFiles"] = []): TrialPracticeStep =>
    ({ id, status: "not-started", message: "尚未取得这项练习的实际结果。", sourceFiles: files, results: [] });
  const guard = async (value: TrialPracticeStep, work: () => Promise<void>) => {
    try { await work(); }
    catch (error) { value.status = "unavailable"; value.message = error instanceof ApiError ? error.message : "该项记录暂时无法读取。已有材料和历史结果保留，请恢复记录后刷新。"; }
    return value;
  };
  const evidence = step("evidence", evidenceFiles), draft = step("draft", evidenceFiles.slice(0, 3)), cite = step("cite");
  const sms = step("sms", procedureFiles), deadline = step("deadline", procedureFiles);
  sms.smsText = trialSmsText; deadline.smsText = trialSmsText;

  await guard(evidence, async () => {
    const view = await readEvidenceView(workspace), map = view.latestBundle;
    if (!map) { evidence.message = "按清单核对五份材料，导出同一批次的 Word 目录、Excel 目录和 PDF 合订本。无需模型或 Office。"; return; }
    const files = [[map.catalogPath, evidenceExportNames.word], [map.pdfPath, evidenceExportNames.pdf], [map.excelPath, evidenceExportNames.excel]];
    // One export folder directly under 证据导出 holds the page map and all three files.
    const folder = resolveWorkspaceFile(workspace, map.mapPath).relativePath.slice(0, -evidenceExportNames.map.length - 1);
    const present = await Promise.all(files.map(async ([path, label]) => {
      if (!path || !label) return false;
      const file = resolveWorkspaceFile(workspace, path);
      const available = await exists(path);
      if (available) evidence.results.push({ kind: "file", label, path: file.reference, exportId: map.exportId });
      return /^证据导出\/[^/]+$/u.test(folder) && file.relativePath === `${folder}/${label}` && available;
    }));
    const current = map.listRevision === view.list.revision && view.sources.every(source => source.status === "current");
    evidence.status = present.every(Boolean) && current ? "done" : "needs-review";
    evidence.message = evidence.status === "done" ? `已保存同批次 ${map.pageCount} 页合订本及目录，可分别打开核对。保存在 ${folder}。`
      : "已有导出，但清单、源材料或输出文件已变化。可重开保留的结果；核对后重新生成同一批次目录与合订本。";
  });

  let currentDraft: FileSnapshot | null = null;
  await guard(draft, async () => {
    const latest = (await listDocumentDrafts(workspace))[0];
    if (!latest) { draft.message = "按实际材料填写文书模板并保存草稿；手工填表可直接出件，使用助手起草时再配置模型。"; return; }
    currentDraft = await snapshot(latest.result.relativePath);
    draft.status = currentDraft ? "done" : "needs-review";
    draft.message = currentDraft ? currentDraft.sha256 === latest.result.sha256 ? "草稿已经实际保存。可打开阅读，再核对这一保存版本的引文。"
      : "草稿已保存且有后续修改。继续核引时使用当前保存版本，原生成记录仍保留。" : "已有草稿收据，但原文件已移除。请从文书目录恢复文件，或明确生成新的草稿。";
    if (currentDraft) draft.results.push({ kind: "file", label: "打开当前草稿", ...currentDraft });
  });

  await guard(cite, async () => {
    const reports = (await listCiteCheckReports(workspace)).filter(report => report.status !== "unchecked" && report.inputSnapshot)
      .sort((a, b) => a.status === "unchecked" || b.status === "unchecked" ? 0 : b.checkedAt.localeCompare(a.checkedAt));
    const target = currentDraft;
    if (target) cite.results.push({ kind: "file", label: "查看待核对的保存稿", ...target });
    let completed = false;
    for (const report of reports) {
      if (report.status === "unchecked" || !report.inputSnapshot) continue;
      const input = report.inputSnapshot;
      const file = input.source.kind === "project_file" ? await snapshot(input.source.path) : null;
      const matches = file?.sha256 === input.sha256 && (!target || file.path === target.path && file.sha256 === target.sha256);
      const reference: TrialPracticeReference = { kind: "cite-report", label: matches ? "打开本版核引报告" : "重开已有核引报告",
        sessionId: input.sessionId, reportId: report.id, inputSha256: input.sha256,
        ...(input.source.kind === "project_file" ? { documentPath: input.source.path } : {}) };
      if (!cite.results.some(result => result.kind === "cite-report")) cite.results.push(reference);
      if (!matches) continue;
      cite.results = [...cite.results.filter(result => result.kind !== "cite-report"), reference];
      cite.status = "done"; cite.message = report.status === "no_references" ? "已核对这一保存版本，但没有识别到引文。请阅读报告并自行判断材料是否完整。"
        : "报告已绑定本案、会话和当前保存版本。核对执行完成；引文是否适用仍由律师逐项判断。";
      completed = true; break;
    }
    if (!completed) {
      cite.status = reports.length ? "needs-review" : "not-started";
      cite.message = reports.length ? "已有报告覆盖其他文书、旧版本或宿主正文快照。可重开历史；请对本次选定的保存版本重新核引。"
        : "选择本案会话，核对已保存文书并保留输入版本。仅复制文字或读取宿主正文，不作为磁盘文书的同版证明。";
    }
  });

  try {
    const sourceId = parseSingleCourtSms(trialSmsText).sourceId;
    const [messages, candidates, records] = await Promise.all([listCourtSms(workspace), listCourtSmsCandidates(workspace), listServiceRecords(workspace.path)]);
    const message = messages.find(value => value.sms.sourceId === sourceId);
    const candidate = candidates.filter(value => value.sourceIds.includes(sourceId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    const record = records.find(value => value.id === candidate?.serviceRecordId);
    if (message) {
      const reference: TrialPracticeReference = { kind: "sms", label: "继续核对原短信", smsId: sourceId, ...(candidate ? { candidateId: candidate.id } : {}) };
      sms.results.push(reference); deadline.results.push(reference);
      const reviewed = candidate && candidate.version > 1 && candidate.deadlineCandidate && record?.method === "direct" && record.serviceDate === trialServiceDate && procedureFiles.every(file => file.available);
      sms.status = reviewed ? "done" : "needs-review";
      sms.message = reviewed ? "原短信已归本案，送达日期已补入送达记录并显式重新计算。请继续核对登记结果。"
        : "短信没有实际送达日期。请先阅读合成判决与送达回证，保存送达记录的直接送达日，再根据已核实记录重新计算；勾选确认不能补出日期。";
      if (candidate?.deadlineCandidate) {
        const store = await calendarStore(config);
        const [checked] = await reviewCandidateStates(workspace.path, workspace.id, [candidate.deadlineCandidate], store);
        let registered = false;
        if (candidate.calendarItemId && candidate.state === "registered") {
          try {
            const item = store.get(workspace.id, candidate.calendarItemId);
            if (reviewed && !item.deletedAt && item.status === "active" && item.kind === "deadline" && item.start && item.start.slice(0, 10) === candidate.date?.slice(0, 10) && checked && !checked.reviewRequired) {
              registered = true;
            }
            if (!item.deletedAt && item.start) deadline.results.push({ kind: "calendar", label: registered ? "打开本案已登记期限" : "重开原登记（需复核）", itemId: item.id,
                smsId: sourceId, candidateId: candidate.id, date: item.start, timeZone: item.timeZone });
          } catch (error) { if (!(error instanceof ApiError) || error.status !== 404) throw error; }
        }
        deadline.status = registered ? "done" : "needs-review";
        deadline.message = registered ? "服务端已给本案返回实际日历项编号。可重开日历项，原短信与计算依据保留。"
          : !reviewed ? "送达日期或材料尚未与演练回证核对一致。已有候选和登记保留，请先核对事实。"
            : checked?.reviewReason || "候选已生成，仍须核对送达事实与规则后点击登记。旧项缺失、取消或内容已变化时不能视为本次登记完成。";
      } else {
        deadline.status = "needs-review"; deadline.message = "尚无可登记的本案期限候选。先保存并核实实际送达日期，再重新计算。";
      }
    } else {
      sms.message = "打开演练短信，确认归属本案，再对照判决和送达回证补齐实际日期；原短信缺日期应保持待核。";
      deadline.message = "独立进入本案送达与期限面板，按实际候选、已核实事实与计算回执登记。没有日历项编号不记为完成。";
    }
  } catch (error) {
    for (const value of [sms, deadline]) { value.status = "unavailable"; value.message = error instanceof ApiError ? error.message : "送达或日历记录暂不可读，已有候选和回执保留，请恢复后刷新。"; }
  }
  return { workspaceId: workspace.id, name: workspace.displayName || workspace.name, synthetic: true, checkedAt: new Date().toISOString(),
    steps: [evidence, draft, cite, sms, deadline], notes: ["练习状态独立于律师任务；只按实际文件、输入版本和日历回执更新。", "所有随包原件均为合成材料。模型、真实 OCR、WPS/Word 宿主和外部投递按各自实际配置使用。"] };
}
