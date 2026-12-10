import { researchNoteKinds } from "@legalwork/types/lexorder-research-notes";
import type { WikiPage } from "@legalwork/types/wiki";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { t } from "@/i18n";
import { useLocale } from "@/i18n/use-locale";
import { useResearchNotesSeed } from "./research-notes-client";
import { researchAreas, researchJurisdictionName, researchKindLabel, researchNotes } from "./research-notes-model";

/** A note's classification in words, where the generic property rows would show codes. */
export function ResearchNoteFacts({ client, page }: { client: LegalworkServerClient | null; page: WikiPage }) {
  const locale = useLocale();
  const [note] = researchNotes([page]);
  const seed = useResearchNotesSeed(client, note?.jurisdictions[0] ?? null);
  if (!note) return null;
  const areas = researchAreas(seed.data);
  const kind = researchNoteKinds.find(value => value === page.properties.knowledge_type);
  const researched = page.properties.researched_on;
  const facts = [
    ...note.jurisdictions.map(code => researchJurisdictionName(code, locale)),
    ...note.areas.slice(0, 1).map(id => areas.find(item => item.id === id)?.label ?? id),
    ...(kind ? [researchKindLabel(kind)] : []),
    ...(note.lawAsOf ? [t("research_notes.law_as_of", { date: note.lawAsOf })] : []),
    ...(typeof researched === "string" && researched ? [t("research_notes.researched_on", { date: researched })] : []),
  ];
  return <p className="-mt-3 mb-4 text-sm text-muted-foreground">{facts.join(" · ")}</p>;
}
