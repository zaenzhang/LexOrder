# LW-P10B：律迹引擎 TS 侧接线

原交付仅新增叶模块。LW-INT4 已按本文接入共享入口，并同时应用 [FIXB3E](INTEGRATION-FIXB3E.md) 的可选执行配置和共用案件生命周期接点。以下代码块保留为接入合同；后续维护须保留其他包的路由、工具和长请求条件。实际验收见 INT4-REPORT.md。

## 1. 已实现的边界与目录

- 上游项目级插件导入继续负责安装、版本记录、相对命令解析和卸载。`./bin/win-x64/lexorder.exe` 由其解析为绝对路径；从实际导入记录获取连接器名称，不猜名称或维护第二份安装登记。
- 服务端 `runtime.ts` 唯一持有每案正常 stdio。先关闭临时建案连接，再开正常连接；两个不同案件有各自连接。原生 OpenCode 投影需要移除同一个引擎连接器，以免双启。插件记录本身保留。
- 第一次调用固定的有状态工具 `case.info` 时才建立案卷。查看状态、获取包清单、未知工具名或一个客户端提交的 `stateful` 字段都不会触发建案。普通透传只能使用已有绑定。
- 绑定在 `<案件目录>/.legalwork/lexorder/engine-binding.json`；引擎案卷在 `<应用数据目录>/lexorder-engine/cases/<workspaceId>/`；配置在相邻 `configs/<workspaceId>/`，可写导入目录在 `imports/<workspaceId>/`。
- 应用数据目录使用现有 `runtimeStorageDir(config)`。它来自宿主应用配置，不取进程当前目录。案卷、配置和导入目录不能放进案件材料目录。
- `host.json` 仅包含 Rust 真实支持的 HostConfig 字段。`engineCaseId`、`profileVersion`、配置指纹与可写目录说明写在外层 TS 绑定和 `configs/<workspaceId>/binding.json`，不塞进 Rust JSON。
- 首次建案调用 `case.create`，请求身份及完整载荷先落在目标目录之外。超时/断开重试先查 `request.status`，已受理请求保留原 requestId、selectionId、notAfter 和 actor。重开每条正常连接都调用 `case.info {caseId}`。
- 删除或重装包不删除绑定、案卷或材料。搬机或重新登记获得不同 workspaceId 时显示“引擎案卷不在本机”；绑定记录也能读取另一操作系统的绝对路径，但不会把该旧路径拼到当前工作目录后尝试打开。用户点击本机重建才建新案。旧绑定留历史；已有不完整本机案卷移动到 `recovery/`，不清空非空目录冒充建案目标。

本包不改变原有 TS 期限、核引或 P10W 工作屏的来源。`source: "engine"` 只写在真正的 Rust 调用返回中。

## 2. 包导出（1 行）

文件 `packages/types/package.json` 的 `exports`，在现有 `./lexorder-*` 项旁追加：

```json
"./lexorder-engine": "./src/lexorder-engine.ts"
```

本包从共享文件只导入类型；本地运行时校验写在各模块内，沿用已有 `zod`。无需给 `lexorder/schema.ts` 添加运行时 export，也不改 lockfile。

## 3. 项目级引擎包配置

从 `readInstalledCloudPlugins(config, workspace.id)` 读取项目安装记录，根据文件的 `objectType === "mcp"` 和 `opencode.jsonc#mcp.<installedName>` 解析精确连接器名。匹配该连接器的 `command[0]` 为 `lexorder` / `lexorder.exe`，且导入器给出的 `PLUGIN_ROOT` 为绝对路径。全局资料源包不由本模块接管。

安装后的原生连接器 `environment` 使用以下值。包内可用 `${PLUGIN_ROOT}`，由上游导入器展开；外部资源使用实际绝对路径。不要用 `cwd` 填补任何根目录。

| 字段 | 内容 |
| --- | --- |
| `PLUGIN_ROOT` | 上游导入器注入的实际插件根，不由包伪造。 |
| `LEXORDER_ENGINE_APP_ROOT` | 引擎所用应用资源根。 |
| `LEXORDER_ENGINE_TOOLS_ROOT` | 引擎工具资源根。 |
| `LEXORDER_ENGINE_JURISDICTIONS_ROOT` | 兼容老引擎的法域档案根。 |
| `LEXORDER_ENGINE_LIBRARY_ROOT` | Rust 引擎的资料库根。与 TS `statutes/` 格式不同，不能直接混用。 |
| `LEXORDER_ENGINE_TARGET_JSON` | 可选执行组中的真实模型目标；与 GOOSE_JSON 同时提供。包含非空 `provider`、`model` 以及布尔 `local`、`crossesBorder`，其余元数据形状见 `EngineModelTargetSchema`。provider 是实际 Goose provider ID，vendor 为独立厂商元数据。 |
| `LEXORDER_ENGINE_GOOSE_JSON` | 同组真实执行配置：executable、expectedVersionOutput、workingDirectory、timeoutSeconds，可选 extractionConcurrency；详见 INTEGRATION-FIXB3E.md §2。 |

模型目标与 Goose 执行设置是完整的可选组：同时省略仍可连接、提引、标记和导出已有结果；只提供一项或内容不完整时显示可操作的配置错误。四项资源目录仍需真实配置。这里不提供虚构模型或处理地点，元数据只展示/转交引擎；TS 侧没有新增跨境确认、供应商白名单、人工审批或摘要比对。

版本未连接时来自包记录，连接后可使用引擎实际返回的版本。SHA-256 为当前可执行文件的观测摘要；读取不到就显示未提供，不把缺字段或摘要不匹配作为使用门槛。

## 4. 连接配置的接线（每处导入 + 1 行调用）

### 4.1 `apps/server/src/legalwork-runtime-config.ts`

导入区新增：

```ts
import { projectLexorderEngineConnectors } from "./lexorder/engine/runtime.js";
```

在 `buildLegalworkRuntimeSettings` 中，保留原来的 `connectors`。紧接其赋值后、生成 `servers` 之前，追加：

```ts
const projectedConnectors = config && workspaceId
  ? await projectLexorderEngineConnectors(config, workspaceId, connectors)
  : connectors;
```

随后只将本段生成 `servers` 的两个 `connectors` 引用换为 `projectedConnectors`：

```ts
const servers = workspace ? Object.fromEntries(Object.entries(projectedConnectors).map(([name, input]) => {
  const server = nativeMcpDefinition(input);
  return [name, server.type === "local"
    ? { ...server, ...connectedMcpServer(workspace, server, Boolean(workspace.previousPath)) }
    : server];
})) : projectedConnectors;
```

保留其他包追加的连接器展开。这个投影只摘除已识别的项目引擎连接；不会删数据库记录、覆盖其他 MCP 或启停资料源包。真正启动命令由本包 `prepareEngineHostConfig` 生成：

```ts
[configuration.executable, "mcp", "--config", configPath]
```

### 4.2 `apps/server/src/mcp.ts`

热添加/恢复也必须用同一投影，避免只改生成文件仍被 `recoverSessionMcp` 再次启动。导入同一个函数，在 `runtimeMcpMapForWorkspace` 将原来的返回语句替换为：

```ts
return projectLexorderEngineConnectors(serverConfig, workspaceId, await storedMcpMapForWorkspace(serverConfig, workspaceId));
```

此投影仅用于原生执行、热添加和恢复。`storedMcpMapForWorkspace` 合并持久化 global/workspace 配置，不做过滤；`listMcp` 使用它，`listMcpDisplay` 的 owned 集合取该次保存列表。宿主连接器始终优先最新保存配置，并带 `managedBy: "lexorder-engine"`，不得从原生 watcher 的旧文档补回旧设置。配置详情显示「由律迹引擎管理」，保留编辑入口，实际状态及开关继续由 `EngineStatusSection` 展示。识别复用只读包候选读取，不进入业务队列、不启动或关闭连接。投影内部直接读取 `readRuntimeOpencodeConfig`，不回调 `runtimeMcpMapForWorkspace`，不会递归；安装和卸载继续保留原合同。

### 4.3 `apps/server/src/server.ts`

导入区新增：

```ts
import { getLexorderEngineRuntime } from "./lexorder/engine/runtime.js";
```

在 `startedServer.stop` 中，停止后台回调之后、关闭应用其他资源之前追加：

```ts
await getLexorderEngineRuntime(config).closeAll();
```

退出时等待 closeAll；插件卸载或配置变化仍由运行时同步释放旧连接。案件移除在共用 unregisterWorkspace 内先 await revokeCase；明确重新登记成功后调用 registerCase，不能依赖移除后的状态查询触发回收。详见 INTEGRATION-FIXB3E.md §3。

## 5. HTTP 路由（2 行）

文件 `apps/server/src/routes/lexorder.ts` 导入区新增：

```ts
import { registerLexorderEngineRoutes } from "../lexorder/engine/routes.js";
```

在 `registerLexorderRoutes(options)` 函数末尾，与其他 `register*Routes(options)` 并列追加：

```ts
registerLexorderEngineRoutes(options);
```

沿用现有 `listP6Workspaces` 可访问案件集合、会话案件约束、客户端权限、请求体大小限制和 `ensureWritable`。无需另建服务器、另发凭据或加确认弹窗。

| 方法 | 路由（含 `/lexorder` 前缀） | 行为 |
| --- | --- | --- |
| GET | `/workspaces/:id/engine/status` | 只读状态；不建案、不启动引擎。 |
| PUT | `/engine/settings`，`{enabled:boolean}` | 保存当前应用的开关，默认开启；关闭时收掉引擎连接。 |
| POST | `/workspaces/:id/engine/rebuild`，`{}` | 对“本机无案卷”的已有绑定执行显式重建，保留原材料及旧绑定。 |
| POST | `/workspaces/:id/engine/case`，`{}` | 固定调用有状态 `case.info`；必要时首次建案，随后返回 `{source:"engine",case,tools}`。 |
| GET | `/workspaces/:id/engine/tools` | 获取已经绑定案件的真实工具 schema，不因查目录而建案。 |
| POST | `/workspaces/:id/engine/call`，`{name,arguments}` | 透传已经绑定案件的工具，返回 `{source:"engine",result}`；不接收 `stateful`、进程命令或配置路径。 |

普通工具调用按真实 `tools/list` schema 绑定当前 `caseId`，不把不存在的字段硬塞进所有工具；异案编号不能混入当前连接。`case.create`、`case.open` 属于内部生命周期，不能通过通用工具替换已绑定案卷。其余工具仍按引擎公开合同工作，未加业务动作白名单。

## 6. 助手会话入口

### 6.1 `apps/server/src/wiki/agent-access.ts`

在 `workspaceToolPath` 内已有 `if (lexorder)` 块中，紧接 `const route = lexorder[2];` 加入以下分支，再保留原有 `const allowed = ...` 及所有其他包分支：

```ts
if (/^engine\/(?:status|tools)$/.test(route)) {
  return method === "GET" ? decodeURIComponent(lexorder[1]) : null;
}
if (/^engine\/(?:case|call)$/.test(route)) {
  return method === "POST" ? decodeURIComponent(lexorder[1]) : null;
}
```

开关和本机重建由设置界面使用现有客户端权限，不额外暴露成助手跨案件操作。

### 6.2 `apps/server/src/opencode-plugins/lexorder-tools.ts`

现有 `z`、`nativeTool`、`request`、`casePath` 和 `toolResult` 均复用。在 `ctx.tool.transform(editor => { ... })` 中追加三个完整工具块：

```ts
editor.add(nativeTool(ctx, {
  name: "lexorder_engine_status",
  description: "读取当前案件的律迹引擎安装、配置、连接和实际查询状态；此操作不会创建引擎案卷。",
  schema: z.strictObject({}),
  permission: "domain",
  execute: (_input, context) => toolResult(async () =>
    request("GET", await casePath(context) + "/engine/status", undefined, context)),
}));
editor.add(nativeTool(ctx, {
  name: "lexorder_engine_case",
  description: "使用当前案件的律迹引擎。首次调用时建立独立引擎案卷；读取并核对案件编号，返回引擎实际提供的工具及参数。仅在需要使用本案引擎时调用。",
  schema: z.strictObject({}),
  permission: "domain",
  execute: (_input, context) => toolResult(async () =>
    request("POST", await casePath(context) + "/engine/case", {}, context, 180_000)),
}));
editor.add(nativeTool(ctx, {
  name: "lexorder_engine_call",
  description: "调用 lexorder_engine_case 返回的当前案件引擎工具。按返回的 inputSchema 提供参数；案件编号由宿主绑定。结果来源为 Rust 引擎，失败时保留原错误，不能把 TS 结果冒充引擎结果。",
  schema: z.strictObject({
    name: z.string().regex(/^[A-Za-z0-9_.-]{1,128}$/),
    arguments: z.record(z.string(), z.json()).default({}),
  }),
  permission: "domain",
  execute: (value, context) => toolResult(async () =>
    request("POST", await casePath(context) + "/engine/call", value, context, 180_000)),
}));
```

这里没有猜 Rust 工具名。首次固定 `case.info` 是任务要求的案件身份读取；后续工具与 schema 来自真实连接。旧引擎尚未建立案卷时仅有建案模式的少量工具，不能假装存在完整无状态 MCP 目录。

## 7. 阶段 5 包状态页

### 7.1 客户端等待时间

在 `apps/app/src/app/lib/legalwork-server.ts` 现有 `lexorder` 的 `requestJson` 选项中，紧接 `...options` 后插入引擎路径的等待时间。保留 P7BO 已有长任务正则和 `timeoutMs: 0` 分支；完整局部代码如下：

```ts
lexorder: <T = unknown>(path: string, options: { method?: "GET" | "POST" | "PUT"; body?: unknown; signal?: AbortSignal } = {}) =>
  requestJson<T>(baseUrl, "/lexorder" + path, {
    token,
    hostToken,
    ...options,
    ...(/^\/workspaces\/[^/]+\/engine\/(?:case|call|rebuild)$/.test(path)
      ? { timeoutMs: 180_000 }
      : {}),
    ...(path === "/ledger/import" || /^\/workspaces\/[^/]+\/(?:chronology(?:\/.*)?|evidence\/export|redaction\/(?:preview|apply|restore))$/.test(path)
      ? { timeoutMs: 0 }
      : {}),
  }),
```

首次建案和本机重建可能需要等待 Windows 启动引擎。该分支使设置页的重建请求与上文助手入口同样等待最多 180 秒。`saveEngineSettings` 单独传递 `timeoutMs: 180_000`，允许关闭连接与回收完成。状态查询继续使用原有短等待，但 `readStatus` 已绕开单案业务队列：只读安装、设置、绑定并同步采集匹配身份的活跃连接，不调用 synchronize/release。快照带 busy/observedAt；配置身份变化不会继承旧连接、查询或 failure。撤销/关闭仍用 generation/stopRevision 校验，业务生命周期继续负责回收。

### 7.2 专用引擎状态区块

文件 `apps/app/src/lexorder/packs-section.tsx` 添加：

```tsx
import { EngineStatusSection } from "./engine-status";
import { engineStatusQueryKey, getEngineStatus } from "./engine-client";
```

在 `PacksSection` 中原有包查询之后添加；现有 `useQuery` 继续复用：

```tsx
const engine = useQuery({
  queryKey: engineStatusQueryKey(client, workspaceId),
  queryFn: ({ signal }) => getEngineStatus(client, workspaceId, signal),
  refetchInterval: 5_000,
});
const enginePluginId = engine.data?.installation?.pluginId;
```

把当前 `packs` 过滤表达式末尾再接一层精确过滤：

```tsx
.filter(pack => pack.pluginId !== enginePluginId)
```

这是为了让被服务端接管的引擎包只呈现专用状态；否则通用 MCP 行的“待配置”会与真实 runtime 行冲突。不要以名称包含 `engine` 或显示名称过滤其他包。

将原有返回的 `<LayoutSection>...</LayoutSection>` 外包 Fragment，在原组结束后加入专用区块。下面是当前 `main` 对应的完整返回块；若集成时原内容已经变化，保留其新内容，仅应用外层 Fragment 和最后的引擎区块：

```tsx
return <>
  <LayoutSection>
    <LayoutSectionHeader><LayoutSectionTitle>{t("lexorder.packs_title")}</LayoutSectionTitle></LayoutSectionHeader>
    {query.isPending && <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>}
    {query.isError && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
      {t("lexorder.packs_load_error")}
      <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>{t("common.refresh")}</Button>
    </div>}
    {query.isSuccess && !packs.length && <p role="status" className="text-sm text-muted-foreground">{t("lexorder.packs_empty")}</p>}
    {packs.map(pack => {
      const version = pack.provenance?.version ?? pack.history?.at(-1)?.version;
      const status = statusOf(pack, { connectorStatuses, successfulQueries });
      return <LayoutSectionItem key={pack.pluginId}>
        <LayoutSectionItemHeader>
          <LayoutSectionItemTitle>{pack.displayName ?? pack.name}</LayoutSectionItemTitle>
          {version && <LayoutSectionItemDescription>{t("lexorder.packs_version", { version })}</LayoutSectionItemDescription>}
          <LayoutSectionItemHeaderActions>
            <Badge variant="outline">{t(`lexorder.packs_status.${status}`)}</Badge>
          </LayoutSectionItemHeaderActions>
        </LayoutSectionItemHeader>
      </LayoutSectionItem>;
    })}
  </LayoutSection>
  <EngineStatusSection key={workspaceId} client={client} workspaceId={workspaceId} />
</>;
```

真正新增的渲染只有 `EngineStatusSection` 一行。其查询与外层使用同一个缓存键；键包含服务器、凭据范围和 workspaceId。LW-INT8/B5-02 保留有时间标识的已知快照；刷新错误不丢弃已知开关，也不让专用引擎包重新混入通用状态行。忙态和本机重建期间仍可关闭；读取失败且旧快照为关闭或没有快照时提供独立关闭入口。旧状态明确标识，刷新失败或忙碌时不据旧绑定发起本机重建。

原叶组件的状态说明沿用中文；LW-INT4 将引擎标题、开关、重建和刷新入口接入 zh/en/de 六个 lexorder.engine 词条。组件继续复用 `Badge`、`Button`、`Switch`、`LayoutSection` 和现有 `--lw-*` 变量。

状态证据同时绑定 workspaceId、配置指纹和每次 stdio 重启的新 connectionId。`server/discover`、`tools/list`、`case.info`、建案与恢复请求均不算实际业务查询。更换包/配置、断开、失败或重连不能继承旧的查询成功标记。

## 8. 帮助与注册记录

本仓库 `scripts/help-docs.mjs` 的 `helpDocFiles()` 已扫描整个 `docs/user-guide-zh/`，新 `engine.md` 会随原流程打包，不要重写扫描器。

在 `docs/user-guide/index.md` 的 `Find the right topic` 两列表格中，紧接中文工具帮助附近追加一行：

```md
| 律迹引擎如何安装、查看状态、搬机和重建？ | [律迹引擎](engine.md) |
```

帮助索引使用 `engine.md`，与 `helpDocFiles()` 将两种语言文档合并到同一 `references/` 目录的现有方式一致。

在 `docs/user-guide/screens.md` 的 Settings 表格追加一个同结构条目，实际页面仍是已有的设置页，不另建路由：

```md
| 设置 → 自定义 → Lexorder 包 → 律迹引擎 | 安装、配置、连接、查询状态；开关及本机重建 | [使用律迹引擎](engine.md) |
```

在 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 现有 `Question / Read` 两列表格中追加一行：

```md
| 律迹引擎、插件状态、案卷搬机、本机重建 | [engine.md](references/engine.md) |
```

在 `docs/lexorder/registration-points.md` 增加本包小节，列出本次实际接线行号：

```md
## LW-P10B · 引擎 TS 宿主

| 既有文件 | 接线用途 |
| --- | --- |
| packages/types/package.json | lexorder-engine 类型出口。 |
| apps/server/src/legalwork-runtime-config.ts | 最终 MCP 配置投影交接每案引擎连接。 |
| apps/server/src/mcp.ts | 热添加/恢复使用同一连接投影。 |
| apps/server/src/routes/lexorder.ts | registerLexorderEngineRoutes(options)。 |
| apps/server/src/server.ts | 退出时 await runtime.closeAll()。 |
| apps/server/src/wiki/agent-access.ts | 当前案件的引擎状态/案件/工具路由。 |
| apps/server/src/opencode-plugins/lexorder-tools.ts | 引擎状态、案件信息、真实工具调用三入口。 |
| apps/app/src/app/lib/legalwork-server.ts | 引擎 case、call、rebuild 请求等待 180 秒，保留其他长任务配置。 |
| apps/app/src/lexorder/packs-section.tsx | 专用引擎状态行及精确去重。 |
| docs/user-guide/index.md、screens.md、legalwork-help/SKILL.md | 中文帮助入口与主题映射。 |
```

本轮没有运行帮助生成器、比较脚本、样本、测试或任何构建。集成者遵循届时任务的检查范围；不能把本包未运行的样机验收填为已通过。

## 9. 对照脚本与 Windows 样机

详见 [engine-compare.md](../engine-compare.md) 与 [engine-prototype.md](../engine-prototype.md)。对照脚本读取 P10S 每个样本的 `expected.json`；缺失类别明确跳过。Rust 侧没有独立期限纯查询 CLI，因此内嵌完整临时 Cargo 适配器源代码，调用真实 `lexorder-jurisdiction` 纯函数；生成、构建、对照都留给后续明确执行。本轮未运行。

默认期限口径是同规则、同日历的算法对照，另可使用各自原始档案。不能把输入日历对齐称为 Rust 原档案自带 2027 数据。条号使用真实提引器的条、后缀、款、项投影，能力缺失保留为分歧。

样机清单留空记录两案件隔离、启动与首查询时间、峰值/空闲内存、重开、搬机、重建、卸载/重装和其他功能。Windows x64 可执行包及干净机实测不属于本包。

## 10. 核对过的来源与实现决定

已核对本仓库的 registration-points、P2/P4/P5/P5C/P6 接线文档、插件导入/检查/安装代码、运行时 MCP 配置、案件信息/法域 store、JSON 原子存储及文件写锁、现有包状态页和共享类型。

老仓库 `zaenzhang/LexOrder` / `lexorder/electron-main`：

- `crates/lexorder/src/main.rs`：真实 CLI 为 `lexorder mcp --config`；没有 `case init` 或 `deadline.calculate` CLI。
- `crates/lexorder-mcp/src/config.rs`：HostConfig 字段、绝对根目录、案卷外配置、64 KiB 限制。
- `crates/lexorder-mcp/src/creation.rs`、`crates/lexorder-core/src/creation.rs`、`crates/lexorder-vault/src/creation.rs`：建案、请求身份、120 秒有效期与恢复。
- `crates/lexorder-mcp/src/app.rs`、`tools.rs`、`server.rs`：`case.info` 参数、CASE_MISMATCH 与真实结构化工具返回。
- `ui/desktop/src/lexorder/engineProtocol.ts`、`engineStdio.ts` 和 `crates/lexorder-mcp/src/plugin_protocol.rs`：本机协议 `2026-07-28`，首发 `server/discover`，逐请求 inline `_meta`，完整结果 `resultType: "complete"`；不是旧版 initialize 握手。
- `crates/lexorder-jurisdiction/src/{catalog,periods,citation,statute_ref,case_number}.rs`：比较脚本真实纯函数与结果字段。

替用户做的决定：绑定与配置分离；上游导入、服务端唯一连接；按真实已有法域/案件字段建案（未设主法域时此国内版使用 cn-mainland，不反写案件法域）；案件内部编号优先取现有 internalNumber；不确定建案先恢复；迁移时只操作当前宿主推导的新目录；配置与版本变化使状态证据失效；不开新端口、不新增生产依赖、不运行测试或对照。

提交前已读取 P10S 的实际 `schemaVersion: 1` 样本：按 `adapter` 分派，解包 `input.request`；证据类只取独立的 `citationRequest` 和 `expected.citeCheck`，短信业务明确跳过。保留样本 `draft`、依据链接、人工核对项和已知限制。没有运行这些样本。

仍需后续核实：P10E 的草稿档案和宿主动作支持以其实际提交为准；P10S 后续若改变容器结构，仅适配读取层，不改预期消除分歧；Windows 包资源布局和模型目标需发布者按真实路径配置；实际内存与性能均待样机填写。

## 11. 本包复核与检查范围

已按类型、导入、状态迁移和真实旧引擎协议通读两轮，并由独立复核交叉检查 Rust 合同、请求恢复与连接所有权。共享入口的代码块按更新后的 `main` 原生签名核对，提交时仅添加本包文件。

本包的定向检查使用 `tsc --noEmit`：服务端采用 `strict` + `NodeNext`，前端采用 `strict` + `Bundler` + React JSX；共享类型同时纳入。检查保留本包源码原样，以及真实的 schema、JSON store、文件锁和 UI 组件。当前下载的是按需源码快照，因此大型上游模块的无关依赖边界以实际源码抽取的精确接口声明接入，包括完整 `ServerConfig` / `CloudImportedPlugin`、实际 `@opencode/schema` 的运行时配置、客户端泛型和请求方法。没有用 `any` 替代本包接口。这是定向检查，不是整个仓库或完成接线后的构建验证。

比较脚本仅以 `allowJs` / `noEmit` / `checkJs: false` 做语法检查；不把它称为 JS 全语义类型检查。所有检查准备均位于临时工作目录，依赖安装关闭生命周期脚本，未改仓库清单或 lockfile。

最后一次在全部源码冻结后更新了 61 份真实源码/边界的检查快照，结果如下：

| 检查 | 结果 |
| --- | --- |
| 服务端本包 6 个模块及共享类型，strict / NodeNext / noEmit | 通过，退出 0。 |
| 前端本包 client / 状态组件及共享类型，strict / Bundler / JSX / noEmit | 通过，退出 0。 |
| engine-compare.mjs 的 noEmit 语法检查 | 通过，退出 0。 |

本轮未运行任何测试（含单测）、引擎进程、对照脚本、样本 runner、适配器生成、Cargo、帮助生成器、应用构建或 Windows 样机验收。
