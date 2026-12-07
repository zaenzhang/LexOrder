import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { bootstrapTheme } from "@/app/theme";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { connectWpsServer, consumeLaunchCredential } from "./server-connection";
import { WpsAddinRoot } from "./wps-addin-root-ui3";
import "@/app/index.css";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
let initialLaunch = "";
let launchError: string | null = null;
try { initialLaunch = consumeLaunchCredential(); }
catch { launchError = "WPS 未能清理启动地址，请关闭侧边栏后从「律迹」功能区重开，并手动填写本机连接码。"; }
let connecting: Promise<void> | null = null;

function connect(launch: string): Promise<void> {
  connecting ??= connectWpsServer(launch).finally(() => { initialLaunch = ""; connecting = null; });
  return connecting;
}

function ConnectionScreen({ onReady }: { onReady: () => void }) {
  const [pending, setPending] = useState(launchError === null);
  const [credential, setCredential] = useState("");
  const [error, setError] = useState<string | null>(launchError);
  useEffect(() => {
    if (launchError) return;
    let active = true;
    void connect(initialLaunch).then(() => { if (active) onReady(); }).catch((failure: unknown) => {
      if (active) setError(failure instanceof Error ? failure.message : "连接失败，请重试。");
    }).finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [onReady]);

  async function submit() {
    if (pending) return;
    setPending(true);
    setError(null);
    const launch = credential;
    setCredential("");
    try { await connect(launch); onReady(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "连接失败，请重试。"); }
    finally { setPending(false); }
  }

  return <main lang="zh-CN" className="grid min-h-dvh min-w-0 content-start gap-4 bg-background p-4 text-foreground [overflow-wrap:anywhere]">
    <h1 className="text-lg font-semibold">连接律迹</h1>
    <p className="break-all text-sm">本机服务：{window.location.origin}</p>
    <p className="text-sm text-muted-foreground">先启动律迹。首次连接时，使用安装说明中由本机服务提供的连接码。</p>
    {pending && <p role="status" className="text-sm">正在连接本机服务…</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <Label htmlFor="wps-local-code">本机连接码</Label>
      <Input id="wps-local-code" type="password" autoComplete="off" spellCheck={false} value={credential}
        disabled={pending} onChange={event => setCredential(event.target.value)} aria-describedby="wps-code-help" />
      <p id="wps-code-help" className="text-xs text-muted-foreground">已连接过可留空后重试。连接码仅用于此电脑上的加载项，不用发送给他人。</p>
      <Button type="submit" disabled={pending}>{pending ? "正在连接…" : "连接 / 重试"}</Button>
    </form>
  </main>;
}

function WpsAddinApp() {
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  return ready ? <QueryClientProvider client={queryClient}><WpsAddinRoot onReconnect={() => {
    queryClient.clear();
    setReady(false);
  }} /></QueryClientProvider> : <ConnectionScreen onReady={onReady} />;
}

bootstrapTheme();
const root = document.getElementById("root");
if (!root) throw new Error("未找到 WPS 侧边栏入口。");
root.dataset.legalworkDeployment = "web";
createRoot(root).render(<StrictMode><WpsAddinApp /></StrictMode>);
