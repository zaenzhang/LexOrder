import type { ReactNode } from "react";

/** This element must replace the card's existing overflow container, not wrap it. */
export function CaseCardReadingRegion({ busy, children }: { busy: boolean; children: ReactNode }) {
  return <div tabIndex={0} role="region" aria-label="案件卡阅读区" aria-busy={busy}
    className="min-h-0 flex-1 overflow-y-auto rounded-[var(--lw-radius-lg)] border border-border p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
    {children}
  </div>;
}

