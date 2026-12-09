import { createHash } from "node:crypto";
import { withFileWriteLocks } from "../../file-write-lock.js";
import type { WorkspaceInfo } from "../../types.js";
import { projectLexorderPath } from "../json-store.js";
import { readLegalContext } from "../legal-context-store.js";
import { jurisdictionLabel } from "../multi-jurisdiction-schema.js";
import type { LegalContext, MatterFacts, MatterParty } from "../schema.js";
import { readMatterFacts } from "./store.js";

export type CaseCard = {
  fileName: "案件.md";
  mimeType: "text/markdown; charset=utf-8";
  readOnly: true;
  status: "draft";
  content: string;
  sha256: string;
  sources: readonly string[];
  editPaths: { facts: string; legalContext: string };
};

type CaseCardMatter = Pick<WorkspaceInfo, "id" | "name" | "displayName">;

const partyRoles: Record<MatterParty["role"], string> = {
  plaintiff: "原告", defendant: "被告", "third-party": "第三人", appellant: "上诉人",
  appellee: "被上诉人", applicant: "申请人", respondent: "被申请人",
};

/** Data stays plain text even when a party name contains Markdown or HTML. */
function cell(value: string | null | undefined): string {
  if (!value?.trim()) return "未填写";
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    // Backslashed brackets would be read as formulas, so a case number such as (2026) keeps its brackets as entities.
    .replace(/[\\`*_{}#+.!|~]/g, "\\$&").replace(/[()[\]]/g, bracket => `&#${bracket.charCodeAt(0)};`);
}

function lawList(values: readonly string[]): string {
  return values.length ? [...new Set(values)].map(jurisdictionLabel).join("、") : "未设置";
}

/** A deterministic projection. This function never writes case facts or material files. */
export function renderCaseCard(matter: CaseCardMatter, facts: MatterFacts, context: LegalContext): CaseCard {
  const rows: [string, string | undefined | null][] = [
    ["案件名称", matter.displayName?.trim() || matter.name], ["案号", facts.caseNumber],
    ["法院", facts.court], ["案由", facts.cause], ["审级", facts.instance],
    ["审判人员", facts.judge], ["代理律师", facts.lawyer], ["承办人", facts.assignee],
    ["案件阶段", facts.stage], ["收案日期", facts.receivedDate],
    ["内部编号", facts.internalNumber], ["归档号", facts.archiveNumber],
  ];
  const sources = [".legalwork/lexorder/matter-facts.json", ".legalwork/legal-context.json"];
  const content = [
    "# 案件", "", "> 只读案件卡 · 草稿。内容来自已登记的案件资料与法域设置。",
    "> 修改请使用「案件信息」或案件标题旁的法域设置；编辑下载副本不会回写案件。", "",
    "## 案件资料", "", "| 项目 | 内容 |", "| --- | --- |",
    ...rows.map(([label, value]) => `| ${label} | ${cell(value)} |`), "",
    "## 当事人", "",
    ...(facts.parties.length ? ["| 诉讼地位 | 类型 | 名称 |", "| --- | --- | --- |",
      ...facts.parties.map(party => `| ${partyRoles[party.role]} | ${party.type === "person" ? "自然人" : "组织"} | ${cell(party.type === "person" ? party.name : party.organizationName)} |`)]
      : ["尚未登记当事人。"]), "",
    "## 案件法域", "", "| 项目 | 内容 |", "| --- | --- |",
    `| 法院地 | ${cell(context.forum === null ? "未设置" : jurisdictionLabel(context.forum))} |`,
    `| 准据法 | ${cell(lawList(context.governingLaw))} |`,
    `| 比较法域 | ${cell(lawList(context.comparative))} |`,
    `| 核对基准日 | ${cell(context.asOf ?? "未指定")} |`, "",
    "法域是案件设置，不代表系统已判断法律适用；香港档案当前仍为占位。", "",
    "## 资料来源", "", "- 案件信息：当前案件已登记的资料。",
    "- 案件法域：当前法院地、准据法、比较法域和核对基准日。",
    ...(facts.ledgerImport?.length ? ["", "### 台账导入来源", "",
      ...facts.ledgerImport.flatMap(source => [
        `- ${cell(source.fileName)}${source.sheet ? ` · ${cell(source.sheet)}` : ""}，第 ${source.row} 行（草稿）。`,
        ...(source.partyText ? [`  原始当事人文本：${cell(source.partyText)}`] : []),
        ...source.notes.map(note => `  备注：${cell(note)}`),
      ])] : []), "",
    "本卡按打开时的正本生成；下载后是当时的快照。未填写项不作推断。", "",
  ].join("\n");
  const base = "/lexorder/workspaces/" + encodeURIComponent(matter.id);
  return {
    fileName: "案件.md", mimeType: "text/markdown; charset=utf-8", readOnly: true, status: "draft",
    content, sha256: createHash("sha256").update(content, "utf8").digest("hex"), sources,
    editPaths: { facts: base + "/matter-facts", legalContext: base + "/legal-context" },
  };
}

/** Use the metadata root (workspace.path), even when material files live elsewhere. */
export async function readCaseCard(workspace: Pick<WorkspaceInfo, "id" | "name" | "displayName" | "path">): Promise<CaseCard> {
  const paths = await Promise.all([
    projectLexorderPath(workspace.path, "lexorder", "matter-facts.json"),
    projectLexorderPath(workspace.path, "legal-context.json"),
  ]);
  // The ordinary fact/context writers use these same locks. No file is created by a read.
  return withFileWriteLocks(paths, async () => {
    const [facts, context] = await Promise.all([readMatterFacts(workspace.path), readLegalContext(workspace.path)]);
    return renderCaseCard(workspace, facts, context);
  });
}
