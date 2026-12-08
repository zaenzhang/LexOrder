import type { ReviewLibraryEntry } from "@legalwork/types/reviews";
import { reviewLibraryKind, reviewLibraryPrompts } from "@legalwork/types/reviews";
import { matchesContentApplicability, resolveContentApplicability, type ContentJurisdictionFilter } from "@legalwork/types/content-applicability";
import { contentApplicabilityLabel } from "@/lexorder/library-applicability";
import { currentLocale, t } from "@/i18n";


const copy = {
  zh: { bundled: "随包原件（只读）", declared: "适用范围说明（作者声明）", missing: "旧条目未声明适用范围；可编辑个人条目后补充。", boundary: "分类依据作者或来源声明，不表示已经完成法律适用审核。", mode: "范围类型", general: "通用", jurisdictions: "指定法域", unspecified: "未标注", regions: "可选择多个法域", statement: "说明范围、用途和限制；分类不会修改问题正文或本案法域。" },
  en: { bundled: "Bundled original (read only)", declared: "Scope statement (author declaration)", missing: "This older item has no scope declaration. You can add one by editing your personal entry.", boundary: "Categories reflect author or source declarations, not a completed legal-applicability audit.", mode: "Scope type", general: "General", jurisdictions: "Specific jurisdictions", unspecified: "Unspecified", regions: "Select one or more jurisdictions", statement: "Describe scope, purpose and limits. Categories do not change the question text or the matter’s jurisdiction." },
  de: { bundled: "Mitgeliefertes Original (schreibgeschützt)", declared: "Geltungsbereich (Angabe des Autors)", missing: "Für diesen älteren Eintrag ist kein Geltungsbereich angegeben. Er lässt sich im persönlichen Eintrag ergänzen.", boundary: "Kategorien beruhen auf Angaben des Autors oder der Quelle, nicht auf einer abgeschlossenen rechtlichen Anwendbarkeitsprüfung.", mode: "Art des Geltungsbereichs", general: "Allgemein", jurisdictions: "Bestimmte Rechtsordnungen", unspecified: "Nicht angegeben", regions: "Eine oder mehrere Rechtsordnungen wählen", statement: "Geltungsbereich, Zweck und Grenzen angeben. Kategorien ändern weder Frageninhalt noch Fallrecht." },
};
export const reviewScopeText = (key: keyof typeof copy.zh) => copy[currentLocale()][key];
export const reviewEntryScope = (entry: ReviewLibraryEntry) => resolveContentApplicability(entry);
export const reviewPromptScopes = (item: ReturnType<typeof reviewLibraryPrompts>[number]) => [reviewEntryScope(item.entry), ...item.sets.map(reviewEntryScope)];
export function reviewSourceLabel(source: ReviewLibraryEntry["source"]) {
  return source === "bundled" ? reviewScopeText("bundled") : t(source === "builtin" ? "review.starters" : source === "firm" ? "review.from_firm" : "review.saved");
}
export function classifyReviewLibrary(entries: ReviewLibraryEntry[], search: string, filter: ContentJurisdictionFilter) {
  const seen = new Set<string>();
  entries = entries.filter(entry => entry.source !== "bundled" && !seen.has(entry.id) && Boolean(seen.add(entry.id)));
  const matches = (...text: string[]) => text.join(" ").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const searchedSets = entries.filter(entry => reviewLibraryKind(entry) === "set" && matches(entry.name, entry.description, ...entry.tags,
    ...entry.columns.map(column => `${column.label} ${column.question}`), contentApplicabilityLabel(reviewEntryScope(entry))));
  const searchedPrompts = reviewLibraryPrompts(entries).filter(item => matches(item.column.label, item.column.question, item.column.hint,
    ...item.entry.tags, ...item.sets.map(set => set.name), contentApplicabilityLabel(reviewPromptScopes(item))));
  const scopeSets = searchedSets.filter(entry => matchesContentApplicability(reviewEntryScope(entry), filter));
  const scopePrompts = searchedPrompts.filter(item => matchesContentApplicability(reviewPromptScopes(item), filter));
  return { searchedSets, searchedPrompts, scopeSets, scopePrompts,
    sets: scopeSets,
    prompts: scopePrompts,
  };
}
