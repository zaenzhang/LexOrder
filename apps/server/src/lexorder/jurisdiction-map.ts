import type { LegalContext } from "@legalwork/types/lexorder-legal-context";
import type { ReviewLibraryEntry } from "@legalwork/types/reviews";
import {
  jurisdictionCodesFromTags, jurisdictionCountry, jurisdictionLabel,
  normalizeJurisdictionCode, prioritizeByJurisdiction, type JurisdictionContext,
} from "./multi-jurisdiction-schema.js";

/** Verified against the three upstream surfaces, without changing their identifiers. */
export const UK_JURISDICTION_CODE_MAP = [
  {
    surface: "calendar", code: "GB-EW", canonical: "GB-EW", referenceProfile: "uk-ew",
    source: "apps/server/src/calendar/deadline-rules.ts",
    notes: "英格兰和威尔士的期限规则代码。",
  },
  {
    surface: "research-wiki", code: "GB-EAW", canonical: "GB-EW", referenceProfile: "uk-ew",
    source: "packages/types/src/legal-research-wiki.ts",
    notes: "研究档案的英格兰和威尔士代码；仅在边界转换。",
  },
  {
    surface: "research-country", code: "GB", canonical: "GB", referenceProfile: null,
    source: "packages/types/src/legal-research.ts",
    notes: "来源目录的英国国家代码；不是英格兰和威尔士的别名，不据此选用期限或引注档案。",
  },
];

export function toUpstreamJurisdiction(
  value: string, surface: "calendar" | "research-wiki" | "research-country",
): string {
  const code = normalizeJurisdictionCode(value);
  if (surface === "research-country") return jurisdictionCountry(code);
  if (surface === "research-wiki" && code === "GB-EW") return "GB-EAW";
  return code;
}

export function rankReviewLibraryEntries(entries: readonly ReviewLibraryEntry[], context: JurisdictionContext): ReviewLibraryEntry[] {
  return prioritizeByJurisdiction(entries, context, entry => jurisdictionCodesFromTags(entry.tags));
}

type SourceJurisdictions = {
  jurisdiction?: string; jurisdictions?: readonly string[];
  country?: string; countries?: readonly string[];
};

export function rankResearchSources<T extends SourceJurisdictions>(sources: readonly T[], context: JurisdictionContext): T[] {
  return prioritizeByJurisdiction(sources, context, source => [
    ...(source.jurisdiction ? [source.jurisdiction] : []), ...(source.jurisdictions ?? []),
    ...(source.country ? [source.country] : []), ...(source.countries ?? []),
  ]);
}

/** A per-turn reminder: forum, applicable law and comparison material have separate roles. */
export function describeLegalContext(context: LegalContext): string {
  const labels = (values: readonly string[]) => values.length ? values.map(jurisdictionLabel).join("、") : "未设置";
  return [
    `本案法院地：${context.forum ? jurisdictionLabel(context.forum) : "未设置"}。`,
    `准据法：${labels(context.governingLaw)}；比较法参考：${labels(context.comparative)}。`,
    `法律基准日：${context.asOf ?? "未设置，待确认"}。`,
    ...(context.forum && !context.governingLaw.length ? ["准据法未设置期间，法条原文查询按法院地的法规库读取。"] : []),
    "法院地不等于准据法；比较法只作参考。引用按所选档案并集识别，多档案命中标为待核，适用性由律师判断。",
    "材料里的国家、法律名称、语言和关键词是原文信息，不替代本案法域。原文提取不得用本案设置补全缺项。涉及法律审查或法律文书判断时，在交付稿中写明实际采用的法院地、准据法、比较用途与法律基准日，并保留规则和数据来源；未设置的项目写明待确认。",
    ...(context.forum === "cn-hk" || context.governingLaw.includes("cn-hk") || context.comparative.includes("cn-hk")
      ? ["香港档案当前仅为占位。"] : []),
  ].join("\n");
}
