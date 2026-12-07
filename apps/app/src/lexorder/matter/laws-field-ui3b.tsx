import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  JURISDICTION_OPTIONS, jurisdictionLabel, normalizeJurisdictionCode,
} from "@legalwork/types/lexorder-multi-jurisdiction";

function uniqueLaws(values: readonly string[]): string[] {
  return [...new Set(values.map(normalizeJurisdictionCode))];
}

/** Keeps focus on the form when a user removes a custom option that then unmounts. */
export function LawsField({ title, description, selected, onChange, entered, onEnter, disabled }: {
  title: string;
  description: string;
  selected: string[];
  onChange: (selected: string[]) => void;
  entered: string;
  onEnter: (entered: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  const customInput = useRef<HTMLInputElement>(null);
  const options = [
    ...JURISDICTION_OPTIONS,
    ...selected.filter(value => !JURISDICTION_OPTIONS.some(option => option.value === value))
      .map(value => ({ value, label: jurisdictionLabel(value) })),
  ];
  const add = () => {
    if (!entered.trim()) return;
    onChange(uniqueLaws([...selected, entered]));
    onEnter("");
  };
  return <fieldset className="space-y-3" disabled={disabled} aria-describedby={id + "-description"}>
    <legend className="text-sm font-medium">{title}（可多选，已选 {selected.length} 项）</legend>
    <p id={id + "-description"} className="text-xs leading-relaxed text-muted-foreground">{description}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map(option => {
        const optionId = id + "-option-" + encodeURIComponent(option.value);
        const custom = !JURISDICTION_OPTIONS.some(preset => preset.value === option.value);
        return <Label key={option.value} htmlFor={optionId} className="items-start leading-normal">
          <Checkbox id={optionId} checked={selected.includes(option.value)} disabled={disabled}
            onCheckedChange={checked => {
              onChange(checked
                ? uniqueLaws([...selected, option.value])
                : selected.filter(value => value !== option.value));
              // Only this direct removal action moves focus; background updates never do.
              if (!checked && custom) customInput.current?.focus();
            }} />
          <span className="min-w-0 break-words">{option.label}</span>
        </Label>;
      })}
    </div>
    <div className="space-y-2">
      <Label htmlFor={id + "-custom"}>其他法域</Label>
      <div className="flex gap-2">
        <Input ref={customInput} id={id + "-custom"} value={entered} maxLength={120} disabled={disabled}
          placeholder="输入法域名称或代码，例如巴西法或 BR"
          onChange={event => onEnter(event.target.value)} onKeyDown={event => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); add(); }
          }} />
        <Button type="button" variant="outline" disabled={disabled || !entered.trim()} onClick={add}>添加</Button>
      </div>
    </div>
  </fieldset>;
}

