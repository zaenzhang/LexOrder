import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MatterProcedureTypeSchema, type MatterProcedureType } from "@legalwork/types/lexorder-matter";

const labels: Record<MatterProcedureType, string> = {
  "civil-litigation": "民事诉讼",
  "commercial-arbitration": "商事仲裁",
  "labor-arbitration": "劳动仲裁",
  "administrative-litigation": "行政诉讼",
  enforcement: "执行",
};

export function MatterProcedureFields({ value, onChange, disabled = false, active = true }: {
  value?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  const options = [
    { value: "unset", label: "未填写" },
    ...MatterProcedureTypeSchema.options.map(item => ({ value: item, label: labels[item] })),
  ];
  return <Label className="grid gap-2">程序类型
    <Select value={value || "unset"} items={options} disabled={disabled} open={active && open} onOpenChange={value => { if (active) setOpen(value); }} onValueChange={next => {
      if (next === "unset") onChange("");
      else {
        const parsed = MatterProcedureTypeSchema.safeParse(next);
        if (parsed.success) onChange(parsed.data);
      }
    }}>
      <SelectTrigger className="w-full" aria-label="程序类型"><SelectValue /></SelectTrigger>
      <SelectContent finalFocus={active ? undefined : false}>
        {options.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </Label>;
}
