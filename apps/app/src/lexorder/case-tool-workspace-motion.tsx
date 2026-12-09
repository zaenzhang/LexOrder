import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./case-tool-workspace-motion.css";

/** A retained workspace re-enters when activated, without replacing its draft or portal hosts. */
export function CaseToolWorkspaceMotion({ active, fill, children, className }: { active: boolean; fill?: boolean; children: ReactNode; className?: string }) {
  return <div data-case-tool-arrival="" data-active={active ? "" : undefined}
    className={cn(fill ? "h-full min-h-0 min-w-0" : "min-w-0 space-y-5", className)}>{children}</div>;
}
