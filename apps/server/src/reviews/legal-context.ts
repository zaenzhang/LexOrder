import type { ReviewColumn, ReviewLegalContextSnapshot } from "./schema.js";
import type { WorkspaceInfo } from "../types.js";
import { jurisdictionProvider } from "../lexorder/jurisdiction-provider.js";
import { jurisdictionLabel } from "../lexorder/multi-jurisdiction-schema.js";
import { contentApplicabilityScopes } from "../content-applicability.js";
import type { ContentApplicabilityValue } from "@legalwork/types/content-applicability";

export async function captureReviewLegalContext(workspace: WorkspaceInfo): Promise<ReviewLegalContextSnapshot> {
  const scope = await jurisdictionProvider.forWorkspace(workspace, "governing-law");
  const context = scope.context;
  return { version: 1, source: "case-legal-context", workspaceId: workspace.id, capturedAt: new Date().toISOString(),
    contextUpdatedAt: context.history.at(-1)?.at ?? null, forum: context.forum, forumDetails: context.forumDetails ?? null,
    governingLaw: context.governingLaw, comparative: context.comparative, asOf: context.asOf,
    resourceScope: jurisdictionProvider.snapshot(scope) };
}

export const REVIEW_CONTEXT_BOUNDARY = "Matter legal context is recorded case data, separate from document evidence. Unset values are pending confirmation; an absent snapshot is not recorded. Do not infer the case jurisdiction, governing law, enforceability or legal validity from language, keywords, a source country, or a governing-law clause extracted from the document. Do not use the matter context to fill missing contract terms, keywords or answers. Extract the document's chosen law as source wording only. Comparative law is a research scope, not the case's governing law. A prompt's law-specific sources can differ from the matter; preserve that distinction and continue document extraction without silently applying those sources as the matter's law. If legal judgment also needs an unrecorded procedure type, rules version or trigger fact, leave it pending confirmation, without guessing from keywords. Unknown legal context does not block mechanical or source-text extraction.";

export function reviewContextInput(snapshot: ReviewLegalContextSnapshot | undefined, column: ReviewColumn) {
  const sourceCodes = contentApplicabilityScopes(column.applicability ?? []).flatMap(scope => scope.codes);
  return { recordedMatter: snapshot ?? null, missingValues: "Pending confirmation / 待确认", missingSnapshot: "Not recorded / 未记录",
    promptApplicability: column.applicability ?? null,
    sourceScopeNotice: sourceCodes.some(code => !snapshot?.governingLaw.includes(code))
      ? "Prompt-source legal references differ from, or are not confirmed as, the recorded matter governing law. Show both scopes; do not silently apply the prompt-source law or block source extraction."
      : "Prompt-source scope is separate from the matter. Missing source scope is not recorded; it cannot establish applicable law.",
    boundary: REVIEW_CONTEXT_BOUNDARY };
}

const label = (code: string) => `${jurisdictionLabel(code)} (${code})`;
export function reviewPromptScopeText(scope: ContentApplicabilityValue | null | undefined): string {
  const values = contentApplicabilityScopes(scope ?? []);
  return values.length ? values.map(value => value.kind === "general" ? "General / 通用文档提取或初筛" : value.kind === "unspecified" ? "Not recorded / 未记录，待确认" : value.codes.map(label).join("、")).join("；") : "Not recorded / 未记录，待确认";
}

/** A readable document block accompanies the machine-readable execution receipts. */
export function reviewContextText(snapshot: ReviewLegalContextSnapshot | undefined): string {
  if (!snapshot) return "Matter legal context / 本案法域：Not recorded / 未记录。No current values have been backfilled / 未补写当前值。";
  const pending = "Pending confirmation / 待确认";
  const list = (values: string[]) => values.length ? values.map(label).join("、") : pending;
  const clean = (value: string | undefined) => value?.replace(/[\r\n]+/gu, " ") || pending;
  const institution = snapshot.forumDetails?.kind === "court" ? "Court / 法院"
    : snapshot.forumDetails?.kind === "arbitration-institution" ? ["Arbitration institution / 仲裁机构", `名称：${clean(snapshot.forumDetails.institutionName)}`,
      `规则：${clean(snapshot.forumDetails.rulesId)}`, `规则版本：${clean(snapshot.forumDetails.rulesVersion)}`].join("；") : pending;
  return ["Matter legal context / 本案法域（执行时记录）",
    `Forum / 法院地：${snapshot.forum ? label(snapshot.forum) : pending}`,
    `Forum details / 受理机关：${institution}`,
    `Governing law / 准据法：${list(snapshot.governingLaw)}`,
    `Comparative law / 比较法：${list(snapshot.comparative)}`,
    `As of / 法律基准日：${snapshot.asOf ?? pending}`,
    `Captured at / 快照时间：${snapshot.capturedAt}`,
    "合同所选法和关键词只作原文提取；不据此推断本案法域或效力，不用本案记录补足文件缺项。",
    "法律判断仍缺程序类型、规则版本或触发事实时保留待确认；未知上下文不阻止机械处理或原文提取。",
  ].join("\n");
}

export function reviewExecutionContexts(review: { legalContext?: ReviewLegalContextSnapshot; cells: Array<{ result: { legalContext?: ReviewLegalContextSnapshot } | null }> }) {
  const snapshots = new Map<string, ReviewLegalContextSnapshot | null>();
  const results = review.cells.flatMap(cell => cell.result ? [cell.result.legalContext ?? null] : []);
  for (const snapshot of results) snapshots.set(JSON.stringify(snapshot), snapshot);
  return [...snapshots.values()];
}
