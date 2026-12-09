import { useEffect, useId, useState } from "react";
import {
  Autocomplete, AutocompleteCollection, AutocompleteEmpty, AutocompleteGroup, AutocompleteGroupLabel,
  AutocompleteInput, AutocompleteItem, AutocompleteList, AutocompletePopup,
} from "@/components/ui/autocomplete";
import { Field } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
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
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  const groups = new Map<string, DraftingCatalog["templates"]>();
  const key = query?.trim().toLocaleLowerCase() ?? "";
  for (const template of templates) {
    const group = category(template.kind);
    const title = t("lexorder.drafting.category." + group);
    if (key && !`${template.title} ${template.description} ${title}`.toLocaleLowerCase().includes(key)) continue;
    const items = groups.get(group) ?? [];
    items.push(template); groups.set(group, items);
  }
  const titles = new Map(templates.map(template => [template.id, template.title]));
  const items = [...groups].map(([group, entries]) => ({ value: group, items: entries.map(template => template.id) }));
  return <Field className="min-w-0 gap-2">
    <Label htmlFor={id}>{t("lexorder.drafting.template")}</Label>
    <Autocomplete items={items} openOnInputClick autoHighlight filter={null} open={active && open}
      onOpenChange={next => { if (active) setOpen(next); if (!next) setQuery(null); }}
      value={query ?? (value ? titles.get(value) ?? "" : "")}
      onValueChange={(next, details) => {
        if (details.reason === "item-press") { if (active) onChange(next); setQuery(null); }
        else if (details.reason === "input-change" || details.reason === "input-clear") setQuery(next);
      }}>
      <AutocompleteInput id={id} placeholder={t("lexorder.drafting.search_templates")} showTrigger
        triggerProps={{ "aria-label": t("lexorder.drafting.choose_template") }} onFocus={event => event.currentTarget.select()} />
      <AutocompletePopup className="w-(--anchor-width)" finalFocus={active ? undefined : false}>
        <AutocompleteEmpty>{t("lexorder.drafting.no_search_results")}</AutocompleteEmpty>
        <AutocompleteList className="max-h-72 overflow-y-auto">
          {(group: { value: string; items: string[] }) => <AutocompleteGroup key={group.value} items={group.items}>
            <AutocompleteGroupLabel>{t("lexorder.drafting.category." + group.value)}</AutocompleteGroupLabel>
            <AutocompleteCollection>
              {(templateId: string) => <AutocompleteItem key={templateId} value={templateId}>{titles.get(templateId)}</AutocompleteItem>}
            </AutocompleteCollection>
          </AutocompleteGroup>}
        </AutocompleteList>
      </AutocompletePopup>
    </Autocomplete>
  </Field>;
}
