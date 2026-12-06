import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { DraftingField, DraftingValues } from "@/lexorder/drafting/drafting-client";

export type FormValues = { [key: string]: FieldValue };
type FieldValue = string | FormRow[];
type FormRow = { id: string; values: FormValues };

export function newDraftId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function initialFormValues(fields: DraftingField[], prefill: Record<string, unknown> = {}): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    const value = prefill[field.key];
    values[field.key] = field.type === "list"
      ? Array.isArray(value) ? value.filter(isRecord).map(item => ({
          id: newDraftId(), values: initialFormValues(field.fields, item),
        })) : []
      : typeof value === "string" || typeof value === "number" ? String(value) : "";
  }
  return values;
}

export function missingFieldLabels(fields: DraftingField[], values: FormValues, prefix = ""): string[] {
  const missing: string[] = [];
  for (const field of fields) {
    const value = values[field.key];
    const label = prefix + field.label;
    if (field.type === "list") {
      const rows = Array.isArray(value) ? value : [];
      if (field.required && !rows.length) missing.push(label);
      rows.forEach((row, index) => missing.push(...missingFieldLabels(
        field.fields, row.values, `${label} / 第 ${index + 1} 项 / `,
      )));
    } else if (field.required && (typeof value !== "string" || !value.trim())) {
      missing.push(label);
    }
  }
  return missing;
}

export function serializeFormValues(values: FormValues): DraftingValues {
  const fields: DraftingValues = {};
  for (const [key, value] of Object.entries(values)) {
    fields[key] = typeof value === "string" ? value.trim() : value.map(row => serializeFormValues(row.values));
  }
  return fields;
}

export function DraftFields({ fields, values, onChange }: {
  fields: DraftingField[]; values: FormValues; onChange: (values: FormValues) => void;
}) {
  return <div className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
    {fields.map(field => <DraftFieldEditor key={field.key} field={field} value={values[field.key]}
      onChange={value => onChange({ ...values, [field.key]: value })} />)}
  </div>;
}

function DraftFieldEditor({ field, value, onChange }: {
  field: DraftingField; value: FieldValue | undefined; onChange: (value: FieldValue) => void;
}) {
  const id = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const rowElements = useRef(new Map<string, HTMLFieldSetElement>());
  const addedRow = useRef<string | null>(null);
  useEffect(() => {
    if (!addedRow.current) return;
    rowElements.current.get(addedRow.current)?.querySelector<HTMLElement>("input, textarea, button")?.focus();
    addedRow.current = null;
  }, [value]);
  const caption = <>{field.label}{field.required && <span className="text-xs text-muted-foreground">（必填）</span>}</>;
  if (field.type === "list") {
    const rows = Array.isArray(value) ? value : [];
    return <fieldset className="grid min-w-0 gap-3 rounded-[var(--lw-radius-lg)] border p-3">
      <legend className="max-w-full px-1 text-sm font-medium">{caption}</legend>
      {field.description && <p className="text-xs text-muted-foreground">{field.description}</p>}
      {rows.map((row, index) => <fieldset key={row.id} className="grid min-w-0 gap-3 border-s-2 ps-3"
        ref={node => { if (node) rowElements.current.set(row.id, node); else rowElements.current.delete(row.id); }}>
        <legend className="text-xs text-muted-foreground">第 {index + 1} 项</legend>
        <DraftFields fields={field.fields} values={row.values} onChange={values => {
          onChange(rows.map(item => item.id === row.id ? { ...item, values } : item));
        }} />
        <Button type="button" variant="ghost" size="sm" className="justify-self-end"
          aria-label={`移除${field.label}第 ${index + 1} 项`}
          onClick={() => { onChange(rows.filter(item => item.id !== row.id)); addButton.current?.focus(); }}>移除此项</Button>
      </fieldset>)}
      <Button ref={addButton} type="button" variant="outline" size="sm" className="h-auto min-h-8 max-w-full justify-self-start whitespace-normal text-start"
        onClick={() => {
          const row = { id: newDraftId(), values: initialFormValues(field.fields) };
          addedRow.current = row.id;
          onChange([...rows, row]);
        }}>
        添加{field.label}
      </Button>
    </fieldset>;
  }
  const text = typeof value === "string" ? value : "";
  const inputProps = {
    id, value: text, required: field.required,
    placeholder: typeof field.example === "string" || typeof field.example === "number" ? String(field.example) : undefined,
    "aria-describedby": field.description ? `${id}-hint` : undefined,
    "aria-invalid": field.required && !text.trim(),
  };
  return <div className="grid min-w-0 gap-2">
    <Label htmlFor={id} className="flex-wrap leading-relaxed">{caption}</Label>
    {field.type === "multiline"
      ? <Textarea {...inputProps} onChange={event => onChange(event.target.value)} />
      : <Input {...inputProps} inputMode={field.type === "amount" ? "decimal" : undefined}
          onChange={event => onChange(event.target.value)} />}
    {field.description && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{field.description}</p>}
  </div>;
}
