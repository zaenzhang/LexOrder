import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { LegalworkServerError, type LegalworkServerClient, type LegalworkWorkspaceDirectoryEntry } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/i18n";
import { surfaceMotionGroup, surfaceMotionItem } from "@/react-app/design-system/surface-motion";
import { contentJurisdictionLabel } from "../library-applicability";
import {
  createDocumentDraft, draftingCatalogKey, listDraftingTemplates, type DocumentDraftInput, type DocumentDraftResult, type DraftingCatalog,
  type DraftingField, type DraftingValues,
} from "./drafting-client";

import { TemplateSelector } from "./template-selector";
import { isUnprocessable, MissingForumNotice } from "../missing-forum-notice";
import { readDraft, writeDraft, readDraftSelection, writeDraftSelection, type DraftStorageScope, type FormValues, type FieldValue } from "./draft-storage";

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

function ChoiceField({ label, value, options, placeholder, onChange, active }: {
  label: string; value: string | null; options: Choice[]; placeholder?: string; onChange: (value: string) => void;
  active: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  return <Field className="min-w-0 gap-2">
    <Label htmlFor={id}>{label}</Label>
    <Select value={value} items={options} open={active && open} onOpenChange={value => { if (active) setOpen(value); }} onValueChange={next => { if (active && next !== null) onChange(next); }}>
      <SelectTrigger id={id} className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent finalFocus={active ? undefined : false}>
        {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </Field>;
}

function DraftFields({ fields, values, onChange, insideMotionItem = false }: {
  fields: DraftingField[]; values: FormValues; onChange: (values: FormValues) => void;
  insideMotionItem?: boolean;
}) {
  return <div className="grid gap-4">
    {fields.map(field => <DraftFieldEditor key={field.key} field={field} value={values[field.key]} insideMotionItem={insideMotionItem}
      onChange={value => onChange({ ...values, [field.key]: value })} />)}
  </div>;
}

function DraftFieldEditor({ field, value, onChange, insideMotionItem }: {
  field: DraftingField; value: FieldValue | undefined; onChange: (value: FieldValue) => void;
  insideMotionItem: boolean;
}) {
  const id = useId();
  const caption = <>{field.label}{field.required && <span className="ms-2 text-xs text-muted-foreground">{t("lexorder.drafting.required")}</span>}</>;
  if (field.type === "list") {
    const rows = Array.isArray(value) ? value : [];
    return <FieldSet {...(!insideMotionItem && rows.length ? surfaceMotionGroup : {})} className="min-w-0 gap-3">
      <FieldLegend variant="label">{caption}</FieldLegend>
      {field.description && <FieldDescription>{field.description}</FieldDescription>}
      {rows.map((row, index) => <FieldSet key={row.id} {...(!insideMotionItem ? surfaceMotionItem(index) : {})} className="gap-2 rounded-[var(--lw-radius-lg)] border p-3">
        <FieldLegend variant="label" className="mb-0 px-1">{t("lexorder.drafting.item", { number: index + 1 })}</FieldLegend>
        <DraftFields fields={field.fields} values={row.values} insideMotionItem onChange={values => {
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

function DraftingForm({ catalog, draftScope, pending, disabled, active, submitId, error, onSubmit, onCancel, onReload }: {
  catalog: DraftingCatalog; draftScope: DraftStorageScope; pending: boolean; error?: string;
  disabled: boolean; active: boolean; submitId: string;
  onSubmit: (input: DocumentDraftInput) => Promise<DocumentDraftResult>; onCancel?: () => void; onReload?: () => void;
}) {
  const { templates, styles } = catalog;
  const [savedSelection] = useState(() => readDraftSelection(draftScope));
  const [savedDrafts] = useState(() => Object.fromEntries(templates.map(template => [template.id, readDraft(draftScope, template.id)])));
  const selectedTemplateId = templates.find(template => template.id === savedSelection?.templateId)?.id ?? null;
  const [templateId, setTemplateId] = useState<string | null>(selectedTemplateId);
  const selectedStyleId = selectedTemplateId ? savedDrafts[selectedTemplateId]?.styleId : savedSelection?.styleId;
  const [styleId, setStyleId] = useState(styles.find(style => style.id === selectedStyleId)?.id ?? styles.find(style => style.id === "court-common")?.id ?? styles[0]?.id ?? null);
  const [forms, setForms] = useState(() => Object.fromEntries(templates.map(template => {
    const saved = savedDrafts[template.id];
    return [template.version ?? template.id, saved && saved.templateVersion === template.version ? saved.values : initialValues(template.fields, template.prefill)];
  })));
  const attempt = useRef(selectedTemplateId ? savedDrafts[selectedTemplateId]?.attempt ?? null : null);
  const template = templates.find(item => item.id === templateId);
  const style = styles.find(item => item.id === styleId);
  const values = template ? forms[template.version ?? template.id] ?? initialValues(template.fields, template.prefill) : {};
  const missing = template ? missingFields(template.fields, values) : [];

  const storageResult = (saved: boolean) => { if (!saved) toast.error(t("lexorder.drafting.draft_save_failed"), { id: "lexorder-drafting-storage" }); };
  const saveSelection = (templateId: string | null, styleId: string | null) => storageResult(writeDraftSelection(draftScope, { templateId, styleId }));
  const saveForm = (values: FormValues, styleId: string | null) => {
    if (!template) return;
    storageResult(writeDraft(draftScope, template.id, { values, styleId, templateVersion: template.version, ...(attempt.current ? { attempt: attempt.current } : {}) }));
  };

  return <form className="space-y-5" noValidate onSubmit={async event => {
    event.preventDefault();
    if (disabled || pending || !template || !style || missing.length) return;
    const draft = { templateId: template.id, templateVersion: template.version, styleId: style.id, styleVersion: style.version,
      fields: serializeValues(values), resourceVersion: catalog.resourceVersion };
    const fingerprint = JSON.stringify(draft);
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, draftId: newDraftingId() };
    saveForm(values, styleId);
    try {
      await onSubmit({ ...draft, draftId: attempt.current.draftId });
      attempt.current = null;
      saveForm(values, styleId);
    } catch { /* The mutation displays the error and retains this draft for retry. */ }
  }}>
    <fieldset className="grid min-w-0 gap-4" disabled={disabled || pending}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TemplateSelector active={active} templates={templates} value={templateId} onChange={id => {
          const saved = readDraft(draftScope, id);
          const nextStyle = styles.find(style => style.id === saved?.styleId)?.id ?? styleId;
          attempt.current = saved?.attempt ?? null;
          setTemplateId(id); setStyleId(nextStyle); saveSelection(id, nextStyle);
        }} />
        <ChoiceField active={active} label={t("lexorder.drafting.style")} value={styles.some(style => style.id === styleId) ? styleId : null}
          options={styles.map(item => ({ value: item.id, label: item.name }))}
          onChange={id => { setStyleId(id); saveSelection(templateId, id); saveForm(values, id); }} />
      </div>
      {template?.description && <FieldDescription>{template.description}</FieldDescription>}
      {missing.length > 0 && <p className="break-words text-sm text-destructive">{t("lexorder.drafting.missing", { fields: missing.join("、") })}</p>}
      {template && <DraftFields key={template.version ?? template.id} fields={template.fields} values={values}
        onChange={next => { setForms(current => ({ ...current, [template.version ?? template.id]: next })); saveForm(next, styleId); }} />}
    </fieldset>
    <p role="status" className="sr-only">{pending ? t("lexorder.drafting.generating") : ""}</p>
    {error && <p role="alert" className="break-all text-sm text-destructive">{error}</p>}
    {onReload && <Button type="button" variant="outline" size="sm" onClick={onReload}>{t("common.refresh")}</Button>}
    <div className="flex flex-wrap justify-end gap-2">
      {onCancel && <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>{t("lexorder.drafting.cancel")}</Button>}
      <Button id={submitId} type="submit" disabled={disabled || !template || !style || missing.length > 0 || pending}>
        {t(pending ? "lexorder.drafting.generating" : "lexorder.drafting.generate_open")}
      </Button>
    </div>
  </form>;
}

export function DraftingPanel({ client, workspaceId, active = true, onOpenFile, onGenerated, onCancel, onAskAssistant }: {
  client: LegalworkServerClient;
  workspaceId: string;
  active?: boolean;
  onOpenFile: (entry: LegalworkWorkspaceDirectoryEntry, focusTargetId?: string) => void;
  onGenerated?: (result: DocumentDraftResult) => void;
  onCancel?: () => void;
  /** Opens a new case chat with the drafting request in its input box. */
  onAskAssistant?: () => void;
}) {
  const current = useRef({ active, onOpenFile });
  const submitId = useId();
  current.current = { active, onOpenFile };
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const cache = useQueryClient();
  const catalog = useQuery({
    queryKey: draftingCatalogKey(client, workspaceId),
    queryFn: ({ signal }) => listDraftingTemplates(client, workspaceId, signal),
    enabled: active,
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
      if (!mounted.current || !current.current.active) return;
      const notes = [...new Set([result.message, ...result.warnings])]
        .filter(note => note && note !== "标识未写入" && note !== "文书已生成");
      const options = { description: notes.join(" · ") || undefined };
      if (result.labelStatus === "not-written") toast.warning(t("lexorder.drafting.label_missing"), options);
      else toast.success(t("lexorder.drafting.generated"), options);
      try {
        current.current.onOpenFile({ kind: "file", name, path }, submitId);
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
  if (catalog.isError && !data) {
    content = <div className="flex flex-wrap items-center justify-between gap-3">
      <p role="alert" className="text-destructive">{t("lexorder.drafting.load_failed")}</p>
      <Button type="button" variant="outline" onClick={() => void catalog.refetch()} disabled={catalog.isFetching}>{t("lexorder.drafting.retry")}</Button>
    </div>;
  } else if (data) {
    const stale = generate.error instanceof LegalworkServerError && generate.error.code === "lexorder_drafting_scope_changed";
    content = <>
      {catalog.isError && <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="alert" className="text-destructive">{t("lexorder.drafting.load_failed")}</p>
        <Button type="button" variant="outline" onClick={() => void catalog.refetch()} disabled={catalog.isFetching || generate.isPending}>{t("lexorder.drafting.retry")}</Button>
      </div>}
      {(isUnprocessable(generate.error) || data.jurisdictions?.length === 0) && <MissingForumNotice client={client} workspaceId={workspaceId} onFilled={() => { generate.reset(); void catalog.refetch(); }} />}
      {data.jurisdictions && <p className="text-xs text-muted-foreground">{t("lexorder.common_region.forum")} · {data.jurisdictions.length
        ? data.jurisdictions.map(contentJurisdictionLabel).join(", ") : t("lexorder.jurisdiction_unset")}</p>}
      {data.templates.length && data.styles.length
        ? <DraftingForm key={JSON.stringify([client.baseUrl, client.credentialScope, workspaceId, data.resourceVersion])} catalog={data} draftScope={{ serverUrl: client.baseUrl, credentialScope: client.credentialScope, workspaceId }}
            pending={generate.isPending || catalog.isFetching} disabled={!active || catalog.isError} active={active} submitId={submitId} error={error} onSubmit={generate.mutateAsync} onCancel={onCancel}
            onReload={stale ? () => { generate.reset(); void catalog.refetch(); } : undefined} />
        : data.jurisdictions?.length === 0 ? null
        : <p role="status" className="text-muted-foreground">{data.jurisdictions
            ? t("lexorder.drafting.empty_region", { region: data.jurisdictions.map(contentJurisdictionLabel).join(", ") })
            : t("lexorder.drafting.empty")}</p>}
    </>;
  }

  return <section aria-label={t("lexorder.drafting.new")} className="min-w-0 space-y-4">
    {onAskAssistant && <Button type="button" size="sm" variant="outline" disabled={!active} onClick={onAskAssistant}>请助手根据本案材料起草</Button>}
    {content}
  </section>;
}
