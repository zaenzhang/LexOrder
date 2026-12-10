import { normalizeJurisdictionCode } from "@legalwork/types/lexorder-multi-jurisdiction";
import { researchNoteKinds } from "@legalwork/types/lexorder-research-notes";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { t } from "@/i18n";
import { useLocale } from "@/i18n/use-locale";
import { cn } from "@/lib/utils";
import { useResearchNotesSeed } from "./research-notes-client";
import { researchAreas, researchJurisdictionChoice, researchKindLabel } from "./research-notes-model";

const strings = (value: unknown) => typeof value === "string" ? [value] : Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** A note's classification in words, where the generic property rows would show codes: on a saved note and on one the assistant proposes. */
export function ResearchNoteFacts({ client, properties, className = "-mt-3 mb-4" }: {
  client: LegalworkServerClient | null | undefined; properties: Readonly<Record<string, unknown>>; className?: string;
}) {
  const locale = useLocale();
  const jurisdictions = [...new Set([...strings(properties.jurisdictions), ...strings(properties.jurisdiction)].map(normalizeJurisdictionCode))];
  const seed = useResearchNotesSeed(client ?? null, jurisdictions[0] ?? null);
  if (!strings(properties.type).includes("legal-research")) return null;
  const [area] = [...strings(properties.primary_area), ...strings(properties.areas)];
  const kind = researchNoteKinds.find(value => value === properties.knowledge_type);
  const [lawAsOf] = strings(properties.law_as_of), [researched] = strings(properties.researched_on);
  const facts = [
    ...jurisdictions.map(code => researchJurisdictionChoice(code, locale)),
    ...(area ? [researchAreas(seed.data).find(item => item.id === area)?.label ?? area] : []),
    ...(kind ? [researchKindLabel(kind)] : []),
    lawAsOf ? t("research_notes.law_as_of", { date: lawAsOf }) : t("research_notes.law_as_of_missing"),
    ...(researched ? [t("research_notes.researched_on", { date: researched })] : []),
  ];
  return <p className={cn("text-sm text-muted-foreground", className)}>{facts.join(" · ")}</p>;
}
