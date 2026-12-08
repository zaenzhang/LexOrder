import { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { CorrespondenceCaseProps } from "./import-result";
import { workspaceCaseToolRoute } from "@/react-app/shell/workspace-routes";

const ChatImportPanel = lazy(() => import("../wechat/wechat-import-ui3b").then(module => ({ default: module.WechatImportPanel })));
const MailImportPanel = lazy(() => import("../mail/mail-import-dialog").then(module => ({ default: module.MailImportPanel })));
const ConnectedAppsPanel = lazy(() => import("../notify/apps-section-fixui3a").then(module => ({ default: module.NotifyAppsMatterPanel })));
type MaterialSource = "chat" | "mail" | "apps";

export function MaterialsImportDialog(props: CorrespondenceCaseProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<MaterialSource>("chat");
  const [visited, setVisited] = useState<MaterialSource[]>(["chat"]);
  const panelProps = { ...props, onOpenFile: (entry: Parameters<CorrespondenceCaseProps["onOpenFile"]>[0]) => {
    setOpen(false);
    props.onOpenFile(entry);
  }, onOpenChronology: () => { setOpen(false); navigate(workspaceCaseToolRoute(props.workspaceId, "chronology")); } };
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" size="sm" variant="outline">{t("lexorder.materials.title")}</Button>} />
    <DialogContent className="max-h-[calc(100dvh-3rem)] min-w-0 overflow-y-auto sm:max-w-3xl">
      <DialogHeader className="pr-8">
        <DialogTitle>{t("lexorder.materials.title")}</DialogTitle>
        <DialogDescription>{t("lexorder.materials.description")}</DialogDescription>
      </DialogHeader>
      <nav className="flex flex-wrap gap-2" aria-label={t("lexorder.materials.sources")}>
        {(["chat", "mail", "apps"] satisfies MaterialSource[]).map(value => <Button key={value} type="button" variant="choice" aria-pressed={source === value} onClick={() => {
          setVisited(current => current.includes(value) ? current : [...current, value]);
          setSource(value);
        }}>{t("lexorder.materials." + value)}</Button>)}
      </nav>
      {open && <Suspense fallback={<p role="status">{t("lexorder.materials.loading")}</p>}>
        {visited.includes("chat") && <div hidden={source !== "chat"}><ChatImportPanel {...panelProps} /></div>}
        {visited.includes("mail") && <div hidden={source !== "mail"}><MailImportPanel {...panelProps} /></div>}
        {visited.includes("apps") && <div hidden={source !== "apps"}><ConnectedAppsPanel {...panelProps} mode="messages" /></div>}
      </Suspense>}
    </DialogContent>
  </Dialog>;
}
