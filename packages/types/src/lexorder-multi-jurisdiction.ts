import { z } from "zod";
import { LegalContextInputSchema, LegalContextSchema, type LegalContext } from "./lexorder-legal-context.js";

/** Display choices are identifiers, not a statement that substantive law is bundled. */
export const JURISDICTION_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "cn-mainland", label: "中国内地" },
  { value: "cn-hk", label: "中国香港（占位）" },
  { value: "GB-EW", label: "英格兰和威尔士" },
  { value: "GB-SCT", label: "苏格兰" },
  { value: "GB-NIR", label: "北爱尔兰" },
  { value: "GB", label: "英国（未细分）" },
  { value: "DE", label: "德国" },
  { value: "EU", label: "欧盟" },
  { value: "FR", label: "法国" },
  { value: "JP", label: "日本" },
  { value: "SG", label: "新加坡" },
  { value: "US", label: "美国（未细分）" },
  { value: "US-FED", label: "美国联邦" },
  { value: "US-CA", label: "美国加利福尼亚州" },
  { value: "US-NY", label: "美国纽约州" },
  { value: "US-DE", label: "美国特拉华州" },
];

const aliases = new Map<string, string>([
  ...JURISDICTION_OPTIONS.map(({ value }): [string, string] => [value.toUpperCase(), value]),
  ["CN", "cn-mainland"], ["HK", "cn-hk"],
  ["GB-EAW", "GB-EW"], ["UK-EW", "GB-EW"], ["UK", "GB"],
]);

/** Preserve unknown identifiers; a country code must not imply a constituent legal system. */
export function normalizeJurisdictionCode(value: string): string {
  const trimmed = value.trim();
  return aliases.get(trimmed.toUpperCase()) ?? trimmed;
}

export function jurisdictionLabel(value: string): string {
  const code = normalizeJurisdictionCode(value);
  return JURISDICTION_OPTIONS.find(option => option.value === code)?.label ?? code;
}

export const JurisdictionCodeSchema = z.string().trim().min(1).max(120)
  .refine(value => !/[\u0000-\u001f\u007f]/u.test(value), "法域名称不能包含换行或控制字符。")
  .transform(normalizeJurisdictionCode);
export const JurisdictionListSchema = z.array(JurisdictionCodeSchema).max(32)
  .transform(values => [...new Set(values)]);

/** Omitted fields preserve saved values; an explicit empty array clears that selection. */
export const LegalContextUpdateSchema = LegalContextInputSchema.extend({
  governingLaw: JurisdictionListSchema.optional(),
  comparative: JurisdictionListSchema.optional(),
  asOf: z.iso.date().nullable().optional(),
  expectedContext: LegalContextSchema.optional(),
});
export type LegalContextUpdate = z.infer<typeof LegalContextUpdateSchema>;

export type JurisdictionContext = Pick<LegalContext, "forum" | "governingLaw" | "comparative">;

export function caseJurisdictions(context: JurisdictionContext): string[] {
  return [...new Set([
    ...context.governingLaw, ...(context.forum ? [context.forum] : []), ...context.comparative,
  ].map(normalizeJurisdictionCode))];
}

/** A source's country is useful for ranking, never for deciding the governing law. */
export function jurisdictionCountry(value: string): string {
  const code = normalizeJurisdictionCode(value);
  if (code === "cn-mainland") return "CN";
  if (code === "cn-hk") return "HK";
  return /^[A-Z]{2}-[A-Z0-9-]+$/u.test(code) ? code.slice(0, 2) : code;
}

function matchRank(selected: readonly string[], candidates: readonly string[]): number | undefined {
  if (selected.some(code => candidates.includes(code))) return 0;
  // Only a broad candidate (e.g. GB) matches a selected constituent jurisdiction.
  // England and Wales and Scotland must not match each other via their country.
  if (selected.some(code => candidates.includes(jurisdictionCountry(code)))) return 1;
  return undefined;
}

export function prioritizeByJurisdiction<T>(
  items: readonly T[], context: JurisdictionContext, codes: (item: T) => readonly string[],
): T[] {
  const groups = [context.governingLaw, context.forum ? [context.forum] : [], context.comparative]
    .map(group => group.map(normalizeJurisdictionCode));
  const rank = (item: T): number => {
    const candidates = codes(item).map(normalizeJurisdictionCode);
    for (const [index, group] of groups.entries()) {
      const match = matchRank(group, candidates);
      if (match !== undefined) return index * 10 + match;
    }
    return 100;
  };
  return items.map((item, index) => ({ item, index, rank: rank(item) }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map(({ item }) => item);
}

/** Bare language tags such as `de` or `zh-Hans` are deliberately not jurisdiction tags. */
export function jurisdictionCodesFromTags(tags: readonly string[]): string[] {
  return [...new Set(tags.flatMap(tag => {
    const explicit = /^(?:jurisdiction|法域)[:=](.+)$/u.exec(tag);
    if (explicit) return [normalizeJurisdictionCode(explicit[1])];
    if (tag === "cn-mainland" || tag === "cn-hk" || tag === "uk-ew"
      || /^[A-Z]{2}(?:-[A-Z0-9]+)*$/u.test(tag)) return [normalizeJurisdictionCode(tag)];
    return [];
  }))];
}

