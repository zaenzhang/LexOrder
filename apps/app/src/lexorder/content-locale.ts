import { currentLocale, type Language } from "@/i18n";
import type { LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";

export type ContentLanguage = "en" | "de" | "zh-Hans";

const interfaceLanguages = {
  en: { contentLanguage: "en", showEnglishFallback: false },
  de: { contentLanguage: "de", showEnglishFallback: false },
  zh: { contentLanguage: "zh-Hans", showEnglishFallback: true },
} satisfies Record<Language, { contentLanguage: ContentLanguage; showEnglishFallback: boolean }>;

// Request the preferred language. The owning catalog selects an available
// original and returns its actual language, including individual English fallbacks.
const preferredContentLanguages: Record<ContentLanguage, ContentLanguage> = {
  en: "en", de: "de", "zh-Hans": "zh-Hans",
};
type SurfaceContentLanguages = {
  "project-template": ContentLanguage;
  "builtin-review": ContentLanguage;
  "research-wiki": ContentLanguage;
  "lexorder-review-pack": "zh-Hans";
};
type ContentSurface = keyof SurfaceContentLanguages;
const contentLanguages: { [Surface in ContentSurface]: Record<ContentLanguage, SurfaceContentLanguages[Surface]> } = {
  "project-template": { en: "en", de: "de", "zh-Hans": "zh-Hans" },
  "builtin-review": preferredContentLanguages,
  "research-wiki": preferredContentLanguages,
  "lexorder-review-pack": { en: "zh-Hans", de: "zh-Hans", "zh-Hans": "zh-Hans" },
};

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
    jurisdictionLabelKey: "lexorder.jurisdiction." + (jurisdiction ?? "unset"),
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
