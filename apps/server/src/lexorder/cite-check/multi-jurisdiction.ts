import { MAINLAND_JURISDICTION } from "../mainland.js";
import { z } from "zod";
import type { ServerConfig } from "../../types.js";
import type { CiteCheckCitation, CiteCheckVerification } from "@legalwork/types/lexorder-cite-check";
import type { LegalContext } from "@legalwork/types/lexorder-legal-context";
import { ApiError } from "../../errors.js";
import { readJson } from "../json-store.js";
import { jurisdictionProvider } from "../jurisdiction-provider.js";
import {
  caseJurisdictions, jurisdictionLabel, normalizeJurisdictionCode,
  type JurisdictionCitationCoverage,
} from "../multi-jurisdiction-schema.js";
import { loadCitationGrammar } from "./extract.js";
import { loadCiteCheckLibrary, noOriginalTextLibrary, verifyCitation, type CiteCheckLibrary } from "./verify.js";

const basisSchema = z.object({ name: z.string().min(1), article: z.string().min(1), officialUrls: z.array(z.url()).min(1) });
const ruleSchema = z.object({
  id: z.string().min(1), kind: z.enum(["statute", "case"]), pattern: z.string().min(1), normalize: z.string().min(1),
  status: z.literal("draft"), basis: basisSchema, notes: z.string(),
});
const profileSchema = z.object({
  jurisdiction: z.string().min(1), profileId: z.string().min(1), version: z.string().min(1), status: z.literal("draft"),
  notes: z.string(), rules: z.array(ruleSchema),
  provenance: z.object({ repository: z.string(), path: z.string(), blobSha: z.string().regex(/^[a-f0-9]{40}$/u) }),
});
const registrySchema = z.object({ version: z.literal(1), status: z.literal("draft"), profiles: z.array(profileSchema) });
export type CitationProfile = z.infer<typeof profileSchema>;

/** Structurally identical to the existing safe DOCX/text extractor's paragraph output. */
export type CitationParagraph = {
  text: string; number: number; section: number; page?: number; part?: "footnotes" | "endnotes";
};
type ProfileMatch = { jurisdiction: string; profileId: string; ruleId: string; normalized: string; notes: string[] };
type LocatedMatch = { citation: CiteCheckCitation; profile: ProfileMatch };
export type JurisdictionCitation = {
  citation: CiteCheckCitation;
  status: "identified" | "needs_review";
  matches: ProfileMatch[];
};
export type MultiJurisdictionExtraction = {
  citations: JurisdictionCitation[];
  coverage: JurisdictionCitationCoverage;
};

function jsPattern(pattern: string): RegExp {
  return new RegExp(pattern.replaceAll("(?P<", "(?<"), "gu");
}

export async function loadCitationProfiles(path?: string): Promise<CitationProfile[]> {
  if (path) return readCitationProfileFile(path);
  const catalog = await jurisdictionProvider.forSelection([], true);
  return loadRegisteredCitationProfiles(jurisdictionProvider.resources(catalog, "citationProfiles"));
}

async function readCitationProfileFile(path: string): Promise<CitationProfile[]> {
  try {
    const registry = registrySchema.parse(await readJson(path));
    const seen = new Set<string>();
    for (const profile of registry.profiles) {
      const code = normalizeJurisdictionCode(profile.jurisdiction);
      if (code === "cn-hk" || code === MAINLAND_JURISDICTION || seen.has(code)) {
        throw new Error("占位档案、重复档案或大陆专用规则不能覆盖现有实现。");
      }
      seen.add(code);
      const rules = new Set<string>();
      for (const rule of profile.rules) {
        if (rules.has(rule.id) || jsPattern(rule.pattern).test("")) throw new Error("引注规则重复或匹配空文本。");
        rules.add(rule.id);
      }
    }
    return registry.profiles;
  } catch (error) {
    throw new ApiError(500, "lexorder_citation_profiles", "随包多法域引注档案无法读取，请重新安装完整资源。", {
      detail: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function loadRegisteredCitationProfiles(refs: readonly { jurisdiction: string; path: string }[]): Promise<CitationProfile[]> {
  const paths = new Map<string, string[]>();
  for (const ref of refs) {
    const existing = paths.get(ref.path);
    if (existing) existing.push(ref.jurisdiction);
    else paths.set(ref.path, [ref.jurisdiction]);
  }
  const registries = await Promise.all([...paths].map(async ([path, jurisdictions]) => ({
    jurisdictions, profiles: await readCitationProfileFile(path),
  })));
  const seen = new Set<string>();
  const registered: CitationProfile[] = [];
  for (const { jurisdictions, profiles } of registries) {
    for (const profile of profiles) {
      const code = normalizeJurisdictionCode(profile.jurisdiction);
      if (seen.has(code)) throw new ApiError(500, "lexorder_citation_profiles", `多个引注规则文件重复声明了 ${code}，请检查法域资源登记。`);
      seen.add(code);
    }
    registered.push(...matchingProfiles(jurisdictions, profiles));
  }
  return registered;
}

/** Resolve the source of each check once. Format-only references have no mainland original to load. */
export async function loadMatterCitationResources(workspace: { path: string; id?: string }, config?: ServerConfig) {
  const scope = await jurisdictionProvider.forWorkspace(workspace, "citation", config);
  const adapter = scope.profiles.find(profile => profile.citationAdapter === "cn-statutes");
  const originals = jurisdictionProvider.resources(scope, "statutes").filter(resource => resource.jurisdiction === adapter?.jurisdiction);
  const grammarRoot = jurisdictionProvider.resources(scope, "profile").find(resource => resource.jurisdiction === adapter?.jurisdiction);
  if (adapter && (!originals.length || !grammarRoot)) {
    throw new ApiError(422, "lexorder_jurisdiction_resource_unavailable", "本次内地核引缺少原文库或引注规则。");
  }
  const foreign = jurisdictionProvider.resources(scope, "citationProfiles");
  const [library, grammar, profiles] = await Promise.all([
    originals.length ? loadCiteCheckLibrary(originals.map(item => item.path)) : noOriginalTextLibrary,
    grammarRoot ? loadCitationGrammar(grammarRoot.path) : null,
    loadRegisteredCitationProfiles(foreign),
  ]);
  return { context: scope.context, library, grammar, profiles };
}

function matchingProfiles(selected: readonly string[], profiles: readonly CitationProfile[]) {
  const ids = new Set(selected);
  // The reference state profiles inherit federal citation syntax, not federal governing law.
  if (["US-CA", "US-NY", "US-DE"].some(code => ids.has(code))) ids.add("US-FED");
  return profiles.filter(profile => ids.has(normalizeJurisdictionCode(profile.jurisdiction)));
}

function selectedProfiles(context: LegalContext, profiles: readonly CitationProfile[]) {
  const selected = caseJurisdictions(context);
  return { selected, active: matchingProfiles(selected, profiles) };
}

export function citationCoverage(context: LegalContext, profiles: readonly CitationProfile[]): JurisdictionCitationCoverage {
  const { selected, active } = selectedProfiles(context, profiles);
  const supported = new Set([MAINLAND_JURISDICTION, ...active.map(profile => normalizeJurisdictionCode(profile.jurisdiction))]);
  const unsupported = selected.filter(code => code !== "cn-hk" && !supported.has(code));
  const placeholders = selected.filter(code => code === "cn-hk");
  return {
    status: "draft", selected,
    context: { forum: context.forum, governingLaw: [...context.governingLaw], comparative: [...context.comparative], asOf: context.asOf },
    profiles: [
      ...(selected.includes(MAINLAND_JURISDICTION) ? [{ jurisdiction: MAINLAND_JURISDICTION, profileId: MAINLAND_JURISDICTION, version: "bundled" }] : []),
      ...active.map(({ jurisdiction, profileId, version }) => ({ jurisdiction, profileId, version })),
    ],
    unsupported, placeholders,
    notes: [
      "引注规则取法院地、准据法和比较法所选档案的并集；语法命中不证明法律适用或现行有效。",
      ...(selected.length ? [] : ["尚未设置法域；请在案件标题旁设置后重新核对。"]),
      ...(unsupported.length ? [`尚无引注档案：${unsupported.map(jurisdictionLabel).join("、")}。未识别不等于不存在引用。`] : []),
      ...(placeholders.length ? ["中国香港保持占位，未启用引注或期限规则。"] : []),
      ...(active.some(profile => profile.jurisdiction === "US-FED") && !selected.includes("US-FED")
        ? ["美国州级档案继承联邦引注格式；此继承不改变本案准据法。"] : []),
    ],
  };
}

function normalizeMatch(template: string, match: RegExpMatchArray): string {
  return template.replace(/\$\{([A-Za-z][A-Za-z0-9_]*)\}/gu, (_token, key: string) => match.groups?.[key] ?? "");
}

function foreignMatches(paragraph: CitationParagraph, profile: CitationProfile): LocatedMatch[] {
  const rows: LocatedMatch[] = [];
  for (const rule of profile.rules) {
    for (const match of paragraph.text.matchAll(jsPattern(rule.pattern))) {
      if (!match[0] || match.index === undefined) continue;
      const normalized = normalizeMatch(rule.normalize, match);
      const location = {
        paragraph: paragraph.number, page: paragraph.page, part: paragraph.part,
        start: match.index, end: match.index + match[0].length,
      };
      const citation: CiteCheckCitation = rule.kind === "case"
        ? { kind: "case_number", raw: match[0], location, caseNumber: normalized }
        : { kind: "statute", raw: match[0], location, law: match.groups?.title };
      rows.push({ citation, profile: {
        jurisdiction: normalizeJurisdictionCode(profile.jurisdiction), profileId: profile.profileId, ruleId: rule.id, normalized,
        notes: [
          `${profile.profileId}@${profile.version}/${rule.id}（草案）：${normalized}`,
          `${rule.basis.name}；${rule.basis.article}；${rule.basis.officialUrls.join("；")}`,
          ...(rule.notes ? [rule.notes] : []),
        ],
      } });
    }
  }
  return rows;
}

function sameParagraph(left: CiteCheckCitation, right: CiteCheckCitation): boolean {
  return left.location.paragraph === right.location.paragraph && left.location.part === right.location.part
    && left.location.page === right.location.page;
}

/** The caller supplies existing CN extraction and paragraph reading; no duplicate DOCX parser. */
export function extractMultiJurisdictionCitations(
  paragraphs: readonly CitationParagraph[], context: LegalContext,
  mainlandCitations: readonly CiteCheckCitation[], profiles: readonly CitationProfile[],
): MultiJurisdictionExtraction {
  const { selected, active } = selectedProfiles(context, profiles);
  const candidates: LocatedMatch[] = selected.includes(MAINLAND_JURISDICTION) ? mainlandCitations.map(citation => ({
    citation, profile: { jurisdiction: MAINLAND_JURISDICTION, profileId: MAINLAND_JURISDICTION, ruleId: "existing-extractor",
      normalized: citation.raw, notes: [] },
  })) : [];
  for (const paragraph of paragraphs) {
    for (const profile of active) {
      candidates.push(...foreignMatches(paragraph, profile));
      if (candidates.length > 10_000) throw new ApiError(413, "lexorder_cite_check_count", "识别候选过多，请分段核对。");
    }
  }
  candidates.sort((left, right) => left.citation.location.paragraph - right.citation.location.paragraph
    || left.citation.location.start - right.citation.location.start || right.citation.location.end - left.citation.location.end);

  const citations: JurisdictionCitation[] = [];
  for (const candidate of candidates) {
    const previous = citations.at(-1);
    const overlaps = previous && sameParagraph(previous.citation, candidate.citation)
      && candidate.citation.location.start < previous.citation.location.end;
    if (!overlaps) {
      citations.push({ citation: candidate.citation, status: "identified", matches: [candidate.profile] });
      continue;
    }
    const duplicate = previous.matches.some(match => match.profileId === candidate.profile.profileId
      && match.ruleId === candidate.profile.ruleId && match.normalized === candidate.profile.normalized);
    if (!duplicate) previous.matches.push(candidate.profile);
    // Keep a representative spanning the full overlap, so a shorter foreign pattern
    // cannot evade ambiguity just because another profile includes a subsection.
    if (candidate.citation.location.end > previous.citation.location.end) {
      const paragraph = paragraphs.find(row => row.number === candidate.citation.location.paragraph
        && row.part === candidate.citation.location.part && row.page === candidate.citation.location.page);
      previous.citation = { ...previous.citation,
        raw: paragraph?.text.slice(previous.citation.location.start, candidate.citation.location.end) ?? previous.citation.raw,
        location: { ...previous.citation.location, end: candidate.citation.location.end },
      };
    }
    if (new Set(previous.matches.map(match => match.jurisdiction)).size > 1 || previous.matches.length > 1) {
      previous.status = "needs_review";
    }
  }
  return { citations, coverage: citationCoverage(context, profiles) };
}

export async function verifyJurisdictionCitation(
  result: JurisdictionCitation, library: CiteCheckLibrary, asOf: string, today: string,
): Promise<CiteCheckVerification> {
  const jurisdictions = [...new Set(result.matches.map(match => match.jurisdiction))];
  if (result.status === "identified" && jurisdictions.length === 1 && jurisdictions[0] === MAINLAND_JURISDICTION) {
    return verifyCitation(result.citation, library, asOf, today);
  }
  return {
    lawStatus: "unresolved", articleStatus: "unresolved", quote: { status: "unavailable" }, relevance: "待律师判断",
    notes: [
      result.status === "needs_review"
        ? `待核：同一处引用命中多个档案或读法（${jurisdictions.map(jurisdictionLabel).join("、")}），未自动选定法域。`
        : `待核：已按${jurisdictions.map(jurisdictionLabel).join("、")}草案档案识别格式，尚未核对原文、效力与适用性。`,
      ...result.matches.flatMap(match => match.notes),
    ],
  };
}

