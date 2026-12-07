import { useId } from "react";
import { JURISDICTION_OPTIONS, jurisdictionLabel } from "@legalwork/types/lexorder-multi-jurisdiction";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { resourceCatalogCopy } from "./resource-catalog-copy";

export function ResourceScopeSelect({ value, recommended, workspaceId, onChange, disabled }: {
  value: string; recommended: readonly string[]; workspaceId?: string | null;
  onChange: (selection: string) => void; disabled?: boolean;
}) {
  const id = useId(), copy = resourceCatalogCopy();
  const options = [
    { value: "recommended", label: copy.recommended }, { value: "all", label: copy.all },
    ...JURISDICTION_OPTIONS,
  ];
  return <div className="space-y-2">
    <Label htmlFor={id}>{copy.scope}</Label>
    <Select value={value} items={options} disabled={disabled} onValueChange={next => { if (next !== null) onChange(next); }}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
    </Select>
    <p className="text-xs text-muted-foreground">{workspaceId ? copy.caseScope : copy.personalScope}：{recommended.length ? recommended.map(jurisdictionLabel).join("、") : copy.unset}。{copy.temporary}</p>
  </div>;
}
