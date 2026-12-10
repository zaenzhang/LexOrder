import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { t } from "@/i18n";
import { MatterProcedureTypeSchema, type MatterProcedureType } from "@legalwork/types/lexorder-matter";

const labels = {
  "civil-litigation": "lexorder.procedure.civil_litigation",
  "commercial-arbitration": "lexorder.procedure.commercial_arbitration",
  "labor-arbitration": "lexorder.procedure.labor_arbitration",
  "administrative-litigation": "lexorder.procedure.administrative_litigation",
  enforcement: "lexorder.procedure.enforcement",
} as const satisfies Record<MatterProcedureType, string>;

export function MatterProcedureFields({ value, onChange, disabled = false, active = true }: {
  value?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  const options = [
    { value: "unset", label: t("lexorder.procedure.unset") },
    ...MatterProcedureTypeSchema.options.map(item => ({ value: item, label: t(labels[item]) })),
  ];
  return <Label className="grid gap-2">{t("lexorder.procedure.label")}
    <Select value={value || "unset"} items={options} disabled={disabled} open={active && open} onOpenChange={value => { if (active) setOpen(value); }} onValueChange={next => {
      if (next === "unset") onChange("");
      else {
        const parsed = MatterProcedureTypeSchema.safeParse(next);
        if (parsed.success) onChange(parsed.data);
      }
    }}>
      <SelectTrigger className="w-full" aria-label={t("lexorder.procedure.label")}><SelectValue /></SelectTrigger>
      <SelectContent finalFocus={active ? undefined : false}>
        {options.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </Label>;
}
