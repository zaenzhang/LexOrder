import type { DeadlineMatterSnapshot, LegalContext, MatterFacts, ServiceRecord } from "../schema.js";
import { ApiError } from "../../errors.js";
import { withFileWriteLocks } from "../../file-write-lock.js";
import type { WorkspaceInfo } from "../../types.js";
import { projectLexorderPath } from "../json-store.js";
import { jurisdictionProvider } from "../jurisdiction-provider.js";
import { readMatterFacts } from "../matter/store.js";
import { listServiceRecords } from "../service-records/store.js";
import { normalizeJurisdictionCode } from "../multi-jurisdiction-schema.js";
import { normalizeCourtCaseNumber } from "../sms/parser.js";

export type DeadlineMatter = Pick<WorkspaceInfo, "id" | "path">;
export type DeadlineMatterSource = { serviceRecordId?: string; sms?: boolean };

/** Keep the case facts stable through calculation or the final native calendar write. */
export async function withDeadlineMatter<T>(workspace: DeadlineMatter, action: () => Promise<T>): Promise<T> {
  const paths = await Promise.all([
    projectLexorderPath(workspace.path, "legal-context.json"),
    projectLexorderPath(workspace.path, "lexorder", "matter-facts.json"),
    projectLexorderPath(workspace.path, "lexorder", "service-records.json"),
  ]);
  return withFileWriteLocks(paths, action);
}

function forumDetails(context: LegalContext): DeadlineMatterSnapshot["forumDetails"] {
  const details = context.forumDetails;
  return !details || details.kind === "court" ? { kind: "court" } : details;
}

export function deadlineMatterSnapshotReader(workspace: DeadlineMatter) {
  let contextRead: Promise<LegalContext> | undefined;
  let factsRead: Promise<MatterFacts> | undefined;
  let recordsRead: Promise<ServiceRecord[]> | undefined;
  return async (source: DeadlineMatterSource = {}): Promise<DeadlineMatterSnapshot> => {
    const context = await (contextRead ??= jurisdictionProvider.forWorkspace(workspace, "procedure").then(scope => scope.context));
    if (!context.forum) throw new ApiError(422, "lexorder_deadline_forum_missing", "本案尚未确认法院地或程序所属地区，请先在案件资料中选择后计算期限。");
    const facts = source.sms ? await (factsRead ??= readMatterFacts(workspace.path)) : undefined;
    const record = source.serviceRecordId ? (await (recordsRead ??= listServiceRecords(workspace.path))).find(item => item.id === source.serviceRecordId) : undefined;
    if (source.serviceRecordId && !record) throw new ApiError(409, "lexorder_deadline_review_required", "原送达记录已不存在，请核对本案送达材料后重新计算。");
    return {
      version: 1, workspaceId: workspace.id, forum: context.forum, forumDetails: forumDetails(context),
      ...(facts ? { smsFacts: { caseNumber: facts.caseNumber, instance: facts.instance } } : {}),
      ...(record ? { serviceRecord: { id: record.id, documentName: record.documentName, method: record.method,
        serviceDate: record.serviceDate ?? null,
        signedDate: !record.serviceDate && ["postal", "direct"].includes(record.method) ? record.signedDate ?? null : null } } : {}),
    };
  };
}

export function readDeadlineMatterSnapshot(workspace: DeadlineMatter, source: DeadlineMatterSource = {}) {
  return deadlineMatterSnapshotReader(workspace)(source);
}

export function assertDeadlineMatterApplies(snapshot: DeadlineMatterSnapshot, jurisdiction: string): void {
  const forum = normalizeJurisdictionCode(snapshot.forum);
  if (forum === "cn-hk") throw new ApiError(422, "lexorder_deadline_forum_unsupported", "香港期限档案当前为占位，不能使用其他地区的规则计算本案期限。");
  if (forum !== normalizeJurisdictionCode(jurisdiction)) throw new ApiError(422, "lexorder_deadline_forum_mismatch",
    `本案程序地区为 ${snapshot.forum}，所选期限规则适用于 ${jurisdiction}。请核对本案程序和规则，比较法或常用办案地区不会改变其适用性。`);
}

export function assertDeadlineProcedure(snapshot: DeadlineMatterSnapshot, institutionalRuleId?: string): void {
  const details = snapshot.forumDetails;
  if (institutionalRuleId) {
    const institution = institutionalRuleId.split("-")[0];
    if (details?.kind !== "arbitration-institution" || !details.institutionId || details.institutionId.toLowerCase() !== institution
      || !details.rulesId || !institutionalRuleId.startsWith(details.rulesId + "-")) {
      throw new ApiError(422, "lexorder_deadline_institution_mismatch", "所选机构期限与本案已确认的仲裁机构、规则版本不一致，请先核对受理机关和适用规则。");
    }
  } else if (details?.kind === "arbitration-institution") {
    throw new ApiError(422, "lexorder_deadline_procedure_mismatch", "本案登记为机构程序，所选法院程序规则不能据此执行。请核对受理机关及本次期限规则。");
  }
}

const claimPeriods = new Set([
  "civil-limitation-3y", "civil-longest-protection-20y", "labor-arbitration-limitation-1y",
  "labor-wages-after-termination-1y", "civil-presuit-preservation-30d",
]);
const institutionActions = new Set(["labor-arbitration-defense-10d", "arbitration-award-correction-30d"]);
const commercialInstitutions = new Set(["cietac", "bac", "shiac", "scia"]);

/** Action routing follows the shipped rule's stated recipient; it adds no period calculation. */
export function assertCnDeadlineProcedure(snapshot: DeadlineMatterSnapshot, ruleId: string, institutionalCalendar: boolean): void {
  if (institutionalCalendar) return assertDeadlineProcedure(snapshot, ruleId);
  if (claimPeriods.has(ruleId)) return;
  const details = snapshot.forumDetails;
  if (institutionActions.has(ruleId)) {
    if (details?.kind !== "arbitration-institution" || !details.institutionId && !details.institutionName) {
      throw new ApiError(422, "lexorder_deadline_procedure_facts_missing", "此规则向仲裁机构或仲裁庭办理，请先确认本案的机构程序和受理机构。", { missingFacts: ["机构程序", "受理机构"] });
    }
    const commercial = commercialInstitutions.has(details.institutionId ?? "");
    const labor = /劳动|人事/u.test(details.institutionName ?? "");
    if (ruleId === "labor-arbitration-defense-10d" && (commercial || !labor)
      || ruleId === "arbitration-award-correction-30d" && !commercial) {
      throw new ApiError(422, "lexorder_deadline_procedure_facts_missing", "当前机构资料不能确认该劳动或商事仲裁动作的适用范围，请先核对受理机构及文书。", { missingFacts: ["与本次动作对应的受理机构"] });
    }
    return;
  }
  if (ruleId === "admin-reconsideration-application-60d") {
    throw new ApiError(422, "lexorder_deadline_procedure_facts_missing", "本案程序字段尚不能记录并确认行政复议机关及本次复议程序。可查看原规则，确认办理机关后人工核算或登记。", { missingFacts: ["行政复议机关", "本次复议程序"] });
  }
  if (details?.kind === "arbitration-institution") {
    throw new ApiError(422, "lexorder_deadline_procedure_facts_missing", "此规则属于法院诉讼或撤裁、执行等法院救济，本案当前登记为机构程序。请先确认本次法院程序和受理法院。", { missingFacts: ["本次法院程序", "受理法院"] });
  }
  assertDeadlineProcedure(snapshot);
}

export function assertSmsDeadlineFacts(snapshot: DeadlineMatterSnapshot, ruleId: string | undefined): void {
  if (!snapshot.smsFacts) return;
  const instance = snapshot.smsFacts.instance.normalize("NFKC").trim();
  const civilCase = /民初\d+号$/.test(normalizeCourtCaseNumber(snapshot.smsFacts.caseNumber) ?? "");
  const firstInstance = instance ? /^(?:民事)?(?:一审|第一审)$/.test(instance) : civilCase;
  const name = snapshot.serviceRecord?.documentName ?? "";
  const judgment = /^民事(?:一审)?判决书$/u.test(name) || (civilCase || /民事/.test(instance)) && name === "判决书";
  const complaint = /^(?:民事)?起诉状副本$/u.test(name) && (civilCase || name.startsWith("民事"));
  const matched = ruleId === "civil-judgment-appeal-15d" && judgment || ruleId === "civil-defense-15d" && complaint;
  const document = ruleId === "civil-judgment-appeal-15d" ? /判决书$/u.test(name) : /起诉状副本$/u.test(name);
  const missingFacts = [
    ...(!firstInstance || !matched && document ? ["案件信息中的审级须为民事一审，或案号为“民初”案号"] : []),
    ...(document ? [] : [`送达文书须为起诉状副本或民事一审判决书，本条送达记录为“${name || "未填写"}”`]),
  ];
  if (missingFacts.length) {
    throw new ApiError(422, "lexorder_deadline_sms_facts", `短信期限暂时无法自动计算：${missingFacts.join("；")}。请在案件信息或送达记录中更正后重新计算。`, { missingFacts });
  }
}

export async function assertDeadlineSnapshotCurrent(
  workspace: DeadlineMatter, snapshot: DeadlineMatterSnapshot | undefined,
  readCurrent = deadlineMatterSnapshotReader(workspace),
): Promise<void> {
  if (!snapshot) throw new ApiError(409, "lexorder_deadline_review_required", "此候选未保存案件事实快照，请核对触发日期并重新计算后登记。");
  if (snapshot.workspaceId !== workspace.id) throw new ApiError(409, "lexorder_deadline_review_required", "期限回执属于另一案件，请在当前案件重新计算。");
  let current: DeadlineMatterSnapshot;
  try { current = await readCurrent({ serviceRecordId: snapshot.serviceRecord?.id, sms: !!snapshot.smsFacts }); }
  catch (error) {
    if (!(error instanceof ApiError)) throw error;
    throw new ApiError(409, "lexorder_deadline_review_required", error.message);
  }
  if (JSON.stringify(current) !== JSON.stringify(snapshot)) throw new ApiError(409, "lexorder_deadline_review_required",
    "本案程序、机构或送达事实已改变，请核对当前事实并重新计算后登记。原回执和已登记日历保留。");
}
