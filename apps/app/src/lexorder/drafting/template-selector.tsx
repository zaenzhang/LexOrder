import { useEffect, useId, useState } from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { t } from "@/i18n";
import type { DraftingCatalog } from "./drafting-client";

function category(kind: string) {
  if (kind.startsWith("civil-complaint")) return "complaints";
  if (kind.startsWith("civil-defense")) return "defenses";
  if (kind.startsWith("administrative-")) return "administrative";
  if (kind.includes("arbitration")) return "arbitration";
  if (/enforcement|preservation/u.test(kind)) return "enforcement";
  if (/evidence|appraisal|witness/u.test(kind)) return "evidence";
  if (/engagement|fee-confirmation|power-of-attorney|legal-representative/u.test(kind)) return "representation";
  if (/letter|opinion/u.test(kind)) return "opinions";
  return "procedure";
}

export function TemplateSelector({ templates, value, onChange, active }: {
  templates: DraftingCatalog["templates"]; value: string | null; onChange: (value: string) => void; active: boolean;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  const groups = new Map<string, DraftingCatalog["templates"]>();
  const key = query.trim().toLocaleLowerCase();
  for (const template of templates) {
    const group = category(template.kind);
    const title = t("lexorder.drafting.category." + group);
    if (key && !`${template.title} ${template.description} ${title}`.toLocaleLowerCase().includes(key)) continue;
    const items = groups.get(group) ?? [];
    items.push(template); groups.set(group, items);
  }
  return <Field className="min-w-0 gap-2">
    <Label htmlFor={id}>{t("lexorder.drafting.template")}</Label>
    <Input type="search" value={query} aria-label={t("lexorder.drafting.search_templates")}
      placeholder={t("lexorder.drafting.search_templates")} onChange={event => setQuery(event.target.value)} />
    <Select value={value} items={templates.map(template => ({ value: template.id, label: template.title }))}
      open={active && open} onOpenChange={value => { if (active) setOpen(value); }} onValueChange={value => { if (active && value) onChange(value); }}>
      <SelectTrigger id={id} className="w-full"><SelectValue placeholder={t("lexorder.drafting.choose_template")} /></SelectTrigger>
      <SelectContent finalFocus={active ? undefined : false}>
        {[...groups].map(([group, items]) => <SelectGroup key={group}>
          <SelectLabel>{t("lexorder.drafting.category." + group)}</SelectLabel>
          {items.map(template => <SelectItem key={template.id} value={template.id}>{template.title}</SelectItem>)}
        </SelectGroup>)}
        {!groups.size && <p role="status" className="px-3 py-2 text-sm text-muted-foreground">{t("lexorder.drafting.no_search_results")}</p>}
      </SelectContent>
    </Select>
  </Field>;
}
