import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { WpsAddinStatus } from "@legalwork/types/desktop-ipc";
import { desktopBridge, openDesktopUrl } from "@/app/lib/desktop";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { currentLocale } from "@/i18n";

const guideUrl = "https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/wps-integration-mode/wps-addin-development/wps-addin-development-instructions";
const readDesktopStatus = () => desktopBridge.officeAddinWpsStatus();
const copy = () => currentLocale() === "zh" ? {
  title: "WPS 文字加载项", description: "在支持 JS 加载项的 WPS 桌面文字中选模板、套版式和核对引文。WPS 与 Microsoft Office 分别部署。",
  check: "刷新 WPS 状态", setup: "部署与连接", checking: "正在检查本机 WPS 加载项资源…", failed: "暂时无法读取本机状态，请刷新或重启最新开发版。",
  bundle: "WPS 侧边栏资源", ready: "已部署", missing: "尚未部署", listener: "本机加载项服务", running: "正在运行", stopped: "未启用",
  install: "WPS 内安装状态", document: "当前 WPS 文档连接", unknown: "需在 WPS 内核验", desktop: "请在本机律迹桌面版检查加载项资源和服务。",
  help: "WPS 部署与连接", intro: "该入口查看本机资源与服务。完成 WPS 中的安装和文档连接后，才能读写文档。",
  steps: ["保持本机律迹运行。加载项资源或服务未就绪时，请由部署者完成本机部署并启用加载项服务。", "使用当前 WPS 版本支持的官方 JS 加载项发布入口启用律迹；不会使用 Microsoft Office 的安装按钮代替 WPS 安装。", "在 WPS 文字打开一份文档，选择“律迹 → 律迹侧边栏”。按侧边栏提示完成本机连接，再核对当前案件和文档。"],
  reference: "WPS 官方加载项说明", pane: "打开本机加载项页面", paneHint: "此链接只检查侧边栏页面；文档读写需在 WPS 文字内使用。",
} : {
  title: "WPS Writer add-in", description: "Use templates, formatting and citation checking in WPS desktop Writer with JS add-in support. WPS and Microsoft Office are deployed separately.",
  check: "Refresh WPS status", setup: "Deployment and connection", checking: "Checking local WPS add-in resources…", failed: "Could not read local status. Refresh or restart the latest desktop build.",
  bundle: "WPS task-pane resources", ready: "Deployed", missing: "Not deployed", listener: "Local add-in service", running: "Running", stopped: "Not enabled",
  install: "Installation inside WPS", document: "Current WPS document connection", unknown: "Verify inside WPS", desktop: "Use the local desktop app to check WPS resources and the service.",
  help: "WPS deployment and connection", intro: "This entry checks local resources and the service. Document access requires installation and connection inside WPS.",
  steps: ["Keep the local desktop app running. Ask the deployment administrator to prepare missing resources and enable the local add-in service.", "Enable Lexorder through the official JS add-in publication flow supported by your WPS version. Microsoft Office installation is a separate action.", "Open a document in WPS Writer, then choose Lexorder → task pane. Complete its local connection and verify the current matter and document."],
  reference: "Official WPS add-in instructions", pane: "Open local task-pane page", paneHint: "This link checks the page. Document access works inside WPS Writer.",
};

export function WpsAddinSettings({ desktop, readStatus = readDesktopStatus }: { desktop: boolean; readStatus?: () => Promise<WpsAddinStatus> }) {
  const [open, setOpen] = useState(false), [linkError, setLinkError] = useState(false);
  const text = copy();
  const query = useQuery({ queryKey: ["office-addins", "wps-status"], queryFn: readStatus, enabled: desktop, retry: false, refetchOnWindowFocus: false });
  const openLink = async (url: string) => { setLinkError(false); try { await openDesktopUrl(url); } catch { setLinkError(true); } };
  return <section aria-label={text.title} className="space-y-4 rounded-xl border border-border p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><h2 className="text-base font-semibold">{text.title}</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{text.description}</p></div>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>{text.setup}</Button></div>
    {!desktop ? <p className="text-sm text-muted-foreground">{text.desktop}</p> : query.isPending ? <p role="status" className="text-sm">{text.checking}</p>
      : query.isError ? <p role="alert" className="text-sm text-muted-foreground">{text.failed}</p> : <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {[[text.bundle, query.data.paneBundlePresent ? text.ready : text.missing], [text.listener, query.data.listenerRunning ? text.running : text.stopped], [text.install, text.unknown], [text.document, text.unknown]].map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>)}
      </dl>}
    {desktop && <Button variant="ghost" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>{text.check}</Button>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{text.help}</DialogTitle><DialogDescription>{text.intro}</DialogDescription></DialogHeader>
      <ol className="list-decimal space-y-3 pl-5 text-sm leading-6">{text.steps.map(step => <li key={step}>{step}</li>)}</ol>
      <Button variant="outline" onClick={() => void openLink(guideUrl)}>{text.reference}</Button>
      {query.data?.taskpaneUrl && <><Button onClick={() => { const url = query.data?.taskpaneUrl; if (url) void openLink(url); }}>{text.pane}</Button><p className="text-xs text-muted-foreground">{text.paneHint}</p></>}
      {linkError && <p role="alert" className="text-sm">{text.failed}</p>}
    </DialogContent></Dialog>
  </section>;
}
