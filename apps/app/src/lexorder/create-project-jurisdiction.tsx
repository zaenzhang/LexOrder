import { useId } from "react";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { jurisdictionLabel } from "@legalwork/types/lexorder-multi-jurisdiction";
import { usePersonalLegalPreference } from "./personal-preferences-client";
import { LawsField } from "./matter/laws-field-ui3b";
import type { useNewMatterLegalContext } from "./new-matter-legal-context";
import { JurisdictionSelect } from "./jurisdiction-select";

export function CreateProjectJurisdiction({ client, model, disabled }: {
  client: LegalworkServerClient | null;
  model: ReturnType<typeof useNewMatterLegalContext>;
  disabled: boolean;
}) {
  const id = useId();
  const preference = usePersonalLegalPreference(client);
  const recommendedForum = preference.data?.forum;
  const label = t("lexorder.common_region.forum");
  return <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <JurisdictionSelect id={id} label={label} value={model.forum} onChange={model.setForum} disabled={disabled} />
    {recommendedForum && <Button type="button" variant="outline" size="sm" disabled={disabled}
      onClick={() => model.setForum(recommendedForum)}>{t("lexorder.common_region.adopt", { region: jurisdictionLabel(recommendedForum) })}</Button>}
    <p className="text-xs text-muted-foreground">{t("lexorder.common_region.create_hint")}</p>
    <details>
      <summary className="w-fit cursor-pointer rounded-md py-1 text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring">{t("lexorder.common_region.governing_law", { count: String(model.choice.governingLaw.length) })}</summary>
      <div className="pt-3"><LawsField title={t("lexorder.common_region.laws_title")} description={t("lexorder.common_region.laws_hint")}
        selected={model.laws} onChange={model.setLaws} entered={model.enteredLaw} onEnter={model.setEnteredLaw} disabled={disabled} /></div>
    </details>
  </div>;
}
