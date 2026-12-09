import { createContext, useContext, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent } from "@/components/ui/popover";

const ReviewActiveContext = createContext(true);
export function useReviewActive() { return useContext(ReviewActiveContext); }
export function ReviewActiveScope({ active, children }: { active: boolean; children: ReactNode }) {
  const parent = useReviewActive();
  return <ReviewActiveContext.Provider value={parent && active}>{children}</ReviewActiveContext.Provider>;
}

/** Close transient controls on detach; business dialogs keep their own draft and open intent. */
export function useReviewPopupState() {
  const active = useReviewActive();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  return { active, open: active && open, setOpen };
}

export function ReviewDialog({ active = true, ...props }: ComponentProps<typeof Dialog> & { active?: boolean }) {
  const visible = useReviewActive() && active;
  return <ReviewActiveScope active={visible}><Dialog {...props} open={visible && props.open}
    onOpenChange={(open, details) => { if (visible) props.onOpenChange?.(open, details); }} /></ReviewActiveScope>;
}
export function ReviewDialogContent(props: ComponentProps<typeof DialogContent>) {
  const active = useReviewActive();
  return <DialogContent {...props} keepMounted focusNestedDialogs finalFocus={active ? props.finalFocus : false} />;
}
export function ReviewDropdownMenu(props: ComponentProps<typeof DropdownMenu>) {
  const { open, setOpen } = useReviewPopupState();
  return <DropdownMenu {...props} open={open} onOpenChange={setOpen} />;
}
export function ReviewDropdownMenuContent(props: ComponentProps<typeof DropdownMenuContent>) {
  const active = useReviewActive();
  return <DropdownMenuContent {...props} finalFocus={active ? props.finalFocus : false} />;
}
export function ReviewPopover(props: ComponentProps<typeof Popover>) {
  const { open, setOpen } = useReviewPopupState();
  return <Popover {...props} open={open} onOpenChange={setOpen} />;
}
export function ReviewPopoverContent(props: ComponentProps<typeof PopoverContent>) {
  const active = useReviewActive();
  return <PopoverContent {...props} finalFocus={active ? props.finalFocus : false} />;
}
