import { useEffect, useRef, useState } from "react";
import type { LegalworkServerClient } from "@/app/lib/legalwork-server";
import { Button } from "@/components/ui/button";
import type { DocumentDraftResult, DraftingCatalog } from "@/lexorder/drafting/drafting-client";
import { CatalogError, ChoiceField, panelError, useDraftingCatalog, usePanelLifetime, useRefreshChangedCatalog } from "./panel-shared";

export type RestyleReceiptUi3 = {
  result: DocumentDraftResult;
  sourcePath: string;
  sourceDocumentKey: string;
  resultDocumentKey: string;
};

export type StylePanelUi3Props = {
  client: LegalworkServerClient;
  workspaceId: string;
  onRestyle: (styleId: string, resourceVersion?: string, styleVersion?: string) => Promise<RestyleReceiptUi3>;
  onGetDocumentKey: () => string | null;
  onOpenDocument: (relativePath: string) => Promise<void>;
};

type AppliedStyle = RestyleReceiptUi3 & { styleId: string; styleName: string };

export function StylePanelUi3(props: StylePanelUi3Props) {
  return <StylePanelScope key={JSON.stringify([props.client.baseUrl, props.client.credentialScope, props.workspaceId])} {...props} />;
}

function StylePanelScope(props: StylePanelUi3Props) {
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

function StyleForm({ client, workspaceId, styles, resourceVersion, onRestyle, onGetDocumentKey, onOpenDocument }: StylePanelUi3Props & Pick<DraftingCatalog, "styles" | "resourceVersion">) {
  const alive = usePanelLifetime();
  const refreshChangedCatalog = useRefreshChangedCatalog(client, workspaceId);
  const [styleId, setStyleId] = useState(styles.find(style => style.id === "court-common")?.id ?? styles[0]?.id ?? null);
  const [applied, setApplied] = useState<AppliedStyle | null>(null);
  const [documentKey, setDocumentKey] = useState<string | null>(onGetDocumentKey);
  const [operation, setOperation] = useState<"restyling" | "opening" | null>(null);
  const busy = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  function refreshDocument() { setDocumentKey(onGetDocumentKey()); }
  useEffect(() => {
    const refresh = () => setDocumentKey(onGetDocumentKey());
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [onGetDocumentKey]);

  async function openResult(value: AppliedStyle) {
    if (busy.current) return;
    busy.current = true;
    setOperation("opening");
    setOpenError(null);
    try { await onOpenDocument(value.result.relativePath); }
    catch (failure) { if (alive.current) setOpenError(panelError(failure, "请重试打开文书。")); }
    finally {
      busy.current = false;
      if (alive.current) { setOperation(null); refreshDocument(); }
    }
  }

  async function applyStyle() {
    const style = styles.find(item => item.id === styleId);
    if (!style || busy.current) return;
    busy.current = true;
    setOperation("restyling");
    setError(null);
    setOpenError(null);
    refreshDocument();
    // Both the style name and the source identity belong to this submitted call.
    // A later catalog/selection change must never relabel an earlier artifact.
    try {
      const next = await onRestyle(style.id, resourceVersion, style.version);
      if (!alive.current) return;
      setApplied({ ...next, styleId: style.id, styleName: style.name });
      setOperation("opening");
      try { await onOpenDocument(next.result.relativePath); }
      catch (failure) { if (alive.current) setOpenError(panelError(failure, "请重试打开文书。")); }
    } catch (failure) {
      refreshChangedCatalog(failure);
      if (alive.current) setError(panelError(failure, "套版式失败，请检查当前文档后重试。"));
    } finally {
      busy.current = false;
      if (alive.current) { setOperation(null); refreshDocument(); }
    }
  }

  const differentStyle = applied !== null && (applied.styleId !== styleId
    || applied.result.styleVersion !== styles.find(style => style.id === styleId)?.version);
  const differentSource = applied !== null && documentKey !== null
    && documentKey !== applied.sourceDocumentKey && documentKey !== applied.resultDocumentKey;

  return <section aria-label="套版式" className="grid min-w-0 gap-4"
    onFocusCapture={refreshDocument} onPointerEnter={refreshDocument}>
    <div className="grid gap-1">
      <h2 className="text-base font-semibold">套版式</h2>
      <p className="text-sm text-muted-foreground">将当前文档保存到原件，再由律迹生成排版后的 DOCX 副本并在 WPS 中打开。</p>
      <p className="text-xs text-muted-foreground">请先把文档另存为所选案件文件夹内的 .docx。版式来自律迹模板目录，保留文档内容和表格。</p>
    </div>
    <ChoiceField label="选择版式" value={styleId} options={styles.map(style => ({ value: style.id, label: style.name }))}
      disabled={operation !== null} onChange={next => { setStyleId(next); setError(null); refreshDocument(); }} />
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    <Button type="button" disabled={!styleId || operation !== null} onClick={() => void applyStyle()}>
      {operation === "restyling" ? "正在保存并排版…" : operation === "opening" ? "正在打开…" : "保存并套版式"}
    </Button>
    {operation && <p role="status" className="text-sm text-muted-foreground">{operation === "restyling" ? "正在保存并排版…" : "正在打开文书…"}</p>}
    {applied && <>
      <p role="status" className="text-sm text-muted-foreground">
        {error ? "本次套版式未完成，下方保留上次成功结果。" : differentStyle || differentSource
          ? "下方为上次结果，当前选择或文档尚未套用本次版式。"
          : documentKey === null ? "无法确认当前文档，下方为上次成功结果。" : "下方为上次成功结果。"}
        此结果对应上次操作时保存的原件，后续正文修改不会自动更新该副本。
      </p>
      <StyleResult receipt={applied} opening={operation !== null} openError={openError} onOpen={() => void openResult(applied)} />
    </>}
  </section>;
}

function StyleResult({ receipt, opening, openError, onOpen }: {
  receipt: AppliedStyle;
  opening: boolean;
  openError: string | null;
  onOpen: () => void;
}) {
  const { result } = receipt;
  const warnings = Array.from(new Set([
    ...result.warnings,
    ...(result.labelStatus === "not-written" ? ["生成内容标识未写入，请查看文书后续交付要求。"] : []),
  ]));
  return <section aria-label="上次套版式结果" className="grid min-w-0 gap-3 rounded-[var(--lw-radius-lg)] border p-3 text-sm [overflow-wrap:anywhere]">
    <p className="font-medium">上次使用版式：{receipt.styleName}（{receipt.styleId}）</p>
    <p>上次操作结果：{result.message}</p>
    <p className="break-all">上次来源：{receipt.sourcePath}</p>
    <p className="break-all">上次产物：{result.relativePath}</p>
    {result.labelStatus === "written" && <p>已写入生成内容标识。</p>}
    {warnings.length > 0 && <ul className="list-disc space-y-1 ps-4 text-muted-foreground">
      {warnings.map(warning => <li key={warning}>{warning}</li>)}
    </ul>}
    {result.fonts.unverified.length > 0 && <p className="text-muted-foreground">字体待核对：{result.fonts.unverified.join("、")}。实际显示以 WPS 当前环境为准。</p>}
    {openError && <p role="alert" className="text-destructive">上次产物已生成，但未能在 WPS 中打开：{openError}。可先在案件文件夹中找到上述文件。</p>}
    <Button type="button" variant="outline" disabled={opening} onClick={onOpen}>
      {opening ? "正在打开…" : "在 WPS 中打开上次生成的文书"}
    </Button>
  </section>;
}
