import { useEffect, useState, type ComponentProps } from "react";
import type { Select as SelectPrimitive } from "@base-ui/react/select";
import { Select, SelectContent } from "@/components/ui/select";

/** A retained evidence view keeps its value, while its transient menu follows view visibility. */
export function EvidenceSelect<Value>({ active, ...props }: Omit<SelectPrimitive.Root.Props<Value>, "open" | "defaultOpen" | "onOpenChange"> & { active: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  return <Select {...props} open={active && open} onOpenChange={value => { if (active) setOpen(value); }} />;
}

export function EvidenceSelectContent({ active, ...props }: ComponentProps<typeof SelectContent> & { active: boolean }) {
  return <SelectContent {...props} finalFocus={active ? props.finalFocus : false} />;
}
