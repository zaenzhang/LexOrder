import type { DestinationTarget } from "./destinations.js";
import type { StorageConnection } from "@legalwork/types/file-storage";

/** Structural inputs accept the existing definitions and saved status without importing a reader. */
export type ConnectorDestinationDefinition = {
  id: string;
  name: string;
  kind: "mail" | "calendar" | "files";
  apiOrigin: string;
  contentOrigin?: string;
};

export type SavedConnectorDestinationStatus = {
  connectors: readonly {
    id: string;
    active?: boolean;
    connections: readonly { source?: "nango" | "custom"; needsReconnect: boolean }[];
  }[];
};

/** Pass only the already-read public platform view; tokens/account identities are never inspected. */
export type ConnectorDestinationPlatform = { platformURL: string | null; connected: boolean };

export type ResearchDestinationLogin = {
  origin: string;
  additionalOrigins: readonly string[];
  websites: readonly { url: string; providerId?: string }[];
};

const connectorNames: Readonly<Record<string, string>> = {
  gmail: "Gmail 邮件", outlook: "Outlook 邮件", "google-calendar": "Google 日历",
  "outlook-calendar": "Outlook 日历", "google-drive": "Google 云端硬盘",
  onedrive: "OneDrive 工作或学校账户", "onedrive-personal": "OneDrive 个人版", "sharepoint-files": "SharePoint 文件",
};
const googleConnectors = new Set(["gmail", "google-calendar", "google-drive"]);
const microsoftConnectors = new Set(["outlook", "outlook-calendar", "onedrive", "onedrive-personal", "sharepoint-files"]);

/** Remove every credential-bearing URL component before producing even the private display input. */
function publicOrigin(value: string | null | undefined): string | null {
  if (!value || /[{}]/u.test(value)) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:", "ws:", "wss:"].includes(url.protocol) && url.hostname ? url.origin : null;
  } catch { return null; }
}

function origins(values: readonly (string | null | undefined)[]): Array<string | null> {
  return [...new Set(values.map(publicOrigin))];
}

function connectorName(definition: ConnectorDestinationDefinition): string {
  return connectorNames[definition.id] ?? definition.name;
}

type SavedConnector = SavedConnectorDestinationStatus["connectors"][number];

function connectorState(definition: ConnectorDestinationDefinition, saved: SavedConnector | undefined): NonNullable<DestinationTarget["state"]> {
  if (!saved) return "unknown";
  if (saved.connections.length === 0) return "not-configured";
  // Match connectorIsConnected: one account, no reconnect flag, and Outlook's explicit activation.
  const active = saved.active ?? (definition.id !== "outlook" && definition.id !== "outlook-calendar");
  return active && saved.connections.length === 1 && !saved.connections[0]?.needsReconnect ? "configured" : "disabled";
}

/** Business content goes directly to the provider API; the broker is a separate destination. */
export function connectorContentDestinationTargets(
  definitions: readonly ConnectorDestinationDefinition[],
  savedStatus: SavedConnectorDestinationStatus,
): DestinationTarget[] {
  return definitions.flatMap(definition => {
    const saved = savedStatus.connectors.find(item => item.id === definition.id);
    const connections = saved?.connections ?? [];
    const state = connectorState(definition, saved);
    const endpoints = connections.length > 0
      ? connections.map(connection => definition.id === "onedrive-personal" && connection.source === "custom"
        ? "https://graph.microsoft.com" : definition.apiOrigin)
      : [definition.apiOrigin];
    if (definition.contentOrigin !== undefined) endpoints.push(definition.contentOrigin);
    const note = [
      "业务内容由运行服务的设备直接请求厂商 API；托管账户服务另列。",
      ...(!saved ? ["当前连接器的已保存状态未能读取。"] : []),
      ...(saved && connections.length === 0 ? ["尚未连接账号；此处显示供应商默认 API 地址。"] : []),
      ...(connections.some(connection => connection.needsReconnect) ? ["有已保存账号需要重新连接。"] : []),
      ...(connections.length > 1 ? ["保存了多个账号，请在连接器设置核对当前可用账号。"] : []),
      ...(connections.length > 0 && saved?.active === false ? ["当前连接器尚未激活。"] : []),
    ].join("");
    const dataTypes = definition.kind === "mail" ? ["邮件检索词", "邮件正文和附件", "收发件地址"]
      : definition.kind === "calendar" ? ["日历查询条件", "日程内容和参与者信息"] : ["文件检索词", "文件内容和元数据"];
    return origins(endpoints).map((endpoint, index) => ({
      id: "native:" + definition.id + ":api:" + index, label: connectorName(definition),
      channel: definition.kind === "mail" ? "mail-server" : "connector", endpoint, state, dataTypes,
      note: note + (endpoint ? "" : "请求地址无法解析，目的域名待核。"),
    } satisfies DestinationTarget));
  });
}

/** Self-managed OAuth is mapped only for explicitly known provider families. */
export function connectorOAuthDestinationTargets(
  definitions: readonly ConnectorDestinationDefinition[],
  savedStatus: SavedConnectorDestinationStatus,
): DestinationTarget[] {
  return definitions.flatMap(definition => {
    const saved = savedStatus.connectors.find(item => item.id === definition.id);
    if (!saved?.connections.some(connection => connection.source === "custom")) return [];
    const endpoints = googleConnectors.has(definition.id) ? ["https://accounts.google.com", "https://oauth2.googleapis.com"]
      : microsoftConnectors.has(definition.id) ? ["https://login.microsoftonline.com"] : [null];
    return endpoints.map((endpoint, index) => ({
      id: "native-oauth:" + definition.id + ":" + index, channel: "connector",
      label: connectorName(definition) + "账户授权", endpoint, state: endpoint ? "configured" : "unknown",
      dataTypes: ["登录授权请求", "授权码与令牌刷新请求"],
      note: endpoint ? "登录或刷新凭据时使用；只展示授权域名，不读取或返回凭据值。"
        : "此连接器的授权域名尚未登记，请在其设置核对。",
    } satisfies DestinationTarget));
  });
}

/** Keep this separate so a failed platform read need not hide the known business API domains. */
export function connectorManagedDestinationTargets(
  savedStatus: SavedConnectorDestinationStatus,
  platform?: ConnectorDestinationPlatform,
): DestinationTarget[] {
  if (!savedStatus.connectors.some(item => item.connections.some(connection => connection.source !== "custom"))) return [];
  const endpoint = publicOrigin(platform?.platformURL);
  return [{
    id: "native-connector-broker", channel: "connector", label: "托管连接器账户服务", endpoint,
    state: !platform || !endpoint ? "unknown" : platform.connected ? "configured" : "disabled",
    dataTypes: ["账户授权与连接状态", "访问令牌取得和刷新请求"],
    note: (platform && endpoint ? "使用已保存账户的实际平台路由。" : "当前账户平台地址未能读取，目的域名待核。")
      + "邮件、日历和文件业务内容直接请求厂商 API。",
  }, {
    id: "native-connector-nango-auth", channel: "connector", label: "托管连接器登录",
    endpoint: "https://api.nango.dev", state: "configured",
    dataTypes: ["连接登录授权", "授权结果通知"],
    note: "登录或重新连接时使用此域名的 HTTPS 页面与 WSS 通知；登录流程还会打开供应商的授权页面。查看本表不会打开这些连接。",
  }];
}

/** Convenience composition; optional platform failures remain an explicit unknown broker row. */
export function connectorDestinationTargets(
  definitions: readonly ConnectorDestinationDefinition[],
  savedStatus: SavedConnectorDestinationStatus,
  platform?: ConnectorDestinationPlatform,
): DestinationTarget[] {
  return [
    ...connectorContentDestinationTargets(definitions, savedStatus),
    ...connectorOAuthDestinationTargets(definitions, savedStatus),
    ...connectorManagedDestinationTargets(savedStatus, platform),
  ];
}

/** Use websites carrying providerId, including custom databases; country is not a hosting region. */
export function researchDestinationTargets(logins: readonly ResearchDestinationLogin[]): DestinationTarget[] {
  const result: DestinationTarget[] = [];
  let databaseNumber = 0;
  for (const login of logins) {
    for (const site of login.websites) {
      if (!site.providerId?.trim()) continue;
      databaseNumber += 1;
      const base = "research:database:" + databaseNumber;
      const label = "已连接检索数据库 " + databaseNumber;
      const website = publicOrigin(site.url);
      result.push({
        id: base, channel: "research-database", label, endpoint: website,
        state: website ? "configured" : "unknown", dataTypes: ["检索关键词和查询条件", "在数据库页面提交的内容"],
        note: (website ? "依据该数据库已保存的网站地址显示。" : "已保存的网站地址无法解析，目的域名待核。")
          + "法域不用于推断数据地域；未探测网站。",
      });
      for (const [index, endpoint] of origins([login.origin, ...login.additionalOrigins]).entries()) {
        result.push({
          id: base + ":login:" + index, channel: "research-database", label: label + "关联登录",
          endpoint, state: endpoint ? "configured" : "unknown", dataTypes: ["登录信息", "登录或单点登录流程提交的内容"],
          note: endpoint ? "这是该已保存登录关联的授权域名；不会返回账号名称、用户名、密码或登录记录编号。"
            : "已保存的关联登录地址无法解析，目的域名待核。",
        });
      }
    }
  }
  return result;
}

/** A public file-storage view suffices; never pass secrets, account handles or bucket paths through. */
export type FileStorageDestinationConnection = Pick<StorageConnection, "config" | "enabled">;

function hostEndpoint(protocol: "smb:" | "sftp:" | "ftp:" | "ftps:", host: string, port: number): string | null {
  try {
    const hostname = host.includes(":") && !host.startsWith("[") ? "[" + host + "]" : host;
    const url = new URL(protocol + "//" + hostname + ":" + port);
    if (!url.hostname || url.username || url.password || url.search || url.hash || /[{}]/u.test(host)) return null;
    return protocol + "//" + url.host;
  } catch { return null; }
}

/** Only endpoints directly fixed by the adapter are resolved; SDK/env-dependent endpoints stay unknown. */
export function fileStorageDestinationTargets(connections: readonly FileStorageDestinationConnection[]): DestinationTarget[] {
  return connections.map(({ config, enabled }, index) => {
    let endpoint: string | null = null;
    let note = "按实际读写发送文件内容、文件名、路径和查询条件；本表不附加账号字段、容器名称或桶路径。";
    switch (config.kind) {
      case "webdav": endpoint = publicOrigin(config.endpoint); break;
      case "smb": endpoint = hostEndpoint("smb:", config.host, config.port); break;
      case "sftp": endpoint = hostEndpoint("sftp:", config.host, config.port); break;
      case "ftp": endpoint = hostEndpoint(config.security === "implicit" ? "ftps:" : "ftp:", config.host, config.port); break;
      case "azure":
        // Matches object-storage.ts's ContainerClient base; only its origin leaves this helper.
        endpoint = publicOrigin(config.endpoint ?? "https://" + config.accountName + ".blob.core.windows.net");
        note += "显示实际存储主机；不据此推断存储地域。";
        break;
      case "s3":
        // A virtual-hosted bucket changes the destination host; region alone is not the final endpoint.
        if (config.forcePathStyle && config.endpoint) endpoint = publicOrigin(config.endpoint);
        else note += "S3 最终域名由 SDK、端点环境和桶寻址方式共同决定；仅凭保存的地域与基础地址无法确认。";
        break;
      case "gcs":
        note += "Google Cloud Storage 可能使用 SDK 默认地址或环境中的模拟器地址；此处不猜测运行时端点。";
        break;
      case "oauth":
        note += "此文件位置复用原生连接器账号；实际 API 地址见对应连接器条目，个人版 OneDrive 还取决于授权方式。";
        break;
    }
    return {
      id: "file-storage:" + (index + 1), channel: "connector", label: "文件存储 " + (index + 1) + "（" + config.kind.toUpperCase() + "）",
      endpoint, state: enabled ? "configured" : "disabled", dataTypes: ["文件内容", "文件名、路径和元数据", "查询条件"],
      note: note + (endpoint ? "" : "目的域名待核。"),
    } satisfies DestinationTarget;
  });
}
