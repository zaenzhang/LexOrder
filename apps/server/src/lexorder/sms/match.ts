import type { WorkspaceInfo } from "../../types.js";
import { readLedgerMatterFacts } from "../ledger/matters.js";
import { normalizeCourtCaseNumber, type ParsedCourtSms } from "./parser.js";

type MatterWorkspace = Pick<WorkspaceInfo, "id" | "name" | "displayName" | "path">;
type MatchSms = Pick<ParsedCourtSms, "caseNumber" | "court">;

export interface SmsMatterCandidate {
  workspaceId: string;
  name: string;
  caseNumber: string;
  court: string;
  exact: boolean;
}

type MatchDetails = { candidates: SmsMatterCandidate[]; notes: string[] };

export type SmsMatterMatch = MatchDetails & (
  | { kind: "matched"; workspaceId: string }
  | { kind: "selection"; workspaceId?: undefined }
);

function normalizedName(value: string): string {
  return value.normalize("NFKC").replace(/\s/gu, "");
}

/** Load the request's authorized workspaces once and reuse their facts across a batch. */
export async function createCourtSmsMatterMatcher(workspaces: readonly MatterWorkspace[]) {
  const loaded = await Promise.all(workspaces.map(async workspace => {
    const workspaceId = workspace.id;
    const name = workspace.displayName?.trim() || workspace.name;
    try {
      const facts = await readLedgerMatterFacts(workspace.path);
      return {
        candidate: { workspaceId, name, caseNumber: facts.caseNumber, court: facts.court },
        caseKey: normalizeCourtCaseNumber(facts.caseNumber), courtKey: normalizedName(facts.court),
      };
    } catch {
      return {
        candidate: { workspaceId, name, caseNumber: "", court: "" },
        note: `无法读取「${name}」的案件信息，请在选择前核对。`,
      };
    }
  }));
  const loadNotes = loaded.flatMap(item => item.note ? [item.note] : []);
  return (sms: MatchSms, preferredWorkspaceId?: string): SmsMatterMatch => {
    const caseNumber = sms.caseNumber && normalizeCourtCaseNumber(sms.caseNumber);
    const court = sms.court && normalizedName(sms.court);
    const ranked = loaded.map(({ candidate, caseKey, courtKey }) => {
      const exact = Boolean(caseNumber && caseNumber === caseKey);
      const rank = Number(exact) * 4 + Number(candidate.workspaceId === preferredWorkspaceId) * 2
        + Number(Boolean(court && court === courtKey));
      return { candidate: { ...candidate, exact }, rank };
    });
    const candidates = ranked.sort((left, right) => right.rank - left.rank
      || left.candidate.name.localeCompare(right.candidate.name, "zh-CN")
      || left.candidate.workspaceId.localeCompare(right.candidate.workspaceId)).map(item => item.candidate);
    const notes = loadNotes.slice();
    const exact = candidates.filter(candidate => candidate.exact);
    // A matter without a court entered does not contradict the SMS; two different court names do.
    // A short form inside the full name ("余杭区人民法院" in "杭州市余杭区人民法院") is the same court.
    const matterCourt = exact.length === 1 ? normalizedName(exact[0].court) : "";
    const contradicts = Boolean(court && matterCourt && !court.includes(matterCourt) && !matterCourt.includes(court));
    if (exact.length === 1 && !contradicts) return { kind: "matched", workspaceId: exact[0].workspaceId, candidates, notes };
    if (contradicts) notes.push("案号相同但法院名称不一致，请核对后选择。");
    else if (!candidates.length) notes.push("当前没有可选案件。");
    else if (exact.length > 1) notes.push("多个案件登记了相同案号，请选择本条短信所属案件。");
    else if (caseNumber) notes.push("未找到相同案号的案件，请从列表选择。");
    else notes.push("短信未提供可唯一匹配的案号，请从列表选择。");
    return { kind: "selection", candidates, notes };
  };
}

export async function matchCourtSms(
  sms: MatchSms,
  workspaces: readonly MatterWorkspace[],
  preferredWorkspaceId?: string,
): Promise<SmsMatterMatch> {
  const match = await createCourtSmsMatterMatcher(workspaces);
  return match(sms, preferredWorkspaceId);
}
