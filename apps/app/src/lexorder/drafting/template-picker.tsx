import { useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FilePlus2, Plus, X } from "lucide-react";
import { LegalworkServerError, type LegalworkServerClient, type LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/i18n";
import { useResourceCatalog } from "../resource-catalog-client";
import { resourceCatalogCopy } from "../resource-catalog-copy";
import { ResourceScopeSelect } from "../resource-scope-select";
import {
  createDocumentDraft, listDraftingTemplates, type DocumentDraftInput, type DocumentDraftResult, type DraftingCatalog,
  type DraftingField, type DraftingValues,
} from "./drafting-client";

type FormValues = { [key: string]: FieldValue };
type FieldValue = string | FormRow[];
type FormRow = { id: string; values: FormValues };
type Choice = { value: string; label: string };

function newDraftingId(): string {
  // getRandomValues is available on self-hosted HTTP pages as well.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function initialValues(fields: DraftingField[], prefill: Record<string, unknown> = {}): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    const value = prefill[field.key];
    if (field.type === "list") {
      values[field.key] = Array.isArray(value)
        ? value.filter(isRecord).map(item => ({ id: newDraftingId(), values: initialValues(field.fields, item) }))
        : [];
    } else {
      values[field.key] = typeof value === "string" || typeof value === "number" ? String(value) : "";
    }
  }
  return values;
}

function missingFields(fields: DraftingField[], values: FormValues, prefix = ""): string[] {
  const missing: string[] = [];
  for (const field of fields) {
    const value = values[field.key];
    const label = prefix + field.label;
    if (field.type === "list") {
      const rows = Array.isArray(value) ? value : [];
      if (field.required && !rows.length) missing.push(label);
      rows.forEach((row, index) => {
        missing.push(...missingFields(field.fields, row.values, label + " / " + t("lexorder.drafting.item", { number: index + 1 }) + " / "));
      });
    } else if (field.required && (typeof value !== "string" || !value.trim())) {
      missing.push(label);
    }
  }
  return missing;
}

function serializeValues(values: FormValues): DraftingValues {
  const fields: DraftingValues = {};
  for (const [key, value] of Object.entries(values)) {
    fields[key] = typeof value === "string" ? value.trim() : value.map(row => serializeValues(row.values));
  }
  return fields;
}

function ChoiceField({ label, value, options, placeholder, onChange }: {
  label: string; value: string | null; options: Choice[]; placeholder?: string; onChange: (value: string) => void;
}) {
  const id = useId();
  return <Field className="min-w-0 gap-2">
    <Label htmlFor={id}>{label}</Label>
    <Select value={value} items={options} onValueChange={next => { if (next !== null) onChange(next); }}>
      <SelectTrigger id={id} className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </Field>;
}

function DraftFields({ fields, values, onChange }: {
  fields: DraftingField[]; values: FormValues; onChange: (values: FormValues) => void;
}) {
  return <div className="grid gap-4">
    {fields.map(field => <DraftFieldEditor key={field.key} field={field} value={values[field.key]}
      onChange={value => onChange({ ...values, [field.key]: value })} />)}
  </div>;
}

function DraftFieldEditor({ field, value, onChange }: {
  field: DraftingField; value: FieldValue | undefined; onChange: (value: FieldValue) => void;
}) {
  const id = useId();
  const caption = <>{field.label}{field.required && <span className="ms-2 text-xs text-muted-foreground">{t("lexorder.drafting.required")}</span>}</>;
  if (field.type === "list") {
    const rows = Array.isArray(value) ? value : [];
    return <FieldSet className="min-w-0 gap-3">
      <FieldLegend variant="label">{caption}</FieldLegend>
      {field.description && <FieldDescription>{field.description}</FieldDescription>}
      {rows.map((row, index) => <FieldSet key={row.id} className="gap-2 rounded-[var(--lw-radius-lg)] border p-3">
        <FieldLegend variant="label" className="mb-0 px-1">{t("lexorder.drafting.item", { number: index + 1 })}</FieldLegend>
        <DraftFields fields={field.fields} values={row.values} onChange={values => {
          onChange(rows.map(item => item.id === row.id ? { ...item, values } : item));
        }} />
        <Button type="button" variant="ghost" size="sm" className="self-end" onClick={() => {
          onChange(rows.filter(item => item.id !== row.id));
        }} aria-label={t("lexorder.drafting.remove_item", { label: field.label, number: index + 1 })}><X />{t("lexorder.drafting.remove")}</Button>
      </FieldSet>)}
      <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => {
        onChange([...rows, { id: newDraftingId(), values: initialValues(field.fields) }]);
      }}><Plus />{t("lexorder.drafting.add", { label: field.label })}</Button>
    </FieldSet>;
  }

  const text = typeof value === "string" ? value : "";
  const inputProps = {
    id,
    required: field.required,
    value: text,
    placeholder: typeof field.example === "string" || typeof field.example === "number" ? String(field.example) : undefined,
    "aria-invalid": field.required && !text.trim(),
    "aria-describedby": field.description ? id + "-hint" : undefined,
  };
  return <Field className="gap-2">
    <Label htmlFor={id}>{caption}</Label>
    {field.type === "multiline"
      ? <Textarea {...inputProps} onChange={event => onChange(event.target.value)} />
      : <Input {...inputProps} inputMode={field.type === "amount" ? "decimal" : undefined}
          onChange={event => onChange(event.target.value)} />}
    {field.description && <FieldDescription id={id + "-hint"}>{field.description}</FieldDescription>}
  </Field>;
}

function DraftingForm({ client, workspaceId, catalog, pending, error, onSubmit, onCancel }: {
  client: LegalworkServerClient; workspaceId: string;
  catalog: DraftingCatalog; pending: boolean; error?: string;
  onSubmit: (input: DocumentDraftInput) => void; onCancel: () => void;
}) {
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [selection, setSelection] = useState("recommended");
  const copy = resourceCatalogCopy();
  const { query: resources, recommended, scopeError, refresh } = useResourceCatalog(client, workspaceId, selection);
  const templates = catalog.templates.filter(template => resources.data?.templates.some(item => item.id === template.id));
  const styles = catalog.styles.filter(style => resources.data?.styles.some(item => item.id === style.id));
  const [styleId, setStyleId] = useState(catalog.styles.find(style => style.id === "court-common")?.id ?? catalog.styles[0]?.id ?? null);
  const [forms, setForms] = useState(() => Object.fromEntries(
    catalog.templates.map(template => [template.id, initialValues(template.fields, template.prefill)]),
  ));
  const attempt = useRef<{ fingerprint: string; draftId: string } | null>(null);
  const template = templates.find(item => item.id === templateId);
  const style = styles.find(item => item.id === styleId);
  const values = template ? forms[template.id] : {};
  const missing = template ? missingFields(template.fields, values) : [];

  return <form className="space-y-5" noValidate onSubmit={event => {
    event.preventDefault();
    if (pending || !template || !style || missing.length) return;
    const draft = { templateId: template.id, styleId: style.id, fields: serializeValues(values) };
    const fingerprint = JSON.stringify(draft);
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, draftId: newDraftingId() };
    onSubmit({ ...draft, draftId: attempt.current.draftId });
  }}>
    <ResourceScopeSelect value={selection} recommended={recommended} workspaceId={workspaceId}
      disabled={pending} onChange={next => { setSelection(next); setTemplateId(null); }} />
    {(resources.isError || scopeError) && <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm text-destructive">{copy.loadError}</p>
      <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>{t("lexorder.drafting.retry")}</Button>
    </div>}
    {resources.isPending && !scopeError && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.drafting.loading")}</p>}
    {resources.data && !templates.length && <p role="status" className="text-sm text-muted-foreground">{copy.noTemplates}</p>}
    {templates.length > 0 && <p className="text-xs text-muted-foreground">{copy.mainlandDocuments}</p>}
    <fieldset className="grid min-w-0 gap-4" disabled={pending}>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChoiceField label={t("lexorder.drafting.template")} value={templateId}
          options={templates.map(item => ({ value: item.id, label: item.title }))}
          placeholder={t("lexorder.drafting.choose_template")} onChange={setTemplateId} />
        <ChoiceField label={t("lexorder.drafting.style")} value={styles.some(style => style.id === styleId) ? styleId : null}
          options={styles.map(item => ({ value: item.id, label: item.name }))}
          onChange={setStyleId} />
      </div>
      {template?.description && <FieldDescription>{template.description}</FieldDescription>}
      {missing.length > 0 && <p className="break-words text-sm text-destructive">{t("lexorder.drafting.missing", { fields: missing.join("、") })}</p>}
      {template && <DraftFields key={template.id} fields={template.fields} values={values}
        onChange={next => setForms(current => ({ ...current, [template.id]: next }))} />}
    </fieldset>
    <p role="status" className="sr-only">{pending ? t("lexorder.drafting.generating") : ""}</p>
    {error && <p role="alert" className="break-all text-sm text-destructive">{error}</p>}
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>{t("lexorder.drafting.cancel")}</Button>
      <Button type="submit" disabled={!template || !style || missing.length > 0 || pending}>
        {t(pending ? "lexorder.drafting.generating" : "lexorder.drafting.generate_open")}
      </Button>
    </DialogFooter>
  </form>;
}

export function DraftingTemplatePicker({ client, workspaceId, onOpenFile, open: controlledOpen, onOpenChange, onGenerated }: {
  client: LegalworkServerClient;
  workspaceId: string;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onGenerated?: (result: DocumentDraftResult) => void;
}) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = onOpenChange ?? setLocalOpen;
  const cache = useQueryClient();
  const catalog = useQuery({
    queryKey: ["lexorder-drafting-catalog", client.baseUrl, client.credentialScope, workspaceId],
    queryFn: ({ signal }) => listDraftingTemplates(client, workspaceId, signal),
    enabled: open,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const generate = useMutation({
    mutationFn: (input: DocumentDraftInput) => createDocumentDraft(client, workspaceId, input),
    onSuccess: result => {
      const path = result.relativePath;
      const name = path.slice(path.lastIndexOf("/") + 1);
      void cache.invalidateQueries({ queryKey: ["project-files", workspaceId] });
      void cache.invalidateQueries({ queryKey: ["workspace-files", workspaceId] });
      onGenerated?.(result);
      if (controlledOpen === undefined) setOpen(false);
      const notes = [...new Set([result.message, ...result.warnings])]
        .filter(note => note && note !== "标识未写入" && note !== "文书已生成");
      const options = { description: notes.join(" · ") || undefined };
      if (result.labelStatus === "not-written") toast.warning(t("lexorder.drafting.label_missing"), options);
      else toast.success(t("lexorder.drafting.generated"), options);
      try {
        onOpenFile({ kind: "file", name, path });
      } catch {
        toast.error(t("lexorder.drafting.open_failed"), { description: path });
      }
    },
  });
  const error = generate.error instanceof LegalworkServerError && [400, 409, 422].includes(generate.error.status)
    ? generate.error.message
    : generate.error ? t("lexorder.drafting.generate_failed") : undefined;
  const data = catalog.data;
  let content = <p role="status" className="text-muted-foreground">{t("lexorder.drafting.loading")}</p>;
  if (catalog.isError) {
    content = <div className="flex flex-wrap items-center justify-between gap-3">
      <p role="alert" className="text-destructive">{t("lexorder.drafting.load_failed")}</p>
      <Button type="button" variant="outline" onClick={() => void catalog.refetch()} disabled={catalog.isFetching}>{t("lexorder.drafting.retry")}</Button>
    </div>;
  } else if (data && !catalog.isFetching) {
    content = data.templates.length && data.styles.length
      ? <DraftingForm key={client.credentialScope + "/" + workspaceId} client={client} workspaceId={workspaceId} catalog={data}
          pending={generate.isPending} error={error} onSubmit={generate.mutate} onCancel={() => setOpen(false)} />
      : <p role="status" className="text-muted-foreground">{t("lexorder.drafting.empty")}</p>;
  }

  return <Dialog open={open} onOpenChange={next => {
    if (generate.isPending) return;
    if (next) generate.reset();
    setOpen(next);
  }}>
    {controlledOpen === undefined && <DialogTrigger render={<Button type="button" variant="ghost" size="sm" className="shrink-0">
      <FilePlus2 />{t("lexorder.drafting.new")}
    </Button>} />}
    <DialogContent finalFocus={controlledOpen !== undefined ? false : undefined} className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-2xl" showCloseButton={!generate.isPending}>
      <DialogHeader>
        <DialogTitle>{t("lexorder.drafting.new")}</DialogTitle>
        <DialogDescription>{t("lexorder.drafting.description")}</DialogDescription>
      </DialogHeader>
      {open && content}
    </DialogContent>
  </Dialog>;
}
