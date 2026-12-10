import { currentLocale } from "@/i18n";

/** Chinese names for the steps the assistant shows while it works; other languages keep the tool's own name. */
const zh: Record<string, string> = {
  websearch: "联网搜索", legalwork_websearch: "联网搜索", webfetch: "读取网页",
  legalwork_skill_load: "读取技能", legalwork_skill_read: "读取技能资料",
  legalwork_project_read: "读取项目", legalwork_project_list: "列出项目", legalwork_project_get_details: "读取项目详情",
  legalwork_project_set_metadata: "更新项目详情", legalwork_project_create_note: "新建笔记", legalwork_project_get_instructions: "读取项目说明",
  legalwork_task_create: "新建任务", legalwork_task_update: "更新任务", legalwork_task_list: "列出任务", legalwork_task_get: "读取任务",
  legalwork_calendar_event_draft: "起草日程", legalwork_email_draft: "起草邮件", legalwork_recording_read: "读取录音整理稿",
  lexorder_arbitration_institutions: "查询仲裁机构", lexorder_case_card: "读取案件卡", lexorder_case_read: "读取案例", lexorder_case_search: "检索案例",
  lexorder_chronology: "事实时间线", lexorder_cite_check: "核对引文", lexorder_cite_workbench_mark: "记录核引结果", lexorder_cite_workbench_read: "读取核引结果",
  lexorder_claim_evidence: "请求与证据对照", lexorder_correspondence_evidence: "通信记录入证据", lexorder_correspondence_read: "读取通信记录",
  lexorder_court_fee: "计算诉讼费", lexorder_deadline_calculate: "计算期限", lexorder_deadline_rules: "查询期限规则",
  lexorder_document_draft: "起草文书", lexorder_document_restyle: "套用文书版式", lexorder_document_templates: "读取文书模板",
  lexorder_engine_call: "调用引擎", lexorder_engine_case: "读取引擎案件", lexorder_engine_status: "查看引擎状态",
  lexorder_evidence_bundle: "生成证据合订本", lexorder_evidence_catalog: "读取证据目录", lexorder_evidence_list: "证据清单",
  lexorder_express_track: "查询快递", lexorder_fapiao_record: "登记发票", lexorder_fee_arrangement: "收费安排", lexorder_finance_ledger: "收费台账",
  lexorder_late_interest: "计算迟延利息", lexorder_ledger: "案件台账", lexorder_legal_forum: "法院地与准据法", lexorder_legal_glossary: "查询法律术语",
  lexorder_mail_eml_import: "导入邮件", lexorder_markdown_draft: "起草备忘录", lexorder_matter_facts: "案件信息", lexorder_redact: "材料脱敏",
  lexorder_research_sources: "检索来源", lexorder_review_pack_import: "导入审阅包", lexorder_service_record: "送达记录", lexorder_sms_parse: "识别法院短信",
  lexorder_statute_get: "读取法条", lexorder_statute_verify: "核对法条", lexorder_wechat_import: "导入微信记录",
};

export function toolDisplayName(toolName: string): string | undefined {
  return currentLocale() === "zh" ? zh[toolName.toLowerCase()] : undefined;
}
