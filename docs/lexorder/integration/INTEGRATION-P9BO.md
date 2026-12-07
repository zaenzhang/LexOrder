# LW-P9B-OA 集成说明：律所 OA 通用适配层

本包按 `docs/lexorder/dispatch/batch3/full-P9BO.md` 交付独立新增文件。共享路由注册、设置入口、语言表、构建脚本和帮助索引尚需集成者按下文接入；本包未修改这些共享文件。

接点已对照 `zaenzhang/Lexorder-lw` 的 `main@9b9f02b9bbf3c46f135dbce1ffd9ab554a68a0b8` 读取。并行集成会移动行号，下文使用函数和邻接代码定位。只追加本包接线，保留 LW-INT2 及其他包已加入的代码。

## 1. 新增文件与职责

| 文件 | 职责 |
| --- | --- |
| `packages/types/src/lexorder-oa.ts` | OA 设置、映射、同步摘要、冲突、待关联和写入请求的共享 schema；案件字段复用既有 Matter schema。 |
| `apps/server/src/lexorder/oa/schema.ts` | 服务器运行时 schema 的独立打包边界。 |
| `apps/server/src/lexorder/oa/settings.ts` | 私有设置、凭据不回显、配置 revision、同服务端点解析及已有只读／迁移状态检查。 |
| `apps/server/src/lexorder/oa/mapping.ts` | 内置／自定义映射读取、路径及枚举校验、拉取解码与推送编码。 |
| `apps/server/src/lexorder/oa/mappings/generic-rest.json` | 通用 JSON REST 映射及可选游标分页。 |
| `apps/server/src/lexorder/oa/mappings/csv-like.json` | 中文列名 JSON 表格映射。 |
| `apps/server/src/lexorder/oa/transport.ts` | Bearer、Basic、自定义头、HMAC、超时取消、有限响应读取及可重试错误分类。 |
| `apps/server/src/lexorder/oa/store.ts` | 连接范围隔离、关联与三方合并基值、待推送队列、冲突及最近 20 条摘要。 |
| `apps/server/src/lexorder/oa/merge.ts` | 字段级三方比较、双方冲突值和规范案件字段合并。 |
| `apps/server/src/lexorder/oa/adapter.ts` | 手动及自动推送、全清单预检查、拉取合并、案件关联、冲突处理和持久化重试。 |
| `apps/server/src/lexorder/oa/scheduler.ts` | 复用上游分钟回调与 `nextOccurrence`，不新建轮询计时器。 |
| `apps/server/src/lexorder/oa/routes.ts` | 统一 OA HTTP 路由注册函数，复用现有 host／owner 设置权限。 |
| `apps/server/src/lexorder/oa/destinations.ts` | 只读投影 OA 推送与拉取的数据去向条目。 |
| `apps/app/src/lexorder/oa/client.ts` | 复用 `LegalworkServerClient.lexorder`，并用共享 schema 校验响应。 |
| `apps/app/src/lexorder/oa/oa-settings.tsx` | 中文配置、手动同步、冲突双方值、待关联及最近 20 条记录。 |
| `apps/server/src/lexorder/oa/tsconfig.typecheck.json` | 服务端本包与共享合同的严格定向类型检查入口。 |
| `apps/app/src/lexorder/oa/tsconfig.typecheck.json` | 前端本包与共享合同的严格定向类型检查入口。 |
| `docs/user-guide-zh/20-oa.md` | 实际操作步骤、故障处理、两组虚构 JSON 样例、映射和 HMAC 附录。 |
| 本文 | 共享文件的完整接线位置与代码。 |

## 2. 类型导出与安装版资源

### 2.1 `packages/types/package.json`

在 `exports` 对象中已有 `./lexorder-*` 项旁新增以下一项；保留其他导出。

```json
"./lexorder-oa": "./src/lexorder-oa.ts"
```

不需要把 OA schema 加到 `packages/types/src/index.ts` 或既有 `apps/server/src/lexorder/schema.ts`。新服务器模块从自己的 `./schema.js` 边界读取 OA 运行时 schema，案件 schema 继续复用已有 `../schema.js`。

### 2.2 `apps/server/package.json`

在 `scripts` 中新增下面完整条目。命令的工作目录为 `apps/server`，与现有 `build` 一致；使用 Node 文件复制，兼容 Windows 与 Linux。

```json
"build:lexorder-oa": "bun build src/lexorder/oa/schema.ts --outfile dist/lexorder/oa/schema.js --target node --format esm --external zod && node --input-type=module -e \"import { mkdir, copyFile } from 'node:fs/promises'; const target = 'dist/lexorder/oa/mappings'; await mkdir(target, { recursive: true }); for (const name of ['generic-rest.json', 'csv-like.json']) await copyFile('src/lexorder/oa/mappings/' + name, target + '/' + name);\""
```

在**当前** `scripts.build` 字符串末尾追加这一段，不要用旧版长字符串覆盖其他包刚增加的构建步骤：

```text
 && pnpm run build:lexorder-oa
```

本包的普通 `.ts` 模块仍由已有 `tsc -p tsconfig.json` 编译。末尾新增步骤把 OA schema 的共享 TypeScript 依赖内联为安装版可用的 JavaScript，并显式保证下面两份静态 JSON 位于 `mapping.js` 的相对导入位置：

```text
dist/lexorder/oa/schema.js
dist/lexorder/oa/mappings/generic-rest.json
dist/lexorder/oa/mappings/csv-like.json
```

现有服务器 `files` 已包含整个 `dist`，无需另改 Electron 主进程或包清单。不要把运行时用户的 `oa-settings.json`、`oa-state-*.json` 或自定义映射配置目录加入发行资源。

以上是后续构建登记，本轮没有执行构建命令。

## 3. 服务端唯一实例、路由和分钟调度

所有接线位于 `apps/server/src/server.ts`。不要在路由和定时回调中分别创建 adapter。

### 3.1 导入

在现有 `createLexorderDailyCheck` 等律迹导入附近增加：

```ts
import { createOaAdapter } from "./lexorder/oa/adapter.js";
import { createOaMinuteChecker } from "./lexorder/oa/scheduler.js";
import { registerLexorderOaRoutes } from "./lexorder/oa/routes.js";
import { readOaDestinations } from "./lexorder/oa/destinations.js";
```

`announceSyncChange` 已从 `./app-sync-events.js` 导入，不重复导入。当前 `ReloadEventStore` 使用 `recordDebounced`，没有 `publish` 方法；本包不编造新的刷新 API。

### 3.2 创建唯一 adapter 与 checker

在 `startServer` 中，现有：

```ts
  const checkLexorder = createLexorderDailyCheck(config, {
    listWorkspaces: () => p6MatterWorkspaces(config, wikiStore, { type: "host", scope: "owner" }),
    yuandianApiKey: async () => (await readP6Settings(config)).yuandianApiKey || process.env.YUANDIAN_API_KEY,
    expressOptions: () => p6ExpressOptions(config),
  });
```

之后、`const routes = createRoutes(...)` 之前，插入完整代码：

```ts
  const oaAdapter = createOaAdapter({
    config,
    listWorkspaces: () => p6MatterWorkspaces(config, wikiStore, { type: "host", scope: "owner" }),
    onMatterChanged: () => {
      restartReloadWatchers();
      announceSyncChange(config, "projects");
    },
  });
  const checkOa = createOaMinuteChecker(config, {
    readSchedule: () => oaAdapter.readSchedule(),
    pull: signal => oaAdapter.pull(signal, "scheduled"),
    pushChanges: signal => oaAdapter.pushChanges(signal),
  });
```

这些变量在该作用域均已存在：`config`、`wikiStore`、`restartReloadWatchers`。`p6MatterWorkspaces` 会复用已有案件可见性与元数据根解析，排除 Wiki、主助手及计时专用工作区。每次同步重新解析，不捕获启动时工作区数组，不接收 OA 返回的本机路径。

`oaAdapter.readSchedule()` 只返回 `revision`、`enabled`、`pullEnabled`、`intervalMinutes` 四项，正好匹配 scheduler 的严格 schema；不要改成返回整个含凭据的设置对象。

### 3.3 注册 HTTP 路由

在同一 `startServer` 作用域，紧跟现有 `const routes = createRoutes(...);` 后、`await assistantRuntime.register(routes, ...)` 前插入：

```ts
  registerLexorderOaRoutes({
    routes,
    config,
    adapter: oaAdapter,
    jsonResponse,
    readJsonBodyLimited,
    requireClientScope,
    ensureWritable,
  });
```

`jsonResponse`、`readJsonBodyLimited`、`requireClientScope`、`ensureWritable` 都是此文件已有函数。`createRoutes` 本身是另一函数作用域，本方案不向其内部引用 `oaAdapter`，也不修改它的长参数列表。

因此**无需改 `apps/server/src/routes/lexorder.ts`**；OA 的独立注册函数已经完整登记以下路径。也不向 `opencode-plugins/lexorder-tools.ts` 注册凭据或自动同步工具。

### 3.4 接入现有分钟回调

找到当前唯一的 `scheduledRunner.start(async signal => { ... })`。在其 `Promise.allSettled([ ... ])` 数组末尾追加这一项：

```ts
        checkOa(signal),
```

原来的 `checkScheduledWorkday(...)`、`checkLexorder(signal)`，以及其他包可能接入的 `checkLexorderAndNotify(signal)` 等项均保留。不要第二次调用 `scheduledRunner.start`，不要新增 `setInterval`，不要把 OA 拉取登记成会创建聊天或调用模型的 ScheduledTask。

OA checker 会启动带完整 `catch/finally` 管理的后台工作后返回，不等待整批 HTTP 请求，从而不占用其他私有分钟任务的下一次调度；checker 自身的 `running` 标记保证同一 OA 批次不会重叠。后台工作一直使用 runner 提供的 `AbortSignal`。已有 `backgroundStops` 在停服时调用 runner 的 stop，信号会取消在途 OA 请求，无需再创建第二个停止计时器。

### 3.5 调度状态与恢复语义

- 下一次拉取时间通过既有 `scheduled-tasks/schedule.ts` 的 `nextOccurrence` 计算，持久化到 `oa-schedule-state.json`。
- 首次启用、恢复启用或配置 revision／间隔变化后，在下一次分钟检查应用新配置，并重新设定拉取锚点。
- 先在文件锁内 claim 下一次时间，再释放锁发 HTTP。停机期间多个错过周期合并为一次当前检查；claim 后、HTTP 前崩溃可能把该次拉取延后到下一周期。
- 推送与拉取各自处理失败。失败不会永久卡住 `running`；只读、案件存储迁移或关闭取消时跳过。
- 状态损坏时返回固定中文错误，不清空关联、冲突或队列重发。
- 文件锁沿用现有单服务进程约定，不宣称多个进程共用配置目录可以分布式去重，也不宣称跨服务 exactly-once。

## 4. 数据去向条目

OA 使用已有 `connector` 分类，不新增共享枚举、不修改 `apps/server/src/lexorder/destinations.ts`。

在 `apps/server/src/server.ts` 的 `createRoutes` 内，找到 `p7aReadDestinations` 中的 `readDestinations({ ... })` 参数。当前已有：

```ts
      readConnectors: connectorTargets,
```

替换为：

```ts
      readConnectors: async () => [
        ...await connectorTargets(),
        ...await readOaDestinations(config),
      ],
```

若其他包已把该回调扩展成数组，在原数组中只追加 `...await readOaDestinations(config)`，保留其他来源。

`readOaDestinations` 只读本地设置，不探测网络。其推送、拉取条目分别使用 `lexorder-oa:push`、`lexorder-oa:pull`，展示 URL 的 origin 和字段类别，不展示用户名、密码、令牌、路径、查询串或签名值，也不由域名推断服务器地域。设置无法读取时返回 OA `unknown` 条目，不隐藏其他连接器。

拉取条目应如实表明：关闭定时拉取后，手动拉取及推送前的远端核对仍会请求 OA 清单。设置页同时展示保存后的地址。数据去向仅展示，不加确认弹窗、审批或白名单。

## 5. 设置页入口与三语言标题

### 5.1 `apps/app/src/react-app/domains/settings/pages/shell-view.tsx`

在 `MatterWatchSettings` import 后增加：

```tsx
import { OaSettings } from "@/lexorder/oa/oa-settings";
```

在 `ShellCustomizationView` 的 `<LayoutStack>` 内，现有 `{client && <MatterWatchSettings client={client} />}` 后、`<ProjectDefaultsSection client={client} />` 前插入：

```tsx
      {client && <OaSettings client={client} />}
```

入口为**设置 → 自定义 → 律所 OA**。`client?: LegalworkServerClient | null` 已由此页接收；无需新增 SettingsTab、顶层路由或传参。组件自带标题与分组，不再套重复标题。

### 5.2 i18n 登记

业务表单、状态、冲突和同步历史按本轮要求使用中文。统一入口标题与描述时，将下面三组条目同时接入，再替换组件标题的 `t()` 调用。

`apps/app/src/i18n/locales/zh.ts`：在 `export default {` 内已有 `lexorder.*` 条目旁插入：

```ts
  "lexorder.oa.title": "律所 OA",
  "lexorder.oa.description": "把案件信息与律所办公系统同步。字段冲突保留双方值，由你选择如何处理。",
```

`apps/app/src/i18n/locales/en.ts`：在 `export default {` 内插入：

```ts
  "lexorder.oa.title": "Firm OA",
  "lexorder.oa.description": "Sync matter details with your firm's office system. Field conflicts retain both values so you can choose how to resolve them.",
```

`apps/app/src/i18n/locales/de.ts`：在 `const de = {` 内插入：

```ts
  "lexorder.oa.title": "Kanzlei-OA",
  "lexorder.oa.description": "Synchronisieren Sie Aktendaten mit dem Bürosystem Ihrer Kanzlei. Bei Feldkonflikten bleiben beide Werte erhalten, damit Sie die Übernahme auswählen können.",
```

然后在本包 `apps/app/src/lexorder/oa/oa-settings.tsx` 的 import 区新增：

```tsx
import { t } from "@/i18n";
```

将 `Settings` 内标题区的两行替换为以下两行，保留后续刷新按钮及布局：

```tsx
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id={titleId} className="font-medium">{t("lexorder.oa.title")}</h2>
      <p className={mutedClass}>{t("lexorder.oa.description")}</p></div>
```

本包未接统一词条时，组件已有完整中文标题，不会显示未登记的 key。不得只替换 `t()` 而漏掉语言条目。

## 6. 帮助索引、屏幕清单和注册记录

### 6.1 `docs/user-guide/index.md`

在 `Find the right topic` 表中现有大陆工具行之后插入：

```md
| How do I connect a firm's OA system, sync matters or resolve field conflicts? | [Mainland matter tools](lexorder-mainland.md) |
```

### 6.2 `docs/user-guide/lexorder-mainland.md`

在 `Entry / Operation / Detailed Chinese guide` 表尾插入：

```md
| Settings → Customization → Firm OA | Configure the OA address, authentication and mapping; push one matter, pull the OA list, associate unmatched matters and resolve field conflicts. | [OA setup and sync](20-oa.md) |
```

中文正本是 `docs/user-guide-zh/20-oa.md`。上游帮助打包器会将两套手册平铺到同一 `references/` 目录，现有其他中文工具手册也采用上面的链接方式。

### 6.3 `docs/user-guide/screens.md`

在 `Settings` 表中现有 `Customization > Lexorder research, packs and watch settings` 行之后插入：

```md
| Customization > Firm OA | Where do I set the OA endpoint, authentication and field mapping, run a sync, associate matters and inspect conflicts or the latest 20 sync records? | [Mainland matter tools](lexorder-mainland.md) |
```

### 6.4 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md`

在问题路由表中，现有“案件台账、今日事项与案件动态”行后插入：

```md
| 律所 OA、办公系统连接、案件同步、字段映射、待关联案件或同步冲突 | [20-oa.md](references/20-oa.md) |
```

此处只登记用户帮助路由，不增加代理读取凭据或执行全所同步的工具权限。

### 6.5 `scripts/help-docs.mjs` 与 `docs/user-guide/screens.json`

`screens.json` 是生成文件。在 `scripts/help-docs.mjs` 的 `generateHelpScreens()` 返回对象的 `panels` 数组中，现有 `id: "lexorder-watch-settings"` 项后插入完整项：

```js
      {
        id: "lexorder-oa-settings",
        guide: "lexorder-mainland.md",
        source: "apps/app/src/lexorder/oa/oa-settings.tsx",
      },
```

OA 是现有 Customization 页面中的 panel，不是新的顶层 SettingsTab，无需修改 `settingGuides` 或 `routeGuides`。`helpDocFiles()` 已枚举 `docs/user-guide-zh/*.md`，无需给 `20-oa.md` 另外注册复制规则。

后续正式文档打包阶段执行以下既有命令，并提交生成的 `docs/user-guide/screens.json`。本轮受“只做本包类型检查、不跑生成和构建”的范围约束，未执行这些命令：

```sh
pnpm docs:generate
pnpm docs:check
```

### 6.6 `docs/lexorder/registration-points.md`

在文件末尾追加以下完整小节：

```md
## LW-P9B-OA · 律所 OA 通用适配层

| 文件与位置 | 变化 | 用途 |
| --- | --- | --- |
| `packages/types/package.json` 的 `exports` | 新增 `./lexorder-oa` | 共享 OA 设置、映射和同步合同。 |
| `apps/server/package.json` 的 `scripts` | 追加 `build:lexorder-oa` | 打包 OA schema 并复制两份映射 JSON 到 dist。 |
| `apps/server/src/server.ts` 的 `startServer` | 唯一 adapter、独立路由及 `ScheduledTaskRunner.start(onMinute)` 回调 | 手动及自动同步复用同一串行状态，沿用当前案件可见性。 |
| `apps/server/src/server.ts` 的 `p7aReadDestinations` | `readConnectors` 合并 OA 投影 | 仅展示 OA 目的域名和发送字段类别。 |
| `apps/app/src/react-app/domains/settings/pages/shell-view.tsx` | 挂载 `OaSettings` | 设置 → 自定义 → 律所 OA。 |
| `apps/app/src/i18n/locales/zh.ts`、`en.ts`、`de.ts` | 两个入口词条 | 统一 OA 标题与描述。 |
| `docs/user-guide/index.md`、`lexorder-mainland.md`、`screens.md` | 帮助入口 | 指向中文 OA 操作指南。 |
| `scripts/help-docs.mjs`、`docs/user-guide/screens.json`、`legalwork-help/SKILL.md` | panel 清单、生成结果与问题路由 | 随安装版分发 OA 帮助。 |

服务、界面、共享合同、两份映射及 `docs/user-guide-zh/20-oa.md` 为本包新增。接线、行为边界和验证记录见 [INTEGRATION-P9BO.md](integration/INTEGRATION-P9BO.md)。
```

## 7. HTTP 合同

所有路径以 `/lexorder/oa/` 开头，均复用已有 `host-token` 和 owner 设置边界；GET 返回 `Cache-Control: no-store`，写入同样禁止缓存。没有新增审批流程。手动请求使用 HTTP 请求的取消信号，定时请求使用 runner 的信号。

| 方法与路径 | 输入 | 返回 |
| --- | --- | --- |
| `GET settings` | 无 | `OaSettingsView`，只含凭据已配置标记，不含密钥值。 |
| `PUT settings` | `OaSettingsInput`，包含 `expectedRevision` | 新 revision 的 `OaSettingsView`。由 adapter 的 `saveWithBaseline` 入口保存。 |
| `GET mappings` | 无 | `{ mappings: OaMappingInfo[] }`。 |
| `GET history` | 无 | `{ records: OaSyncRecord[] }`，最多 20 条，新记录在前。 |
| `GET conflicts` | 无 | `{ conflicts: OaConflict[] }`，当前连接范围内的待处理及保留的已处理冲突。 |
| `GET unmatched` | 无 | `{ records: OaUnmatched[] }`。 |
| `POST push` | `{ workspaceId }` | `{ record: OaSyncRecord }`；先完整核对 OA 清单，再推送。 |
| `POST pull` | `{}` | `{ record: OaSyncRecord }`；拉取完整清单并按字段合并。 |
| `POST bind` | `{ remoteId, workspaceId }` | `{ record: OaSyncRecord }`；关联保留的 OA 记录并合并。 |
| `POST conflicts/:id/resolve` | `{ expectedRevision, choice: "local" \| "remote" }` | `{ conflict: OaConflict }`。 |

请求体上限 32 KB。前端写操作不自动重试 HTTP mutation，由服务器按业务操作维护重试和幂等。同步失败通常表现为返回摘要中的 `status`，页面不能把单纯 HTTP 2xx 当作远端同步成功。

配置更新冲突、同步期间配置变化、案件目录变化、冲突现值变化均返回中文 409 错误。请求体或映射格式问题返回 400；远端结构错误返回可记录的 OA 错误。不要把未经筛选的远端响应或凭据字符串写入日志。

## 8. 已落实的实现决定

### 8.1 案件与映射

复用 `matter/store.ts`、`MatterFactsSchema`、`MatterFactsPatchSchema` 和台账的编号归一规则。合并与人工解决冲突时，在既有 `matter-facts.json` 的同一文件锁内读取当前值、校验、写入；不在持锁时调用会再次取得同一锁的 `writeMatterFacts`。

OA 编号关联、基值、冲突及队列放在服务端 OA 独立状态文件，不写进严格的案件事实 schema。首次相同或本地空字段可以建立基值；不同非空字段保留双方值。后续只远端改变且本地未变时合并远端；双方不同改动保留冲突。`null`／字段缺失不清空本地，显式空字符串或空当事人数组按清空值参与同样比较。

未关联记录按案号和内部编号的唯一交集匹配；重复、矛盾、不可访问或无匹配均保留待关联。不会把远端数据当作本机路径，也不会自动创建案件目录。用户先创建普通案件，再在设置页关联。

自定义映射位于服务配置目录下 `lexorder/oa-mappings/<id>.json`，添加一份有效映射即可发现。字段只支持安全的点分隔对象路径；没有脚本、表达式、数组选择器或任意代码执行。`csv-like` 是中文列名 JSON，并非原始 CSV 文件解析器。

### 8.2 基线、连接范围与重试

路由保存必须调用 `oaAdapter.saveSettings`。该入口在保存启用自动推送前捕获已有案件基线，避免启用后的第一次检查吞掉保存后发生的编辑或新案件。已有历史案件初次不整批外发，手动推一次可发送；之后新增案件也会自动检测。

保存配置会先取消当前 OA HTTP 操作，再在同一操作锁下完成基线和设置写入，停用不必等待整批 HTTP 全部完成。保存发起前排队的旧操作带有代次标记，过期后返回 409，不在新配置下执行旧请求。取消不能撤回远端已经收到的请求，相关摘要保留“可能已到达对方”的实际状态。

连接范围摘要包含基础地址、两个路径、推送方法、鉴权配置及映射内容。换令牌也建立新范围；旧范围文件保留，不把旧 OA 编号或待推送队列转移到新连接。新范围需要重新拉取和关联。最近 20 条摘要是服务级公共列表，不是永久审计日志。

待推送快照、尝试次数、下次时间和幂等键在 HTTP 前保存。失败按 1、2、4、8……分钟退避，普通退避上限 60 分钟；`Retry-After` 可要求更长等待。`maxAttempts` 只控制推送，总次数包括第一次。网络／超时及 HTTP 408、425、429、5xx 可重试，其余 4xx 和格式错误不盲重。失败快照不会每分钟自动新建无限重试，修正后可手动重试；字段发生新变化时采用新快照。

同一案的新内容可以替代旧的待发快照；同一待重试快照保持幂等键。远端仍必须实现幂等键或按稳定编号 upsert；不以仅发送一个请求头宣称 exactly-once。

### 8.3 推送前核对与实际边界

每次手动推送、以及存在到期推送的自动批次，先拉取清单核对远端改动。这一请求不受 `pullEnabled` 限制；关闭定时拉取并不等于禁止全部 GET。预核对失败或不完整时不盲发，未处理冲突的案件暂缓推送。

预核对保留歧义匹配涉及的工作区集合。尚无明确 OA 关联且落入歧义集合的案件暂缓推送，防止因案号匹配不清而在 OA 中重复创建记录；已建立明确关联的案件继续以该关联为准。

远端全部页的格式、重复编号、分页游标和容量限制先完成检查，再写入任何案件。本地个别案件读取或合并失败时，将其远端记录及原因留在待关联区，其他有效案件继续；这种部分失败也使本次推送预检查不完整。

目前没有通用 OA 版本号／ETag 条件写入合同。GET 核对和后续 POST／PUT／PATCH 之间仍存在远端再次编辑的竞态，不能保证跨系统原子 CAS；这一限制已明确写入用户指南。也不把多个本地文件写入描述为数据库事务：案件文件成功、OA 状态文件写入失败时，下一轮会重新核对当前事实，不静默清空状态。

单响应最多 10 MB、单页最多 2000 条；完整清单最多 50 页、10000 条、累计 32 MB。每个自动批次最多发送 20 个到期任务。待关联／关联／冲突各有容量限制，待推送最多 1000 条；已处理冲突保留最近 200 条，未处理冲突不为腾空间而裁剪。

### 8.4 凭据和目的地

OA 设置沿用既有 `OAuthVault` 加密保存，条目为 `lexorder.oa.settings.v1`，使用现有保管库及配套密钥；`oa-settings.json` 仅作为旧格式迁移来源和逻辑锁键。迁移与保存共用设置锁：验证旧配置、成功写入保管库并解密读回比对后才删除旧明文。两份配置不一致、保管库或密钥不可读、旧 JSON 损坏均返回错误并保留原件，不重置为空设置。API view、摘要、数据去向不回显凭据；相同鉴权类型空输入保留现值，切换类型不复用旧秘密，none 清除秘密。旧备份中的明文仍需维护人员另行处理。

支持内网 HTTP／HTTPS 服务，不增加域名白名单；接口必须与基础地址同 origin。重定向不自动跟随。HMAC 采用本文对应的固定通用公式，尚未实现某个具体 OA 厂商的私有签名协议；规则、默认请求头、正文摘要、可选 Key ID 与幂等行为见 `docs/user-guide-zh/20-oa.md`。

本包没有新增法律规则、法条或效力判断。文档中的案件样例均为虚构格式样例。

## 9. 阅读来源与两轮复查

已阅读任务单、根 `AGENTS.md`、`registration-points.md`、P2／P4／P5／P5C／P6 的集成约定，以及案件、台账、JSON 存储、文件锁、法域、已有设置页与 client 写法。接线特别核对了：

- `apps/server/src/server.ts` 的 `startServer`、`createRoutes`、`p6MatterWorkspaces`、`p7aReadDestinations` 和已有分钟回调。
- `apps/server/src/scheduled-tasks/runner.ts` 的 `start(onMinute)`、关闭取消，以及 `schedule.ts` 的 `nextOccurrence`。
- `apps/server/src/app-sync-events.ts` 的 `announceSyncChange(config, "projects")`，没有使用不存在的 `reloadEvents.publish`。
- `apps/app/src/react-app/domains/settings/pages/shell-view.tsx`、三份 locale 对象、帮助索引与 `scripts/help-docs.mjs`。
- `packages/types/package.json` 的导出方式及 `apps/server/package.json` 的 schema leaf 打包模式与 `dist` 发行范围。

旧仓库 `zaenzhang/LexOrder` 的 `lexorder/electron-main@70bc32b2a24c30c43454cc6131397810a05dd415` 可读取。已检查 `crates` 目录及 `lexorder-practice-tools`、`lexorder-tools`、`lexorder-mcp` 子树，未找到可直接复用的 OA 实现；全仓递归树曾遇工具传输失败，随后只对相关子树核对。本包据 Lexorder-lw 现有接口实现，没有宣称穷尽旧仓库全部文件。

两轮复查覆盖类型与真实导入路径、映射枚举往返、凭据不回显、配置换代、取消、重启队列、匹配歧义、同锁合并、冲突陈旧值和共享接线作用域。没有运行测试、构建、文档生成、GUI 或真实 OA 联调。

## 10. 本轮类型检查记录

<!-- OA_VERIFICATION_BEGIN -->

2026-12-06 在云端执行 TypeScript 5.9.3 严格类型检查，命令工作目录为仓库根。以下两份本包配置已随代码提交，可复用；继承各自应用的 `strict: true`，仅以新增 OA 文件和共享 `lexorder-oa.ts` 为检查入口，再跟随真实依赖。

提交前已对齐 `main@06d183c2a8a689bdd93aedf83a80d43627155c64`：精确刷新类型依赖闭包中变化的 13 个已有文件，并核对其 Git blob SHA；两份包内配置再次检查均为 exit 0、0 诊断。实际依赖图覆盖 388 个本地源码文件，无缺失；这些已有文件仅用于读取和验证，不属于本包提交。

```sh
node node_modules/typescript/bin/tsc --noEmit -p apps/server/src/lexorder/oa/tsconfig.typecheck.json
node node_modules/typescript/bin/tsc --noEmit -p apps/app/src/lexorder/oa/tsconfig.typecheck.json
```

| 检查 | 结果 |
| --- | --- |
| 服务端 10 个新增 TS 文件及共享合同、真实依赖 | exit 0，0 诊断 |
| 前端 2 个新增 TS／TSX 文件及共享合同、真实依赖 | exit 0，0 诊断 |

运行时与类型依赖沿用仓库版本及既有 `smb3-client` 补丁；使用真实的 `pdf-worker.d.ts`、已有 core-skills 生成产物和真实工作区共享源码。没有伪造声明、过滤外围诊断、关闭严格模式或修改既有源码来消除错误。类型检查配置中的包路径映射用于本轮尚未登记新包出口的独立文件检查，不替代第 2 节的正式包导出和打包接线。

本轮未运行任何测试、构建、文档生成、GUI 或真实 OA 联调。上述结果是本包入口及其依赖的类型检查，不是整个应用构建、真实 OA 协议验收或已完成共享入口接线的声明。

<!-- OA_VERIFICATION_END -->

## 11. 集成者收尾顺序

1. 同步最新 `main`，增加 types 导出与服务器构建条目，保留其他包的内容。
2. 在 `startServer` 创建一个 adapter，注册独立路由，并把 checker 追加到现有分钟任务数组。
3. 把 OA 数据去向追加到现有 `readConnectors` 投影。
4. 挂载设置组件，统一登记标题词条、手册索引及 panel 清单源。
5. 追加注册记录，并按本轮允许范围做类型检查；文档生成、构建、GUI 和真实 OA 联调留到对应后续任务，不把源码接线视为已完成真实 OA 验收。

LW-INT5：共享接线已完成；B3-05 的四类 OA 长操作使用 `timeoutMs: 0` 并保留取消信号，其余读取保留默认预算。当前中文正文为 `21-oa.md`，旧 `20-oa.md` 保留跳转；相关行为测试和真实 OA 联调边界见 INT4-REPORT。

LW-INT7：按 `INTEGRATION-FIXB3O.md` 第 2 节复核上述四类长请求例外与取消信号，保留其他包的超时配置；第 3 节的凭据迁移、取消后核对和日程恢复说明已同步至第 21、22 章及 `lexorder-help/references/` 同名副本。未新增路由、工具或 i18n 键，本轮不运行测试。

