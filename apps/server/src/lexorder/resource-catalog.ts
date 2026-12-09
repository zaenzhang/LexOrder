import { MAINLAND_JURISDICTION } from "./mainland.js";
import { loadRegisteredCitationProfiles } from "./cite-check/multi-jurisdiction.js";
import { listDocumentTemplateResources } from "./drafting/resources.js";
import { jurisdictionProvider, type JurisdictionResolution } from "./jurisdiction-provider.js";
import { jurisdictionCountry, jurisdictionLabel, normalizeJurisdictionCode } from "./multi-jurisdiction-schema.js";
import { readLexorderResearchSources } from "./research-sources.js";
import { readBundledStatuteIndex } from "./statute-library.js";
import {
  legalResearchProviders, researchCatalogCheckedAt,
  type RegionalResourceCatalog, type RegionalResearchSource,
} from "./resource-catalog-schema.js";

export type ResourceCatalogSelection = { jurisdictions: readonly string[]; all?: boolean };

/** Project only selected originals; resource owners retain validation and execution. */
export async function readRegionalResourceCatalog(
  selection: ResourceCatalogSelection, resolved?: JurisdictionResolution,
): Promise<RegionalResourceCatalog> {
  const jurisdictions = [...new Set(selection.jurisdictions.map(normalizeJurisdictionCode))];
  const all = selection.all === true;
  const scope = resolved ?? await jurisdictionProvider.forSelection(jurisdictions, all);
  const matches = (jurisdiction: string, codes: readonly string[]) =>
    codes.includes(jurisdiction) || codes.includes(jurisdictionCountry(jurisdiction));
  const includes = (codes: readonly string[]) => all || jurisdictions.some(code => matches(code, codes));
  const styles = jurisdictionProvider.resources(scope, "styles");
  const templates = jurisdictionProvider.resources(scope, "templates");
  const documentJurisdictions = [...new Set([...templates, ...styles].map(item => item.jurisdiction))];
  const citationResources = jurisdictionProvider.resources(scope, "citationProfiles");
  const [registries, statuteIndexes, documents, profiles] = await Promise.all([
    Promise.all(jurisdictionProvider.resources(scope, "researchSources").map(resource =>
      readLexorderResearchSources({}, resource.path))),
    Promise.all(jurisdictionProvider.resources(scope, "statutes").map(async resource => ({
      jurisdiction: resource.jurisdiction, index: await readBundledStatuteIndex(resource.path),
    }))),
    Promise.all(documentJurisdictions.map(async jurisdiction => {
      const template = templates.find(item => item.jurisdiction === jurisdiction);
      const style = styles.find(item => item.jurisdiction === jurisdiction);
      return { jurisdiction,
        ...await listDocumentTemplateResources(template?.path, style?.path) };
    })),
    loadRegisteredCitationProfiles(citationResources),
  ]);
  const mainlandSources: RegionalResearchSource[] = registries.flatMap(registry => registry.sources.map(source => ({
    ...source, jurisdictions: [registry.jurisdiction],
    ...(legalResearchProviders.some(provider => provider.id === source.id) ? { providerId: source.id } : {}),
  })));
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
  const citations: RegionalResourceCatalog["citations"] = scope.jurisdictions.map(jurisdiction => {
    const original = scope.profiles.find(item => item.jurisdiction === jurisdiction && item.citationAdapter === "cn-statutes");
    if (original
      && statuteIndexes.some(item => item.jurisdiction === jurisdiction)) return {
      jurisdiction, level: "original-text", profileId: original.jurisdiction, version: "bundled", ruleCount: 0,
    };
    const profile = profiles.find(value => normalizeJurisdictionCode(value.jurisdiction) === jurisdiction);
    return profile
      ? { jurisdiction, level: "format-only", profileId: profile.profileId, version: profile.version, ruleCount: profile.rules.length }
      : { jurisdiction, level: "unavailable", profileId: null, version: null, ruleCount: 0 };
  });
  const gaps: string[] = [];
  if (!jurisdictions.length) gaps.push("尚未设置资料地区；可单次选择地区或查看全部资料。选择资料不会改写案件。 ");
  if (!all) for (const jurisdiction of jurisdictions) {
    if (statuteIndexes.some(item => item.jurisdiction === jurisdiction)
      && documents.some(item => item.jurisdiction === jurisdiction)) continue;
    const name = jurisdictionLabel(jurisdiction);
    gaps.push(`${name}尚无随包法规原文库、文书模板或版式；网站入口不代表离线全文覆盖。`);
    if (!sources.some(source => matches(jurisdiction, source.jurisdictions))) gaps.push(`${name}尚无已收录的检索来源。`);
  }
  return {
    selection: { jurisdictions, all },
    versions: { mainlandSources: registries.find(item => item.jurisdiction === MAINLAND_JURISDICTION)?.version ?? "unselected",
      researchProvidersCheckedAt: researchCatalogCheckedAt },
    sources,
    statutes: statuteIndexes.flatMap(({ jurisdiction, index }) => index.statutes.map(entry => ({
      id: entry.id, title: entry.title, jurisdiction, versionId: entry.versionId,
      effectiveFrom: entry.effectiveFrom, sourceUrl: entry.sourceUrl, articleCount: entry.articleCount,
    }))),
    templates: documents.flatMap(({ jurisdiction, templates }) =>
      templates.map(({ id, title, kind }) => ({ id, title, kind, jurisdiction }))),
    styles: documents.flatMap(({ jurisdiction, styles }) => styles.map(style => ({ ...style, jurisdiction }))),
    citations, gaps, resourceScope: jurisdictionProvider.snapshot(scope),
  };
}
