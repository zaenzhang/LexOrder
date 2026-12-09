// Direct port from later Goose 70bc32b2; only required pure dependencies retained.
import type { LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

export type KitAction = { label: string; onClick?: () => void; icon?: LucideIcon; disabled?: boolean }

/** One conclusion and at most one action, in the lawyer's words; no engine vocabulary. */
export function EmptyState({ title, detail, action, icon: Icon, compact = false }: {
  title: string; detail?: string; action?: KitAction; icon?: LucideIcon; compact?: boolean
}) {
  return <div data-kit="empty-state" className={compact ? "flex flex-wrap items-center gap-3 py-3" : "grid justify-items-center gap-3 px-6 py-12 text-center"}>
    {Icon && !compact && <Icon className="size-6 text-muted-foreground" aria-hidden />}
    <div className={compact ? "min-w-0 flex-1" : "max-w-md"}>
      <p className="text-sm font-medium">{title}</p>
      {detail && <p className="mt-1 text-sm leading-6 text-muted-foreground">{detail}</p>}
    </div>
    {action && <KitButton action={action} variant={compact ? "outline" : "default"} />}
  </div>
}

export function KitButton({ action, variant = "outline", size = "default" }: { action: KitAction; variant?: "default" | "outline" | "ghost" | "secondary"; size?: "default" | "sm" }) {
  const Icon = action.icon
  return <Button variant={variant} size={size} disabled={action.disabled} onClick={action.onClick}>{Icon && <Icon />}{action.label}</Button>
}
