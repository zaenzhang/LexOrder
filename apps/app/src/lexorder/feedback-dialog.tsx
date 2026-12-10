import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { openDesktopUrl } from "@/app/lib/desktop";
import { t } from "@/i18n";

/** Where trial feedback goes. The app reports nothing by itself, so this dialog is the only channel. */
export const FEEDBACK_EMAIL = "zaenzhang@outlook.com";

export function FeedbackDialog({ open, onClose, onOpenSupportLogs }: { open: boolean; onClose: () => void; onOpenSupportLogs: () => void }) {
  const mail = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(t("support.feedback_subject"))}&body=${encodeURIComponent(t("support.feedback_body"))}`;
  return <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{t("support.feedback")}</DialogTitle>
        <DialogDescription>{t("support.feedback_desc", undefined, { email: FEEDBACK_EMAIL })}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="outline" onClick={() => { onClose(); onOpenSupportLogs(); }}>{t("support.feedback_logs")}</Button>
        <Button onClick={() => void openDesktopUrl(mail)}>{t("support.feedback_mail")}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
