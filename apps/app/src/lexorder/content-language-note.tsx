import { t } from "@/i18n";
import { useLocale } from "@/i18n/use-locale";
import { cn } from "@/lib/utils";
import { shouldShowEnglishContentNote, type ContentLanguage } from "./content-locale";

export function ContentLanguageNote({ contentLanguage, preferredContentLanguage, className }: {
  contentLanguage: ContentLanguage | null | undefined;
  preferredContentLanguage?: ContentLanguage;
  className?: string;
}) {
  const interfaceLanguage = useLocale();
  if (!shouldShowEnglishContentNote(interfaceLanguage, contentLanguage, preferredContentLanguage)) return null;
  return <small className={cn("text-xs text-[var(--lw-text-secondary)]", className)}>{t("lexorder.content_language_english")}</small>;
}
