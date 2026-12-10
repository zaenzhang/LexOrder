import { researchJurisdictionLabel, researchLawAreas, researchPageAreas, researchPageJurisdictions } from "@legalwork/types/legal-research-wiki";
import { JURISDICTION_OPTIONS, jurisdictionLabel, normalizeJurisdictionCode } from "@legalwork/types/lexorder-multi-jurisdiction";
import type { ResearchNoteKind, ResearchNotesSeed } from "@legalwork/types/lexorder-research-notes";
import type { WikiPage } from "@legalwork/types/wiki";
import { t, type Language } from "@/i18n";

/** The page of the research wiki that the app shows as the notes home. */
export const RESEARCH_HOME_PATH = "Wiki.md";
export const ALL_JURISDICTIONS = "all";
/** Properties the classification line shows in words; the generic property rows leave them out. */
export const researchNoteProperties = ["type", "knowledge_type", "jurisdictions", "jurisdiction", "primary_area", "law_as_of", "researched_on"];

export type ResearchArea = { id: string; label: string };
export type ResearchNote = { page: WikiPage; jurisdictions: string[]; areas: string[]; lawAsOf: string | null };

const text = (value: unknown) => typeof value === "string" && value ? value : null;
const key = (id: string) => id.replace(/-/g, "_");

/** A jurisdiction's name for people: the registry's own label in Chinese, the region's name elsewhere. */
export function researchJurisdictionName(code: string, locale: Language): string {
  if (locale === "zh") return jurisdictionLabel(code).replace(/（[^）]*）$/u, "");
  if (code === "cn-mainland") return locale === "de" ? "Festlandchina" : "Mainland China";
  return researchJurisdictionLabel(code === "cn-hk" ? "HK" : code === "GB-EW" ? "GB-EAW" : code, locale);
}

/** The name in lists: keeps "（未细分）" so 美国 is not mistaken for US federal law; folder names use researchJurisdictionName. */
export function researchJurisdictionChoice(code: string, locale: Language): string {
  return locale === "zh" ? jurisdictionLabel(code).replace(/（资料待补）$/u, "") : researchJurisdictionName(code, locale);
}

/** The jurisdiction's own area names first, then the generic areas it does not rename. */
export function researchAreas(seed: ResearchNotesSeed | undefined): ResearchArea[] {
  const generic = researchLawAreas.map(area => ({ id: area.id, label: t(`research_notes.area_${key(area.id)}`) }));
  return seed?.areas.length ? [...seed.areas, ...generic.filter(area => !seed.areas.some(own => own.id === area.id))] : generic;
}

export const researchKindLabel = (kind: ResearchNoteKind) => t(`research_notes.kind_${key(kind)}`);
export const researchKindHint = (kind: ResearchNoteKind) => t(`research_notes.kind_${key(kind)}_hint`);
export const researchKindBody = (kind: ResearchNoteKind) => t(`research_notes.body_${key(kind)}`);

export function researchNotes(pages: readonly WikiPage[]): ResearchNote[] {
  return pages.filter(page => page.type === "legal-research").map(page => ({
    page, jurisdictions: researchPageJurisdictions(page).map(normalizeJurisdictionCode), areas: researchPageAreas(page),
    lawAsOf: text(page.properties.law_as_of),
  })).sort((a, b) => b.page.updatedAt - a.page.updatedAt);
}

/** A broad code also lists the notes of its parts: US shows US-CA, GB shows GB-EW. */
export function noteInJurisdiction(note: ResearchNote, code: string): boolean {
  return code === ALL_JURISDICTIONS || note.jurisdictions.some(id => id === code || id.startsWith(`${code}-`));
}

/** Every registered jurisdiction, whether or not it has notes or a practice pack, then codes only notes use. */
export function researchJurisdictionOptions(notes: readonly ResearchNote[], locale: Language) {
  const codes = [...new Set([...JURISDICTION_OPTIONS.map(option => option.value), ...notes.flatMap(note => note.jurisdictions)])];
  const count = (code: string) => notes.filter(note => noteInJurisdiction(note, code)).length;
  const label = (name: string, total: number) => total ? `${name} · ${total}` : name;
  return [
    ...codes.map(code => ({ value: code, label: label(researchJurisdictionChoice(code, locale), count(code)) })),
    { value: ALL_JURISDICTIONS, label: label(t("research_notes.all_jurisdictions"), notes.length) },
  ];
}

export function todayIso(): string {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

const fileName = (value: string) => value.replace(/[\\/:*?"<>|#^[\]\r\n]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "").slice(0, 80);

/** A title for a note saved from an answer: its first heading or sentence. */
export function researchNoteTitle(markdown: string): string {
  const line = markdown.split(/\r?\n/).map(item => item.replace(/^#+\s*|[*_`>]/g, "").trim()).find(Boolean) ?? "";
  return (line.split(/(?<=[。！？.!?])\s*/u)[0] ?? line).replace(/[。.]$/u, "").slice(0, 60);
}

/**
 * One note as a wiki page: <jurisdiction>/<area>/<title>.md with the properties notes are listed by.
 * `attempt` gives the next free name when a note of that title already exists.
 */
export function researchNoteDocument(input: {
  title: string; kind: ResearchNoteKind; jurisdiction: string; area: ResearchArea | null; lawAsOf: string; body: string;
  locale: Language; attempt?: number;
}): { path: string; content: string } {
  const title = input.title.replace(/[\r\n]+/g, " ").trim();
  const folder = [researchJurisdictionName(input.jurisdiction, input.locale), input.area?.label ?? t("research_notes.no_area")].map(fileName);
  const name = fileName(title) + (input.attempt ? ` ${input.attempt + 1}` : "");
  const properties = [
    "type: legal-research", `knowledge_type: ${input.kind}`, `jurisdictions: [${JSON.stringify(input.jurisdiction)}]`,
    ...(input.area ? [`primary_area: ${JSON.stringify(input.area.id)}`] : []),
    `law_as_of: ${JSON.stringify(input.lawAsOf)}`, `researched_on: ${JSON.stringify(todayIso())}`,
  ];
  return { path: `${[...folder, name].join("/")}.md`, content: `---\n${properties.join("\n")}\n---\n# ${title}\n\n${input.body.trim()}\n` };
}
