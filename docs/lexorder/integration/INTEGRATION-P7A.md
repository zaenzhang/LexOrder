# LW-P7A：数据去向、中文转写与系统密钥接入

## 交付边界与接入顺序

本任务按 `docs/lexorder/dispatch/batch2/full-P7A.md` 的并行约定交付新增实现；唯一直接修改的已有文件是获准追加发行项的 `packages/types/src/lexorder-flags.ts`。下文所有已有入口改动均为**待集成的完整代码和明确位置**，本次没有修改路由入口、录音入口、设置入口、`audio.ts`、package exports 或帮助索引。新模块提交不等于已发布或已完成整机接线。

推荐顺序：共享类型出口 → 服务端数据来源和 GET → 设置页及输入框 → 沙箱默认值 → 桌面密钥 → 本地模型与中文语言 → 国内云转写 → 帮助索引。相同文件的段落一次合并，不重复增加 import、语言项或录音选择器。所有目的地提示只展示，不插入发送前确认、审批、地域白名单或网络拦截。

## 1. 数据去向共享类型

在 `packages/types/package.json` 的 `exports` 中，紧接 `./lexorder-flags` 增加：

```json
"./lexorder-destinations": "./src/lexorder-destinations.ts",
"./lexorder-transcription": "./src/lexorder-transcription.ts",
```

转写章节也列出第二项，合并时只加一次。新增两份共享文件均只通过 type import 在服务端使用，不新增共享 schema 的运行时 bundle。

## 2. GET /lexorder/destinations

### 2.1 `apps/server/src/routes/lexorder.ts`

在导入区增加：

```ts
import type { DestinationsView } from "@legalwork/types/lexorder-destinations";
import type { DestinationContext } from "../lexorder/destinations.js";
```

在 `type RouteOptions = { ... }` 中增加字段：

```ts
  readDestinations: (
    ctx: RequestContext,
    selection: Pick<DestinationContext, "workspaceId" | "selectedModel">,
  ) => Promise<DestinationsView>;
```

在 `registerLexorderRoutes()` 内，紧接其 `const { routes, config, ... } = options;` 之后增加完整 GET。保留所有既有路由。

```ts
  const destinationQuery = z.strictObject({
    workspaceId: z.string().trim().min(1).max(255).optional(),
    providerId: z.string().trim().min(1).max(255).optional(),
    modelId: z.string().trim().min(1).max(512).optional(),
    variantId: z.string().trim().max(255).optional(),
  }).superRefine((value, ctx) => {
    if (Boolean(value.providerId) !== Boolean(value.modelId)
      || (value.providerId && !value.workspaceId)
      || (value.variantId !== undefined && !value.providerId)) {
      ctx.addIssue({ code: "custom", message: "请同时提供当前案件和完整模型选择。" });
    }
  });
  addRoute(routes, "GET", "/lexorder/destinations", "client", async ctx => {
    requireClientScope(ctx, "viewer");
    for (const key of ctx.url.searchParams.keys()) {
      if (ctx.url.searchParams.getAll(key).length !== 1) {
        throw new ApiError(400, "lexorder_destinations_query", "数据去向参数重复，请刷新页面。");
      }
    }
    const parsed = destinationQuery.safeParse(Object.fromEntries(ctx.url.searchParams));
    if (!parsed.success) throw new ApiError(400, "lexorder_destinations_query", "数据去向参数无效，请刷新页面。");
    const { workspaceId, providerId, modelId, variantId } = parsed.data;
    const response = jsonResponse(await options.readDestinations(ctx, {
      workspaceId,
      selectedModel: providerId && modelId ? {
        providerId, modelId,
        ...(variantId !== undefined ? { variantId: variantId || null } : {}),
      } : undefined,
    }));
    response.headers.set("Cache-Control", "no-store");
    return response;
  });
```

`variantId` 传空字符串表示默认变体，缺失表示调用者未提供选择。模型、模型变体的 `settings.baseURL` 覆盖优先于供应商地址；无法确定变体时保守显示待核。参数只决定显示范围，不改变任何发送请求。

### 2.2 `apps/server/src/server.ts` 的真实来源

在 import 区补齐以下导入；文件已有 `listMcp`、`readEigenweltEntitlementsView`、`readCachedEigenweltPaidManifest`、`readEigenweltConnection`、`eigenweltHasPremiumModels`、`appliedOrgPolicy`、`lexorderFlags` 等同名导入时合并原 import，不重复声明。`readP6Settings` 合并到已有 `./routes/lexorder.js` 导入；`readModelSource` 合并到 `./lexorder/model-mirrors.js` 导入；`readGlobalMcpMap` 合并到 `./runtime-opencode-config-store.js` 导入。

```ts
import { readDestinations, type DestinationContext, type DestinationTarget } from "./lexorder/destinations.js";
import { connectorDestinationTargets, fileStorageDestinationTargets, researchDestinationTargets } from "./lexorder/destination-sources.js";
import { readCnTranscriptionDestination } from "./lexorder/transcription/provider.js";
import { readP6Settings } from "./routes/lexorder.js";
import { readModelSource } from "./lexorder/model-mirrors.js";
import { readGlobalMcpMap } from "./runtime-opencode-config-store.js";
import { connectorDefinitions } from "./connectors/schema.js";
import { savedConnectorStatus } from "./connectors/broker.js";
import { browserPasswords } from "./browser-passwords.js";
import { StorageStore, publicConnection } from "./file-storage/store.js";
import { searchProvider } from "./agent-sandbox/search-provider.js";
import { applicationSandbox } from "./agent-sandbox/settings.js";
import { engineStorageDir } from "./engine-storage.js";
import { buildEigenweltPaidProviderBlock, EIGENWELT_PROVIDER_ID } from "./eigenwelt-paid-manifest.js";
import { orgChatEngineId } from "./org-policy-schema.js";
```

在 `createRoutes()` 的 `registerLexorderRoutes({ ... })` 参数对象内增加一项：

```ts
    readDestinations: p7aReadDestinations,
```

在同一 `createRoutes()` 内，已有 `const readCustomProviders = async (...) => { ... };` 完整定义之后插入下面**函数声明**。它可以被前面的路由注册引用，只有收到 GET 时才读取配置；不要改成在注册时立即执行的 Promise。录音章节的 `cnTranscription` 注册也放在此处，二者互不替代。

```ts
  async function p7aReadDestinations(
    ctx: RequestContext,
    selection: Pick<DestinationContext, "workspaceId" | "selectedModel">,
  ) {
    const visible = await visibleTimekeepingProjects(config, ctx.actor);
    const wikiList = await wikiStore.list({ registrationsOnly: true });
    const requestedId = selection.workspaceId ?? ctx.agentAccess?.workspace?.id;
    const candidates = requestedId ? visible.filter(item => item.id === requestedId) : visible;
    let workspace: WorkspaceInfo | undefined;
    for (const candidate of candidates) {
      if (ctx.agentAccess && candidate.id !== ctx.agentAccess.workspace?.id) continue;
      try {
        const checked = resolveWorkspaceMetadata(config, candidate.id);
        if (!await isAuthorizedRoot(checked.path, config.authorizedRoots)) continue;
        const canonical = await realpath(checked.path);
        assertWikiWorkspaceAccess(ctx.actor, wikiForDirectory(wikiList, canonical, config.workspaces));
        workspace = checked;
        break;
      } catch {
        // Same visibility and authorized-root rules as the existing project surfaces.
      }
    }
    if (requestedId && !workspace) throw new ApiError(404, "lexorder_destinations_workspace", "找不到可访问的案件或工作区。");

    const nativeConfiguration = async () => {
      // Same authored/runtime priority used by the existing model connection UI.
      const providers = workspace ? await readCustomProviders(workspace) : {};
      const [manifest, connection, firm] = await Promise.all([
        readCachedEigenweltPaidManifest(config), readEigenweltConnection(config),
        appliedOrgPolicy(config, "ai.chat.providers"),
      ]);
      // A cached paid manifest is authoritative; never resurrect a stale block.
      if (manifest) delete providers[EIGENWELT_PROVIDER_ID];
      if (manifest && manifest.models.length && eigenweltHasPremiumModels(connection.entitlements)) {
        providers[EIGENWELT_PROVIDER_ID] = buildEigenweltPaidProviderBlock(manifest);
      }
      for (const provider of firm?.value ?? []) {
        const id = orgChatEngineId(provider);
        const prior = providers[id];
        const object = prior && typeof prior === "object" && !Array.isArray(prior)
          ? Object.fromEntries(Object.entries(prior)) : {};
        providers[id] = mergeNativeFields(object, {
          name: provider.name,
          settings: provider.source.type === "custom" ? { baseURL: provider.source.baseURL }
            : provider.source.resourceName ? { resourceName: provider.source.resourceName } : {},
        });
      }
      return { providers };
    };

    const cloudTargets = async (): Promise<DestinationTarget[]> => {
      const results = await Promise.allSettled([
        readCnTranscriptionDestination(config, { readProviders: readCustomProviders }),
        Promise.all([readCachedEigenweltPaidManifest(config), readEigenweltEntitlementsView(config)]),
      ]);
      const rows: DestinationTarget[] = [];
      const cn = results[0];
      if (cn.status === "fulfilled") rows.push({
        id: "transcription:dashscope", label: "阿里云百炼", endpoint: cn.value.endpoint,
        state: cn.value.configured ? "configured" : "not-configured",
        note: "复用默认工作区的百炼模型连接。这里只读取地址；凭据与账户额度以录音页状态为准。",
      });
      else rows.push({ id: "transcription:dashscope", label: "阿里云百炼", state: "unknown", note: "百炼连接配置读取失败。" });
      const legacy = results[1];
      if (legacy.status === "fulfilled") {
        const [manifest, account] = legacy.value;
        rows.push({ id: "transcription:legacy", label: "原有 Gemini 云转写网关",
          endpoint: manifest?.baseURL, state: manifest && account.connected ? "configured" : "not-configured",
          note: "仅显示已缓存网关域名；转写连接由上游核对同源。欧盟或美国模型、组织是否启用及可用性以录音页选择为准，查看本表不请求远程状态。" });
      } else rows.push({ id: "transcription:legacy", label: "原有云转写网关", state: "unknown", note: "已缓存网关地址读取失败。" });
      return rows;
    };

    const connectorTargets = async (): Promise<DestinationTarget[]> => {
      const [saved, platform, files] = await Promise.allSettled([
        savedConnectorStatus(config), readEigenweltEntitlementsView(config),
        workspace ? new StorageStore(config).list(workspace.id) : Promise.resolve([]),
      ]);
      return [
        ...(saved.status === "fulfilled"
          ? connectorDestinationTargets(connectorDefinitions, saved.value, platform.status === "fulfilled" ? platform.value : undefined)
          : [{ id: "native-connectors:unreadable", label: "原生连接器", state: "unknown" as const, note: "已保存连接状态读取失败。" }]),
        ...(files.status === "fulfilled" ? fileStorageDestinationTargets(files.value.map(item => publicConnection(item)))
          : [{ id: "file-storage:unreadable", label: "文件存储", state: "unknown" as const, note: "当前案件的文件连接配置读取失败。" }]),
      ];
    };

    const view = await readDestinations({
      workspaceId: workspace?.id,
      selectedModel: selection.selectedModel,
      readNativeConfiguration: nativeConfiguration,
      readMcpConfiguration: async () => workspace
        ? Object.fromEntries((await listMcp(config, workspace.id, workspace.path)).map(item => [item.name, item.config]))
        : readGlobalMcpMap(config),
      readOcr: () => ocr.view(true),
      readCloudTranscription: cloudTargets,
      readSearch: () => searchProvider(config, async () => selection.selectedModel
        ? { providerID: selection.selectedModel.providerId, id: selection.selectedModel.modelId } : undefined),
      readConnectors: connectorTargets,
      readResearch: async () => researchDestinationTargets(await browserPasswords(config).list()),
      readBusinessServices: async () => {
        const saved = await readP6Settings(config);
        return {
          kdniao: Boolean((saved.kdniaoBusinessId && saved.kdniaoApiKey)
            || (process.env.KDNIAO_EBUSINESS_ID?.trim() && process.env.KDNIAO_API_KEY?.trim())),
          kuaidi100: Boolean((saved.kuaidi100Customer && saved.kuaidi100Key)
            || (process.env.KUAIDI100_CUSTOMER?.trim() && process.env.KUAIDI100_KEY?.trim())),
          yuandian: Boolean(saved.yuandianApiKey || process.env.YUANDIAN_API_KEY?.trim()),
        };
      },
      readModelSource: () => readModelSource(config),
      readSandbox: () => applicationSandbox(config),
      releaseSandboxDefault: lexorderFlags.sandboxDefaults,
      storage: {
        configDirectory: config.configPath ? dirname(resolve(config.configPath)) : join(homedir(), ".config", "legalwork"),
        desktopUserData: process.env.LEXORDER_DESKTOP_USER_DATA?.trim() || undefined,
        engineStorageDirectory: config.engineConfigurationMode === "managed" ? engineStorageDir(config) : undefined,
        projectsDirectory: config.projectsDirectory,
        workspace,
      },
    });
    if (!selection.workspaceId && workspace) view.notices.unshift("未指定案件；当前按可访问的默认工作区配置显示，保存位置列出该工作区的实际目录。");
    return view;
  }
```

此处不用 `orgChatProviderTemplates()`，因为它可能发现远程模型；只读取已应用组织配置的明确地址。引擎目录、所有 provider block、已保存连接中的 secrets 都只作为服务器内部输入，新增投影不会把它们整体展开到 HTTP。`browserPasswords().list()` 沿用已有本地迁移行为，不把该页面描述成“绝不写磁盘”。它不访问数据库网站。

**已核对的来源优先级：** authored/runtime 使用 `readCustomProviders`；组织明确地址覆盖成员配置；付费模型使用已缓存 manifest；OCR 使用 `ocr.view(true)` 的有效引擎；MCP 用 `listMcp`（runtime > project > global）；原生连接器用 `savedConnectorStatus`，不调用联网的 `connectorStatus`；研究数据库取已保存 `websites.providerId` 与关联登录域名；快递、元典和镜像沿用现有配置及环境变量回退。S3/GCS 等由 SDK、环境或桶寻址决定的域名显示待核，不凭地域猜 URL。

后续消息推送或独立邮箱模块在其服务初始化时调用一次 `registerDestinationSource({ id, channel, read })` 即可。`read` 返回当前配置的 `DestinationTarget[]`；它不得为了显示而发通知、发邮件或探测网络。核心会统一输出域名和端口、地域依据、内容类型，并隔离单个来源读取失败。无登记时保留“尚未配置或模块尚未登记”行，不伪造可用状态。

## 3. 设置页和对话输入框

### 3.1 `apps/app/src/react-app/domains/settings/pages/shell-view.tsx`

导入区增加：

```tsx
import { DestinationsSection } from "@/lexorder/destinations-section";
import { legalworkServerInfo, openDesktopPath } from "@/app/lib/desktop";
import { isDesktopRuntime } from "@/app/lib/runtime-env";
```

在 `<ModelSourceSection ... />` 后增加：

```tsx
      {client && <DestinationsSection
        client={client}
        workspaceId={workspaceId ?? undefined}
        folderHost={isDesktopRuntime() ? { info: legalworkServerInfo, open: openDesktopPath } : undefined}
      />}
```

位置是 **设置 → 自定义 → 数据去向**。文件夹按钮会再次读取当前桌面 sidecar 的 `running/baseUrl`，与客户端的完整 origin/path 一致才打开；不能仅凭 localhost 或“桌面外壳”判断远程路径属于当前电脑。按钮不执行删除。

### 3.2 `apps/app/src/react-app/domains/session/surface/composer/composer.tsx`

导入区增加：

```tsx
import { DestinationChip } from "@/lexorder/destination-chip";
import { legalworkServerInfo, openDesktopPath } from "@/app/lib/desktop";
import { isDesktopRuntime } from "@/app/lib/runtime-env";
```

在现有 `<ModelBehaviorSelect ... />` 完整标签之后、Fusion 控件之前增加：

```tsx
                {props.integrationClient && props.integrationWorkspaceId && <DestinationChip
                  client={props.integrationClient}
                  workspaceId={props.integrationWorkspaceId}
                  model={props.selectedModel}
                  modelVariant={props.modelVariant}
                  folderHost={isDesktopRuntime() ? { info: legalworkServerInfo, open: openDesktopPath } : undefined}
                />}
```

这些 props 已存在，不增加新的会话存储。查询键含服务、凭据作用域、案件、模型和变体；读取失败不显示旧数据。弹层只展开完整表，不增加确认按钮，不修改 `onSend`、录音或工具权限。Fusion 的候选模型仍可能各有目的地；完整表列出已配置通道，小标签说明当前主模型。

## 4. 发行沙箱默认值

`packages/types/src/lexorder-flags.ts` 已直接追加 `sandboxDefaults`，仍为 `enabled: false`、`networkMode: "allow"`。在 `apps/server/src/agent-sandbox/settings-schema.ts` 导入区增加：

```ts
import { lexorderFlags } from "../native-shared-values.js";
```

将原 `DEFAULT_SANDBOX_SETTINGS` 一行替换为：

```ts
export const DEFAULT_SANDBOX_SETTINGS: SandboxSettings = { ...lexorderFlags.sandboxDefaults };
```

`native-shared-values.ts` 已导出并打包 `lexorderFlags`，不用新增运行时共享包导入。`readSandboxDefault`、组织设置和会话覆盖保持现有优先级；不回写或覆盖用户已保存值。新设置表显示 `applicationSandbox(config)` 当前应用值和发行默认值，并明确会话单独设置仍在原沙箱界面管理。


## 5. 桌面接线：密钥、中文模型与语言

以下只提供现有文件的接线代码，本执行者未修改这些现有文件。两个新实现文件为 `apps/desktop/electron/lexorder-vault-key.mjs` 与 `apps/desktop/electron/audio/lexorder-models.mjs`。

### 系统密钥：`apps/desktop/electron/runtime.mjs`

在 import 区加入：

```js
import { prepareLexorderVaultKey } from "./lexorder-vault-key.mjs";
```

在 `createRuntimeManager` 内、`credentialVault()` 之前加入以下函数。必须在用户环境变量和开发目录覆盖确定后初始化，不在 `main.mjs` 顶部提前确定配置目录。`LEGALWORK_STORAGE_STORE` 的目录覆盖会由新模块一并检查。

```js
  async function vaultEnvironment() {
    const env = await buildChildEnv({});
    await app.whenReady();
    const { safeStorage } = await import("electron");
    const result = await prepareLexorderVaultKey({
      configPath: resolveLegalworkServerConfigPath(env),
      safeStorage,
      environment: env,
    });
    env.LEXORDER_DESKTOP_USER_DATA = app.getPath("userData");
    if (result.notice) console.warn("[lexorder-vault] " + result.notice);
    return env;
  }
```

将 `credentialVault()` 开头原来的 `const env = await buildChildEnv({});` 替换为：

```js
    const env = await vaultEnvironment();
```

将 `startLegalworkServer()` 中、`Object.assign(process.env, serverEnv)` 前的 `const serverEnv = await buildChildEnv({});` 替换为：

```js
    const serverEnv = await vaultEnvironment();
```

其余 `buildChildEnv` 调用保持原用途。不得把注入后的 `LEGALWORK_ENCRYPTION_KEY` 写入 `env.json`、日志、HTTP 响应或 renderer。`LEXORDER_DESKTOP_USER_DATA` 与 `LEXORDER_VAULT_KEY_SOURCE` 是无密钥内容的运行信息，可供 `/lexorder/destinations` 展示。

密文文件为 `<服务器配置目录>/lexorder/vault-key.safe-storage.json`。OAuth 为 `<file-storage.json 所在目录>/storage-oauth.vault`，OCR 为 `<服务器配置目录>/ocr/keys.vault`。新增消费者在配置目录内使用 `*.vault` 时会自动参与旧密钥探测；配置目录外的消费者将实际 vault 路径传入 `additionalVaultPaths`。扫描不遍历模型、venv、node_modules、cache 或目录软链接；外置/软链接 vault 要显式传入。

行为约定：显式环境变量沿用；没有环境变量而已有 `.key` 时保留原文件，不转换为环境字符串；干净配置且系统加密可用时创建随机共享密钥，经 safeStorage 加密后写入私有文件；Linux `basic_text` 和不可用密钥链在首次创建时继续上游文件方式。已有系统密钥无法解密、已有 vault 丢失密钥或同时混有两套密钥时返回可读恢复错误，绝不重新生成覆盖。这里是加密文件恢复错误，不是数据外发审批。

### 中文语音模型：`apps/desktop/electron/audio/model-catalog.mjs`

在文件导入区加入：

```js
import { LEXORDER_AUDIO_MODEL_CATALOG } from "./lexorder-models.mjs";
```

在 `AUDIO_MODEL_CATALOG = [` 内最前面加一行：

```js
  ...LEXORDER_AUDIO_MODEL_CATALOG,
```

### 固定模型校验：`apps/desktop/electron/lexorder-model-fetch.mjs`

在 import 区加入：

```js
import { LEXORDER_SPEECH_SNAPSHOTS } from "./audio/lexorder-models.mjs";
```

在 `const snapshots = {` 内最前面加入一行：

```js
  ...LEXORDER_SPEECH_SNAPSHOTS,
```

此处不能省略：阶段 1B 下载器会拒绝没有官方固定版本与摘要的模型。继续使用 `fetchLexorderSpeechAsset` / `verifiedSpeechAssetOnDisk` 和已有模型下载源设置，不另建下载链路，不绕过镜像或本地目录选择。两个新模型的 ONNX 和 tokens 都按固定 commit 校验大小与 SHA-256。

### 本地识别器：`apps/desktop/electron/audio/transcription-worker.cjs`

在 `handleLoad()` 的非 `FAKE_ASR` 分支内，替换原来的 `const config = configureRecognizer(...)` 一行为以下三行，后面的 `sherpa.OfflineRecognizer.createAsync(config)` 保持：

```js
      const { lexorderRecognizerConfig } = await import("./lexorder-models.mjs");
      const config = lexorderRecognizerConfig(message.model, message.language, message.numThreads ?? 2)
        ?? configureRecognizer(message.model, message.language, message.numThreads ?? 2);
```

SenseVoice 配置字段为 `modelConfig.senseVoice.{model, language, useInverseTextNormalization}`；Paraformer 为 `modelConfig.paraformer.model`。已对照仓库固定依赖 `sherpa-onnx-node@1.13.3` 的官方 Node N-API 源码确认，不会走原有兜底的 NeMo transducer 分支。VAD、16 kHz PCM、原文时间戳、speaker 和 worker 事件协议沿用原实现。

### 共享音频类型：`packages/types/src/audio.ts`

替换这两条 type 声明。中文语言按任务单写为集成行，不在并行执行阶段直接修改共享文件。

```ts
export type AudioModelKind = "whisper" | "nemo-transducer" | "sense-voice" | "paraformer";
export type AudioTranscribeLanguage = "auto" | "en" | "de" | "zh";
```

### 录音模型菜单：`apps/app/src/react-app/domains/recorder/model-tiers.ts`

将 `ModelTierKey` 声明替换为：

```ts
export type ModelTierKey = "basic" | "standard" | "premium" | "max" | "sensevoice-cn" | "paraformer-cn";
```

在 `MODEL_TIERS` 数组最前面追加：

```ts
  { key: "sensevoice-cn", modelId: "sensevoice-zh", premium: false },
  { key: "paraformer-cn", modelId: "paraformer-zh", premium: false },
```

在 `tierName()` 的 switch 内最前面追加：

```ts
    case "sensevoice-cn":
      return "SenseVoice 中文";
    case "paraformer-cn":
      return "Paraformer 中文";
```

在 `tierTagline()` 的 switch 内最前面追加：

```ts
    case "sensevoice-cn":
      return "本机识别普通话、粤语等语音，带标点和数字归一。";
    case "paraformer-cn":
      return "本机识别中文与夹杂的英语，音频留在本机。";
```

现有 `ModelTierSelect` 遍历 `MODEL_TIERS`，`ModelManager` 遍历 bootstrap.models；上面几项使两个中文模型在录音页选择器和模型管理页都可见，继续复用下载、进度、取消、删除、离线导入。二者是 free，不新增付费或审批门槛。

### 记住中文选择：`apps/app/src/react-app/domains/recorder/recorder-store.ts`

替换 `readLanguagePref()`：

```ts
function readLanguagePref(): AudioTranscribeLanguage {
  const raw = readPref(LANGUAGE_PREF_KEY, "auto");
  return raw === "en" || raw === "de" || raw === "zh" ? raw : "auto";
}
```

在 `runCopilotPrompt()` 中的 `const languageHint = ...` 替换为：

```ts
  const languageHint = language === "zh" ? "请用简体中文回答。"
    : language === "de" ? "Antworte auf Deutsch."
    : language === "en" ? "Answer in English."
    : "Answer in the language of the transcript.";
```

### 录音页语言菜单：`apps/app/src/react-app/domains/recorder/recorder-pane.tsx`

现有语言 Select 的 `items` 加入 `{ value: "zh", label: "中文" }`，`SelectContent` 加入 `<SelectItem value="zh">中文</SelectItem>`。把语言字段完整替换为以下 JSX；不要与 P7A 转写服务组件重复挂第二组语言选项。

```tsx
            <div>
              <div className="lw-recorder-field-label">{t("settings.language")}</div>
              <Select value={store.language} items={[
                { value: "auto", label: t("recorder.language_auto") },
                { value: "zh", label: "中文" },
                { value: "en", label: "English" },
                { value: "de", label: "Deutsch" },
              ]} onValueChange={value => {
                if (value === "auto" || value === "zh" || value === "en" || value === "de") store.setLanguage(value);
              }} disabled={isCaptureBusy || store.starting}>
                <SelectTrigger size="sm" aria-label={t("settings.language")} className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent align="start" className="w-auto min-w-(--anchor-width)">
                  <SelectItem value="auto">{t("recorder.language_auto")}</SelectItem>
                  <SelectItem value="zh">中文</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="de">Deutsch</SelectItem>
                </SelectContent>
              </Select>
            </div>
```

### 资料来源与本轮验证

- [Electron safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage)：macOS Keychain、Windows DPAPI、Linux 密钥存储及 `basic_text`。本仓 Electron 为 43.8.8，采用其已存在的同步接口；升级到移除同步 API 的 Electron 版本时应迁移到 async API。
- [SenseVoice 模型说明](https://k2-fsa.github.io/sherpa/onnx/sense-voice/pretrained.html)：支持语言、int8 文件、ITN。
- [Paraformer 模型说明](https://k2-fsa.github.io/sherpa/onnx/pretrained_models/offline-paraformer/paraformer-models.html)：中文模型与 `model.int8.onnx` / `tokens.txt`。
- [固定 N-API 配置源码](https://github.com/k2-fsa/sherpa-onnx/blob/v1.13.3/scripts/node-addon-api/src/non-streaming-asr.cc)：`senseVoice.language`、`useInverseTextNormalization` 与 `paraformer.model` 实际消费字段。
- [SenseVoice 固定文件](https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/tree/2365baeacb507f821a0c8120fcee3d484dba7a07)；[Paraformer 固定文件](https://huggingface.co/csukuangfj/sherpa-onnx-paraformer-zh-2024-03-09/tree/906992d326ebf0c5171cde675aa0902be9e5bc6c)。只读取公开元数据与小型 tokens 文件计算摘要，没有下载 ONNX 权重。
- 两个新 mjs 已通过 TypeScript 5.9.3 `allowJs/checkJs/strict/noEmit` 定向类型检查，退出 0。临时 tsconfig 仅列两个新文件，用路径映射解析仓库真实共享音频类型，无类型桩。未运行测试、构建、录音、模型下载或 OS 密钥链实测。


## 6. 国内云转写接线

以下均是接入代码，未改动列出的既有文件。新增实现文件为 `packages/types/src/lexorder-transcription.ts`、`apps/server/src/lexorder/transcription/{provider,dashscope,routes}.ts`、`apps/desktop/electron/audio/lexorder-cloud-transcriber.mjs`、`apps/app/src/lexorder/transcription-service-select.tsx`。本轮没有运行测试、录音、付费 API 或构建；仅对这六个新文件执行 strict TypeScript/checkJs，既有服务端接口用按源码审阅的声明隔离，结果为 0 diagnostic。全仓接线后的编译与真机录音属于集成验收。

### A. 共享类型出口和录音初始化契约

`packages/types/package.json` 的 `exports` 新增：

```json
"./lexorder-transcription": "./src/lexorder-transcription.ts",
```

`packages/types/src/audio.ts` 顶部新增 type-only 导入；在 `AudioRecorderBootstrap` 的 `cloud?` 字段之后增加 `cnTranscription?`。不扩展旧 Gemini 的 `EU | US` 枚举，避免修改其区域、总结模型和订阅契约。中文语言 `zh` 按本任务的语言段合入一次。

```ts
import type { CnTranscriptionStatus } from "./lexorder-transcription.js";
```

```ts
  cnTranscription?: CnTranscriptionStatus;
```

新增共享文件独立导出 `LexorderTranscribeLanguage = AudioTranscribeLanguage | "zh"`，使本轮所有新增实现无需先改动既有 `audio.ts` 即可编译；上述共享入口与语言 `zh` 一行仅由集成者接入。新服务端模块只 type-import 这个共享文件，运行时代码使用现有 `zod` 与 Node `fetch`，不需要新增运行依赖或新增共享 schema 打包步骤。

### B. 注册服务端路由并共用已存模型连接

在 `apps/server/src/server.ts` 导入区增加：

```ts
import { createCnTranscriptionRegistry } from "./lexorder/transcription/provider.js";
import { registerCnTranscriptionRoutes } from "./lexorder/transcription/routes.js";
```

在 `createRoutes()` 内，已有 `const readCustomProviders = async (...) => { ... };` 完整定义之后、`createCustomProviderModelRefresh` 之前插入：

```ts
  const cnTranscription = createCnTranscriptionRegistry(config, { readProviders: readCustomProviders });
  registerCnTranscriptionRoutes({
    routes,
    registry: cnTranscription,
    jsonResponse,
    readJsonBodyLimited,
    requireClientScope,
  });
```

注册两条路径：

| 路径 | 行为 |
| --- | --- |
| `GET /lexorder/transcription/settings` | 读取当前模型定义、活动原生凭据是否存在；不向阿里探测，不返回 API Key。 |
| `POST /lexorder/transcription/chunk` | 沿用 client/collaborator 身份，读取 10 MB 有界 JSON，校验真实 WAV 格式/时长，向所选百炼连接发送一个片段。 |

以上两条成功响应均设置 `Cache-Control: no-store`，服务配置状态和转写原文不进入 HTTP 缓存。

第一阶段 1B 的预设 ID 为 `lexorder-dashscope`。`readCustomProviders` 已按上游逻辑合并 authored 配置和 runtime 配置；`readStoredProviderApiKey` 复用 `custom-provider-model-refresh.ts` 的逻辑，读取原生活动凭据。不会新建另一份 ASR 密钥、读取旧 `auth.json`、在断开凭据后改用环境变量，或让请求自行传入目标地址/密钥。录音与现有 voice 一样以宿主默认工作区 `config.workspaces[0]` 的模型定义为准；不是临时挑选别的案件的连接。

数据去向表可调用 `readCnTranscriptionDestination(config, { readProviders: readCustomProviders })` 获取 `{providerId, endpoint, domain, region, configured}`。该函数只读配置，不读取凭据、不发音频、不请求云状态。

讯飞、腾讯云是明确不可用的适配位；以后用 `cnTranscription.register(adapter)` 注册实现，并补相应桌面 transport 后才会提供转写。

### C. Electron 初始化和 HTTP 传输

`apps/desktop/electron/main.mjs` 的 `recorderService()` 创建 `new RecorderService({...})` 时，在 `resolveCloudConnection` 后增加：

```js
      requestCnTranscriptionChunk: (input, signal) => recorderServerRequest("/lexorder/transcription/chunk", input, signal),
```

原来的 `audioRecorderBootstrap` handler 替换为：

```js
  "audioRecorderBootstrap": async (event, ...args) => {
      const [cloud, cnTranscription] = await Promise.all([
        recorderServerRequest("/transcription/settings")
          .catch(() => ({ models: [], error: "Cloud transcription availability could not be checked." })),
        recorderServerRequest("/lexorder/transcription/settings")
          .catch(() => ({ services: [], error: "国内转写服务状态暂时无法读取，请刷新服务。" })),
      ]);
      return { ...recorderService().bootstrap(), cloud, cnTranscription };
  },
```

不通过 renderer 发送百炼密钥。原有 `recorderServerRequest` 负责本机服务 token/hostToken，API Key 始终留在服务器。

### D. 桌面录音 transport 与原有生命周期

`apps/desktop/electron/audio/cloud-transcriber.mjs` 顶部增加导入，并替换 `isCloudTranscriptionModel`：

```js
import { isLexorderCloudTranscriptionModel } from "./lexorder-cloud-transcriber.mjs";

export function isCloudTranscriptionModel(modelId) {
  return modelId === "gemini-transcribe-live-eu" || modelId === "gemini-transcribe-live-us"
    || isLexorderCloudTranscriptionModel(modelId);
}
```

这使 recorder 的云元数据、`begin`、取消、队列及保存路径都继续复用上游。不要让百炼进入 Gemini WebSocket 构造分支。

`apps/desktop/electron/audio/recorder-service.mjs` 顶部增加：

```js
import { LexorderCloudTranscriber, isLexorderCloudTranscriptionModel } from "./lexorder-cloud-transcriber.mjs";
```

在 `RecorderService` 构造器的 JSDoc options 中、`resolveCloudConnection?` 后增加一行：

```js
   *   requestCnTranscriptionChunk?: (input: import("@legalwork/types/lexorder-transcription").CnTranscriptionChunk, signal: AbortSignal) => Promise<unknown>,
```

在构造函数的 `this.resolveCloudConnection = options.resolveCloudConnection;` 后增加：

```js
    this.requestCnTranscriptionChunk = options.requestCnTranscriptionChunk;
```

在 `async startTranscriber({ modelId, language }) {` 内、现有 `if (isCloudTranscriptionModel(modelId))` 之前增加完整分支：

```js
    if (isLexorderCloudTranscriptionModel(modelId)) {
      if (this.loadedModel?.modelId === modelId && this.loadedModel?.language === language && this.workerReady) return this.transcriberStatus;
      this.stopWorker();
      if (!this.requestCnTranscriptionChunk) {
        this.setTranscriberStatus({ state: "error", modelId, error: "国内转写服务尚未接入。" });
        return this.transcriberStatus;
      }
      if (!["auto", "zh", "en", "de"].includes(language)) language = "auto";
      this.loadedModel = { modelId, language };
      this.worker = new LexorderCloudTranscriber({ modelId, language, requestChunk: this.requestCnTranscriptionChunk });
      this.worker.on("message", message => this.handleWorkerMessage(message));
      this.workerReady = true;
      this.setTranscriberStatus({ state: "ready", modelId, error: null });
      return this.transcriberStatus;
    }
```

在 `startRecording()` 内替换 `const cloudDiarize = ...`：

```js
    const cloudDiarize = isCloudTranscriptionModel(input?.modelId)
      && !isLexorderCloudTranscriptionModel(input?.modelId) && input?.diarize !== false && !meta.ephemeral;
```

同函数构造 `recording` 对象时，替换 `meetingNotes` 字段：

```js
      meetingNotes: meta.transcriptionSource === "cloud" && !isLexorderCloudTranscriptionModel(meta.modelId)
        && !meta.ephemeral && input?.meetingNotes
        ? { enabled: input.meetingNotes.enabled === true,
          model: String(input.meetingNotes.model ?? "").slice(0, 200), instructions: String(input.meetingNotes.instructions ?? "").slice(0, 1000) }
        : undefined,
```

在 `summarizeRecording()` 的 `updateSavedTranscript` 回调中、现有 `if (saved.meta.transcriptionSource !== "cloud" ...` 之前插入：

```js
      if (isLexorderCloudTranscriptionModel(saved.meta.modelId)) {
        throw new Error("请将百炼转写稿交给助手按 cn-transcript 技能整理笔录；此服务未启用 Gemini 会议总结。");
      }
```

Qwen3-ASR-Flash 的兼容接口只返回文字。本实现不伪造自动说话人或词级时间戳；保存的时间范围是实际音频片段范围。麦克风和系统音频分路时，保留上游已知的物理音源标签。停止/取消沿用 worker 协议；片段请求不自动重试、不切换厂商。旧 Gemini 的声纹/总结路径不变。

### E. Recorder store 的服务就绪判断

`apps/app/src/react-app/domains/recorder/recorder-store.ts`：将现有 `isTranscriptionReady()` 替换为：

```ts
export function isTranscriptionReady(state: TranscriptionSelection): boolean {
  if (state.transcriptionSource === "cloud") {
    const domestic = state.bootstrap?.cnTranscription?.services.find(service => service.modelId === state.cloudModelId);
    if (domestic) return domestic.available;
    return state.bootstrap?.cloud?.models.some(model => model.model === state.cloudModelId && model.enabled && model.available) === true;
  }
  return state.bootstrap?.engine.available !== false && state.bootstrap?.models.some(
    model => model.id === state.modelId && model.state === "installed",
  ) === true;
}
```

把 `setTranscriptionSource` 的完整方法替换为：

```ts
    setTranscriptionSource: (source, cloudModelId) => {
      if (get().recording || get().starting || get().finalizing || get().importing) return;
      const selected = cloudModelId ?? get().cloudModelId;
      if (source === "cloud" && !isTranscriptionReady({ ...get(), transcriptionSource: source, cloudModelId: selected })) return;
      writePref(TRANSCRIPTION_SOURCE_PREF_KEY, source);
      if (source === "cloud") writePref(CLOUD_MODEL_PREF_KEY, selected);
      set({ transcriptionSource: source, cloudModelId: selected, error: null });
      void get().prewarm();
    },
```

在 `startRecording()` 生成 `audioRecordingStart` 参数的 `meetingNotes` 条件中增加国内服务排除，替换该展开字段为：

```ts
            ...(get().transcriptionSource === "cloud" && modelId !== "lexorder-dashscope-asr" && !options?.systemDictation
              ? { meetingNotes: get().meetingNotes } : {}),
```

本机模型预热依旧只在 `transcriptionSource === "local"` 运行。`zh` 偏好读取的修改在本地模型接线段统一处理。

### F. 录音页、首次设置和录音设置的服务选择

`apps/app/src/react-app/domains/recorder/recorder-pane.tsx` 把仅此处使用的 `ModelTierSelect` 导入替换为：

```tsx
import { TranscriptionServiceSelect } from "@/lexorder/transcription-service-select";
```

把现有包围 `<ModelTierSelect ... />` 的 `role="group"` 整块替换为：

```tsx
            <div role="group" aria-label="转写服务" className="lw-recorder-model-field">
              <TranscriptionServiceSelect
                localModels={store.bootstrap?.models ?? []}
                remoteModels={store.bootstrap?.cloud?.models ?? []}
                services={store.bootstrap?.cnTranscription?.services ?? []}
                selection={{ source: store.transcriptionSource, modelId: store.transcriptionSource === "cloud" ? store.cloudModelId : store.modelId }}
                disabled={isCaptureBusy || store.starting || store.finalizing || store.importing}
                error={store.bootstrap?.cnTranscription?.error}
                onSelect={({ source, modelId }) => source === "local" ? store.setModelId(modelId) : store.setTranscriptionSource("cloud", modelId)}
                onManageModels={() => navigate("/settings/recorder")}
                onRefresh={() => void store.refreshBootstrap()}
              />
            </div>
```

同文件现有 `retryCloudAvailability` 声明替换为，避免已选择百炼时因旧 Gemini 的状态错误持续提示：

```ts
  const retryCloudAvailability = store.transcriptionSource === "cloud"
    && (cloudAvailabilityError || !isTranscriptionReady(store) || Boolean(
      store.cloudModelId === "lexorder-dashscope-asr" ? store.bootstrap?.cnTranscription?.error : store.bootstrap?.cloud?.error,
    ));
```

首次安装尚无本机模型时 `RecorderPane` 会进入 `RecorderSetup`，因此必须同时接入首次设置页，不能只修改工作屏。

`apps/app/src/react-app/domains/recorder/recorder-setup.tsx` 增加导入：

```tsx
import { useNavigate } from "react-router-dom";
import { TranscriptionServiceSelect } from "@/lexorder/transcription-service-select";
```

在 `RecorderSetup` 组件中 `const store = useRecorderStore();` 之后增加 `const navigate = useNavigate();`；把仅此处的 `<CloudModelList />` 容器换成下面完整块，并移除不再使用的 `CloudModelList` 导入：

```tsx
              {!demo ? <div className="mt-3 space-y-2">
                <TranscriptionServiceSelect
                  localModels={bootstrap?.models ?? []}
                  remoteModels={bootstrap?.cloud?.models ?? []}
                  services={bootstrap?.cnTranscription?.services ?? []}
                  selection={{ source: store.transcriptionSource, modelId: store.transcriptionSource === "cloud" ? store.cloudModelId : store.modelId }}
                  disabled={Boolean(store.recording || store.starting || store.finalizing || store.importing)}
                  error={bootstrap?.cnTranscription?.error}
                  onSelect={({ source, modelId }) => source === "local" ? store.setModelId(modelId) : store.setTranscriptionSource("cloud", modelId)}
                  onManageModels={() => navigate("/settings/recorder")}
                  onRefresh={() => void store.refreshBootstrap()}
                />
              </div> : null}
```

已有 `isTranscriptionReady` 使选择可用百炼后首次设置自然完成；不要求下载本机模型。保留系统录音权限原有流程。

录音设置页 `apps/app/src/react-app/domains/settings/pages/recorder-view.tsx` 增加相同导入：

```tsx
import { TranscriptionServiceSelect } from "@/lexorder/transcription-service-select";
```

在模型标签页中，将现有单行 `<ModelManagerList />` 替换为完整块：

```tsx
            <TranscriptionServiceSelect
              localModels={store.bootstrap?.models ?? []}
              remoteModels={store.bootstrap?.cloud?.models ?? []}
              services={store.bootstrap?.cnTranscription?.services ?? []}
              selection={{ source: store.transcriptionSource, modelId: store.transcriptionSource === "cloud" ? store.cloudModelId : store.modelId }}
              disabled={props.busy || Boolean(store.recording || store.starting || store.finalizing || store.importing)}
              error={store.bootstrap?.cnTranscription?.error}
              onSelect={({ source, modelId }) => source === "local" ? store.setModelId(modelId) : store.setTranscriptionSource("cloud", modelId)}
              onManageModels={() => document.getElementById("lexorder-local-audio-models")?.scrollIntoView({ block: "start" })}
              onRefresh={() => void store.refreshBootstrap()}
            />
            <div id="lexorder-local-audio-models"><ModelManagerList /></div>
```

同文件「会议」标签中现有控制会议总结的 JSX 条件替换为以下开始行，块内其他内容和结束行保持原有内容：

```tsx
          {store.transcriptionSource === "cloud" && store.cloudModelId !== "lexorder-dashscope-asr" ? <div className="space-y-4 border-t border-subtle pt-4">
```

在该块之后增加：

```tsx
          {store.transcriptionSource === "cloud" && store.cloudModelId === "lexorder-dashscope-asr" ? <p className="text-sm text-muted-foreground">
            百炼返回转写原稿；请按 cn-transcript 技能整理笔录。该服务不自动调用会议总结模型。
          </p> : null}
```

同文件显示 `recorder.dictation_smart` 的那一行，将条件同样收窄为 `store.transcriptionSource === "cloud" && store.cloudModelId !== "lexorder-dashscope-asr"`。百炼 ASR 当前保留原始转写，不宣称具有旧服务的额外整理能力。

### G. 百炼录音的后续笔录整理提示

`apps/app/src/react-app/domains/recorder/recording-transcript-panel.tsx`：现有显示「生成会议总结」的条件增加 `meta.modelId !== "lexorder-dashscope-asr"`，完整条件为：

```tsx
          {!liveRecording && meta?.transcriptionSource === "cloud" && meta.modelId !== "lexorder-dashscope-asr" && !meta.summary && turns.length > 0 ?
```

紧接原有 `meta?.summaryError` 段之后增加：

```tsx
          {meta?.modelId === "lexorder-dashscope-asr" ? <p className="mt-2 text-sm text-muted-foreground">
            时间为录音片段范围；角色由你核对。可把转写稿交给助手，按 cn-transcript 整理为问答或庭审笔录。
          </p> : null}
```

### 已核对的官方来源与实现选择

- [阿里云 Qwen-ASR HTTP API](https://help.aliyun.com/zh/model-studio/qwen-asr-api-reference)：`qwen3-asr-flash`、OpenAI 兼容 `/chat/completions`、`input_audio.data` 的 WAV Base64 Data URI、中文 `zh`、`asr_options.enable_itn=false`、编码后 10 MB 和 5 分钟约束；该接口不返回词级时间戳。官方建议北京旧域名迁移至 `{WorkspaceId}.cn-beijing.maas.aliyuncs.com`，故保留已存的第一阶段 1B 地址并支持用户在模型连接中更新。地域不明确的自设代理显示「地域待核」，不会擅自标成中国内地，也不额外阻断。
- 用现有 16 kHz PCM 录音流转换 WAV，不要求公开音频 URL，不额外上传临时 OSS。约 15 秒一段，优先在低能量停顿处分段；不删除低音量帧。达到 30 秒待发送积压或超过 2 个待发送片段时显式报错，沿用上游云录音错误流程停止当前录制，并保存已经录到的音频。
- 每段一次请求，无自动付费重试；上游请求 35 秒超时，桌面请求 38 秒超时。取消中止 fetch，不切换本机、其他厂商或其他地域。
- `available` 表示本地已配置目标和活动密钥，不代表已通过真实付费探测；账户额度、模型权限、现场准确率和 Windows 音频链路仍由集成真机验收。

## 7. 笔录技能、中文指南和帮助入口

`apps/server/resources/lexorder/skills/cn-transcript/SKILL.md` 放在本仓实际扫描的内置技能根；任务单简写的 `resources/lexorder/...` 对应此目录。既有 `skills-install.ts` 会枚举内置技能，不新增技能白名单，不改远程技能源。该技能只整理用户指定的转写，输出 `status: draft`，保留原顺序、数字、否定、来源定位和未知角色，不自行开录音或调用云服务。

`scripts/help-docs.mjs` 的 `helpDocFiles()` 已枚举 `docs/user-guide-zh/*.md`，会把两份新指南放进 `legalwork-help/references/`；不用再添加文件枚举。`10-destinations.md`、`11-transcription.md` 没有与原指南重名。

在 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 的 Question / Read 表内，紧接中文「案件台账、今日事项与案件动态」一行插入：

```md
| 数据去向、远程模型与本机目录、沙箱默认值、系统密钥链和换机 | [10-destinations.md](references/10-destinations.md) |
| 中文转写、SenseVoice、Paraformer、百炼和问答或庭审笔录 | [11-transcription.md](references/11-transcription.md) |
```

在 `scripts/help-docs.mjs` 生成 screen inventory 的 `dialogs: [...]` 中，现有 `lexorder-evidence` 对象之后插入两个对象：

```js
{ id: "lexorder-destinations", guide: "10-destinations.md", source: "apps/app/src/lexorder/destinations-section.tsx" },
{ id: "lexorder-cn-transcription", guide: "11-transcription.md", source: "apps/app/src/lexorder/transcription-service-select.tsx" },
```

生成资源由统一集成流程更新。本执行阶段没有运行生成、构建或测试，也没有改生成文件。法律提示在两份手册中逐条列出全称、条号、官方链接和 `status: draft`：

| status | 依据 | 已核对的边界 | 官方来源 |
| --- | --- | --- | --- |
| draft | 《中华人民共和国数据安全法》第三十六条 | 外国司法、执法机构要求提供存储于境内的数据；不写成所有远程模型调用的一律禁止。 | https://www.cac.gov.cn/2021-06/11/c_1624994566919140.htm |
| draft | 《中华人民共和国个人信息保护法》第四十一条 | 上述场景中存储于境内的个人信息；具体接收方、存储地及适用要求留作 notes。 | https://www.cac.gov.cn/2021-08/20/c_1631050028355286.htm |

## 8. `docs/lexorder/registration-points.md` 追加记录

在文件末尾追加以下完整段落。所有坐标使用稳定的函数/字段锚点，避免其他八个并行任务移动行号后误接。

```md
## P7A · 数据去向、中文转写与系统密钥

| 文件与位置 | 用途 |
| --- | --- |
| packages/types/package.json · exports | 新增 destinations、transcription 类型出口。 |
| packages/types/src/audio.ts · AudioModelKind / AudioTranscribeLanguage / AudioRecorderBootstrap | 中文模型种类、zh 语言、国内转写状态。 |
| apps/server/src/routes/lexorder.ts · RouteOptions / registerLexorderRoutes | 注册只读数据去向 GET，沿用认证与可见范围。 |
| apps/server/src/server.ts · createRoutes / readCustomProviders 后 | 注入真实配置来源、目录、中文转写注册及同一百炼凭据读取器。 |
| apps/server/src/agent-sandbox/settings-schema.ts · DEFAULT_SANDBOX_SETTINGS | 使用发行默认值，保留已存值与组织/会话优先级。 |
| apps/app/src/react-app/domains/settings/pages/shell-view.tsx · ModelSourceSection 后 | 显示数据去向、保存目录及删除说明。 |
| apps/app/src/react-app/domains/session/surface/composer/composer.tsx · ModelBehaviorSelect 后 | 当前模型/变体去向标签及完整表。 |
| apps/desktop/electron/runtime.mjs · credentialVault / startLegalworkServer | 等待 Electron ready 后准备系统密钥并注入子进程。 |
| apps/desktop/electron/audio/model-catalog.mjs · AUDIO_MODEL_CATALOG | 合并两个中文模型。 |
| apps/desktop/electron/lexorder-model-fetch.mjs · snapshots | 注册固定版本、大小和摘要，沿用镜像/本地源。 |
| apps/desktop/electron/audio/transcription-worker.cjs · handleLoad | 使用 SenseVoice/Paraformer 的实际 sherpa 配置。 |
| apps/desktop/electron/main.mjs · recorderService / audioRecorderBootstrap | 读取国内服务状态并传输音频片段。 |
| apps/desktop/electron/audio/cloud-transcriber.mjs · isCloudTranscriptionModel | 将国内模型纳入已有录音生命周期。 |
| apps/desktop/electron/audio/recorder-service.mjs · startTranscriber / startRecording / summarizeRecording | 国内 transport，保留录音保存/取消，排除旧云总结误发。 |
| apps/app/src/react-app/domains/recorder/model-tiers.ts | 中文模型目录和说明。 |
| apps/app/src/react-app/domains/recorder/recorder-store.ts | 中文偏好、服务就绪及选择、中文 copilot 提示。 |
| apps/app/src/react-app/domains/recorder/recorder-pane.tsx / recorder-setup.tsx | 工作屏和首次设置的服务选择、当前目的地。 |
| apps/app/src/react-app/domains/settings/pages/recorder-view.tsx | 录音设置中的服务与本机模型管理。 |
| apps/app/src/react-app/domains/recorder/recording-transcript-panel.tsx | 百炼稿的片段时间说明及笔录整理提示。 |
| apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md / scripts/help-docs.mjs | 中文帮助路由与 screen inventory 登记。 |

完整接线见 INTEGRATION-P7A.md。实现新增到 lexorder 自有目录；直接修改的已有文件仅为获准追加默认值的 packages/types/src/lexorder-flags.ts。
```

## 9. 复核、实现决定与尚需集成核对的事项

完成两轮通读：第一轮逐项核实入口、存储位置、凭据来源、事件协议与上游签名；第二轮交叉复核真实域名覆盖、模型变体、回环地址、失败状态、远程文件夹、本地模型删除方式及录音出错后的保存行为。修正了 `127.example.com` 不能视为回环、服务端本机不等于客户端、模型变体地址不应遗漏、OCR 页面无本地模型删除按钮等问题。

仅运行了本轮文件的 TypeScript 5.9.3 `strict/noEmit` 与新 mjs 的 `allowJs/checkJs`。桌面两文件和来源映射使用真实共享类型；前端使用真实 React/Base UI/TanStack 与现有 UI 源文件；为隔离庞大的既有依赖，目的地检查仅对翻译函数使用按原签名抄录的声明，转写检查对既有 server API 边界使用按源码核实的声明。这些是新增模块的定向检查，**不是接线后的全仓类型检查**。旧 `audio.ts` 保持 auto/en/de 时，新转写的 `LexorderTranscribeLanguage` 扩展仍通过检查。没有运行测试、构建、安装包、实际录音、ONNX 权重下载或收费 API 调用。

本轮替项目作出的选择：

- 目的地表读取当前配置，不抓流量、不探测供应商；域名只输出 host 和 port。未知地域、SDK 运行时端点或默认变体覆盖显示待核，不按品牌或域名后缀猜测。
- 新桌面配置优先 safeStorage；旧 `.key` 原样保留。当前 vault 对环境字符串做 SHA-256，旧 raw `.key` 不能转成 hex 后冒充环境密钥。系统密钥无法恢复时保留原文件并报可读错误。
- 本地中文提供 SenseVoice 和 Paraformer 两种；百炼使用 qwen3-asr-flash，复用阶段 1B `lexorder-dashscope`。不增建第二份凭据，不把讯飞/腾讯的预留位声称为已实现。
- 百炼实时分片转写保留原文与片段范围，不伪造自动角色、词级时间戳或旧 Gemini 总结。已有文件导入仍用上游本机模型。现有云错误流程会停止当前录制并保存已录音频；不自动切换目的地或重试收费请求。
- `cn-transcript` 使用实际内置技能根，不创建个人安装技能，也不搬用旧仓的不同加密密钥格式。

旧仓只读参考为 `zaenzhang/LexOrder@c393dc3fa6dccc100f211cbc0b79e6516276eb4a`：核对了 `desktop/Lexorder-Goose-Desktop/ui/desktop/src/lexorder/businessModel.ts` 的 safeStorage 与 Linux 后端判断、`src/lib/ai/settings-contract.ts` 的 URL 校验、`src/lib/storage/crypto.ts` 的旧密钥语义、`src/server/settings/external-call-stats.ts` 的调用统计。本次已有新仓接口更适配，未复制旧数据模型或 Prisma 统计；未在旧仓找到可直接搬用的这三种语音适配。

集成后仍须在目标安装环境核对：系统密钥链首次创建/再次解锁与旧 `.key` 兼容；Windows/macOS/Linux 实际音频设备及中文识别质量；已保存百炼账户的模型权限、地域和额度；镜像及离线目录的真实可达性；所有入口接完后的包导出和安装资源。这里没有把未执行的真机工作写成已验证。
