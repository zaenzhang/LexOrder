import { currentLocale } from "@/i18n";

/** Names a mainland lawyer sees elsewhere in the app for what the region card lists; other identifiers stay as they are. */
const zh: Record<string, string> = {
  lexorder_civil_commercial: "民商事案件", legal_matter: "通用案件",
  "data-processing": "数据处理条款", "employment-contract": "劳动合同", "equity-transfer": "股权转让", lease: "租赁",
  "loan-and-security": "借款与担保", "sales-contract": "买卖合同",
  "cn-civil-deadlines": "中国内地案件期限", "de-civil-deadlines": "德国民事期限", "ew-civil-deadlines": "英格兰和威尔士民事期限",
  "us-federal-civil-deadlines": "美国联邦民事期限", "cn-chronology": "事实时间线", "cn-citation-format": "法规和案例引证",
  "cn-cite-check": "文书引文核对", "cn-court-sms": "法院短信整理", "cn-evidence-catalog": "证据目录", "cn-legal-drafting": "法律文书起草",
  "cn-transcript": "笔录整理", "cn-wechat-evidence": "微信聊天记录导入", "lexorder-cn-case": "法条查引与案件信息",
  "workflow-cn-chronology": "生成事实时间线", "workflow-cn-cite-check": "核对文书引文",
  "npc-laws": "国家法律法规数据库", "moj-administrative-regulations": "国家行政法规库", "state-council-policies": "国务院政策文件库",
  "supreme-court": "最高人民法院官网", "people-court-case-library": "人民法院案例库", "china-judgments-online": "中国裁判文书网",
  pkulaw: "北大法宝", "wolters-kluwer": "威科先行", yuandian: "元典智库",
  "court-common": "法院常用版式", gbt9704: "公文版式（GB/T 9704）",
  evidence: "整理证据目录", chronology: "生成事实时间线", draft: "起草法律文书", cite: "核对文书引文", sms: "整理法院短信",
  "deadline-candidates": "期限候选", "fee-reference": "收费参考",
};

export function jurisdictionProfileItemLabel(id: string): string {
  return currentLocale() === "zh" ? zh[id] ?? id : id;
}
