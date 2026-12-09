import { Globe2 } from "lucide-react";
import { CONTENT_JURISDICTION_OPTIONS, contentApplicabilityScopes, isContentJurisdictionFilter, matchesContentApplicability, type ContentApplicabilityValue, type ContentJurisdictionFilter } from "@legalwork/types/content-applicability";
import { FilterSelect } from "@/components/filter-select";
import { currentLocale } from "@/i18n";

const copy = {
  zh: { label: "适用法域", all: "全部", general: "通用", unspecified: "未标注", declared: "适用法域" },
  en: { label: "Applicable jurisdiction", all: "All", general: "General", unspecified: "Unspecified", declared: "Applicable jurisdiction" },
  de: { label: "Anwendbare Rechtsordnung", all: "Alle", general: "Allgemein", unspecified: "Nicht angegeben", declared: "Rechtsordnung" },
};
export function contentApplicabilityEmptyText() {
  return { zh: "此法域下没有匹配内容。可切换到全部、通用或未标注继续查找。", en: "No matching content in this scope. Try All, General or Unspecified.", de: "Keine passenden Inhalte in diesem Geltungsbereich. Alle, Allgemein oder Nicht angegeben wählen." }[currentLocale()];
}
const regionLabels: Record<string, { en: string; de: string }> = {
  "cn-mainland": { en: "Mainland China", de: "Festlandchina" }, "cn-hk": { en: "Hong Kong, China", de: "Hongkong, China" },
  "GB-EW": { en: "England and Wales", de: "England und Wales" }, "GB-SCT": { en: "Scotland", de: "Schottland" }, "GB-NIR": { en: "Northern Ireland", de: "Nordirland" },
  GB: { en: "United Kingdom (unspecified)", de: "Vereinigtes Königreich (nicht unterteilt)" }, DE: { en: "Germany", de: "Deutschland" }, EU: { en: "European Union", de: "Europäische Union" },
  FR: { en: "France", de: "Frankreich" }, JP: { en: "Japan", de: "Japan" }, SG: { en: "Singapore", de: "Singapur" }, US: { en: "United States (unspecified)", de: "USA (nicht unterteilt)" },
  "US-FED": { en: "United States · Federal", de: "USA · Bundesrecht" }, "US-CA": { en: "California, US", de: "Kalifornien, USA" }, "US-NY": { en: "New York, US", de: "New York, USA" }, "US-DE": { en: "Delaware, US", de: "Delaware, USA" },
  AT: { en: "Austria", de: "Österreich" }, INT: { en: "International law", de: "Internationales Recht" }, "INT-ECHR": { en: "European Convention on Human Rights", de: "Europäische Menschenrechtskonvention" },
};
export function contentJurisdictionLabel(code: string): string {
  const locale = currentLocale();
  return locale === "zh" ? CONTENT_JURISDICTION_OPTIONS.find(option => option.value === code)?.label ?? code : regionLabels[code]?.[locale] ?? code;
}
export function contentApplicabilityLabel(value: ContentApplicabilityValue): string {
  const c = copy[currentLocale()];
  return [...new Set(contentApplicabilityScopes(value).flatMap(scope => scope.kind === "jurisdictions" ? scope.codes.map(contentJurisdictionLabel) : [c[scope.kind]]))].join(" · ");
}
export function ContentApplicabilityNote({ value }: { value: ContentApplicabilityValue }) {
  return <span className="text-xs text-muted-foreground">{copy[currentLocale()].declared}：{contentApplicabilityLabel(value)}</span>;
}
export function ContentApplicabilityFilter({ value, onChange, items, visible = true }: {
  value: ContentJurisdictionFilter; onChange: (value: ContentJurisdictionFilter) => void; items: readonly ContentApplicabilityValue[];
  visible?: boolean;
}) {
  const c = copy[currentLocale()];
  const filters: { value: ContentJurisdictionFilter; label: string }[] = [
    { value: "all", label: c.all }, { value: "general", label: c.general },
    ...CONTENT_JURISDICTION_OPTIONS.map((option): { value: ContentJurisdictionFilter; label: string } => ({ value: `jurisdiction:${option.value}`, label: contentJurisdictionLabel(option.value) })),
    { value: "unspecified", label: c.unspecified },
  ];
  const options = filters.map(filter => ({ ...filter, count: items.filter(item => matchesContentApplicability(item, filter.value)).length }))
    .map(filter => ({ value: filter.value, label: `${filter.label} (${filter.count})` }));
  return <FilterSelect visible={visible} icon={Globe2} label={c.label} value={value} active={value !== "all"} options={options} onChange={next => { if (isContentJurisdictionFilter(next)) onChange(next); }} />;
}
