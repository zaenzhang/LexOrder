import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createLegalworkServerClient } from "@/app/lib/legalwork-server";
import { WorkflowsView } from "@/react-app/domains/settings/pages/workflows-view";
import { TooltipProvider } from "@/components/ui/tooltip";
import { setLocale } from "@/i18n";
import { setThemeMode } from "@/app/theme";
import { createJurisdictionLibraryFixture } from "./library-jurisdictions-fixture";
import "./app/index.css";

if (!import.meta.env.DEV) throw new Error("This synthetic fixture is development only.");
setLocale("zh");
setThemeMode(new URLSearchParams(location.search).get("theme") === "dark" ? "dark" : "light");
const fixture = createJurisdictionLibraryFixture();
const origin = "http://synthetic-library.invalid";
const originalFetch = window.fetch;
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  if (url.origin !== origin) return originalFetch(input, init);
  return fixture.response(url, init?.method ?? "GET");
};
const client = createLegalworkServerClient({ baseUrl: origin, token: "synthetic", hostToken: "synthetic-host" });
const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const host = document.getElementById("root");
if (!host) throw new Error("Missing synthetic preview root");
const root = createRoot(host);
root.render(<MemoryRouter><QueryClientProvider client={cache}><TooltipProvider><div className="flex h-dvh flex-col"><p className="shrink-0 border-b border-border px-4 py-2 text-xs text-muted-foreground">合成资料库演示 · 真实列表组件 · 不连接实际服务或调用模型</p><WorkflowsView workspaceId="synthetic-library" reviewWorkspaceId="synthetic-library" reviewClient={client} workspaceName="合成资料库" busy={false} canInstallSkillCreator canUseDesktopTools extensions={fixture.store} onOpenLink={() => {}} createSessionAndOpen={() => {}} /></div></TooltipProvider></QueryClientProvider></MemoryRouter>);
import.meta.hot?.dispose(() => { root.unmount(); cache.clear(); window.fetch = originalFetch; });
