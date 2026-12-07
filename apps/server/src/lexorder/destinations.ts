import { imAppDestinationTargets } from "./notify/apps/destinations.js";
import { getNotifySettings } from "./notify/store.js";
import { createMailAccounts } from "./mail/accounts.js";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { isIP } from "node:net";
import type {
  DataDestination, DestinationChannel, DestinationSandboxSettings, DestinationState,
  DestinationStorageLocation, DestinationsView,
} from "@legalwork/types/lexorder-destinations";

const labels: Record<DestinationChannel, string> = {
  "chat-model": "对话模型", ocr: "文字识别（OCR）", "cloud-transcription": "云转写",
  "web-search": "网页搜索", connector: "连接器", "research-database": "检索数据库",
  express: "快递查询", yuandian: "元典查询", "model-download": "模型下载源",
  push: "消息推送", "mail-server": "邮箱服务器",
};
const channels: DestinationChannel[] = [
  "chat-model", "ocr", "cloud-transcription", "web-search", "connector", "research-database",
  "express", "yuandian", "model-download", "push", "mail-server",
];

const dataTypes: Record<DestinationChannel, string[]> = {
  "chat-model": ["对话文字", "加入对话的材料、图片及工具结果"],
  ocr: ["待识别的整页图像", "识别指令"],
  "cloud-transcription": ["录音片段", "语言设置"],
  "web-search": ["检索词", "访问网页时的请求信息"],
  connector: ["所选工具的参数", "按操作发送或读取的文件、业务内容"],
  "research-database": ["检索词", "所访问文书的标识", "登录信息（登录时）"],
  express: ["运单号", "快递公司", "查询所需手机号或后四位"],
  yuandian: ["案号", "当事人名称"],
  "model-download": ["模型文件标识", "下载请求信息；不包含案件材料"],
  push: ["通知标题", "通知正文"],
  "mail-server": ["邮箱地址", "邮件正文与附件", "邮箱认证信息"],
};

/** Private adapter input. The public projection below deliberately does not spread this object. */
export type DestinationTarget = {
  id: string;
  label: string;
  endpoint?: string | null;
  local?: boolean;
  state?: DestinationState;
  channel?: DestinationChannel;
  region?: string | null;
  regionBasis?: string | null;
  dataTypes?: readonly string[];
  note?: string | null;
  providerId?: string | null;
  modelId?: string | null;
  variantId?: string | null;
};

export type DestinationStorageRoots = {
  configDirectory: string;
  desktopUserData?: string;
  engineStorageDirectory?: string;
  projectsDirectory?: string;
  workspace?: { id: string; path: string; contentPath?: string };
};

/** Readers reuse existing stores. A GET never probes providers or refreshes remote catalogs. */
export type DestinationContext = {
  configPath?: string;
  workspaceId?: string;
  selectedModel?: { providerId: string; modelId: string; variantId?: string | null };
  readNativeConfiguration: () => Promise<unknown>;
  readMcpConfiguration?: () => Promise<unknown>;
  readOcr: () => Promise<unknown>;
  readCloudTranscription: () => Promise<readonly DestinationTarget[]>;
  readSearch: () => Promise<{ name: "exa" } | { name: "aws"; url: string; preferredRegion?: "EU" | "US" }>;
  readConnectors: () => Promise<readonly DestinationTarget[]>;
  readResearch: () => Promise<readonly DestinationTarget[]>;
  readBusinessServices: () => Promise<{ kdniao: boolean; kuaidi100: boolean; yuandian: boolean }>;
  readModelSource: () => Promise<{ mode: "official" | "mirror" | "local"; mirror: string; directory: string }>;
  readSandbox: () => Promise<DestinationSandboxSettings>;
  releaseSandboxDefault: DestinationSandboxSettings;
  storage: DestinationStorageRoots;
};

export type DestinationSource = {
  id: string;
  channel: DestinationChannel;
  read: (context: DestinationContext) => Promise<readonly DestinationTarget[]>;
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value)) : {};
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function configurationRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("Destination configuration unavailable");
  return record(value);
}

/** Invalid/unresolved templates stay unknown; never infer an endpoint from a provider's name. */
export function destinationEndpoint(endpoint: string | null | undefined) {
  if (!endpoint || /[{}]/u.test(endpoint)) return { domain: null, locality: "unknown" } satisfies Pick<DataDestination, "domain" | "locality">;
  try {
    const url = new URL(endpoint);
    if (!["http:", "https:", "ws:", "wss:", "imap:", "imaps:", "smtp:", "smtps:", "smb:", "sftp:", "ftp:", "ftps:"].includes(url.protocol)) {
      return { domain: null, locality: "unknown" } satisfies Pick<DataDestination, "domain" | "locality">;
    }
    const host = url.hostname.toLowerCase().replace(/\.$/u, "");
    if (!host) return { domain: null, locality: "unknown" } satisfies Pick<DataDestination, "domain" | "locality">;
    const local = host === "localhost" || host.endsWith(".localhost") || host === "[::1]" || (isIP(host) === 4 && host.startsWith("127."));
    return { domain: host + (url.port ? ":" + url.port : ""), locality: local ? "local" : "remote" } satisfies Pick<DataDestination, "domain" | "locality">;
  } catch {
    return { domain: null, locality: "unknown" } satisfies Pick<DataDestination, "domain" | "locality">;
  }
}

/** Only documented endpoint regions; a .cn suffix or private LAN address proves no region. */
function endpointRegion(endpoint: string | null | undefined): { region: string; basis: string } | null {
  if (!endpoint) return null;
  let host: string;
  try { host = new URL(endpoint).hostname.toLowerCase().replace(/\.$/u, ""); } catch { return null; }
  const aliyun = "https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope";
  if (host === "dashscope.aliyuncs.com" || /^[a-z0-9-]+\.cn-beijing\.maas\.aliyuncs\.com$/u.test(host)) {
    return { region: "中国内地（北京）", basis: aliyun };
  }
  if (host === "dashscope-intl.aliyuncs.com" || /^[a-z0-9-]+\.ap-southeast-1\.maas\.aliyuncs\.com$/u.test(host)) {
    return { region: "新加坡", basis: aliyun };
  }
  if (/^[a-z0-9-]+\.us-east-1\.maas\.aliyuncs\.com$/u.test(host)) return { region: "美国（弗吉尼亚）", basis: aliyun };
  if (/^[a-z0-9-]+\.ap-northeast-1\.maas\.aliyuncs\.com$/u.test(host)) return { region: "日本（东京）", basis: aliyun };
  return null;
}

function projectTarget(channel: DestinationChannel, target: DestinationTarget): DataDestination {
  const actualChannel = target.channel ?? channel;
  const address = target.local ? { domain: null, locality: "local" } satisfies Pick<DataDestination, "domain" | "locality">
    : destinationEndpoint(target.endpoint);
  const inferred = address.locality === "remote" ? endpointRegion(target.endpoint) : null;
  return {
    id: target.id, channel: actualChannel, channelLabel: labels[actualChannel], label: target.label,
    domain: address.domain, locality: address.locality,
    region: address.locality === "local" ? null : target.region ?? inferred?.region ?? null,
    regionBasis: address.locality === "local" ? null : target.regionBasis ?? inferred?.basis ?? null,
    dataTypes: [...(target.dataTypes ?? dataTypes[actualChannel])], state: target.state ?? "configured",
    note: target.note ?? null, providerId: target.providerId ?? null, modelId: target.modelId ?? null, variantId: target.variantId ?? null,
  };
}

async function modelTargets(context: DestinationContext): Promise<DestinationTarget[]> {
  const configuration = configurationRecord(await context.readNativeConfiguration());
  const result: DestinationTarget[] = [];
  for (const [providerId, raw] of Object.entries(record(configuration.providers))) {
    const provider = record(raw);
    const settings = record(provider.settings);
    const endpoint = text(settings.baseURL);
    const state = provider.disabled === true || settings.disabled === true ? "disabled" : "configured";
    result.push({
      id: "model:" + providerId, label: text(provider.name) ?? providerId, endpoint, providerId, state,
      note: endpoint ? null : "此模型使用引擎内置或运行时地址，当前配置未公开目的域名；请在模型连接设置中查看。",
    });
    for (const [modelId, value] of Object.entries(record(provider.models))) {
      const model = record(value);
      const modelSettings = record(model.settings);
      // Explicitly empty or unresolved overrides must not fall back to another address.
      const overridden = Object.hasOwn(modelSettings, "baseURL");
      const modelEndpoint = overridden ? text(modelSettings.baseURL) : endpoint;
      const modelState = model.disabled === true || modelSettings.disabled === true ? "disabled" : state;
      const variants = (Array.isArray(model.variants) ? model.variants : []).map(record)
        .filter(variant => text(variant.id) && Object.hasOwn(record(variant.settings), "baseURL"));
      if (overridden || variants.length) result.push({
        id: "model:" + providerId + "/" + modelId, label: text(model.name) ?? modelId,
        endpoint: modelEndpoint, providerId, modelId, state: modelState,
        note: overridden ? "此模型单独设置了请求地址。" : "此模型默认沿用供应商地址；下方另列变体覆盖。",
      });
      for (const variant of variants) {
        const variantId = text(variant.id);
        const settings = record(variant.settings);
        result.push({ id: "model:" + providerId + "/" + modelId + "#" + variantId,
          label: (text(model.name) ?? modelId) + " · " + variantId,
          endpoint: text(settings.baseURL), providerId, modelId, variantId,
          state: variant.disabled === true || settings.disabled === true ? "disabled" : modelState,
          note: "此模型变体单独设置了请求地址；仅选择该变体时使用。" });
      }
      const selected = context.selectedModel;
      if (variants.length && selected?.providerId === providerId && selected.modelId === modelId && selected.variantId == null) {
        result.push({ id: "model:" + providerId + "/" + modelId + "#unresolved", label: text(model.name) ?? modelId,
          providerId, modelId, variantId: "__unresolved__", state: "unknown",
          note: "此模型有变体地址覆盖，但未明确选择的默认变体尚不能确定，目的地待核。" });
      }
    }
  }
  const selected = context.selectedModel;
  if (selected && !result.some(item => item.providerId === selected.providerId)) {
    result.push({ id: "model:" + selected.providerId, label: selected.providerId, providerId: selected.providerId,
      state: "unknown", note: "当前模型的实际地址未能从配置中读取；发送行为保持原样。" });
  }
  return result;
}

async function ocrTargets(context: DestinationContext): Promise<DestinationTarget[]> {
  const view = configurationRecord(await context.readOcr());
  if (!Array.isArray(view.engines)) throw new Error("OCR configuration unavailable");
  return view.engines.map(raw => {
    const engine = record(raw);
    const id = text(engine.id) ?? "unknown";
    return {
      id: "ocr:" + id, label: text(engine.label) ?? id, endpoint: text(engine.endpoint),
      local: engine.kind === "local", state: "configured",
      note: (view.defaultEngineId === id ? "当前默认 OCR。" : "可选 OCR。") +
        (engine.kind === "local" ? "识别在服务设备上运行。" : "识别时会发送整页图像。") +
        (engine.status && engine.status !== "ready" ? "此引擎尚未就绪，请在 OCR 设置查看。" : ""),
    } satisfies DestinationTarget;
  });
}

async function mcpTargets(context: DestinationContext): Promise<DestinationTarget[]> {
  const servers = context.readMcpConfiguration ? configurationRecord(await context.readMcpConfiguration())
    : record(record(record(await context.readNativeConfiguration()).mcp).servers);
  return Object.entries(servers).map(([id, value]) => {
    const server = record(value);
    return {
      id: "mcp:" + id, label: id, endpoint: text(server.url), local: server.type === "local",
      state: server.disabled === true ? "disabled" : "configured",
      note: server.type === "local"
        ? "连接器进程在服务设备上运行；子进程仍可能访问外部服务，其下游地址需由连接器登记。"
        : "按连接器实际工具操作发送数据。",
    } satisfies DestinationTarget;
  });
}

const sources = new Map<string, DestinationSource>();

/**
 * Register once when a module starts. Future mail/push modules add one source;
 * a reader returns its current settings and does not send a network request.
 */
export function registerDestinationSource(source: DestinationSource): () => void {
  if (sources.has(source.id)) throw new Error("Duplicate destination source: " + source.id);
  sources.set(source.id, source);
  return () => { if (sources.get(source.id) === source) sources.delete(source.id); };
}

async function mailDestinationTargets(context: DestinationContext): Promise<DestinationTarget[]> {
  const config = { configPath: context.configPath ?? join(context.storage.configDirectory, "config.json") };
  const accounts = await createMailAccounts(config).list();
  return accounts.flatMap(account => {
    const target = (protocol: "imap" | "smtp"): DestinationTarget => {
      const endpoint = account[protocol];
      const host = endpoint.host.includes(":") && !endpoint.host.startsWith("[")
        ? "[" + endpoint.host + "]" : endpoint.host;
      return {
        id: "mail-" + protocol + ":" + account.id,
        label: account.label + " · " + (protocol === "imap" ? "收信与草稿" : "发信"),
        endpoint: protocol + (endpoint.security === "tls" ? "s" : "") + "://" + host + ":" + endpoint.port,
        state: "configured",
        note: "仅展示实际邮箱配置，不连接邮箱；服务器接受不等于最终送达，地域不能从域名推断。",
      };
    };
    return [target("imap"), target("smtp")];
  });
}

async function notifyDestinationTargets(context: DestinationContext): Promise<DestinationTarget[]> {
  const config = { configPath: context.configPath ?? join(context.storage.configDirectory, "config.json") };
  const names = { feishu: "飞书群机器人", dingtalk: "钉钉群机器人", wecom: "企业微信群机器人" };
  return (await getNotifySettings(config)).channels.map(channel => ({
    id: "lexorder-notify-" + channel.platform,
    label: names[channel.platform],
    endpoint: channel.webhookHost ? "https://" + channel.webhookHost : null,
    state: !channel.webhookConfigured ? "not-configured" : channel.enabled ? "configured" : "disabled",
    dataTypes: channel.includeMatterName
      ? ["已选类别的日期与数量", "案件名称", "事项标题", "案件动态摘要"]
      : ["已选类别的日期", "类别", "数量"],
    note: "仅展示配置，不发送消息、不探测；地域不能从域名推断。",
  }));
}

const builtins: DestinationSource[] = [
  { id: "lexorder-notify", channel: "push", read: notifyDestinationTargets },
  { id: "lexorder-mail", channel: "mail-server", read: mailDestinationTargets },
  { id: "models", channel: "chat-model", read: modelTargets },
  { id: "ocr", channel: "ocr", read: ocrTargets },
  { id: "cloud-transcription", channel: "cloud-transcription", read: context => context.readCloudTranscription() },
  { id: "search", channel: "web-search", read: async context => {
    const search = await context.readSearch();
    return [{ id: "search", label: search.name === "exa" ? "Exa 网页搜索" : "已配置的搜索网关",
      endpoint: search.name === "exa" ? "https://mcp.exa.ai/mcp" : search.url,
      region: search.name === "aws" && search.preferredRegion ? search.preferredRegion === "EU" ? "欧盟（配置偏好）" : "美国（配置偏好）" : null,
      regionBasis: search.name === "aws" && search.preferredRegion ? "现有 searchProvider 返回的 preferredRegion；不代表首跳域名所在地。" : null,
      note: "随后打开搜索结果时还会请求所选网站；这张表不是历史流量记录。" }];
  } },
  { id: "mcp", channel: "connector", read: mcpTargets },
  { id: "native-connectors", channel: "connector", read: context => context.readConnectors() },
  { id: "research", channel: "research-database", read: async context => [
    { id: "research:statutes", label: "随包及已导入的法条库", local: true, dataTypes: ["法条检索词（本地处理）"],
      note: "打开外部来源链接时会另行访问相应网站。" },
    ...await context.readResearch(),
  ] },
  { id: "express", channel: "express", read: async context => {
    const configured = await context.readBusinessServices();
    return [
      { id: "express:kdniao", label: "快递鸟", endpoint: "https://api.kdniao.com", state: configured.kdniao ? "configured" : "not-configured" },
      { id: "express:kuaidi100", label: "快递 100 物流轨迹", endpoint: "https://poll.kuaidi100.com", state: configured.kuaidi100 ? "configured" : "not-configured" },
      { id: "express:kuaidi100-detect", label: "快递 100 单号识别", endpoint: "https://www.kuaidi100.com", state: configured.kuaidi100 ? "configured" : "not-configured" },
    ];
  } },
  { id: "yuandian", channel: "yuandian", read: async context => [{
    id: "yuandian", label: "元典开放平台", endpoint: "https://open.chineselaw.com",
    state: (await context.readBusinessServices()).yuandian ? "configured" : "not-configured",
    note: "仅在发起查询或已启用的案件动态检查运行时发送。",
  }] },
  { id: "model-source", channel: "model-download", read: async context => {
    const source = await context.readModelSource();
    if (source.mode === "local") return [{ id: "models:local", label: "本地模型导入", local: true,
      note: "从已配置目录读取；导入目录见模型下载源设置。", dataTypes: ["模型文件（本地读取）"] }];
    return [{ id: "models:download", label: source.mode === "mirror" ? "配置的模型镜像" : "官方模型源",
      endpoint: source.mode === "mirror" ? source.mirror : "https://huggingface.co",
      note: "模型与说话人模型沿用阶段 1B 下载器；下载重定向可能涉及源站 CDN，最终 CDN 域名取决于下载时响应。" }];
  } },
];
for (const source of builtins) registerDestinationSource(source);
registerDestinationSource({
  id: "lexorder-im-apps",
  channel: "connector",
  read: context => imAppDestinationTargets({
    configPath: join(context.storage.configDirectory, "config.json"),
  }),
});

async function folderIfPresent(path: string | undefined): Promise<string | null> {
  if (!path) return null;
  try { return (await stat(path)).isDirectory() ? path : null; } catch { return null; }
}

export async function destinationStorage(roots: DestinationStorageRoots): Promise<DestinationStorageLocation[]> {
  const workspace = roots.workspace;
  const rows: Array<Omit<DestinationStorageLocation, "openPath"> & { folder?: string; fallbackFolder?: string }> = [
    { id: "config", label: "配置目录", path: roots.configDirectory, folder: roots.configDirectory,
      contents: "连接、偏好、服务配置和凭据保管库。",
      deletion: "先在设置中断开连接或清除对应配置。完整重置前退出应用并备份，再删除该配置目录；不要单独删除密钥文件。",
      note: "密钥链保护文件不能保证在另一台设备解密；迁移办法见中文手册。" },
    { id: "speech-models", label: "本地语音模型", path: roots.desktopUserData ? join(roots.desktopUserData, "stt-models") : null,
      folder: roots.desktopUserData ? join(roots.desktopUserData, "stt-models") : undefined, fallbackFolder: roots.desktopUserData,
      contents: "语音识别、活动检测与说话人模型。",
      deletion: "在录音页的模型管理中移除模型，或停止录音并退出应用后删除对应模型子目录。",
      note: roots.desktopUserData ? null : "独立服务没有桌面语音模型目录；请在录音所在设备查看。" },
    { id: "ocr-models", label: "OCR 与版面模型", path: join(roots.configDirectory, "ocr", "models"),
      folder: join(roots.configDirectory, "ocr", "models"), fallbackFolder: roots.configDirectory,
      contents: "文字识别与版面分析模型缓存。",
      deletion: "停止相关识别任务并退出应用后，在运行服务的设备上删除不再需要的模型文件；以后使用时需要重新安装。",
      note: null },
    { id: "recordings", label: "录音库", path: roots.desktopUserData ? join(roots.desktopUserData, "recordings") : null,
      folder: roots.desktopUserData ? join(roots.desktopUserData, "recordings") : undefined, fallbackFolder: roots.desktopUserData,
      contents: "本机保留的音频、转写、说话人标签与录音元数据。",
      deletion: "在录音列表删除对应录音。曾导出到案件的副本需另行删除。",
      note: "关联案件不等于移动原录音；原录音仍在录音库。" },
    { id: "case-files", label: "案件材料目录", path: workspace ? workspace.contentPath ?? workspace.path : roots.projectsDirectory ?? null,
      folder: workspace ? workspace.contentPath ?? workspace.path : roots.projectsDirectory,
      contents: "案件原件、生成副本、文书和导出的录音。",
      deletion: "在案件文件面板删除目标文件；退出案件前确认保留需要的原件。移除案件登记不等于删除原材料。",
      note: workspace ? "这里是当前案件的材料目录。" : "未选择案件；具体材料位置以案件文件面板为准。" },
    { id: "case-data", label: "案件支持数据", path: workspace ? join(workspace.path, ".legalwork") : null,
      folder: workspace ? join(workspace.path, ".legalwork") : undefined, fallbackFolder: workspace?.path,
      contents: "案件事实、期限候选、证据清单和工具工作记录。",
      deletion: "需要完整清除案件工作数据时，退出应用并备份后删除该案件的支持数据；不要在运行时手动修改。",
      note: "案件材料目录与支持数据目录可能不同。" },
    { id: "redaction-map", label: "脱敏映射表", path: workspace ? join(workspace.path, ".legalwork", "lexorder", "redaction-map.json") : null,
      folder: workspace ? join(workspace.path, ".legalwork", "lexorder") : undefined, fallbackFolder: workspace?.path,
      contents: "真实主体与代称的对应关系；保留后仍可还原。",
      deletion: "退出应用后删除此案件映射表；删除前按需要备份。删除映射不会删除原件或已经生成的脱敏副本。",
      note: "由脱敏功能按需创建；不要随脱敏材料一并对外发送。" },
  ];
  if (roots.engineStorageDirectory) rows.push({
    id: "engine-history", label: "对话与引擎数据", path: roots.engineStorageDirectory, folder: roots.engineStorageDirectory,
    contents: "当前受管引擎的会话、索引与运行数据。",
    deletion: "先在界面删除会话；完整清理引擎数据前退出应用并备份该目录。",
    note: "删除配置、材料或映射表不会自动清除对话中已有的副本。",
  });
  return Promise.all(rows.map(async ({ folder, fallbackFolder, ...row }) => ({
    ...row, openPath: await folderIfPresent(folder) ?? await folderIfPresent(fallbackFolder),
  })));
}

/** Read-only snapshot. Per-source failures stay visible without hiding unrelated channels. */
export async function readDestinations(context: DestinationContext): Promise<DestinationsView> {
  // Share each underlying read for a consistent request snapshot; no cross-user/global cache.
  let native: Promise<unknown> | undefined;
  let business: ReturnType<DestinationContext["readBusinessServices"]> | undefined;
  const scoped: DestinationContext = {
    ...context,
    readNativeConfiguration: () => native ??= context.readNativeConfiguration(),
    readBusinessServices: () => business ??= context.readBusinessServices(),
  };
  const results = await Promise.all([...sources.values()].map(async source => {
    try { return (await source.read(scoped)).map(target => projectTarget(source.channel, target)); }
    catch {
      return [projectTarget(source.channel, { id: "unreadable:" + source.id, label: labels[source.channel],
        state: "unknown", note: "当前配置读取失败，请刷新或在对应设置页核对。" })];
    }
  }));
  const destinations = results.flat();
  for (const channel of channels) {
    if (!destinations.some(item => item.channel === channel)) destinations.push(projectTarget(channel, {
      id: "unconfigured:" + channel, label: labels[channel], state: "not-configured",
      note: channel === "push" || channel === "mail-server" ? "尚未配置或模块尚未登记；接入后会自动出现在本表。" : "当前范围内没有已配置的通道。",
    }));
  }
  const unique = [...new Map(destinations.map(item => [item.id, item])).values()];
  const selected = context.selectedModel;
  const currentModel = selected
    ? unique.find(item => item.channel === "chat-model" && item.providerId === selected.providerId && item.modelId === selected.modelId
        && item.variantId === (selected.variantId == null ? "__unresolved__" : selected.variantId))
      ?? unique.find(item => item.channel === "chat-model" && item.providerId === selected.providerId && item.modelId === selected.modelId && item.variantId === null)
      ?? unique.find(item => item.channel === "chat-model" && item.providerId === selected.providerId && item.modelId === null) ?? null
    : null;
  let current: DestinationSandboxSettings | null = null;
  try { current = await context.readSandbox(); } catch { /* Do not replace an unreadable saved choice with the release default. */ }
  return {
    schemaVersion: 1, generatedAt: new Date().toISOString(), workspaceId: context.workspaceId ?? null,
    destinations: unique, currentModel, storage: await destinationStorage(context.storage),
    sandbox: { releaseDefault: { ...context.releaseSandboxDefault }, current,
      note: current ? "这里显示应用当前值；会话单独设置及既有组织设置仍由原沙箱界面管理。" : "当前沙箱设置读取失败，未用发行默认值冒充当前值。" },
    notices: [
      "本表显示配置中的目的地，不是网络流量记录。打开本表不会向这些供应商发起探测。",
      "已配置不等于已连接、有可用额度或正在发送；具体可用性以对应功能页面为准。",
      "远程模型会接收发送给它的对话内容、材料片段、图片或工具结果；数据会离开运行服务的设备。",
      "本机表示运行服务的设备。回环地址可能是转发代理；该代理的下游、重定向和 CDN 不一定能从静态配置判断。",
      "地域仅依据明确配置或官方端点说明；待核不代表境内或境外，也不代表供应商留存、备份及后续处理的全部地点。",
    ],
  };
}
