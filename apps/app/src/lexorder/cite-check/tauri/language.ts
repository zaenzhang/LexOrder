import { currentLocale } from "@/i18n";
import { useWorkbenchLanguage as useHostLanguage, type WorkbenchTranslate } from "@/lexorder/tauri-workbench/workbench-language";
import { citationGerman } from "./copy";
export type { WorkbenchTranslate } from "@/lexorder/tauri-workbench/workbench-language";
export const ht: WorkbenchTranslate = (english, chinese, german) => currentLocale() === "zh" ? chinese : currentLocale() === "de" ? german ?? citationGerman(english, chinese) : english;
export function useWorkbenchLanguage() { const host = useHostLanguage(); return { ...host, t: ht }; }
