// Ported from the Tauri archive (2026-11-26); host imports adapted locally.
"use client"

import { useLayoutEffect, useState, type ComponentProps } from "react"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { DialogContent } from "@/components/ui/dialog"
import { DropdownMenuContent } from "@/components/ui/dropdown-menu"
import { PopoverContent } from "@/components/ui/popover"
import { SelectContent } from "@/components/ui/select"
import { SheetContent } from "@/components/ui/sheet"
import { Table } from "@/components/ui/table"
import { TooltipContent } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import "./gallery-palette.css"

type Classes<Props> = Omit<Props, "className"> & { className?: string }
const theme = "tauri-workbench understudy-surface font-sans"

export function UnderstudySurface({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn(theme, "bg-background text-foreground", className)}
      {...props}
    />
  )
}

const statusTones = {
  neutral: "[--understudy-status:var(--muted-foreground)]",
  info: "[--understudy-status:var(--info)] [--understudy-status-bg:var(--info-soft)]",
  success: "[--understudy-status:color-mix(in_oklab,var(--success)_64%,var(--text))] dark:[--understudy-status:var(--success)] [--understudy-status-bg:var(--success-soft)]",
  warning: "[--understudy-status:var(--warning-foreground)] dark:[--understudy-status:var(--warning)] [--understudy-status-bg:var(--warning-soft)]",
  danger: "[--understudy-status:var(--destructive)] [--understudy-status-bg:var(--danger-soft)]",
}

export type UnderstudyStatusTone = keyof typeof statusTones

export function UnderstudyStatus({
  className,
  tone = "neutral",
  ...props
}: Omit<ComponentProps<typeof Badge>, "variant"> & { tone?: UnderstudyStatusTone }) {
  return (
    <Badge
      data-tone={tone}
      className={cn(
        "tauri-workbench",
        "h-auto min-h-5 max-w-full whitespace-normal text-start leading-tight bg-[var(--understudy-status-bg,color-mix(in_srgb,var(--understudy-status)_12%,transparent))] text-[color:var(--understudy-status)]",
        statusTones[tone],
        className
      )}
      {...props}
    />
  )
}

export function UnderstudyCard({
  className,
  ...props
}: ComponentProps<typeof Card>) {
  return (
    <Card className={cn("tauri-workbench shadow-(--surface-shadow)", className)} {...props} />
  )
}

export function UnderstudyTable({
  className,
  ...props
}: ComponentProps<typeof Table>) {
  const label = props["aria-label"]
  return (
    <div role={label ? "region" : undefined} aria-label={label} tabIndex={label ? 0 : undefined}
      className="min-w-0 overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
    <Table
      className={cn("text-card-foreground", className)}
      containerClassName="overflow-visible"
      {...props}
    /></div>
  )
}

export function UnderstudySheetContent({
  className,
  style,
  side = "right",
  ...props
}: Classes<ComponentProps<typeof SheetContent>>) {
  const [bounds, setBounds] = useState({ top: 0, right: 0, width: 0 })
  useLayoutEffect(() => {
    const header = document.querySelector(".lw-window-topbar")
    const content = [...document.querySelectorAll("main[aria-label]")].find(element =>
      element.querySelector(".tauri-workbench") && element.getBoundingClientRect().width > 0)
    const workspace = content?.closest("section[aria-label]") ?? content?.parentElement
    const measure = () => {
      const rect = workspace?.getBoundingClientRect()
      const next = { top: Math.max(0, header?.getBoundingClientRect().bottom ?? 0),
        right: rect ? Math.max(0, window.innerWidth - rect.right) : 0,
        width: rect ? rect.width : window.innerWidth }
      setBounds(current => current.top === next.top && current.right === next.right && current.width === next.width ? current : next)
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (header) observer.observe(header)
    if (workspace) observer.observe(workspace)
    window.addEventListener("resize", measure)
    return () => { observer.disconnect(); window.removeEventListener("resize", measure) }
  }, [])
  const geometry = side === "right" || side === "left"
    ? { top: bounds.top, height: `calc(100dvh - ${bounds.top}px)`, bottom: 0,
      ...(side === "right" ? { right: bounds.right, maxWidth: bounds.width } : {}) }
    : {}
  return (
    <SheetContent
      side={side}
      className={cn(theme, "motion-reduce:transition-none", className)}
      style={typeof style === "function" ? state => ({ ...style(state), ...geometry }) : { ...style, ...geometry }}
      {...props}
    />
  )
}

export function UnderstudyDialogContent({
  className,
  ...props
}: Classes<ComponentProps<typeof DialogContent>>) {
  return (
    <DialogContent
      className={cn(theme, className)}
      {...props}
    />
  )
}

export function UnderstudyPopoverContent({
  className,
  ...props
}: Classes<ComponentProps<typeof PopoverContent>>) {
  return (
    <PopoverContent
      className={cn(theme, className)}
      {...props}
    />
  )
}

export function UnderstudySelectContent({
  className,
  ...props
}: Classes<ComponentProps<typeof SelectContent>>) {
  return (
    <SelectContent
      className={cn(theme, className)}
      {...props}
    />
  )
}

export function UnderstudyMenuContent({
  className,
  ...props
}: Classes<ComponentProps<typeof DropdownMenuContent>>) {
  return (
    <DropdownMenuContent
      className={cn(theme, className)}
      {...props}
    />
  )
}

export function UnderstudyTooltipContent({
  className,
  ...props
}: Classes<ComponentProps<typeof TooltipContent>>) {
  return (
    <TooltipContent
      className={cn(theme, className)}
      {...props}
    />
  )
}
