import { readingLocation } from "./cite-check-types";
/** Viewer host for the ported Tauri layout; raw archives stay report authorized. */
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { UnderstudyDialogContent } from "@/lexorder/tauri-workbench/understudy";
import { useWorkbenchLanguage } from "./language";
import { ImagePreview } from "@/react-app/domains/session/artifacts/preview";
import { readPinnedSourcePage } from "../../file-source";
import { workbenchArchiveEntry } from "../workbench-original";
import type { SourcePagePreview } from "@legalwork/types/file-source";
import { useCaseRequests, useCiteWorkspaceActive } from "./case-scope";
import type { HostMaterial } from "./requests";
import type { Anchor, Material } from "./personal";

type Mark = { id: string; page: number | null; paragraph?: number; text: string; label: string; decided?: boolean; parts?: { page: number | null; text: string }[] };
export function OriginalFile({ id, name, fill = false, focus, onHide, review, onAnchor, beforeOpen, returnFocusTargetId }: {
  id: string; name: string; pdf?: boolean; fill?: boolean; previewRequest?: number; onHide?: () => void;
  focus?: { page?: number | null; text?: string | null }; review?: { marks: Mark[]; activeId?: string; reveal?: number; onOpen: (ids: string[], from: "ruler" | "words") => void };
  onAnchor?: (anchor: Anchor, text: string) => void;
  beforeOpen?: () => void;
  returnFocusTargetId?: string;
}) {
  const api = useCaseRequests(), { t } = useWorkbenchLanguage();
  const workspaceActive = useCiteWorkspaceActive();
  const [material, setMaterial] = useState<HostMaterial>(), [error, setError] = useState("");
  const [page, setPage] = useState(focus?.page ?? 1), [preview, setPreview] = useState<SourcePagePreview>();
  const [loading, setLoading] = useState(false);
  const paragraphNodes = useRef(new Map<string, HTMLDivElement>());
  const openId = useId();
  useEffect(() => {
    let active = true;
    if (fill) void api.material(id).then(next => { if (active) { setMaterial(next); setError(""); } }).catch(failure => { if (active) setError(failure instanceof Error ? failure.message : String(failure)); });
    return () => { active = false; };
  }, [api, id, fill]);
  useEffect(() => { if (focus?.page) setPage(focus.page); }, [focus?.page, review?.reveal]);
  const activeMark = review?.marks.find(mark => mark.id === review.activeId);
  const quote = activeMark?.parts?.find(part => part.page === page)?.text ?? (focus?.page === page ? focus.text : undefined) ?? undefined;
  useEffect(() => {
    if (!fill || !material?.archive || material.document.kind !== "pdf") return;
    let active = true; setLoading(true); setPreview(undefined); setError("");
    const entry = workbenchArchiveEntry(material.archive, material.material.name, undefined, quote, material.archive.id === material.archive.reportId ? undefined : material.archive.id);
    if (!entry.sourceLocator) return;
    // The page and source scope are independently checked by the existing loader.
    const locator = { ...entry.sourceLocator, page };
    void readPinnedSourcePage(api.scope.client, api.scope.workspaceId, entry.path, locator, page).then(next => { if (active) setPreview(next); })
      .catch(() => { if (active) setError(t("The original is missing, changed, or could not be located. The retained excerpt remains below.", "原件缺失、已变化或无法定位。下方保留原摘录。", "Das Original fehlt, wurde geändert oder konnte nicht lokalisiert werden. Der gespeicherte Auszug bleibt unten erhalten.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, material, page, quote, fill]);
  useEffect(() => {
    if (!workspaceActive || !activeMark?.paragraph || !review?.reveal || material?.document.kind === "pdf") return;
    const block = material?.document.blocks.find(block => block.paragraph === activeMark.paragraph);
    const node = block ? paragraphNodes.current.get(block.id) : undefined;
    node?.scrollIntoView({ block: "center" }); node?.focus({ preventScroll: true });
  }, [workspaceActive, review?.activeId, review?.reveal, material]);
  async function open() {
    try { setError(""); await api.openOriginal(id, focus, returnFocusTargetId ?? openId, beforeOpen); } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
  }
  if (!fill) return <div className="space-y-1"><Button id={openId} size="sm" variant="outline" onClick={() => void open()}>{t("Open retained original", "打开留存原件", "Archiviertes Original öffnen")}</Button>{error && <p role="alert" className="text-xs text-destructive">{error}</p>}</div>;
  return <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label={name}>
    <header className="flex min-w-0 flex-wrap items-center gap-2 border-b p-2 text-sm"><strong className="min-w-0 flex-1 truncate" title={name}>{name}</strong>
      <Button id={openId} size="xs" variant="ghost" disabled={material !== undefined && !material.archive} onClick={() => void open()}>{t("Open original", "查看原件", "Original öffnen")}</Button>
      {onHide && <Button size="xs" variant="ghost" onClick={onHide}>{t("Hide", "收起", "Ausblenden")}</Button>}</header>
    {error && <p role="alert" className="p-2 text-xs text-destructive">{error}</p>}
    {material && !material.archive && <p className="p-2 text-xs text-muted-foreground">{t("This older report retained extracted text only. No original bytes were recorded.", "此旧报告只保留了提取文字，未记录原件字节。", "Dieser ältere Bericht enthält nur extrahierten Text. Originalbytes wurden nicht gespeichert.")}</p>}
    {material?.archive && <details className="border-b px-2 py-1 text-xs text-muted-foreground"><summary>{t("Retained version", "留存版本", "Archivierte Version")}</summary><p className="break-all">SHA-256: {material.archive.sha256}<br />{material.archive.createdAt}<br />{material.archive.source?.path}</p></details>}
    {material?.document.kind === "pdf" && material.archive && <>
      <div className="flex flex-wrap items-center gap-2 p-2 text-xs"><Button size="xs" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage(current => current - 1)}>{t("Previous page", "上一页", "Vorherige Seite")}</Button>
        <label className="flex items-center gap-1">{t("Physical page", "物理页", "Physische Seite")}<Input aria-label={t("Physical page", "物理页", "Physische Seite")} className="h-7 w-20" type="number" min={1} max={material.document.pageCount} value={page} onChange={event => { const next = Number(event.target.value); if (Number.isInteger(next) && next > 0 && next <= (material.document.pageCount ?? 1)) setPage(next); }} /></label>
        <span>/ {preview?.pageCount ?? material.document.pageCount}</span><Button size="xs" variant="outline" disabled={page >= (preview?.pageCount ?? material.document.pageCount ?? 1) || loading} onClick={() => setPage(current => current + 1)}>{t("Next page", "下一页", "Nächste Seite")}</Button></div>
      {loading && <p role="status" className="p-2 text-xs">{t("Reading original page…", "正在读取原件页面…", "Originalseite wird gelesen…")}</p>}
      {preview && <ImagePreview src={preview.image} alt={`${name} · ${page}`} regions={preview.regions} className="min-h-48" />}
      {preview && !preview.located && <p role="status" className="p-2 text-xs">{t("The page is verified; this quotation could not be uniquely highlighted.", "物理页已核对；引文未能唯一高亮。", "Die physische Seite ist geprüft; das Zitat konnte nicht eindeutig hervorgehoben werden.")}</p>}
    </>}
    <div className={material?.document.kind === "pdf" && preview ? "max-h-44 overflow-auto border-t p-2" : "min-h-0 flex-1 space-y-3 overflow-auto p-3"} role="region" aria-label={t("Retained extracted text", "留存提取文字", "Archivierter extrahierter Text")}>
      {material?.document.blocks.filter(block => material.document.kind !== "pdf" || block.page === page).map(block => {
        const marks = review?.marks.filter(mark => mark.page === (block.page ?? null) && (mark.paragraph === undefined || mark.paragraph === block.paragraph)) ?? [];
        const anchor = material.items.find(anchor => anchor.anchorId === block.id);
        return <div key={block.id} ref={node => { if (node) paragraphNodes.current.set(block.id, node); else paragraphNodes.current.delete(block.id); }} tabIndex={-1} className="space-y-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="text-[10px] text-muted-foreground">{anchor && readingLocation(anchor.locationLabel)}</span><p className="whitespace-pre-wrap text-sm leading-7">{block.text}</p>
          {marks.map(mark => <button key={mark.id} type="button" className="me-2 rounded bg-muted px-2 py-1 text-xs underline" aria-pressed={mark.id === review?.activeId} onClick={() => review?.onOpen([mark.id], "words")}>{mark.label}</button>)}
          {onAnchor && anchor && block.text.trim() && <Button size="xs" variant="outline" onClick={() => onAnchor(anchor, block.text)}>{t("Select text from this block", "从此页段选取文字", "Text aus diesem Absatz wählen")}</Button>}
        </div>;
      })}
    </div>
  </section>;
}
export function CaseMaterialReader({ material, onClose, onAnchor, returnFocusTargetId }: { matterId: string; material: Material; onClose: () => void; onAnchor?: (anchor: Anchor, text: string) => void; returnFocusTargetId?: string }) {
  const { t } = useWorkbenchLanguage();
  const active = useCiteWorkspaceActive();
  return <Dialog open={active} onOpenChange={open => { if (active && !open) onClose(); }}><UnderstudyDialogContent keepMounted finalFocus={active ? undefined : false} className="flex h-[85dvh] max-h-[85dvh] min-w-0 flex-col overflow-hidden sm:max-w-4xl">
    <DialogTitle>{material.name}</DialogTitle><DialogDescription className="sr-only">{t("Read the retained original and choose an exact passage.", "对照留存原件并选定逐字片段。", "Archiviertes Original lesen und eine genaue Textstelle wählen.")}</DialogDescription>
    <OriginalFile id={material.id} name={material.name} fill onAnchor={onAnchor} beforeOpen={onClose} returnFocusTargetId={returnFocusTargetId} /></UnderstudyDialogContent></Dialog>;
}
