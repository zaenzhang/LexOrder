import { randomUUID } from "node:crypto";
import { ServiceRecordInputSchema } from "@legalwork/types/lexorder-service";
import { z } from "zod";
import type { WorkspaceInfo } from "../../types.js";
import { ArbitrationInstitutionFilterSchema, ReferenceQuerySchema } from "../arbitration/reference-data.js";
import { CourtFeeInputSchema } from "../calc/court-fee.js";
import { LateInterestInputSchema } from "../calc/late-interest.js";
import { CnDeadlineRequestSchema } from "../deadlines/service.js";
import { ResearchSourcesFilterSchema } from "../research-sources.js";
import { StatuteLookupSchema, StatuteVerifySchema } from "../statute-library.js";
import {
  caseSearchInput, documentDraftOperation, evidenceOperation, markdownDraftOperation, matterOperation,
} from "../tool-schemas.js";

export type ConnectResult = { ok: boolean; referenceData: unknown };

/** What a tool may reach: cases inside the allowed scope and the app's own case routes. */
export type ConnectToolIo = {
  cases: () => Promise<WorkspaceInfo[]>;
  /** The case with exactly this id, if the outside assistant may see it. */
  matter: (caseId: string) => Promise<WorkspaceInfo>;
  call: (method: "GET" | "POST" | "PUT", path: string, body?: unknown) => Promise<ConnectResult>;
  startTask: (workspace: WorkspaceInfo, input: { prompt: string; title?: string }) => Promise<ConnectResult>;
  taskStatus: (taskId: string) => Promise<ConnectResult>;
};

export type ConnectTool = {
  name: string;
  description: string;
  /** "read" tools stay available when the lawyer allows look-ups only. */
  access: "read" | "write";
  schema: z.ZodType;
  /** Narrower input offered with look-ups only, for tools that can also save. */
  readSchema?: z.ZodType;
  execute: (raw: unknown, access: "read" | "write", io: ConnectToolIo) => Promise<ConnectResult>;
};

const caseId = z.string().trim().min(1).max(200).describe("Case id from lexorder_cases.");
const onlyCase = z.strictObject({ caseId });
const optionalCase = caseId.optional().describe("Case id from lexorder_cases. Omit to look up outside a case.");

const tool = <Schema extends z.ZodType>(definition: {
  name: string;
  description: string;
  access: "read" | "write";
  schema: Schema;
  readSchema?: z.ZodType;
  run: (input: z.output<Schema>, io: ConnectToolIo) => Promise<ConnectResult>;
}): ConnectTool => ({
  name: definition.name,
  description: definition.description,
  access: definition.access,
  schema: definition.schema,
  readSchema: definition.readSchema,
  execute: async (raw, access, io) => {
    // With look-ups only, an input that asks to save fails the narrower contract first.
    const offered = access === "read" && definition.readSchema ? definition.readSchema.safeParse(raw) : undefined;
    const parsed = offered?.success === false ? offered : definition.schema.safeParse(raw);
    if (!parsed.success) return { ok: false, referenceData: {
      code: "invalid_arguments", message: "参数不符合该工具的输入要求。", issues: parsed.error.issues,
    } };
    return definition.run(parsed.data, io);
  },
});

const casePath = async (io: ConnectToolIo, id: string, suffix: string) =>
  "/lexorder/workspaces/" + encodeURIComponent((await io.matter(id)).id) + "/" + suffix;

const query = (values: Record<string, unknown>) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== "") params.set(key, String(value));
  return params.size ? "?" + params : "";
};

const readCase = (name: string, description: string, suffix: string) => tool({
  name, description, access: "read", schema: onlyCase,
  run: async ({ caseId: id }, io) => io.call("GET", await casePath(io, id, suffix)),
});

/**
 * Tools an outside assistant can call. Names, inputs and results follow the built-in
 * assistant's tools of the same name; here the case is named by `caseId`, not by the chat.
 */
export const CONNECT_TOOLS: readonly ConnectTool[] = [
  tool({
    name: "lexorder_cases",
    description: "列出律迹中可以使用的案件：编号、名称和材料文件夹。其他带 caseId 的工具都使用这里返回的编号。",
    access: "read",
    schema: z.strictObject({}),
    run: async (_input, io) => ({ ok: true, referenceData: { cases: (await io.cases()).map(workspace => ({
      id: workspace.id, name: workspace.name, folder: workspace.contentPath ?? workspace.path,
    })) } }),
  }),
  tool({
    name: "lexorder_statute_get",
    description: "Retrieve statute text and source versions from LexOrder's statute library. With caseId the case's governing law applies. Documents without article numbers return their whole text. Unavailable coverage is reported explicitly.",
    access: "read",
    schema: StatuteLookupSchema.extend({ caseId: optionalCase }),
    run: async ({ caseId: id, ...input }, io) =>
      io.call("POST", id ? await casePath(io, id, "statutes/get") : "/lexorder/statutes/get", input),
  }),
  tool({
    name: "lexorder_statute_verify",
    description: "Check whether a quotation appears in the specified mainland Chinese statute article.",
    access: "read",
    schema: StatuteVerifySchema.extend({ caseId: optionalCase }),
    run: async ({ caseId: id, ...input }, io) =>
      io.call("POST", id ? await casePath(io, id, "statutes/verify") : "/lexorder/statutes/verify", input),
  }),
  tool({
    name: "lexorder_case_search",
    description: "Search the downloaded mainland Chinese case library (reference, guiding, gazette and typical cases) by keywords over the full text, or by a cited statute article. Returns summaries with holdings; read the full text with lexorder_case_read. Reports when the library is not downloaded.",
    access: "read",
    schema: caseSearchInput,
    run: (input, io) => io.call("GET", "/lexorder/cases/search" + query(input)),
  }),
  tool({
    name: "lexorder_case_read",
    description: "Read the full text of one case from the downloaded case library by its id from lexorder_case_search: holding, numbered paragraphs and related statutes.",
    access: "read",
    schema: z.strictObject({ id: z.string().trim().min(1).max(200).describe("Case id from lexorder_case_search.") }),
    run: ({ id }, io) => io.call("GET", "/lexorder/cases/items/" + encodeURIComponent(id)),
  }),
  tool({
    name: "lexorder_deadline_rules",
    description: "查看中国内地期限规则、适用日期、触发事实、条文依据和版本。",
    access: "read",
    schema: z.strictObject({}),
    run: (_input, io) => io.call("GET", "/lexorder/deadline/rules"),
  }),
  tool({
    name: "lexorder_deadlines",
    description: "读取案件已保存的期限候选和已登记的日期。",
    access: "read",
    schema: onlyCase,
    run: async ({ caseId: id }, io) =>
      io.call("GET", "/lexorder/workspace/" + encodeURIComponent((await io.matter(id)).id) + "/deadline/candidates"),
  }),
  tool({
    name: "lexorder_deadline_calculate",
    description: "按已确认的触发事实计算中国内地期限，并在案件中保存为候选。登记到案件日历由律师在律迹中确认。",
    access: "write",
    schema: CnDeadlineRequestSchema.extend({ caseId }),
    run: async ({ caseId: id, ...facts }, io) =>
      io.call("POST", "/lexorder/workspace/" + encodeURIComponent((await io.matter(id)).id) + "/deadline/calculate", facts),
  }),
  tool({
    name: "lexorder_court_fee",
    description: "按中国内地诉讼费用交纳办法计算案件受理、保全和执行申请等费用。",
    access: "read",
    schema: CourtFeeInputSchema,
    run: (input, io) => io.call("POST", "/lexorder/calc/court-fee", input),
  }),
  tool({
    name: "lexorder_late_interest",
    description: "按已确定的计息区间计算迟延履行加倍部分债务利息和一般债务利息。",
    access: "read",
    schema: LateInterestInputSchema,
    run: (input, io) => io.call("POST", "/lexorder/calc/late-interest", input),
  }),
  tool({
    name: "lexorder_legal_glossary",
    description: "查询内地法律双语术语草稿及条文出处；英文为工作译文，返回旧出处与追加复核记录以供追溯。",
    access: "read",
    schema: ReferenceQuerySchema,
    run: (input, io) => io.call("GET", "/lexorder/legal-glossary" + query(input)),
  }),
  tool({
    name: "lexorder_arbitration_institutions",
    description: "查询中国内地仲裁机构目录及劳动人事争议仲裁制度说明，返回官方来源、版本日期、核对日期与待核事项；guidance 不是实际受案委员会。",
    access: "read",
    schema: ArbitrationInstitutionFilterSchema,
    run: (input, io) => io.call("GET", "/lexorder/arbitration-institutions" + query(input)),
  }),
  tool({
    name: "lexorder_research_sources",
    description: "Find legal research sources for a case's forum, governing law and comparative scope. Returns actual source coverage and login requirements. Omit filters to list all available sources for the case.",
    access: "read",
    schema: ResearchSourcesFilterSchema.extend({ caseId }),
    run: async ({ caseId: id, ...filter }, io) => io.call("GET", await casePath(io, id, "research-sources") + query(filter)),
  }),
  tool({
    name: "lexorder_matter_facts",
    description: "Read a case's facts, or update fields at the user's request.",
    access: "read",
    schema: matterOperation.extend({ caseId }),
    readSchema: onlyCase,
    run: async ({ caseId: id, update }, io) =>
      io.call(update === undefined ? "GET" : "PUT", await casePath(io, id, "matter-facts"), update),
  }),
  readCase("lexorder_case_card", "读取案件的只读案件卡：当事人、案由、程序、受理机关和关键日期。", "case-card"),
  readCase("lexorder_legal_forum", "读取案件的法域、受理机关和仲裁规则版本。", "legal-context"),
  tool({
    name: "lexorder_evidence_list",
    description: "Read or save a case's evidence catalog draft. Names and purposes are editable; source paths are case-relative PDF, JPEG or PNG files. The items array defines the evidence order.",
    access: "read",
    schema: evidenceOperation.extend({ caseId }),
    readSchema: onlyCase,
    run: async ({ caseId: id, update }, io) =>
      io.call(update === undefined ? "GET" : "PUT", await casePath(io, id, "evidence"), update),
  }),
  readCase("lexorder_claim_evidence", "读取案件的主张与证据关系草稿，以及没有证据的主张和未挂主张的证据。", "claim-evidence"),
  readCase("lexorder_chronology", "读取案件的事实时间线：事件、日期、出处引文和律师的取舍。", "chronology"),
  tool({
    name: "lexorder_sms_parse",
    description: "Parse pasted mainland court SMS notifications into case number, court, hearing or service details. Nothing is saved.",
    access: "read",
    schema: z.strictObject({ caseId, text: z.string().min(1).max(64_000) }),
    run: async ({ caseId: id, text }, io) => io.call("POST", await casePath(io, id, "sms/parse"), { text }),
  }),
  tool({
    name: "lexorder_service_record",
    description: "Read or record service of a document in a case. Save only dates or details the user provided.",
    access: "read",
    schema: z.strictObject({ caseId, record: ServiceRecordInputSchema.optional() }),
    readSchema: onlyCase,
    run: async ({ caseId: id, record }, io) =>
      io.call(record ? "POST" : "GET", await casePath(io, id, "service-records"), record),
  }),
  tool({
    name: "lexorder_document_templates",
    description: "列出中文法律文书模板和版式。指定 templateId 时返回该模板的字段、案件预填值和起草用 draftId。",
    access: "write",
    schema: z.strictObject({ caseId, templateId: z.string().optional() }),
    run: async ({ caseId: id, templateId }, io) => {
      const result = await io.call("GET", await casePath(io, id, "document-templates")
        + (templateId ? query({ template: templateId }) : "?summary=1"));
      const listing = z.record(z.string(), z.unknown()).safeParse(result.referenceData);
      return result.ok && listing.success ? { ok: true, referenceData: { ...listing.data, draftId: randomUUID() } } : result;
    },
  }),
  tool({
    name: "lexorder_document_draft",
    description: "按案件资料起草 DOCX，在案件中交付。向用户展示返回的文件路径、message 和 warnings。",
    access: "write",
    schema: documentDraftOperation.extend({ caseId }),
    run: async ({ caseId: id, ...input }, io) => io.call("POST", await casePath(io, id, "document-draft"), input),
  }),
  tool({
    name: "lexorder_markdown_draft",
    description: "将法律备忘保存为案件文书文件夹中的 Markdown 草稿。向用户展示返回的文件路径、message 和 warnings。",
    access: "write",
    schema: markdownDraftOperation.extend({ caseId }),
    run: async ({ caseId: id, ...input }, io) => io.call("POST", await casePath(io, id, "document-markdown"), input),
  }),
  tool({
    name: "lexorder_task_start",
    description: "把一件需要阅读案件材料的工作交给律迹内置助手，在该案件里新开一个对话执行，例如梳理时间线、整理证据目录、核对引文、起草文书。立即返回 taskId；用 lexorder_task_status 查看进度和结果。",
    access: "write",
    schema: z.strictObject({
      caseId,
      prompt: z.string().trim().min(1).max(16_000).describe("交给内置助手的完整要求，写明目标、范围和期望的成果。"),
      title: z.string().trim().min(1).max(60).optional().describe("对话标题，省略时取要求的开头。"),
    }),
    run: async ({ caseId: id, ...input }, io) => io.startTask(await io.matter(id), input),
  }),
  tool({
    name: "lexorder_task_status",
    description: "查看 lexorder_task_start 交办工作的进度：running 表示仍在执行，done 时附内置助手的答复。",
    access: "write",
    schema: z.strictObject({ taskId: z.uuid() }),
    run: ({ taskId }, io) => io.taskStatus(taskId),
  }),
];

/** The tools and inputs on offer at one access level, as an MCP tool list. */
export function connectCatalog(access: "read" | "write") {
  return { tools: CONNECT_TOOLS.filter(item => access === "write" || item.access === "read").map(item => ({
    name: item.name,
    description: item.description,
    inputSchema: z.toJSONSchema(access === "write" ? item.schema : item.readSchema ?? item.schema, { io: "input" }),
  })) };
}
