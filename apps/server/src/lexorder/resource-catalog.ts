import { loadCitationProfiles } from "./cite-check/multi-jurisdiction.js";
import { listDocumentTemplateResources } from "./drafting/service.js";
import { jurisdictionCountry, jurisdictionLabel, normalizeJurisdictionCode } from "./multi-jurisdiction-schema.js";
import { readLexorderResearchSources } from "./research-sources.js";
import { readBundledStatuteIndex } from "./statute-library.js";
import {
  legalResearchProviders, researchCatalogCheckedAt,
  type RegionalResourceCatalog, type RegionalResearchSource,
} from "./resource-catalog-schema.js";

export type ResourceCatalogSelection = { jurisdictions: readonly string[]; all?: boolean };

/** Only metadata is projected; documents, credentials and installed skills keep their owners. */
export async function readRegionalResourceCatalog(selection: ResourceCatalogSelection): Promise<RegionalResourceCatalog> {
  const jurisdictions = [...new Set(selection.jurisdictions.map(normalizeJurisdictionCode))];
  const all = selection.all === true;
  const matches = (jurisdiction: string, codes: readonly string[]) =>
    codes.includes(jurisdiction) || codes.includes(jurisdictionCountry(jurisdiction));
  const includes = (codes: readonly string[]) => all || jurisdictions.some(code => matches(code, codes));
  const [mainland, statuteIndex, documents, profiles] = await Promise.all([
    readLexorderResearchSources(), readBundledStatuteIndex(), listDocumentTemplateResources(), loadCitationProfiles(),
  ]);
  const mainlandSources: RegionalResearchSource[] = mainland.sources.map(source => ({
    ...source, jurisdictions: [mainland.jurisdiction],
    ...(legalResearchProviders.some(provider => provider.id === source.id) ? { providerId: source.id } : {}),
  }));
  const providerSources: RegionalResearchSource[] = legalResearchProviders.filter(provider =>
    !mainlandSources.some(source => source.id === provider.id),
  ).map(provider => ({
    id: provider.id, providerId: provider.id, name: provider.name, jurisdictions: [...provider.countries],
    category: "commercial", url: provider.researchUrl, requiresLogin: true,
    verifiedOn: researchCatalogCheckedAt,
    capabilities: { open: "documented", search: "login-required", fullText: "login-required" },
    notes: "既有法律数据库登录目录；实际检索及全文范围取决于账号授权。目录记录不代表已连接或已完成查询。",
  }));
  const sourceRank = (source: RegionalResearchSource) => {
    const index = jurisdictions.findIndex(code => matches(code, source.jurisdictions));
    return index < 0 ? jurisdictions.length : index;
  };
  const sources = [...mainlandSources, ...providerSources].filter(source => includes(source.jurisdictions))
    .sort((left, right) => sourceRank(left) - sourceRank(right));
  const mainlandIncluded = includes(["cn-mainland", "CN"]);
  const citationJurisdictions = all
    ? [...new Set(["cn-mainland", ...profiles.map(profile => normalizeJurisdictionCode(profile.jurisdiction)), ...jurisdictions])]
    : jurisdictions;
  const citations: RegionalResourceCatalog["citations"] = citationJurisdictions.map(jurisdiction => {
    if (jurisdiction === "cn-mainland") return {
      jurisdiction, level: "original-text", profileId: "cn-mainland", version: "bundled", ruleCount: 0,
    };
    const profile = profiles.find(value => normalizeJurisdictionCode(value.jurisdiction) === jurisdiction);
    return profile
      ? { jurisdiction, level: "format-only", profileId: profile.profileId, version: profile.version, ruleCount: profile.rules.length }
      : { jurisdiction, level: "unavailable", profileId: null, version: null, ruleCount: 0 };
  });
  const gaps: string[] = [];
  if (!jurisdictions.length) gaps.push("尚未设置资料地区；可单次选择地区或查看全部资料。选择资料不会改写案件。 ");
  if (!all) for (const jurisdiction of jurisdictions) {
    if (jurisdiction === "cn-mainland") continue;
    const name = jurisdictionLabel(jurisdiction);
    gaps.push(`${name}尚无随包法规原文库、文书模板或版式；网站入口不代表离线全文覆盖。`);
    if (!sources.some(source => matches(jurisdiction, source.jurisdictions))) gaps.push(`${name}尚无已收录的检索来源。`);
  }
  return {
    selection: { jurisdictions, all },
    versions: { mainlandSources: mainland.version, researchProvidersCheckedAt: researchCatalogCheckedAt },
    sources,
    statutes: mainlandIncluded ? statuteIndex.statutes.map(entry => ({
      id: entry.id, title: entry.title, jurisdiction: "cn-mainland", versionId: entry.versionId,
      effectiveFrom: entry.effectiveFrom, sourceUrl: entry.sourceUrl, articleCount: entry.articleCount,
    })) : [],
    templates: mainlandIncluded ? documents.templates.map(({ id, title, kind }) => ({ id, title, kind, jurisdiction: "cn-mainland" })) : [],
    styles: mainlandIncluded ? documents.styles.map(style => ({ ...style, jurisdiction: "cn-mainland" })) : [],
    citations, gaps,
  };
}
