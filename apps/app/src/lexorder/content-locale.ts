import { currentLocale, type Language } from "@/i18n";
import type { LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";

export type ContentLanguage = "en" | "de" | "zh-Hans";

const interfaceLanguages = {
  en: { contentLanguage: "en", showEnglishFallback: false },
  de: { contentLanguage: "de", showEnglishFallback: false },
  zh: { contentLanguage: "zh-Hans", showEnglishFallback: true },
} satisfies Record<Language, { contentLanguage: ContentLanguage; showEnglishFallback: boolean }>;

// Upstream workspace templates, built-in review sets and wiki starters accept en and de.
type UpstreamContentLanguage = "en" | "de";
const upstreamContentLanguages: Record<ContentLanguage, UpstreamContentLanguage> = {
  en: "en",
  de: "de",
  "zh-Hans": "en",
};
type SurfaceContentLanguages = {
  "project-template": UpstreamContentLanguage;
  "builtin-review": UpstreamContentLanguage;
  "research-wiki": UpstreamContentLanguage;
  "lexorder-review-pack": "zh-Hans";
};
type ContentSurface = keyof SurfaceContentLanguages;
const contentLanguages: { [Surface in ContentSurface]: Record<ContentLanguage, SurfaceContentLanguages[Surface]> } = {
  "project-template": upstreamContentLanguages,
  "builtin-review": upstreamContentLanguages,
  "research-wiki": upstreamContentLanguages,
  "lexorder-review-pack": { en: "zh-Hans", de: "zh-Hans", "zh-Hans": "zh-Hans" },
};

const jurisdictionLabelKeys = {
  "cn-mainland": "lexorder.jurisdiction.cn-mainland",
  "cn-hk": "lexorder.jurisdiction.cn-hk",
} satisfies Record<LegalJurisdiction, string>;

type ContentLocaleOptions = {
  interfaceLanguage?: Language;
  preferredContentLanguage?: ContentLanguage;
  jurisdiction?: LegalJurisdiction | null;
};

type ResolvedContentLocale<Surface extends ContentSurface> = {
  interfaceLanguage: Language;
  preferredContentLanguage: ContentLanguage;
  contentLanguage: SurfaceContentLanguages[Surface];
  jurisdiction: LegalJurisdiction | null;
  jurisdictionLabelKey: string;
};

export function resolveContentLocale<Surface extends ContentSurface>(
  surface: Surface,
  {
    interfaceLanguage = currentLocale(),
    preferredContentLanguage = interfaceLanguages[interfaceLanguage].contentLanguage,
    jurisdiction = null,
  }: ContentLocaleOptions = {},
): ResolvedContentLocale<Surface> {
  return {
    interfaceLanguage,
    preferredContentLanguage,
    contentLanguage: contentLanguages[surface][preferredContentLanguage],
    jurisdiction,
    jurisdictionLabelKey: jurisdiction ? jurisdictionLabelKeys[jurisdiction] : "lexorder.jurisdiction.unset",
  };
}

export function shouldShowEnglishContentNote(
  interfaceLanguage: Language,
  contentLanguage: ContentLanguage | null | undefined,
  preferredContentLanguage = interfaceLanguages[interfaceLanguage].contentLanguage,
): boolean {
  return interfaceLanguages[interfaceLanguage].showEnglishFallback
    && contentLanguage === "en"
    && preferredContentLanguage !== contentLanguage;
}
