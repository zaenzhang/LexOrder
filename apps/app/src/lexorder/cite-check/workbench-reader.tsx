import { useEffect, useRef } from "react";
import type { CiteCheckLocation, CiteCheckRow } from "@legalwork/types/lexorder-cite-check";
import type { CiteWorkbenchBlock, CiteWorkbenchDocument } from "../../../../../packages/types/src/lexorder-cite-workbench";
import { workbenchText as text } from "./workbench-copy";

export function workbenchLocation(location: Pick<CiteCheckLocation, "paragraph" | "page" | "part">): string {
  return [
    location.part ? text(location.part) : "",
    location.page ? text("page", { page: location.page }) : "",
    text("paragraph", { paragraph: location.paragraph }),
  ].filter(Boolean).join(" · ");
}

export function referenceTitle(row: CiteCheckRow): string {
  const citation = row.citation;
  if (citation.kind === "case_number") return citation.caseNumber;
  if (!citation.law || !citation.article) return citation.raw;
  return `《${citation.law}》第${citation.article}条` +
    (citation.articleSuffix ? `之${citation.articleSuffix}` : "") +
    (citation.paragraph ? `第${citation.paragraph}款` : "") +
    (citation.item ? `第${citation.item}项` : "");
}

function locatedBlock(document: CiteWorkbenchDocument, row: CiteCheckRow | undefined): CiteWorkbenchBlock | undefined {
  if (!row) return undefined;
  const { location, raw } = row.citation;
  return document.blocks.find(block => block.paragraph === location.paragraph && block.part === location.part &&
    (location.page === undefined || block.page === location.page) && location.start >= 0 && location.end <= block.text.length &&
    location.end > location.start && block.text.slice(location.start, location.end) === raw);
}

export function WorkbenchReader({ document, selected, selection }: {
  document: CiteWorkbenchDocument;
  selected: CiteCheckRow | undefined;
  selection: number;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const paragraphs = useRef(new Map<string, HTMLParagraphElement>());
  const active = locatedBlock(document, selected);
  useEffect(() => {
    if (!active || !selection) return;
    const container = scroller.current;
    const paragraph = paragraphs.current.get(active.id);
    if (!container || !paragraph) return;
    const top = paragraph.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
    container.scrollTo({ top: Math.max(0, top - container.clientHeight / 3),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    paragraph.focus({ preventScroll: true });
  }, [active, selection]);

  return <section className="min-w-0 overflow-hidden rounded-[var(--lw-radius-xl)] border border-border bg-background [overflow-wrap:anywhere]" aria-label={text("document")}>
    <header className="space-y-1 border-b border-border p-3">
      <h2 className="font-medium">{text("document")}</h2>
      <p className="break-words text-sm">{document.title}</p>
      <p className="text-xs text-muted-foreground">{text("document_extracted")}
        {document.pageCount && ` ${text("page_count", { count: document.pageCount })}`}</p>
      {document.notes.map((note, index) => <p key={index} className="text-xs text-muted-foreground">{note}</p>)}
      {selected && !active && <p role="status" className="text-xs text-muted-foreground">{text("location_unavailable")}</p>}
    </header>
    <div ref={scroller} tabIndex={0} role="region" aria-label={text("document")}
      className="min-h-64 max-h-[70dvh] space-y-3 overflow-y-auto overscroll-contain p-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 lg:h-[65dvh]">
      {document.blocks.map((block, index) => {
        const previous = document.blocks[index - 1];
        const highlighted = selected && active?.id === block.id ? selected.citation.location : undefined;
        return <div key={block.id}>
          {block.page !== undefined && block.page !== previous?.page && <h3 className="mb-3 border-b border-border pb-2 text-sm font-medium">
            {text("page", { page: block.page })}
          </h3>}
          {block.part && block.part !== previous?.part && <h3 className="mb-3 text-sm font-medium">{text(block.part)}</h3>}
          <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-start gap-2">
            <span aria-hidden="true" className="pt-0.5 text-end text-[10px] text-muted-foreground">{block.paragraph}</span>
            <p ref={node => { if (node) paragraphs.current.set(block.id, node); else paragraphs.current.delete(block.id); }}
              tabIndex={-1} aria-label={workbenchLocation(block)}
              className="min-h-6 whitespace-pre-wrap [overflow-wrap:anywhere] rounded-[var(--lw-radius-sm)] text-sm leading-7 outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
              {highlighted ? <>
                {block.text.slice(0, highlighted.start)}
                <mark className="rounded-[var(--lw-radius-sm)] bg-[var(--lw-text-selection-bg)] text-[var(--lw-text-selection-fg)]">
                  {block.text.slice(highlighted.start, highlighted.end)}
                </mark>
                {block.text.slice(highlighted.end)}
              </> : block.text || "\u00a0"}
            </p>
          </div>
        </div>;
      })}
    </div>
  </section>;
}
