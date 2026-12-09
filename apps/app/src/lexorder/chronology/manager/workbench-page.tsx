// Direct port from later Goose 70bc32b2; only required pure dependencies retained.
import { createContext, useContext, useId, type HTMLAttributes, type ReactNode } from "react"
import "./manager.css"
import { cn } from "@/lib/utils"

export type WorkbenchPageProps = HTMLAttributes<HTMLDivElement> & {
  "data-page"?: string
  header?: ReactNode
  children: ReactNode
  workspaceClassName?: string
  /** Multi-pane pages own their scrollers; ordinary pages use the workspace scroller. */
  scroll?: "none" | "auto"
}

export const WorkbenchPageIdentity = createContext<{ route: string; connection?: string } | null>(null)

export function WorkbenchPage({ header, children, className, workspaceClassName, scroll = "auto", ...props }: WorkbenchPageProps) {
  const identity = useContext(WorkbenchPageIdentity)
  const mountId = useId()
  return <div {...props} data-route={identity?.route}
    data-mount-id={mountId} data-connection={identity?.connection} data-testid="workbench-page" className={cn("tauri-workbench gallery-palette chronology-manager workbench-page", className)}>
    {header != null && <div data-testid="workbench-page-header" className="workbench-page-header">{header}</div>}
    <div data-testid="workbench-page-workspace" className={cn("workbench-page-workspace", workspaceClassName)} data-scroll={scroll}>
      {children}
    </div>
  </div>
}
