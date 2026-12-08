import type { McpDirectoryInfo } from "./constants";
import { currentLocale } from "@/i18n";
import { legalResearchProviders } from "@legalwork/types/legal-research";

/** Official documentation checked 2026-12-08. Website subscriptions and MCP credentials are independent. */
export const officialLegalResearchMcpSources = {
  pkulaw: "https://mcp.pkulaw.com/docs?doc=mcp-integration",
  wkinfo: "https://mcp.wkinfo.com.cn/docs",
  yuandian: "https://open.chineselaw.com/mcp-config/",
};
const tokenNote = () => currentLocale() === "zh"
  ? "官方 MCP。需在提供商平台取得 MCP 凭据与相应服务额度；浏览器登录不会授权此连接。仅在你连接并调用工具后发送检索请求。"
  : "Official MCP. Requires the provider's MCP credential and service entitlement. A saved website login does not authorize this connection. Queries are sent when connected tools are used.";

export const officialLegalResearchMcpEntries: McpDirectoryInfo[] = [
  { id: "pkulaw-law-search", serverName: "pkulaw-law-search", researchProviderId: "pkulaw", name: "北大法宝 · 法规检索 MCP",
    description: "官方法律法规语义检索服务；查询结果与适用版本仍需核对。", url: "https://apim-gateway.pkulaw.com/mcp-law-search-service",
    type: "remote", kind: "mcp", oauth: false, requiresToken: true, setupUrl: officialLegalResearchMcpSources.pkulaw, get setupNote() { return tokenNote(); } },
  { id: "pkulaw-case-semantic-search", serverName: "pkulaw-case-semantic-search", researchProviderId: "pkulaw", name: "北大法宝 · 案例检索 MCP",
    description: "官方司法案例语义检索服务；须开通对应服务。", url: "https://apim-gateway.pkulaw.com/mcp-case-search-service",
    type: "remote", kind: "mcp", oauth: false, requiresToken: true, setupUrl: officialLegalResearchMcpSources.pkulaw, get setupNote() { return tokenNote(); } },
  { id: "wk-mcp", serverName: "wk-mcp", researchProviderId: "wolters-kluwer", name: "威科先行 · 综合法律 MCP",
    description: "官方法规、案例及引文识别综合服务，使用提供商 OAuth 授权。", url: "https://mcp.wkinfo.com.cn/mcp-servers/integrated/",
    type: "remote", kind: "mcp", oauth: true, setupUrl: officialLegalResearchMcpSources.wkinfo,
    get setupNote() { return currentLocale() === "zh" ? "官方 MCP。连接后由威科先行完成登录授权；能力与额度取决于账号。浏览器网站登录独立保存。" : "Official MCP with provider OAuth sign-in. Tools and quotas depend on your account; website logins are separate."; } },
  { id: "yuandian-law", serverName: "yuandian-law", researchProviderId: "yuandian", name: "元典 · 法律法规 MCP",
    description: "官方法律法规检索工具，使用元典开放平台 API Key。", url: "https://open.chineselaw.com/mcp/law/stream",
    type: "remote", kind: "mcp", oauth: false, requiresToken: true, setupUrl: officialLegalResearchMcpSources.yuandian, get setupNote() { return tokenNote(); } },
  { id: "yuandian-case", serverName: "yuandian-case", researchProviderId: "yuandian", name: "元典 · 案例文书 MCP",
    description: "官方案例文书检索工具，使用元典开放平台 API Key。", url: "https://open.chineselaw.com/mcp/case/stream",
    type: "remote", kind: "mcp", oauth: false, requiresToken: true, setupUrl: officialLegalResearchMcpSources.yuandian, get setupNote() { return tokenNote(); } },
];

export function hasOfficialResearchMcp(providerId: string) {
  return officialLegalResearchMcpEntries.some(entry => entry.researchProviderId === providerId);
}

/** These providers are exposed only through MCP in the research catalogue. */
export function isMcpOnlyResearchProvider(providerId: string) {
  return ["pkulaw", "wolters-kluwer", "yuandian", "beck-online"].includes(providerId);
}

export function isMcpOnlyResearchWebsite(site: { providerId?: string; url: string }) {
  if (isMcpOnlyResearchProvider(site.providerId ?? "")) return true;
  try {
    const origin = new URL(site.url).origin;
    return legalResearchProviders.some(provider => isMcpOnlyResearchProvider(provider.id) && new URL(provider.researchUrl).origin === origin);
  } catch { return false; }
}
