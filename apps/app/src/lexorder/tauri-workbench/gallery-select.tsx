// Ported from the Tauri archive (2026-11-26); host imports adapted locally.
import { cn } from "@/lib/utils"
import { NativeSelect, NativeSelectOption } from "./native-select"
import "./gallery-select.css"

type GallerySelectProps = {
  label: string
  value: string
  choices: ReadonlyArray<{ value: string; label: string; disabled?: boolean }>
  onChange(value: string): void
  disabled?: boolean
  className?: string
  variant?: "field" | "sort"
}

export function GallerySelect({ label, value, choices, onChange, disabled, className, variant = "field" }: GallerySelectProps) {
  return <NativeSelect aria-label={label} value={value} disabled={disabled}
    className={cn("gallery-select", variant === "sort" && "gallery-select-sort", className)}
    onChange={event => onChange(event.currentTarget.value)}>
    {choices.map(choice => <NativeSelectOption key={choice.value} value={choice.value} disabled={choice.disabled}>
      {choice.label}
    </NativeSelectOption>)}
  </NativeSelect>
}
