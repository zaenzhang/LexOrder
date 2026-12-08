import { useRef, useState } from "react";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import type { DocumentDraftResult, DraftingCatalog } from "@/lexorder/drafting/drafting-client";
import { CatalogError, ChoiceField, DocumentResultSummary, panelError, useDraftingCatalog, usePanelLifetime, useRefreshChangedCatalog } from "./panel-shared";

export type StylePanelProps = {
  client: LegalworkServerClient;
  workspaceId: string;
  onRestyle: (styleId: string, resourceVersion?: string, styleVersion?: string) => Promise<DocumentDraftResult>;
  onOpenDocument: (relativePath: string) => Promise<void>;
};

export function StylePanel(props: StylePanelProps) {
  return <StylePanelScope key={`${props.client.baseUrl}/${props.client.credentialScope}/${props.workspaceId}`} {...props} />;
}

function StylePanelScope(props: StylePanelProps) {
  const catalog = useDraftingCatalog(props.client, props.workspaceId);
  if (catalog.isPending) return <p role="status" className="text-sm text-muted-foreground">正在读取版式…</p>;
  if (catalog.isError) return <CatalogError retrying={catalog.isFetching} onRetry={() => void catalog.refetch()} />;
  if (!catalog.data.styles.length) return <div className="grid gap-3">
    <p role="status" className="text-sm text-muted-foreground">暂时没有可用版式，可以重新加载。</p>
    <Button type="button" variant="outline" disabled={catalog.isFetching} onClick={() => void catalog.refetch()}>
      {catalog.isFetching ? "正在重新加载…" : "重新加载"}
    </Button>
  </div>;
  return <StyleForm key={catalog.data.resourceVersion} {...props} styles={catalog.data.styles} resourceVersion={catalog.data.resourceVersion} />;
}

function StyleForm({ client, workspaceId, styles, resourceVersion, onRestyle, onOpenDocument }: StylePanelProps & Pick<DraftingCatalog, "styles" | "resourceVersion">) {
  const alive = usePanelLifetime();
  const refreshChangedCatalog = useRefreshChangedCatalog(client, workspaceId);
  const [styleId, setStyleId] = useState(styles.find(style => style.id === "court-common")?.id ?? styles[0]?.id ?? null);
  const [result, setResult] = useState<DocumentDraftResult | null>(null);
  const [operation, setOperation] = useState<"restyling" | "opening" | null>(null);
  const busy = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  async function openResult(value: DocumentDraftResult) {
    if (busy.current) return;
    busy.current = true;
    setOperation("opening");
    setOpenError(null);
    try { await onOpenDocument(value.relativePath); }
    catch (failure) { if (alive.current) setOpenError(panelError(failure, "请重试打开文书。")); }
    finally {
      busy.current = false;
      if (alive.current) setOperation(null);
    }
  }

  async function applyStyle() {
    const style = styles.find(item => item.id === styleId);
    if (!style || busy.current) return;
    busy.current = true;
    setOperation("restyling");
    setError(null);
    setOpenError(null);
    try {
      const next = await onRestyle(style.id, resourceVersion, style.version);
      if (!alive.current) return;
      setResult(next);
      setOperation("opening");
      try { await onOpenDocument(next.relativePath); }
      catch (failure) { if (alive.current) setOpenError(panelError(failure, "请重试打开文书。")); }
    } catch (failure) {
      refreshChangedCatalog(failure);
      if (alive.current) setError(panelError(failure, "套版式失败，请检查当前文档后重试。"));
    } finally {
      busy.current = false;
      if (alive.current) setOperation(null);
    }
  }

  return <section aria-label="套版式" className="grid min-w-0 gap-4">
    <div className="grid gap-1">
      <h2 className="text-base font-semibold">套版式</h2>
      <p className="text-sm text-muted-foreground">将当前文档保存到原件，再由律迹生成排版后的 DOCX 副本并在 WPS 中打开。</p>
      <p className="text-xs text-muted-foreground">请先把文档另存为所选案件文件夹内的 .docx。版式来自律迹模板目录，保留文档内容和表格。</p>
    </div>
    <ChoiceField label="选择版式" value={styleId} options={styles.map(style => ({ value: style.id, label: style.name }))}
      disabled={operation !== null} onChange={setStyleId} />
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    <Button type="button" disabled={!styleId || operation !== null} onClick={() => void applyStyle()}>
      {operation === "restyling" ? "正在保存并排版…" : operation === "opening" ? "正在打开…" : "保存并套版式"}
    </Button>
    {operation && <p role="status" className="text-sm text-muted-foreground">{operation === "restyling" ? "正在保存并排版…" : "正在打开文书…"}</p>}
    {result && <DocumentResultSummary result={result} opening={operation !== null}
      openError={openError} onOpen={() => void openResult(result)} />}
  </section>;
}
