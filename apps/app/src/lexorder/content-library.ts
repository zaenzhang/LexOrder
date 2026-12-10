import { currentLocale } from "@/i18n";
import { localizedBundledContent } from "./content-catalog-labels";

/** Native readers resolve access and scope; a display title is never an identity. */
export function availableLibrarySkills<T extends { name: string }>(entries: readonly T[]): T[] {
  const seen = new Set<string>();
  return entries.filter(entry => !seen.has(entry.name) && Boolean(seen.add(entry.name)));
}

export function workflowDisplayName(name: string): string {
  return name.replace(/^workflow-(?:tabular|assistant)-/, "").replace(/^workflow-/, "")
    .replace(/-/g, " ").replace(/\b\w/g, letter => letter.toUpperCase());
}

const bundledSkillNamesZh: Record<string, string> = {
  "cn-chronology": "事实时间线", "cn-citation-format": "法规和案例引证", "cn-cite-check": "引文核对", "cn-civil-deadlines": "中国内地案件期限",
  "cn-court-sms": "法院短信与送达", "cn-evidence-catalog": "证据目录与合订本", "cn-legal-drafting": "法律文书起草", "cn-transcript": "笔录整理",
  "cn-wechat-evidence": "微信聊天材料整理", "lexorder-cn-case": "法条查引与案件信息", "lexorder-help": "律迹使用帮助", "legalwork-help": "律迹使用帮助",
  "de-civil-deadlines": "德国民事期限", "ew-civil-deadlines": "英格兰和威尔士民事期限", "us-federal-civil-deadlines": "美国联邦民事期限",
  "source-navigation": "法规来源导航", "manual-full-text-import": "手动导入法规全文",
  "author-review-prompts": "编写审阅提示词", "benchmark-task": "创建基准测试任务", "docx-edit": "Word 文档读取与编辑", "legal-research": "法律检索",
  "libra-research": "使用 Libra 检索", "pdf-tools": "PDF 批注、填表与签名", "skill-creator": "创建技能", "start-tabular-review": "发起表格审阅",
};

/** Chinese name for a bundled skill; the id is the name the app ships it under, so edited copies keep it. */
export function bundledSkillLabel(name: string): string | undefined {
  return currentLocale() === "zh" ? bundledSkillNamesZh[name] : undefined;
}

/** Only a reviewed fingerprint earns translated copy; authored headings remain intact. */
export function workflowLibraryLabel(entry: { name: string; title?: string; contentDigest?: string }): string {
  return localizedBundledContent(entry)?.title ?? entry.title ?? workflowDisplayName(entry.name);
}
