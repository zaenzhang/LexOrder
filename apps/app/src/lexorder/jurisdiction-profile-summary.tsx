import type { JurisdictionPractice } from "@legalwork/types/lexorder-jurisdiction-profile";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { t } from "@/i18n";
import { useJurisdictionProfile } from "./jurisdiction-profile-client";

const kinds = [
  "matterTemplate", "reviewPacks", "deadlineSkills", "skills", "researchSources", "documentStyles", "homeStarters", "projectEntries",
] satisfies readonly (keyof JurisdictionPractice)[];

function PracticeList({ title, practice }: { title: string; practice: JurisdictionPractice }) {
  const rows = kinds.flatMap(kind => {
    const value = practice[kind];
    const items = typeof value === "string" ? [value] : value ?? [];
    return items.length ? [{ kind, items }] : [];
  });
  return <div className="space-y-1">
    <p className="text-xs font-medium">{title}</p>
    {rows.length ? <dl className="space-y-1 text-xs">
      {rows.map(row => <div key={row.kind}>
        <dt className="text-muted-foreground">{t("lexorder.jurisdiction_profile.kind." + row.kind)}</dt>
        <dd className="break-words font-mono">{row.items.join(", ")}</dd>
      </div>)}
    </dl> : <p className="text-xs text-muted-foreground">{t("lexorder.jurisdiction_profile.none")}</p>}
  </div>;
}

/** Shows what the current practice region turns on and what other regions' items are hidden; nothing is deleted. */
export function JurisdictionProfileSummary({ client }: { client: LegalworkServerClient | null }) {
  const profile = useJurisdictionProfile(client);
  if (!profile.data) return null;
  return <div className="space-y-2 rounded-md border border-border p-2">
    <p className="text-xs text-muted-foreground">{t("lexorder.jurisdiction_profile.description", { region: t("lexorder.jurisdiction." + profile.data.jurisdiction) })}</p>
    <PracticeList title={t("lexorder.jurisdiction_profile.enabled")} practice={profile.data.practice} />
    <PracticeList title={t("lexorder.jurisdiction_profile.hidden")} practice={profile.data.hidden} />
  </div>;
}
