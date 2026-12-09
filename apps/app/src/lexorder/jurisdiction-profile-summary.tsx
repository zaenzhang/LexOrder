import type { JurisdictionActivationView, JurisdictionPractice } from "@legalwork/types/lexorder-jurisdiction-profile";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { jurisdictionProfileItemLabel } from "./jurisdiction-profile-labels";
import { useJurisdictionActivation, useJurisdictionProfile, useSetJurisdictionActivation } from "./jurisdiction-profile-client";

/** Kinds the profile only filters; skills and review packs are listed from their real state below. */
const kinds = [
  "matterTemplate", "researchSources", "documentStyles", "homeStarters", "projectEntries",
] satisfies readonly (keyof JurisdictionPractice)[];

function PracticeList({ practice }: { practice: JurisdictionPractice }) {
  const rows = kinds.flatMap(kind => {
    const value = practice[kind];
    const items = typeof value === "string" ? [value] : value ?? [];
    return items.length ? [{ kind, items }] : [];
  });
  return rows.length ? <dl className="space-y-1 text-xs">
    {rows.map(row => <div key={row.kind}>
      <dt className="text-muted-foreground">{t("lexorder.jurisdiction_profile.kind." + row.kind)}</dt>
      <dd className="break-words">{row.items.map(jurisdictionProfileItemLabel).join("、")}</dd>
    </div>)}
  </dl> : null;
}

type ActivationItem = JurisdictionActivationView["items"][number];

function ActivationList({ title, items, writable, pending, onToggle }: {
  title: string; items: ActivationItem[]; writable: boolean; pending: boolean; onToggle: (item: ActivationItem) => void;
}) {
  return <div className="space-y-1">
    <p className="text-xs font-medium">{title}</p>
    {items.length ? <ul className="space-y-1 text-xs">
      {items.map(item => <li key={item.kind + ":" + item.id} className="flex items-center justify-between gap-2">
        <span className="min-w-0 break-words">
          <span className="text-muted-foreground">{t("lexorder.jurisdiction_profile.kind." + item.kind)} · </span>
          <span title={item.id}>{jurisdictionProfileItemLabel(item.id)}</span>
          {item.state && <span className="text-muted-foreground"> · {t("lexorder.jurisdiction_profile.origin." + item.state.split("-")[0])}</span>}
        </span>
        <Button type="button" variant="outline" size="sm" disabled={!writable || pending} onClick={() => onToggle(item)}>
          {t(item.visible ? "lexorder.jurisdiction_profile.hide" : "lexorder.jurisdiction_profile.show")}
        </Button>
      </li>)}
    </ul> : <p className="text-xs text-muted-foreground">{t("lexorder.jurisdiction_profile.none")}</p>}
  </div>;
}

/** Shows what the current practice region turned on and what is hidden; hidden items are kept and can be shown again. */
export function JurisdictionProfileSummary({ client }: { client: LegalworkServerClient | null }) {
  const profile = useJurisdictionProfile(client);
  const activation = useJurisdictionActivation(client);
  const toggle = useSetJurisdictionActivation(client);
  if (!profile.data) return null;
  const items = activation.data?.items ?? [];
  const onToggle = (item: ActivationItem) => toggle.mutate({ kind: item.kind, id: item.id, visible: !item.visible });
  const lists = { writable: activation.data?.writable === true, pending: toggle.isPending, onToggle };
  const failure = activation.data?.lastRun?.error;
  return <div className="space-y-2 rounded-md border border-border p-2">
    <p className="text-xs text-muted-foreground">{t("lexorder.jurisdiction_profile.description", { region: t("lexorder.jurisdiction." + profile.data.jurisdiction) })}</p>
    {failure && <p role="alert" className="text-xs text-destructive">{t("lexorder.jurisdiction_profile.align_failed", { reason: failure })}</p>}
    {activation.isError && <p role="alert" className="text-xs text-destructive">{activation.error.message}</p>}
    {toggle.isError && <p role="alert" className="text-xs text-destructive">{t("lexorder.jurisdiction_profile.toggle_failed", { reason: toggle.error.message })}</p>}
    <ActivationList title={t("lexorder.jurisdiction_profile.enabled")} items={items.filter(item => item.visible)} {...lists} />
    <PracticeList practice={profile.data.practice} />
    <ActivationList title={t("lexorder.jurisdiction_profile.hidden")} items={items.filter(item => !item.visible)} {...lists} />
  </div>;
}
