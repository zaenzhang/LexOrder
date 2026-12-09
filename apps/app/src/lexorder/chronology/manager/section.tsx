// Direct port from later Goose 70bc32b2; only required pure dependencies retained.
import { useId, type ElementType, type ReactNode, type Ref } from "react"
import { InfoIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/** Explanations live behind this icon next to a heading, not as text on the page. */
export function InfoTip({ text, className = "" }: { text: string; className?: string }) {
  return <span tabIndex={0} role="img" aria-label={text} title={text}
    className={cn("inline-grid size-4 shrink-0 cursor-help place-items-center rounded-full text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring", className)}>
    <InfoIcon className="size-3.5" aria-hidden /></span>
}

export type SurfacePadding = "none" | "sm" | "md"

/** Classes of the one bordered surface for blocks inside a page, for elements that cannot be a Surface (lists, sections). */
export function surface(padding: SurfacePadding = "md", className?: string) {
  return cn("min-w-0 rounded-(--radius-lg) border border-(--border-subtle) bg-card text-card-foreground",
    padding === "md" && "p-4", padding === "sm" && "px-3 py-2.5", className)
}

/** The one bordered surface for blocks inside a page. Card (components/ui/card) is this plus header/content slots. */
export function Surface({ as: Tag = "div", padding = "md", className, ...props }: {
  as?: ElementType; padding?: SurfacePadding; className?: string; children?: ReactNode
} & Record<string, unknown>) {
  return <Tag data-slot="surface" className={surface(padding, className)} {...props} />
}

/** Heading tiers shared by every page: page title, block heading, side-panel heading. */
export type SectionLevel = "page" | "section" | "panel"

const headingTags = { page: "h1", section: "h2", panel: "h3" } as const

/** Classes of the heading text at one tier; use these instead of writing heading sizes on a page. */
export function sectionHeading(level: SectionLevel = "section", className?: string) {
  return cn("flex items-center gap-1.5",
    level === "page" && "text-lg font-semibold tracking-tight",
    level === "section" && "text-sm font-medium",
    level === "panel" && "text-meta font-medium text-muted-foreground",
    className)
}

/** A titled block of a page: heading (with optional ⓘ) and actions on one line, content below. */
export function Section({ title, tip, actions, children, id, sectionRef, className, level = "section" }: {
  title: ReactNode; tip?: string; actions?: ReactNode; children: ReactNode; id?: string; sectionRef?: Ref<HTMLElement>; className?: string
  /** Heading tier; defaults to a block heading inside a page. */
  level?: SectionLevel
}) {
  const generated = useId()
  const headingId = id ?? generated
  const Heading = headingTags[level]
  return <section ref={sectionRef} aria-labelledby={headingId} tabIndex={-1} className={cn("grid min-w-0 outline-none", level === "panel" ? "gap-2" : "gap-3", className)}>
    <div className={cn("flex flex-wrap items-center gap-2", level === "page" ? "min-h-9" : level === "panel" ? "min-h-7" : "min-h-8")}>
      <Heading id={headingId} className={sectionHeading(level)}>{title}{tip && <InfoTip text={tip} />}</Heading>
      <span className="flex-1" />{actions}
    </div>
    {children}
  </section>
}
