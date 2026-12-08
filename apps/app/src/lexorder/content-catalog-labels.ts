import { bundledContentDeclaration } from "@legalwork/types/content-applicability";
import { currentLocale } from "@/i18n";

const workflows: Record<string, { zh: [string, string]; en: [string, string]; de: [string, string] }> = {
  "cn-evidence-catalog": {
    zh: ["整理证据目录", "整理材料清单，生成页码配套的中文 Word 目录与 PDF 合订本。当前使用中文输出模板，不代表已符合所有法院的提交要求。"],
    en: ["Prepare an evidence catalog", "Organize materials and create a Chinese Word catalog with matching PDF bundle pages. The output template does not establish compliance with every court's filing requirements."],
    de: ["Beweisverzeichnis erstellen", "Materialien ordnen und ein chinesisches Word-Verzeichnis mit passenden PDF-Seiten erzeugen. Die Ausgabevorlage gewährleistet nicht die Einhaltung aller gerichtlichen Einreichungsvorgaben."],
  },
  "workflow-assistant-due-diligence": {
    zh: ["尽职调查", "按本案尽调范围筛选和审阅资料，使用附带或律所提供的模板，生成有来源支持的报告。"],
    en: ["Due diligence", "Review the data room against the matter scope and prepare a source-supported report using the attached or firm template."],
    de: ["Due Diligence", "Datenraum im Umfang des Mandats prüfen und einen belegten Bericht mit der beigefügten oder Kanzleivorlage erstellen."],
  },
  "workflow-firm-knowledge": {
    zh: ["整理知识库", "先读取所选知识库的结构和操作约定，再整理、补充或维护知识；发布仍按原审批设置。"],
    en: ["Work with wiki knowledge", "Discover the selected wiki's structure and procedures before capturing or maintaining knowledge."],
    de: ["Wiki-Wissen pflegen", "Struktur und Verfahren des gewählten Wikis lesen, bevor Wissen ergänzt oder gepflegt wird."],
  },
  "workflow-invoice-setup": {
    zh: ["设置账单模板", "在所选项目中编辑 Word 账单模板，与用户确认版式并保留可继续修改的副本。"],
    en: ["Set up an invoice template", "Prepare and revise an editable Word invoice template in the chosen workspace."],
    de: ["Rechnungsvorlage einrichten", "Eine bearbeitbare Word-Rechnungsvorlage im gewählten Projekt erstellen und überarbeiten."],
  },
  "workflow-suggest-timesheet": {
    zh: ["整理工时建议", "根据已启用的活动来源和计费上下文重建私人工作日，供用户在工时记录中审核。"],
    en: ["Suggest timesheet entries", "Reconstruct a private workday from enabled activity sources and scoped billing context."],
    de: ["Zeiteinträge vorschlagen", "Einen privaten Arbeitstag aus aktivierten Aktivitäten und dem zugehörigen Abrechnungskontext rekonstruieren."],
  },
  "workflow-cn-chronology": {
    zh: ["生成事实时间线", "从本案材料提取有出处的事件，保留原文日期精度，供律师取舍并导出中文 Word 大事记。需要助手模型，扫描材料需要 OCR；不自动登记期限或完成任务。"],
    en: ["Generate factual chronology", "Extract source-linked events without inventing dates; review and export a Chinese Word chronology. Requires a model and OCR for scans; does not register deadlines or complete tasks."],
    de: ["Sachverhaltschronologie erstellen", "Belegte Ereignisse mit ursprünglicher Datumsgenauigkeit prüfen und als chinesisches Word-Dokument exportieren. Modell und bei Scans OCR erforderlich; keine automatische Frist- oder Aufgabenbestätigung."],
  },
  "workflow-cn-cite-check": {
    zh: ["核对文书引文", "核对本案指定文字或文书版本，区分中国内地原文校核、外国引用格式识别及尚无覆盖，保留报告供律师判断。不自动认定法律适用或完成任务。"],
    en: ["Check document citations", "Check the specified matter text or document version. Distinguish mainland text verification, foreign format recognition and missing coverage; retain a report for lawyer review."],
    de: ["Dokumentzitate prüfen", "Gewählten Falltext oder Dokumentstand prüfen. Textabgleich für Festlandchina, ausländische Formaterkennung und fehlende Abdeckung getrennt ausweisen; Bericht zur anwaltlichen Prüfung speichern."],
  },
};

/** Only an unchanged reviewed source gets a translated description. Authored content wins. */
export function localizedBundledContent(input: { contentDigest?: string }) {
  const source = bundledContentDeclaration(input.contentDigest);
  const localized = source ? workflows[source.id]?.[currentLocale()] : undefined;
  return localized ? { title: localized[0], description: localized[1] } : undefined;
}
