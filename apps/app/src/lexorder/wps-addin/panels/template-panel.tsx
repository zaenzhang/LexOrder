import { useRef, useState } from "react";
import { LegalworkServerError, type LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import {
  createDocumentDraft, type DocumentDraftResult, type DraftingCatalog,
} from "@/lexorder/drafting/drafting-client";
import { DraftFields, initialFormValues, missingFieldLabels, newDraftId, serializeFormValues, type FormValues } from "./draft-fields";
import {
  CatalogError, ChoiceField, DocumentResultSummary, panelError, useDraftingCatalog, usePanelLifetime, useRefreshChangedCatalog,
} from "./panel-shared";

export type TemplatePanelProps = {
  client: LegalworkServerClient;
  workspaceId: string;
  onOpenDocument: (relativePath: string) => Promise<void>;
};

export function TemplatePanel(props: TemplatePanelProps) {
  return <TemplatePanelScope key={`${props.client.baseUrl}/${props.client.credentialScope}/${props.workspaceId}`} {...props} />;
}

function TemplatePanelScope(props: TemplatePanelProps) {
  const catalog = useDraftingCatalog(props.client, props.workspaceId);
  if (catalog.isPending) return <p role="status" className="text-sm text-muted-foreground">正在读取案件模板…</p>;
  if (catalog.isError) return <CatalogError retrying={catalog.isFetching} onRetry={() => void catalog.refetch()} />;
  if (!catalog.data.templates.length || !catalog.data.styles.length) {
    return <div className="grid gap-3">
      <p role="status" className="text-sm text-muted-foreground">暂时没有可用模板或版式，可以重新加载。</p>
      <Button type="button" variant="outline" disabled={catalog.isFetching} onClick={() => void catalog.refetch()}>
        {catalog.isFetching ? "正在重新加载…" : "重新加载"}
      </Button>
    </div>;
  }
  return <TemplateForm key={catalog.data.resourceVersion} {...props} catalog={catalog.data} />;
}

function TemplateForm({ client, workspaceId, onOpenDocument, catalog }: TemplatePanelProps & { catalog: DraftingCatalog }) {
  const alive = usePanelLifetime();
  const refreshChangedCatalog = useRefreshChangedCatalog(client, workspaceId);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [styleId, setStyleId] = useState(catalog.styles.find(style => style.id === "court-common")?.id ?? catalog.styles[0]?.id ?? null);
  const [forms, setForms] = useState<Record<string, FormValues>>(() => {
    const initial: Record<string, FormValues> = {};
    for (const template of catalog.templates) initial[template.version ?? template.id] = initialFormValues(template.fields, template.prefill);
    return initial;
  });
  const [operation, setOperation] = useState<"generating" | "opening" | null>(null);
  const busy = useRef(false);
  const attempt = useRef<{ fingerprint: string; draftId: string } | null>(null);
  const [generated, setGenerated] = useState<{ fingerprint: string; result: DocumentDraftResult } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const template = catalog.templates.find(item => item.id === templateId);
  const style = catalog.styles.find(item => item.id === styleId);
  const values = template ? forms[template.version ?? template.id] ?? initialFormValues(template.fields, template.prefill) : {};
  const missing = template ? missingFieldLabels(template.fields, values) : [];
  const draft = template && style
    ? { templateId: template.id, templateVersion: template.version, styleId: style.id, styleVersion: style.version,
      fields: serializeFormValues(values), resourceVersion: catalog.resourceVersion }
    : null;
  const fingerprint = draft ? JSON.stringify(draft) : null;
  const alreadyGenerated = generated !== null && generated.fingerprint === fingerprint;

  async function openResult(result: DocumentDraftResult) {
    if (busy.current) return;
    busy.current = true;
    setOperation("opening");
    setOpenError(null);
    try { await onOpenDocument(result.relativePath); }
    catch (failure) { if (alive.current) setOpenError(panelError(failure, "请重试打开文书。")); }
    finally {
      busy.current = false;
      if (alive.current) setOperation(null);
    }
  }

  async function generate() {
    if (busy.current || !draft || !fingerprint || missing.length) return;
    if (alreadyGenerated && generated) { await openResult(generated.result); return; }
    busy.current = true;
    setOperation("generating");
    setError(null);
    setOpenError(null);
    try {
      if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, draftId: newDraftId() };
      const result = await createDocumentDraft(client, workspaceId, { ...draft, draftId: attempt.current.draftId });
      if (!alive.current) return;
      setGenerated({ fingerprint, result });
      setOperation("opening");
      try { await onOpenDocument(result.relativePath); }
      catch (failure) { if (alive.current) setOpenError(panelError(failure, "请重试打开文书。")); }
    } catch (failure) {
      // A transport retry keeps its ID. A reported input/file conflict needs a new attempt.
      if (failure instanceof LegalworkServerError && failure.status === 409) attempt.current = null;
      refreshChangedCatalog(failure);
      if (alive.current) setError(panelError(failure, "生成失败，请检查本地服务连接后重试。"));
    } finally {
      busy.current = false;
      if (alive.current) setOperation(null);
    }
  }

  return <section aria-label="选模板" className="grid min-w-0 gap-4">
    <div className="grid gap-1">
      <h2 className="text-base font-semibold">选模板</h2>
      <p className="text-sm text-muted-foreground">使用案件模板和已保存的案件信息，生成完整 DOCX 并在 WPS 中打开。</p>
      <p className="text-xs text-muted-foreground">模板为草稿，内容待律师复核。输入框中的示例仅作填写提示。</p>
    </div>
    <form className="grid min-w-0 gap-4" noValidate onSubmit={event => { event.preventDefault(); void generate(); }}>
      <fieldset className="grid min-w-0 gap-4" disabled={operation !== null}>
        <ChoiceField label="文书模板" value={templateId}
          options={catalog.templates.map(item => ({ value: item.id, label: item.title }))}
          placeholder="请选择模板" disabled={operation !== null} onChange={setTemplateId} />
        <ChoiceField label="文书版式" value={styleId}
          options={catalog.styles.map(item => ({ value: item.id, label: item.name }))}
          disabled={operation !== null} onChange={setStyleId} />
        {template?.description && <p className="text-sm text-muted-foreground">{template.description}</p>}
        {template && <DraftFields key={template.version ?? template.id} fields={template.fields} values={values}
          onChange={next => setForms(current => ({ ...current, [template.version ?? template.id]: next }))} />}
        {missing.length > 0 && <p className="text-sm text-muted-foreground">还需填写：{missing.join("、")}</p>}
      </fieldset>
      {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={!draft || missing.length > 0 || operation !== null}>
        {operation === "generating" ? "正在生成…" : operation === "opening" ? "正在打开…"
          : alreadyGenerated ? "打开已生成文书" : "生成并打开文书"}
      </Button>
      {operation && <p role="status" className="text-sm text-muted-foreground">{operation === "generating" ? "正在生成文书…" : "正在打开文书…"}</p>}
    </form>
    {generated && !alreadyGenerated && <p className="text-sm text-muted-foreground">下方为上次生成的文书，当前填写内容尚未生成。</p>}
    {generated && <DocumentResultSummary result={generated.result} opening={operation !== null}
      openError={openError} onOpen={() => void openResult(generated.result)} />}
  </section>;
}
