import { CaseSearchQuerySchema } from "@legalwork/types/lexorder-case-library";
import { EvidenceListWriteSchema } from "@legalwork/types/lexorder-evidence";
import { MatterFactsPatchSchema } from "@legalwork/types/lexorder-matter";
import { z } from "zod";
import { CnDeadlineRequestSchema } from "./deadlines/service.js";
import { LegalContextUpdateSchema } from "./multi-jurisdiction-schema.js";

/**
 * Tool input contracts shared by the built-in agent tools (opencode-plugins/lexorder-tools.ts)
 * and the external-assistant gateway (lexorder/connect), so both expose one definition.
 */
export const caseSearchInput = CaseSearchQuerySchema.pick({
  q: true, category: true, kind: true, court: true, region: true, year: true, law: true, article: true, offset: true,
}).extend({
  q: z.string().trim().max(200).optional().describe("Keywords separated by spaces; every keyword must match."),
  category: z.string().trim().max(40).optional().describe("民事, 刑事, 行政, 执行, 执行实施, 国家赔偿 or 调解."),
  law: z.string().trim().max(200).optional().describe("Cited statute, such as 民法典."),
  article: z.string().trim().max(40).optional().describe("Cited article with law, such as 第577条 or 577."),
  limit: z.number().int().min(1).max(20).default(10),
});

export const legalForumOperation = z.strictObject({
  update: LegalContextUpdateSchema.optional().describe(
    "省略则读取案件法域及受理机关；按用户要求修改时提供完整输入。forum 是法域，机构与规则填 forumDetails；不自动推断管辖或准据法。",
  ),
});

export const matterOperation = z.object({
  update: MatterFactsPatchSchema.optional().describe("Omit to read. Set only fields that should change. parties replaces the list."),
});
export const evidenceOperation = z.object({
  update: EvidenceListWriteSchema.optional().describe("Omit to read the saved evidence list, last export and source status. To save, use the revision from the read result and replace items in the desired order. Set generatedByAi:true on each item whose name or purpose you substantially draft or rewrite. Preserve that flag on later edits. Removing an item never deletes its source file."),
});

export const deadlineOperation = CnDeadlineRequestSchema.extend({
  register: z.boolean().optional().describe("律师明确要求写进案件日历时设为 true。"),
  candidateId: z.uuid().optional().describe("登记已存在的候选时，提供其候选编号。"),
});
export const deadlineCandidate = z.object({ candidate: z.object({ id: z.uuid() }) });

const draftingStyle = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);
export const documentDraftOperation = z.strictObject({
  templateVersion: z.string().regex(/^[a-f0-9]{64}$/).optional().describe("Carry version from the selected template."),
  styleVersion: z.string().regex(/^[a-f0-9]{64}$/).optional().describe("Carry version from the selected style."),
  resourceVersion: z.string().regex(/^[a-f0-9]{64}$/).optional().describe("Carry resourceVersion from this matter's template listing."),
  draftId: z.uuid().describe("从 lexorder_document_templates 获取。相同输入重试时复用。"),
  templateId: z.string().describe("模板目录中选定的 ID。"),
  styleId: draftingStyle.optional(),
  fields: z.record(z.string(), z.json()).describe("按模板字段传值。重复字段传对象数组。"),
  generatedByAi: z.boolean().describe("由助手撰写或改写内容填 true。手工内容套模板和确定性证据目录填 false。"),
});
export const documentRestyleOperation = z.strictObject({
  styleVersion: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  resourceVersion: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  sourcePath: z.string().min(1).describe("案件中的 DOCX 文件引用。"),
  styleId: draftingStyle.optional(),
});
export const markdownDraftOperation = z.strictObject({
  draftId: z.uuid().describe("从 lexorder_document_templates 获取；相同输入重试时复用。"),
  content: z.string().min(1).max(1_048_576).describe("备忘正文，支持已有 YAML 文件头；按 UTF-8 计不超过 1 MiB。"),
  generatedByAi: z.boolean().describe("助手实质起草或改写内容填 true；仅保存律师自写内容填 false。"),
});

