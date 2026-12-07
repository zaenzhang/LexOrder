import { useCallback, useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

type ReferenceRow = { id: string };

export type WorkbenchSelectionContext = {
  kind: "outside-filter" | "outside-page";
  page: number;
};

/** Keep the editing row stable; describe where the explicit return action leads. */
export function getWorkbenchSelectionContext({
  selectedId,
  rows,
  filtered,
  visible,
  rowsPerPage,
}: {
  selectedId: string | null;
  rows: readonly ReferenceRow[];
  filtered: readonly ReferenceRow[];
  visible: readonly ReferenceRow[];
  rowsPerPage: number;
}): WorkbenchSelectionContext | null {
  if (selectedId === null || visible.some(row => row.id === selectedId)) return null;
  const allIndex = rows.findIndex(row => row.id === selectedId);
  if (allIndex === -1) return null;
  const filteredIndex = filtered.findIndex(row => row.id === selectedId);
  return filteredIndex === -1
    ? { kind: "outside-filter", page: Math.floor(allIndex / rowsPerPage) }
    : { kind: "outside-page", page: Math.floor(filteredIndex / rowsPerPage) };
}

/** Only an explicit return action requests focus; filtering or saving never does. */
export function useWorkbenchSelectionRecovery() {
  const references = useRef(new Map<string, HTMLButtonElement>());
  const requestedRow = useRef<string | null>(null);
  const registerReference = useCallback((rowId: string, node: HTMLButtonElement | null) => {
    if (node) references.current.set(rowId, node);
    else references.current.delete(rowId);
  }, []);
  const requestFocus = useCallback((rowId: string) => {
    requestedRow.current = rowId;
  }, []);

  useLayoutEffect(() => {
    const rowId = requestedRow.current;
    requestedRow.current = null;
    if (rowId !== null) references.current.get(rowId)?.focus();
  });

  return { registerReference, requestFocus };
}

export function WorkbenchSelectionNotice({
  context,
  reference,
  onReveal,
}: {
  context: WorkbenchSelectionContext;
  reference: string;
  onReveal: () => void;
}) {
  return <div className="space-y-2 rounded-[var(--lw-radius-lg)] border border-border bg-muted/30 p-3">
    <p role="status" aria-live="polite" aria-atomic="true" className="text-sm text-muted-foreground">
      {context.kind === "outside-filter"
        ? `当前筛选不包含正在查看的引用“${reference}”。`
        : `正在查看的引用“${reference}”不在当前页。`}
      下方标记和备注仍属于这条引用。
    </p>
    <Button type="button" variant="outline" size="sm" onClick={onReveal}>
      {context.kind === "outside-filter" ? "显示此引用（全部筛选）" : "返回此引用所在页"}
    </Button>
  </div>;
}
