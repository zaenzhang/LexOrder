import "./fixtures/browser-dom";
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MCP_QUICK_CONNECT } from "../src/app/constants";
import { officialLegalResearchMcpEntries, hasOfficialResearchMcp } from "../src/app/legal-research-mcp";
import { McpConnectorSetupModal } from "../src/react-app/domains/connections/modals/mcp-connector-setup-modal";
import { connectorCategory } from "../src/react-app/domains/settings/pages/connector-categories";
import { WpsAddinSettings } from "../src/lexorder/wps-addin-settings";
import { setLocale } from "../src/i18n";
import { legalResearchProviders } from "@legalwork/types/legal-research";

test("official Chinese legal services use native remote MCP identities and separate provider authentication", () => {
  const expected = new Map([
    ["pkulaw-law-search", "https://apim-gateway.pkulaw.com/mcp-law-search-service"],
    ["pkulaw-case-semantic-search", "https://apim-gateway.pkulaw.com/mcp-case-search-service"],
    ["wk-mcp", "https://mcp.wkinfo.com.cn/mcp-servers/integrated/"],
    ["yuandian-law", "https://open.chineselaw.com/mcp/law/stream"],
    ["yuandian-case", "https://open.chineselaw.com/mcp/case/stream"],
  ]);
  expect(new Set(officialLegalResearchMcpEntries.map(entry => entry.serverName)).size).toBe(5);
  for (const entry of officialLegalResearchMcpEntries) {
    expect(entry.url).toBe(expected.get(entry.serverName ?? ""));
    expect(entry.type).toBe("remote"); expect(entry.kind).toBe("mcp");
    expect(entry.headers).toBeUndefined();
    expect(legalResearchProviders.find(provider => provider.id === entry.researchProviderId)?.countries).toEqual(["CN"]);
    expect(connectorCategory(entry.serverName ?? "", entry.name)).toBe("legal");
    expect(MCP_QUICK_CONNECT.some(value => value.serverName === entry.serverName)).toBe(true);
    if (entry.serverName === "wk-mcp") { expect(entry.oauth).toBe(true); expect(entry.requiresToken).toBeUndefined(); }
    else { expect(entry.oauth).toBe(false); expect(entry.requiresToken).toBe(true); }
  }
  expect(hasOfficialResearchMcp("beck-online")).toBe(false);
});

test("token setup asks for a masked MCP token and does not request the website password", async () => {
  setLocale("zh");
  const entry = officialLegalResearchMcpEntries.find(value => value.serverName === "pkulaw-law-search");
  if (!entry) throw new Error("Missing official endpoint");
  let calls = 0;
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => { root.render(<McpConnectorSetupModal entry={entry} open onClose={() => {}} onConnect={() => { calls++; }} />); });
    const html = document.body.innerHTML;
    expect(html).toContain("API 令牌"); expect(html).toContain('type="password"');
    expect(html).toContain("Authorization: Bearer"); expect(html).toContain("取消");
    expect(html).toContain(entry.url ?? ""); expect(html).not.toContain('autocomplete="username"');
    expect(calls).toBe(0);
  } finally { await act(async () => root.unmount()); host.remove(); }
});

test("WPS deployment entry is available without detecting Microsoft Office or making a desktop call in the web client", () => {
  setLocale("zh"); let calls = 0;
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const html = renderToStaticMarkup(<QueryClientProvider client={cache}><WpsAddinSettings desktop={false} readStatus={async () => { calls++; throw new Error("Must not call a desktop bridge"); }} /></QueryClientProvider>);
  expect(html).toContain("WPS 文字加载项"); expect(html).toContain("部署与连接");
  expect(html).toContain("本机律迹桌面版"); expect(html).not.toContain("已就绪"); expect(calls).toBe(0);
  cache.clear();
});

test("WPS status can retry a bridge failure and keeps deployment separate from installation and a document connection", async () => {
  setLocale("zh"); let calls = 0;
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => { root.render(<QueryClientProvider client={cache}><WpsAddinSettings desktop readStatus={async () => {
      calls++;
      if (calls === 1) throw new Error("Synthetic unavailable bridge");
      return { platform: "win32", paneBundlePresent: true, listenerRunning: false, taskpaneUrl: null, installation: "unverified", documentConnection: "unverified" };
    }} /></QueryClientProvider>); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("暂时无法读取本机状态");
    const refresh = Array.from(host.querySelectorAll("button")).find(button => button.textContent === "刷新 WPS 状态");
    if (!refresh) throw new Error("Missing status refresh");
    await act(async () => refresh.click());
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(calls).toBe(2); expect(host.textContent).toContain("已部署"); expect(host.textContent).toContain("未启用");
    expect(host.textContent?.match(/需在 WPS 内核验/gu)).toHaveLength(2);
    expect(host.textContent).not.toContain("正在运行"); expect(host.innerHTML).not.toContain("https://localhost:");
  } finally { await act(async () => root.unmount()); host.remove(); cache.clear(); }
});
