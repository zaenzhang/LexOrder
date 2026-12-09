import type { MatterFacts } from "@legalwork/types/lexorder-matter";
import { formatLocalDateTime } from "../local-time.js";
import {
  chronologyDateConflict, chronologyDateLabel, chronologyDetails, chronologySourceLabel, chronologyTerms,
  type ChronologyAssertion, type ChronologyEvent, type ChronologyHistory,
  type ChronologyDate, type ChronologySource,
} from "./schema.js";
import type { ChronologyWordOptions, ChronologyWordRow } from "./chronology-word.js";

type Locale = "zh" | "en" | "de";
const copy = (locale: Locale) => (zh: string, en: string, de: string) => locale === "zh" ? zh : locale === "de" ? de : en;
function issueLabel(value: string, locale: Locale) {
  const t = copy(locale);
  return value === "classification_pending" ? t("性质、人物和类型尚待人工核对", "Nature, actors and type require review", "Einordnung, Beteiligte und Typ müssen geprüft werden")
    : value === "multiple_dates" ? t("片段含多个日期，含义尚待核对", "Multiple dates in the passage require review", "Mehrere Daten in der Textstelle müssen geprüft werden") : value;
}
function relationLabel(kind: "related" | "same_fact" | "contradicts", locale: Locale) {
  const t = copy(locale);
  return kind === "same_fact" ? t("同一事实关联", "Same-fact association", "Bezug auf dieselbe Tatsache")
    : kind === "contradicts" ? t("相互矛盾待核", "Contradiction to review", "Widerspruch zu prüfen") : t("相关事项", "Related", "Zugehörig");
}
function yesNo(value: boolean, locale: Locale) { const t = copy(locale); return value ? t("是", "Yes", "Ja") : t("否", "No", "Nein"); }
function precisionLabel(value: ChronologyDate["precision"], locale: Locale) {
  const t = copy(locale);
  return value === "day" ? t("精确到日", "Day precision", "Tagesgenau") : value === "month" ? t("精确到月", "Month precision", "Monatsgenau")
    : value === "year" ? t("精确到年", "Year precision", "Jahresgenau") : value === "range" ? t("时间区间", "Date range", "Zeitraum") : t("时间待核", "Date unconfirmed", "Datum offen");
}
function extractionLabel(value: ChronologySource["extraction"], locale: Locale) {
  const t = copy(locale);
  const labels: Record<ChronologySource["extraction"], string> = { native: t("原生文字", "Native text", "Nativer Text"), ocr: "OCR",
    mail: t("邮件原文", "Original mail", "Original-E-Mail"), text: t("通信文本", "Communication text", "Kommunikationstext"),
    structured: t("结构化通信记录", "Structured communication record", "Strukturierter Kommunikationsdatensatz"),
    "user-transcription": t("人工转录", "User transcription", "Manuelle Transkription") };
  return labels[value];
}
function assertionFields(item: ChronologyAssertion, locale: Locale, includeQuote: boolean): Array<[string, string]> {
  const t = copy(locale), terms = chronologyTerms(locale), source = item.source;
  const identity = [chronologySourceLabel(source, locale), `SHA-256: ${source.sha256}`,
    t("读取方式：", "Extraction: ", "Extraktion: ") + extractionLabel(source.extraction, locale),
    t("读取完整：", "Reading complete: ", "Vollständig gelesen: ") + yesNo(source.complete, locale),
    ...("kind" in source ? [t("通信批次：", "Import: ", "Import: ") + source.importId,
      t("通信记录：", "Communication record: ", "Kommunikationsdatensatz: ") + source.recordId,
      t("整理稿：", "Transcript: ", "Transkript: ") + source.transcript.path,
      t("整理稿摘要（SHA-256）：", "Transcript digest (SHA-256): ", "Transkriptprüfwert (SHA-256): ") + source.transcript.sha256]
      : [t("文本定位：", "Text locator: ", "Textstelle: ") + `${source.section}/${source.paragraph}, UTF-16 ${source.start}–${source.end}`,
        ...(source.sectionLabel ? [t("原文段标签：", "Source section label: ", "Quellabschnitt: ") + source.sectionLabel] : [])]),
    ...(includeQuote ? [t("逐字引句：", "Verbatim quotation: ", "Wörtliches Zitat: ") + source.quote] : []),
  ].join("\n");
  return [[t("来源身份", "Source identity", "Quellenidentität"), identity],
    [t("来源日期", "Source date", "Quelldatum"), `${chronologyDateLabel(item.date, locale)} (${precisionLabel(item.date.precision, locale)}); ${item.date.text}`],
    [t("来源性质", "Source nature", "Quelleneinordnung"), terms.nature[item.nature]],
    [t("日期依据", "Date basis", "Datumsgrundlage"), terms.basis[item.basis]], [t("来源备注", "Source note", "Quellennotiz"), item.note]];
}
function eventFields(event: ChronologyEvent, locale: Locale): Array<[string, string]> {
  const t = copy(locale), details = chronologyDetails(event), terms = chronologyTerms(locale);
  return [[t("事件", "Event", "Ereignis"), event.event],
    [t("日期", "Date", "Datum"), `${chronologyDateLabel(event.date, locale)} (${precisionLabel(event.date.precision, locale)}); ${event.date.text}`],
    [t("性质", "Nature", "Einordnung"), terms.nature[details.nature]], [t("类型", "Type", "Typ"), terms.eventType[details.eventType]],
    [t("人物或机构", "Actors", "Beteiligte"), details.actors.join("; ")], [t("取舍", "Decision", "Entscheidung"), terms.decision[event.decision]],
    [t("有争议", "Disputed", "Umstritten"), yesNo(details.disputed, locale)], [t("关键事件", "Key event", "Schlüsselereignis"), yesNo(details.key, locale)],
    [t("置信程度", "Confidence", "Sicherheit"), terms.confidence[details.confidence]], [t("待核问题", "Review issues", "Prüfpunkte"), details.issues.map(value => issueLabel(value, locale)).join("; ")],
    [t("律师备注", "Reviewer note", "Prüfnotiz"), event.note],
    [t("原记录", "Original records", "Ursprungseinträge"), details.originIds.join("; ")], [t("后续记录", "Replacement records", "Nachfolgeeinträge"), details.replacementIds.join("; ")],
    [t("关联", "Relations", "Verknüpfungen"), details.relations.map(link => `${relationLabel(link.kind, locale)}: ${link.eventId}; ${link.note}`).join("\n")],
    [t("提取时间", "Extracted at", "Extrahiert am"), event.extractedAt], [t("复核时间", "Reviewed at", "Geprüft am"), event.reviewedAt ?? ""],
    [t("助手生成", "AI-generated", "KI-generiert"), yesNo(event.generatedByAi, locale)]];
}
function historyParagraphs(entry: ChronologyHistory, locale: Locale) {
  const t = copy(locale), paragraphs = [t("操作者：", "Actor: ", "Bearbeiter: ") + `${entry.actor.kind === "agent" ? t("助手", "Agent", "Assistent") : t("客户端", "Client", "Client")} (${entry.actor.role})`,
    ...(entry.actor.sessionId ? [t("会话编号：", "Session ID: ", "Sitzungs-ID: ") + entry.actor.sessionId] : []),
    t("理由：", "Reason: ", "Begründung: ") + entry.reason];
  const before = new Map(entry.before.map(event => [event.id, event])), after = new Map(entry.after.map(event => [event.id, event]));
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const previous = before.get(id), next = after.get(id);
    paragraphs.push(t("记录编号：", "Record ID: ", "Datensatz-ID: ") + id);
    if (!next) { paragraphs.push(t("本次后不再列入当前快照；原记录：", "No longer in this snapshot; original: ", "Nicht mehr in diesem Stand; Ursprung: ") + previous?.event); continue; }
    const prior = new Map(previous ? eventFields(previous, locale) : []);
    for (const [label, value] of eventFields(next, locale)) {
      if (!previous) { if (value) paragraphs.push(`${label}: ${value}`); }
      else if (prior.get(label) !== value) paragraphs.push(`${label}: ${t("修改前", "Before", "Vorher")} ${prior.get(label) || "—"}\n${t("修改后", "After", "Nachher")} ${value || "—"}`);
    }
    const oldAssertions = new Map(previous ? chronologyDetails(previous).assertions.map(item => [item.id, item]) : []);
    for (const assertion of chronologyDetails(next).assertions) {
      const old = oldAssertions.get(assertion.id), oldFields = new Map(old ? assertionFields(old, locale, true) : []);
      const changes = assertionFields(assertion, locale, true).filter(([label, value]) => oldFields.get(label) !== value);
      if (!changes.length) continue;
      paragraphs.push(t("来源断言编号：", "Source assertion ID: ", "Quellenaussage-ID: ") + assertion.id);
      for (const [label, value] of changes) if (value || old) paragraphs.push(old
        ? `${label}: ${t("修改前", "Before", "Vorher")} ${oldFields.get(label) || "—"}\n${t("修改后", "After", "Nachher")} ${value || "—"}` : `${label}: ${value}`);
    }
    for (const id of oldAssertions.keys()) if (!chronologyDetails(next).assertions.some(item => item.id === id)) paragraphs.push(t("此快照移除的来源断言：", "Source assertion removed from this snapshot: ", "Aus diesem Stand entfernte Quellenaussage: ") + id);
  }
  return paragraphs;
}

export function chronologyWordInput(matter: MatterFacts, events: ChronologyEvent[], revision: number, createdAt: string, warnings: string[], history: ChronologyHistory[], locale: Locale) {
  const t = copy(locale), terms = chronologyTerms(locale), missing = t("未填写", "Not recorded", "Nicht erfasst");
  const rows: ChronologyWordRow[] = events.map(event => {
    const details = chronologyDetails(event), first = event.event.split("\n")[0], title = first.length > 180 ? first.slice(0, 177) + "…" : first;
    return { date: chronologyDateLabel(event.date, locale), dateUnverified: event.date.precision === "unknown", dateAsWritten: event.date.text, time: "", title,
      content: event.event === title ? "" : event.event, category: terms.eventType[details.eventType], actors: details.actors.join("; "), tags: "",
      status: [terms.decision[event.decision], ...(details.disputed ? [t("有争议", "Disputed", "Umstritten")] : [])].join("; "),
      key: details.key, planned: details.nature === "planned", note: event.note,
      details: [t("性质：", "Nature: ", "Einordnung: ") + terms.nature[details.nature],
        t("置信程度：", "Confidence: ", "Sicherheit: ") + terms.confidence[details.confidence],
        ...(details.issues.length ? [t("待核问题：", "Review issues: ", "Prüfpunkte: ") + details.issues.map(value => issueLabel(value, locale)).join("; ")] : []),
        ...(chronologyDateConflict(event) ? [t("来源日期存在不重合区间，请逐来源核对。", "Source dates do not overlap; compare each assertion.", "Quelldaten überschneiden sich nicht; jede Aussage prüfen.")] : []),
        ...(event.generatedByAi ? [t("助手生成，待人工复核", "AI-generated; requires human review", "KI-generiert; manuell prüfen")] : [])],
      sources: details.assertions.map(assertion => ({ label: chronologySourceLabel(assertion.source, locale), dates: [chronologyDateLabel(assertion.date, locale)], quotes: [assertion.source.quote],
        notes: [t("记录编号：", "Record ID: ", "Datensatz-ID: ") + event.id, t("来源断言编号：", "Source assertion ID: ", "Quellenaussage-ID: ") + assertion.id,
          ...assertionFields(assertion, locale, false).map(([label, value]) => `${label}: ${value || "—"}`),
          t("提取时间：", "Extracted at: ", "Extrahiert am: ") + event.extractedAt,
          t("复核时间：", "Reviewed at: ", "Geprüft am: ") + (event.reviewedAt ?? missing),
          ...(details.originIds.length ? [t("原记录：", "Original records: ", "Ursprungseinträge: ") + details.originIds.join("; ")] : []),
          ...(details.replacementIds.length ? [t("后续记录：", "Replacement records: ", "Nachfolgeeinträge: ") + details.replacementIds.join("; ")] : []),
          ...details.relations.map(link => `${relationLabel(link.kind, locale)}: ${link.eventId}; ${link.note}`)] })),
    };
  });
  const parties = matter.parties.map(party => party.type === "person" ? party.name : party.organizationName).join("; ");
  const actions: Record<ChronologyHistory["action"], string> = { extract: t("提取候选", "Candidates extracted", "Kandidaten extrahiert"), create: t("手工记录", "Manual record", "Manueller Eintrag"),
    review: t("修改与取舍", "Edit and decision", "Bearbeitung und Entscheidung"), merge: t("合并", "Merge", "Zusammenführung"), split: t("拆分", "Split", "Teilung"), link: t("关联", "Link", "Verknüpfung") };
  const when = (value: string) => locale === "zh" ? formatLocalDateTime(value) : value;
  const options: ChronologyWordOptions = { locale, createdAt,
    introduction: [t("案号：", "Case number: ", "Aktenzeichen: ") + (matter.caseNumber || missing) + "; " + t("法院：", "Court: ", "Gericht: ") + (matter.court || missing),
      t("当事人：", "Parties: ", "Parteien: ") + (parties || missing) + "; " + t("案由：", "Cause: ", "Gegenstand: ") + (matter.cause || missing),
      t("代理律师：", "Lawyer: ", "Rechtsanwalt: ") + (matter.lawyer || missing), t("大事记修订：", "Chronology revision: ", "Chronologierevision: ") + revision + "; " + when(createdAt),
      t("草稿，供律师复核。日期保留原文精度；发言、计划与推测不自动证明内容已发生。", "Draft for lawyer review. Source precision is preserved; statements, plans and inferences do not establish that the events occurred.", "Entwurf zur anwaltlichen Prüfung. Datumsgenauigkeit bleibt erhalten; Aussagen, Pläne und Annahmen belegen keinen Eintritt."), ...warnings],
    audit: history.map(entry => ({ title: `r${entry.revision} ${actions[entry.action]} ${when(entry.at)}`, paragraphs: historyParagraphs(entry, locale) })),
  };
  return { title: t("案件大事记（草稿）", "Fact chronology (draft)", "Sachverhaltschronologie (Entwurf)"), rows, options };
}
