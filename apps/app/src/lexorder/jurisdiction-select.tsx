import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { t } from "@/i18n";
import { LegalJurisdictionSchema, type LegalJurisdiction } from "@legalwork/types/lexorder-legal-context";
import { jurisdictionLabel } from "@legalwork/types/lexorder-multi-jurisdiction";

const unset = "unset";

export function jurisdictionOptions() {
  return [...LegalJurisdictionSchema.options.map(value => ({ value, label: jurisdictionLabel(value) })),
    { value: unset, label: t("lexorder.jurisdiction.unset") }];
}

export function changeJurisdiction(value: unknown, onChange: (forum: LegalJurisdiction | null) => void) {
  if (value === unset) {
    onChange(null);
    return;
  }
  const parsed = LegalJurisdictionSchema.safeParse(value);
  if (parsed.success) onChange(parsed.data);
}

export function JurisdictionSelect({ value, onChange, label, id, disabled }: {
  value: LegalJurisdiction | null;
  onChange: (forum: LegalJurisdiction | null) => void;
  label: string;
  id?: string;
  disabled?: boolean;
}) {
  const options = jurisdictionOptions();
  return <Select value={value ?? unset} items={options} disabled={disabled}
    onValueChange={choice => changeJurisdiction(choice, onChange)}>
    <SelectTrigger id={id} aria-label={label} className="w-full"><SelectValue /></SelectTrigger>
    <SelectContent>
      {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
    </SelectContent>
  </Select>;
}
