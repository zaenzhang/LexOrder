# LW-UIREVIEW2：共享接线与后续处理

## 范围、基线与使用方式

审查基线：`zaenzhang/Lexorder-lw main@521513a70d9fb7e34072f5b5f0841c7c5eb712c5`。本轮仅修改任务单允许的界面文件，并新增本说明和 `docs/lexorder/review/UI-REVIEW-2.md`。

提交前已合并并复核 `main@6b5e8b8c5b1d36c94850187c3b6c1620c83cb105`，包含 INT3 截至 `1705d382e138f2674a28052e8ba38d90ec9f2b22` 的接线及 LW-FIX-B2 邮件修复。下表区分已接入与仍待接入的项目。原包尚待集成不等于本轮 UI 小修造成回归。不要用下列片段整文件覆盖并发修改；路由、工具和生命周期继续以各包原有 INTEGRATION 文档为准。

随后 main 推进至 `d652db781f3c5737964a38f2bf50192389cae96b`，新增内容为 CONTENT-B 资源和 B3 审查报告，没有改变上述 UI 或依赖源码。本轮三个代码提交均基于该 main，最后代码提交为 `1e71c4d28e629b0d55ecb6f3e6f5542605408af5`；已核对远端内容与本轮定向类型检查的源码逐一相同。

文档提交前另收到 DOCS2 的 `396eb88851d05be1762bf27691a9282d8b5e7adb`，只涉及手册及帮助资源，未改变本轮 UI 或依赖源码。本说明已将邮件、WPS 帮助增补目标更新为其新编号 17、20，保留旧章节重定向，不覆盖 DOCS2 成果。

| 接点 | 提交前源码状态 | 本说明的使用方式 |
| --- | --- | --- |
| P8 收费设置、案件收费面板、全局财务台账导航 | 已接入，类型出口与 `lexorder-p8` 刷新根已加入 | §2–4 的对应片段仅留作核对，不重复插入 |
| P9AM 邮箱设置、邮件／微信案件按钮 | 已接入；邮件包已登记在锁文件 | 保留 INT3 的真实 props 和三语标题 |
| P9AN 群机器人设置 | 已接入；相关路由和每日 runner 已登记 | 保留已接线实现，不发送真实群消息验收 |
| 自建应用 P9BI、OA P9BO | 设置／案件入口及对应类型出口仍缺 | 按 §1–3 与原包说明补齐缺项 |
| 引擎状态、引证工作台、WPS 独立加载项 | 仍缺实际入口或构建脚本 | 按 §5–7 接入；P9AN 的 WPS 文件发现／打开不是独立侧栏接线 |
| app 直接依赖 Zod、通信共用错误中文上下文 | 仍缺 | 按 §1、§9 处理 |

INT3 报告中的各端统一类型检查在上述提交仍标为待检查；本轮定向 UI 类型检查不替代它。

## 1. 必须补齐的依赖与类型出口

### `apps/app/package.json`：Zod 直接依赖

位置：`dependencies` 对象，`yaml` 与 `zustand` 附近新增一个成员，保持 JSON 逗号合法：

```json
"zod": "^4.3.6"
```

证据：`apps/app/src/lexorder/mail/client.ts`、`oa/client.ts` 直接导入 `zod`；`correspondence/import-result.tsx` 直接导入 `ZodError`。基线 app 的 manifest 未声明该依赖。不要依赖其他 workspace 包的传递安装位置来让前端碰巧解析成功。

### `pnpm-lock.yaml`：邮件包已登记，后续依赖变动需同步

初始基线执行 `pnpm --filter @legalwork/app... install --frozen-lockfile --ignore-scripts` 时，首先因 `packages/lexorder-mail-mcp/package.json` 的依赖未记录在锁文件而退出。这一历史缺项已由 INT3 在本轮推送前登记 importer；不要继续把“邮件包尚未入锁”作为未完成项。随后 LW-FIX-B2 将 `postal-mime` 声明改为 `4.0.5`，当前锁文件该 importer 的 specifier/version 仍为 `4.0.1`（第 851–853 行），存在新的版本不一致。集成者需让当前 manifest、app 新增 Zod 与锁文件保持一致。本轮未重新执行安装，没有声称此时 frozen 安装成功，也未修改依赖或锁文件。

```sh
pnpm install --lockfile-only --ignore-scripts
```

不要手工拼造依赖解析结果，也不要把临时检查环境中的 node_modules 链接提交到仓库。

### `packages/types/package.json`：保留各包完整出口

位置：现有 `exports` 的 `./lexorder-*` 成员旁。`./lexorder-billing`、`./lexorder-correspondence`、`./lexorder-notify` 已由 INT3 登记，保留原值；以下四个出口仍缺，补充：

```json
"./lexorder-im-apps": "./src/lexorder-im-apps.ts",
"./lexorder-oa": "./src/lexorder-oa.ts",
"./lexorder-engine": "./src/lexorder-engine.ts",
"./lexorder-cite-workbench": "./src/lexorder-cite-workbench.ts"
```

本轮针对未接入口组件的类型检查沿用 OA/自建应用包已有的做法，把 `@legalwork/types/*` 定向到仓库真实的 `packages/types/src/*.ts`。这验证真实合同和导入闭包，不代表上述发布出口已接通。

## 2. 设置 → 自定义

文件：`apps/app/src/react-app/domains/settings/pages/shell-view.tsx`。

`BillingSettingsSection`、`MailSettings`、`NotifySection` 已接入（提交前分别位于第 57、67、66 行）。以下只补自建应用和 OA，不重复挂载已接入组件。

在 import 区补齐缺少的导入：

```tsx
import { NotifyAppsSection } from "@/lexorder/notify/apps-section";
import { OaSettings } from "@/lexorder/oa/oa-settings";
```

在 `ShellCustomizationView` 中已有 `<MailSettings client={client} />` 后、`ProjectDefaultsSection` 前追加：

```tsx
      {client && <NotifyAppsSection client={client} />}
      {client && <OaSettings client={client} />}
```

组件自带中文标题，不再加重复标题或额外弹窗。保留已经接好的 `DestinationsSection`；数据去向的邮箱、群机器人、自建应用、OA 条目由 LW-INT3 按 B2-08 完成最终类型适配和注册，本轮未改服务端。

## 3. 案件首页

文件：`apps/app/src/react-app/domains/workspace/project-home.tsx`。

`MailImportDialog`、`WechatImport` 已在第 202–213 行挂入标题工具行并传入 `props.onOpenFile`；`BillingPanel` 已在第 308 行挂入正文。保留这些入口，仅追加自建应用面板。

在 import 区追加缺少的导入：

```tsx
import { NotifyAppsMatterPanel } from "@/lexorder/notify/apps-section";
```

在正文的 `<BillingPanel client={client} workspaceId={workspaceId} />` 后追加，不放进标题按钮容器：

```tsx
        <NotifyAppsMatterPanel client={client} workspaceId={workspaceId} />
```

面板内部已经按服务器、凭据范围和案件隔离状态。保留标题工具行现有 `min-w-0 flex-wrap`。大事记、证据目录内的“主张与证据”和脱敏在审查基线已有入口，不重复挂载。

## 4. 收费台账导航（INT3 已完成，仅保留核对片段）

提交前已确认 `session-route.tsx:2927–2930` 的 finance 分支，以及 `back-office-page.tsx:446–453` 的导航链接。以下是原接点的核对说明，**不要再次插入**。实际三语标题与现有导入别名以 main 为准。

### `apps/app/src/react-app/shell/session-route.tsx`

import 区新增：

```tsx
import { FinanceLedgerPage } from "@/lexorder/ledger/finance-ledger-page";
```

`mainView` 中，紧接 `calendarPage` 分支之后、现有 `lexorderPage === "ledger" || ...` 分支之前加入：

```tsx
        ) : lexorderPage === "finance" ? (
          client
            ? <FinanceLedgerPage client={client} onOpenMatter={openLexorderMatter} />
            : <PageLoading><PageLoadingSpinner /></PageLoading>
```

片段前后的原有三元表达式衔接保留，复用 `lexorderPage` 和 `openLexorderMatter`，不用第二套 Router。

### `apps/app/src/react-app/domains/back-office/back-office-page.tsx`

该文件已有 `Link`；新增按钮别名导入以免与现有 Button 重名：

```tsx
import { Button as BillingNavButton } from "@/components/ui/button";
```

在 `<nav className="bo-tabs" aria-label="Back Office">` 内，`Array.from(primaryObjectIcons.keys(), ...)` 结束后、`<DirectoryMenu` 前插入：

```tsx
            <BillingNavButton
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={<Link to="/home?lexorder=finance" />}
            >
              收费台账
            </BillingNavButton>
```

完整原有接线说明见 `INTEGRATION-P8.md` §6–7，服务端账务计算不属于此次界面修改。

## 5. 核引工作屏入口

文件：`apps/app/src/lexorder/cite-check/cite-check-panel.tsx`。本轮按任务范围不改这个旧入口组件。

import 区新增：

```tsx
import { CiteCheckWorkbenchButton } from "./workbench";
```

在 `ScopedCiteCheckPanel` 返回的最外层 `<div className="min-w-0 space-y-4">` 内、输入 `<form>` 前插入：

```tsx
    <div className="flex justify-end">
      <CiteCheckWorkbenchButton
        key={`${scope.client.baseUrl}:${scope.client.credentialScope}:${scope.workspaceId}:${scope.sessionId}`}
        {...scope}
        initialText={kind === "text" ? text : undefined}
      />
    </div>
```

沿用真实案件和会话；不要在首页猜测一个会话。已保存的报告与其来源以服务端返回为准。本轮仅修正未加载时的空态/来源标签和阅读交互，不把 TS 结果改成 Rust 结果。服务端、工具及超时接点继续按 `INTEGRATION-P10W.md` 完整接入。

## 6. 引擎状态区块

文件：`apps/app/src/lexorder/packs-section.tsx`。

import 区追加：

```tsx
import { EngineStatusSection } from "./engine-status";
import { engineStatusQueryKey, getEngineStatus } from "./engine-client";
```

在 `PacksSection` 中原有包查询之后新增：

```tsx
  const engine = useQuery({
    queryKey: engineStatusQueryKey(client, workspaceId),
    queryFn: ({ signal }) => getEngineStatus(client, workspaceId, signal),
    refetchInterval: 5_000,
  });
  const enginePluginId = engine.isError ? undefined : engine.data?.installation?.pluginId;
```

将当前 `const packs = ...` 改为以下完整表达式，仅按已解析的插件 ID 排除被专用状态区接管的引擎包：

```tsx
  const packs = Object.values(query.data?.plugins ?? {}).filter(pack =>
    (pack.sourceKind === undefined || pack.sourceKind === "plugin")
    && (pack.pluginId.startsWith("lexorder:") || pack.name.startsWith("lexorder-")),
  ).filter(pack => pack.pluginId !== enginePluginId);
```

现有返回值外包 Fragment，在原 `<LayoutSection>` 结束后新增专用区块。完整返回块已在 `INTEGRATION-P10B.md` §7.2；相邻尾部应为：

```tsx
  </LayoutSection>
  <EngineStatusSection key={workspaceId} client={client} workspaceId={workspaceId} />
</>;
```

对应开头从 `return <LayoutSection>` 改为 `return <><LayoutSection>`，中间包列表内容保留。查询仍使用同一个缓存键，不复制运行时状态或再启动引擎连接。

## 7. WPS 独立入口与 i18n

在 WPS 文字中选择 **律迹 → 律迹侧边栏**。在 `apps/app/package.json` 的 `scripts` 中按 `INTEGRATION-P9BW.md` §2 替换原 `build:word-addin` 并新增后三项，保留原 `dev:word-addin`：

```json
"build:word-addin": "vite build --config vite.wordaddin.config.ts && pnpm run build:wps-addin",
"build:wps-addin": "vite build --config src/lexorder/wps-addin/vite.config.ts",
"dev:wps-addin": "LEGALWORK_PANE_KEEP_DIST=1 vite build --watch --config src/lexorder/wps-addin/vite.config.ts",
"typecheck:wps-addin": "tsc --noEmit -p src/lexorder/wps-addin/tsconfig.json"
```

原 Word 构建先执行，WPS 构建后执行，发布时保留 `/word-addin/wps/` 子目录；静态资源/安装登记以原文档为准。本轮没有执行构建、安装宿主加载项或改发布脚本。

本轮新增文案限于任务指定的中文组件，不新增共享翻译键。原包入口的 zh/en/de 键由 LW-INT3 按各自文档一并合入，不在这份说明再复制一套同名词条。

## 8. 帮助文档同步建议

本轮任务只授权这些界面文件和两份交付文档；因此没有修改共享手册索引或运行文档生成。以下为同一轮 UI 小修对应的帮助增补，供集成者在 DOCS2 最新正文中查重后插入，避免把待接入口写成已经可用。`16-mail-wechat.md`、`19-wps-addin.md` 现为重定向页，后续内容分别写入 `17-mail-wechat.md`、`20-wps-addin.md`。

### `docs/user-guide-zh/04-evidence.md`：“大事记：从材料提取后逐条取舍”中的材料选择说明后

```md
材料列表可按文件名搜索；“没有匹配的文件或文件夹”表示当前筛选没有结果，可以修改或清空搜索词。大事记事件列表和原文摘录区可用 Tab 聚焦后用方向键滚动。读取失败时请用面板中的刷新或重新加载按钮重试；OCR 设置读取失败会单独提示，可点击“重新读取 OCR 设置”。
```

### `docs/user-guide-zh/13-redaction.md`：“还原与保管”中的还原材料说明后

```md
“还原之前生成的材料”会分别显示读取中、首次读取失败和暂无批次。读取失败时，点击上方“读取识别方式失败”区域中的“重试”；后台刷新失败时保留上次读到的批次，并显示错误提示。
```

### `docs/user-guide-zh/14-billing.md`：“9. 常见情况”之前

```md
金额输入项会显示所选币种，按约定币种填写，不会自动换汇。保存后“上次操作”提示表示该次记录已提交；继续修改表单后仍需保存新的内容。导出提示表示已请求浏览器或桌面下载，不代表文件已经人工核对。宽表格可用 Tab 聚焦后用方向键横向滚动。
```

### `docs/user-guide-zh/17-mail-wechat.md`：“一、添加邮箱账号”中的设置说明后

```md
邮箱服务商、加密方式和使用邮箱沿用应用统一下拉框，可用键盘选择。打开“添加邮箱账号”或“更新设置”后焦点进入表单；保存或取消后回到相应入口。邮件搜索没有匹配结果时可调整关键词或日期范围。
```

### `docs/user-guide-zh/16-engine-workbench.md`：“对照原文和核对结果”中的阅读说明后

```md
文书、完整条文和修订记录的阅读区可用 Tab 聚焦后滚动。输入文字超出限制时，输入框会关联具体错误提示。首次读取期间及首次读取失败时，不会提前显示空报告或核对来源；刷新失败时保留上次读取的内容，并显示错误提示。
```

### `docs/user-guide-zh/20-wps-addin.md`：“四、选模板生成文书”中的模板与版式选择说明后

```md
模板或版式列表为空时可以点击“重新加载”。生成、排版和打开文书分别显示进行状态；任务窗格较窄时标题、文件名和字段说明自动换行。
```

## 9. 共用通信错误提示

文件：`apps/app/src/lexorder/correspondence/import-result.tsx`，基线第 24 行的 `importError` 最后一个 return。该目录不在本任务允许修改范围，因此本轮保留原文件。

现有实现直接显示普通 `Error.message`，网络错误可能只有英文。保留前面的 Zod 与证据修订冲突专门分支，仅将最后一个 return 替换为：

```ts
  return error instanceof Error
    ? `操作未完成。详细信息：${error.message}`
    : "操作未完成，请稍后重试。";
```

此增量保留原始详情，尤其是“邮件发送结果尚不能确定”的提示；不能一律提示重试发送，避免使用户误以为上次必然未发出。

## 10. 三项后续交互事项

- **收费子页草稿保留（P2）**：`billing/billing-panel.tsx` 以条件渲染切换四个子页，未保存输入随原子树卸载丢失。后续需要按连接身份、案件和记录统一管理草稿，并处理外部修订与切换收费约定；本轮不以额外确认弹窗或自动保存改变业务流程。
- **WPS 对话选择（P2）**：`wps-addin/wps-addin-root.tsx` 的 `CitationWorkspace` 固定请求 `roots: true, limit: 100`，没有搜索或继续读取入口。超过 100 条根对话的案件，集合外的旧报告可能不能选到。现有 `client.listSessions` 支持 `search/start`，后续应统一决定搜索或分页，以及切换搜索时保持选中对话的规则；本轮仅记录，没有改该流程。
- **企业群消息导入后的打开入口（P3）**：`notify/apps-section.tsx` 成功后显示整理稿和来源清单的相对路径，但没有“打开”按钮。若后续采纳，在 `NotifyAppsMatterPanel → MatterApps → MatterAppChannel` 逐层传递已有 `onOpenFile` 回调，并从 `project-home.tsx` 传 `props.onOpenFile`，为两条已返回路径各增加共享 Button。不要直接打开系统绝对路径。本项是新增导航建议，本轮没有实施，不作为此次小修的阻塞项。

## 11. 复核边界

本轮不新增权限确认、外发拦截、供应商白名单或业务审批；已存在的写入修订检查、外发说明和操作条件保持原合同。UI 小修与报告不替代真实 Windows/WPS、邮箱、群平台、OA 或引擎的宿主验收。

详细发现、未修问题、检查命令与提交记录见 `../review/UI-REVIEW-2.md`。
