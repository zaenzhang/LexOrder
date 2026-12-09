import { currentLocale, setLocale } from "@/i18n";
import { useLocale } from "@/i18n/use-locale";

/** Host adapter for the original Tauri workbench's bilingual component API. */
export type WorkbenchLanguage = "en" | "zh-CN";
export type WorkbenchTranslate = (english: string, chinese: string, german?: string) => string;
export function useWorkbenchLanguage() {
  const locale = useLocale();
  const language: WorkbenchLanguage = locale === "zh" ? "zh-CN" : "en";
  const t: WorkbenchTranslate = (english, chinese, german) => {
    if (locale === "zh") return chinese;
    if (locale === "de" && german !== undefined) return german;
    return english;
  };
  return { language, locale, t, setLanguage: (value: WorkbenchLanguage) => setLocale(value === "zh-CN" ? "zh" : "en") };
}
export const workbenchLocale = currentLocale;
