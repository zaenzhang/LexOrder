import { z } from "zod";
import { EvidenceItemSchema, type EvidenceItem } from "./lexorder-evidence.js";

export const CLAIM_EVIDENCE_MAX_REQUEST_BYTES = 4 * 1024 * 1024;
const id = z.string().trim().min(1, "编号不能为空。").max(200, "编号不能超过 200 个字符。");
const revision = z.int().nonnegative();
const originalPage = z.number().int("原件页码须为整数。").positive("原件页码须大于零。")
  .max(Number.MAX_SAFE_INTEGER, "原件页码超出可记录范围。").nullable();

export const EvidenceClaimSchema = z.strictObject({
  id,
  statement: z.string().trim().min(1, "请填写主张内容。").max(12000, "一项主张最多填写 12000 个字符。"),
});
export type EvidenceClaim = z.infer<typeof EvidenceClaimSchema>;

/** These are original-file pages, never the page numbers of a generated bundle. */
export const ClaimEvidenceLocatorSchema = z.strictObject({
  pageStart: originalPage,
  pageEnd: originalPage,
  paragraph: z.string().trim().max(2000, "原件段落说明最多填写 2000 个字符。"),
}).superRefine((locator, context) => {
  if (locator.pageEnd !== null && (locator.pageStart === null || locator.pageEnd < locator.pageStart)) {
    context.addIssue({ code: "custom", path: ["pageEnd"], message: "原件结束页不能早于起始页；请先填写起始页。" });
  }
});
export type ClaimEvidenceLocator = z.infer<typeof ClaimEvidenceLocatorSchema>;

const relationFields = {
  id,
  claimId: id,
  evidenceId: id,
  purpose: z.string().trim().max(12000, "一条证明目的最多填写 12000 个字符。"),
  locator: ClaimEvidenceLocatorSchema,
};
export const ClaimEvidenceRelationInputSchema = z.strictObject(relationFields);
export type ClaimEvidenceRelationInput = z.infer<typeof ClaimEvidenceRelationInputSchema>;

export const ClaimEvidenceRelationSchema = z.strictObject({
  ...relationFields,
  // Keep the original label and path if a catalog entry is later removed or repointed.
  evidenceSnapshot: EvidenceItemSchema.pick({ name: true, path: true }).extend({ sha256: z.string().regex(/^[a-f0-9]{64}$/).optional() }),
});
export type ClaimEvidenceRelation = z.infer<typeof ClaimEvidenceRelationSchema>;

function validateRelations(
  value: { claims: EvidenceClaim[]; relations: ClaimEvidenceRelationInput[] },
  context: z.RefinementCtx,
) {
  const claims = new Set<string>();
  for (const [index, claim] of value.claims.entries()) {
    if (claims.has(claim.id)) context.addIssue({ code: "custom", path: ["claims", index, "id"], message: "主张编号不能重复。" });
    claims.add(claim.id);
  }
  const relations = new Set<string>();
  for (const [index, relation] of value.relations.entries()) {
    if (relations.has(relation.id)) context.addIssue({ code: "custom", path: ["relations", index, "id"], message: "关系编号不能重复。" });
    if (!claims.has(relation.claimId)) context.addIssue({ code: "custom", path: ["relations", index, "claimId"], message: "每条关系须指向本表中的主张。" });
    relations.add(relation.id);
  }
}

export const ClaimEvidenceWriteSchema = z.strictObject({
  revision,
  evidenceRevision: revision,
  claims: z.array(EvidenceClaimSchema).max(2000, "一张关系表最多保存 2000 项主张。"),
  relations: z.array(ClaimEvidenceRelationInputSchema).max(10000, "一张关系表最多保存 10000 条关系。"),
}).superRefine(validateRelations);
export type ClaimEvidenceWrite = z.infer<typeof ClaimEvidenceWriteSchema>;

export const ClaimEvidenceTableSchema = z.strictObject({
  version: z.literal(1),
  status: z.literal("draft"),
  revision,
  updatedAt: z.union([z.literal(""), z.iso.datetime()]),
  claims: z.array(EvidenceClaimSchema).max(2000, "一张关系表最多保存 2000 项主张。"),
  relations: z.array(ClaimEvidenceRelationSchema).max(10000, "一张关系表最多保存 10000 条关系。"),
}).superRefine(validateRelations);
export type ClaimEvidenceTable = z.infer<typeof ClaimEvidenceTableSchema>;

export const ClaimEvidenceViewSchema = z.strictObject({
  table: ClaimEvidenceTableSchema,
  evidenceRevision: revision,
  evidence: z.array(EvidenceItemSchema),
});
export type ClaimEvidenceView = z.infer<typeof ClaimEvidenceViewSchema>;

export const ClaimEvidenceToolInputSchema = z.strictObject({
  update: ClaimEvidenceWriteSchema.optional().describe(
    "不填则读取。保存时使用读取结果的 table.revision 和 evidenceRevision，完整替换 claims、relations；未填写原件页码用 null，不能推算或用合订本页码替代。",
  ),
});

export type ClaimEvidenceLinkedRow = {
  claim: EvidenceClaim;
  relation: ClaimEvidenceRelation;
  evidence: EvidenceItem | null;
  evidenceStatus: "current" | "removed" | "replaced";
};
export type ClaimEvidenceViews = {
  byClaim: { claim: EvidenceClaim; rows: ClaimEvidenceLinkedRow[] }[];
  byEvidence: { evidence: Pick<EvidenceItem, "id" | "name" | "path">; removed: boolean; rows: ClaimEvidenceLinkedRow[] }[];
  unlinkedClaimIds: string[];
  unlinkedEvidenceIds: string[];
  removedEvidenceIds: string[];
};

/** Both screens and the assistant use this one projection of the canonical table. */
export function deriveClaimEvidenceViews(
  table: Pick<ClaimEvidenceTable, "claims" | "relations">,
  evidence: readonly EvidenceItem[],
): ClaimEvidenceViews {
  const claims = new Map(table.claims.map(claim => [claim.id, claim]));
  const materials = new Map(evidence.map(item => [item.id, item]));
  const byClaim = table.claims.map(claim => ({ claim, rows: new Array<ClaimEvidenceLinkedRow>() }));
  const claimGroups = new Map(byClaim.map(group => [group.claim.id, group]));
  const byEvidence: ClaimEvidenceViews["byEvidence"] = evidence.map(item => ({ evidence: item, removed: false, rows: [] }));
  const evidenceGroups = new Map(byEvidence.map(group => [group.evidence.id, group]));
  for (const relation of table.relations) {
    const claim = claims.get(relation.claimId);
    const claimGroup = claimGroups.get(relation.claimId);
    if (!claim || !claimGroup) continue; // Validated tables cannot contain an absent claim.
    const item = materials.get(relation.evidenceId) ?? null;
    const row: ClaimEvidenceLinkedRow = {
      claim, relation, evidence: item,
      evidenceStatus: item === null ? "removed" : item.path === relation.evidenceSnapshot.path ? "current" : "replaced",
    };
    claimGroup.rows.push(row);
    let group = evidenceGroups.get(relation.evidenceId);
    if (!group) {
      group = { evidence: { id: relation.evidenceId, ...relation.evidenceSnapshot }, removed: true, rows: [] };
      evidenceGroups.set(relation.evidenceId, group);
      byEvidence.push(group);
    }
    group.rows.push(row);
  }
  return {
    byClaim,
    byEvidence,
    unlinkedClaimIds: byClaim.filter(group => !group.rows.some(row => row.evidence !== null)).map(group => group.claim.id),
    unlinkedEvidenceIds: byEvidence.filter(group => !group.removed && group.rows.length === 0).map(group => group.evidence.id),
    removedEvidenceIds: byEvidence.filter(group => group.removed).map(group => group.evidence.id),
  };
}

export function formatClaimEvidenceLocator(locator: ClaimEvidenceLocator): string {
  const page = locator.pageStart === null ? "" : locator.pageEnd !== null && locator.pageEnd !== locator.pageStart
    ? `原件第 ${locator.pageStart}–${locator.pageEnd} 页` : `原件第 ${locator.pageStart} 页`;
  return [page, locator.paragraph].filter(Boolean).join(" · ") || "原件页或段待补";
}
