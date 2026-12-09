// Ported from the Tauri archive (2026-11-26); host imports adapted locally.
import type { ComponentProps } from "react"
import { CheckIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import "./gallery-button.css"

type GalleryButtonVariant = "secondary" | "primary" | "back" | "icon" | "segment" | "decision"
type GalleryButtonProps = Omit<ComponentProps<typeof Button>, "variant" | "size">
  & { variant?: GalleryButtonVariant }

export function GalleryButton({ variant = "secondary", children, ...props }: GalleryButtonProps) {
  return <Button type="button" variant="ghost" data-gallery-button={variant} {...props}>
    {variant === "decision" && props["aria-pressed"] === true && <CheckIcon aria-hidden="true" />}
    {children}
  </Button>
}

export function GallerySegments({ className, ...props }: ComponentProps<"div">) {
  return <div role="group" className={cn("gallery-segments", className)} {...props} />
}
