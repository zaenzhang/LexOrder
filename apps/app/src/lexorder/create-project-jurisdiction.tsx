import { useId } from "react";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import type { LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { JurisdictionSelect } from "./jurisdiction-select";

export function CreateProjectJurisdiction({ value, onChange, disabled }: {
  value: LegalJurisdiction | null;
  onChange: (value: LegalJurisdiction | null) => void;
  disabled: boolean;
}) {
  const id = useId();
  const label = t("lexorder.jurisdiction_label");
  return <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <JurisdictionSelect id={id} label={label} value={value} onChange={onChange} disabled={disabled} />
  </div>;
}
