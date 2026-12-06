# LW-P8 集成：人民币计费、发票、风险代理与收费台账

交付日期：2026-12-06。法律数据与文书模板均为 `status: "draft"`。本包完成任务单九项实现；按并行约定，现有入口的接线由集成对话统一完成，以下逐个文件给出插入位置与完整增量。除第 1 节明确列出的两处外，本包没有改现有文件。不要把“文件已合入”当作“入口已经接通”。

## 1. 已改上游

任务单明确授权两处欧元默认值改读律所设置。每个文件各加一条必要导入，并只替换该处币种表达式：

| 文件 | 插入位置／已做改动 |
| --- | --- |
| `apps/server/src/back-office/import.ts` | 顶部导入 `defaultBillingCurrency`；原 `backOfficeMoneyFromMajor(Number(cell), "EUR")` 改为 `backOfficeMoneyFromMajor(Number(cell), defaultBillingCurrency())`。 |
| `apps/server/src/back-office/invoice-word.ts` | 顶部导入同一函数；模板校验示例中的 `currency: "EUR"` 改为 `currency: defaultBillingCurrency()`。 |

```ts
import { defaultBillingCurrency } from "../lexorder/billing/settings.js";
```

`defaultBillingCurrency()` 同步读取 `lexorderSettingsPath(config, "billing-settings.json")`；未设置时为 CNY，损坏设置不会悄悄退回另一币种。路由注册时调用 `configureBillingSettings(config)`，保证自定义 `configPath` 与异步设置接口使用同一文件。同步入口不静态加载尚待注册的新共享 schema；原有带明确币种的数据不会重写或换汇。

## 2. 包出口及运行时 schema

### `packages/types/package.json`

在 `exports` 的现有 `./lexorder-*` 项旁增加下面一个成员；保持 JSON 逗号合法，不覆盖其他并行新增出口：

```json
"./lexorder-billing": "./src/lexorder-billing.ts"
```

### `apps/server/package.json`

在 `scripts.build` 当前末尾的 `bun build src/lexorder/schema.ts ... --external zod` 后，追加以下完整命令片段。P8 的服务端运行时只经 `billing/schema.ts` 访问共享 Zod schema；打包方式沿用现有 leaf schema，避免发布后 Node 直接加载工作区 TypeScript。

```sh
&& bun build src/lexorder/billing/schema.ts --outfile dist/lexorder/billing/schema.js --target node --format esm --external zod
```

无新增运行时依赖：复用已有 `zod`、`fflate`、`@xmldom/xmldom` 与 P4 DOCX 渲染器。现有 `files` 已含 `resources/lexorder`，桌面资源复制也覆盖该目录，不需要另写复制器。

## 3. 服务端路由

### `apps/server/src/routes/lexorder.ts`

在导入区新增：

```ts
import { registerP8BillingRoutes } from "../lexorder/billing/routes.js";
```

在 `registerLexorderRoutes(options)` 内，紧接现有 `registerP6Routes(options);` 后插入：

```ts
  registerP8BillingRoutes({
    ...options,
    onBillingChanged: () => {
      announceSyncChange(options.config, "projects");
      scheduleProjectSync(options.config, 500);
    },
  });
```

此文件现有 `announceSyncChange`、`scheduleProjectSync` 导入可复用。`RouteOptions.listP6Workspaces` 已由 P6 接入，负责可访问案件过滤；P8 沿用它，工具请求再绑定当前案件。全局设置写入沿用 host-token／owner，案件写入沿用 collaborator，读取与计算预览沿用 viewer；不新增审批步骤。

所有下表路径均以 `/lexorder` 为前缀。桌面 `client.lexorder()` 自动添加此前缀；插件中的 `request()` 也添加此前缀，但插件 path 参数不能以 `/` 开头。

| 方法 | 路径 | 输入／返回 |
| --- | --- | --- |
| GET | `/billing/settings` | `BillingSettings`。 |
| PUT | `/billing/settings` | `BillingSettingsSchema`；保存律所设置。 |
| GET | `/billing/templates` | `{ templates: [CHINESE_INVOICE_TEMPLATE] }`，含 `id: "zh-CN"`、locale 与渲染引擎。 |
| GET | `/billing/finance-ledger` | `query?`、`currency?`、`asOf?`；`FinanceLedgerResponse`。 |
| GET | `/billing/finance-ledger/export` | 同一筛选；`BillingFileDownload`（XLSX）。 |
| GET | `/workspaces/:id/billing/finance-ledger` | 当前案件台账；支持相同筛选。 |
| GET | `/workspaces/:id/billing` | `BillingCaseView`：账务状态、对账、设置、草稿依据。 |
| POST | `/workspaces/:id/billing/arrangements` | `SaveFeeArrangementSchema`；保存收费约定。 |
| POST | `/workspaces/:id/billing/quote` | `FeeAssessmentInputSchema`；只读累计计算。 |
| POST | `/workspaces/:id/billing/assess` | 同上；仅将正的新增差额登记为应收。 |
| POST | `/workspaces/:id/billing/contingency` | `ContingencyCalculationInputSchema`；独立风险代理试算。 |
| POST | `/workspaces/:id/billing/receivables/void` | `{ expectedRevision, id, reason }`；更正未使用的最后一笔累计应收。 |
| POST | `/workspaces/:id/billing/fapiao` | `FapiaoRequestInputSchema`；开票申请记录。 |
| POST | `/workspaces/:id/billing/fapiao/action` | `FapiaoActionInputSchema`；回填、作废事实、红冲事实。 |
| POST | `/workspaces/:id/billing/payments` | `BillingPaymentInputSchema`；收款／退款。 |
| PUT | `/workspaces/:id/billing/reconciliation` | `BillingReconcileInputSchema`；一次替换主流水及 `relatedPayments` 的完整分配。 |
| POST | `/workspaces/:id/billing/invoice` | `BillingInvoiceExportSchema`；同委托人、同币种应收生成中文 Word 账单。 |

案件写入返回 `BillingState`，页面随后重读 `BillingCaseView`。HTTP 错误沿用 `ApiError`；修订冲突为 409。下载返回 `{ filename, contentType, base64 }`，客户端通过 Blob 下载。接口不落地“导出已开票／已付款”状态。

## 4. 当前案件工具路由映射

### `apps/server/src/wiki/agent-access.ts`

在 `workspaceToolPath()` 的 `if (lexorder) {` 内，紧接 `const route = lexorder[2];`、现有 `const allowed = ...` 之前插入以下完整片段：

```ts
    if (route === "billing" || route === "billing/finance-ledger") {
      return method === "GET" ? decodeURIComponent(lexorder[1]) : null;
    }
    if (route === "billing/reconciliation") {
      return method === "PUT" ? decodeURIComponent(lexorder[1]) : null;
    }
    if (/^billing\/(?:arrangements|quote|assess|contingency|receivables\/void|fapiao|fapiao\/action|payments|invoice)$/.test(route)) {
      return method === "POST" ? decodeURIComponent(lexorder[1]) : null;
    }
```

这是把新增案件 API 接入已有成员／会话凭据映射；保留后续所有已有分支。不要为工具增加全局律所设置或跨案件汇总入口，也不要把客户端 host token 交给工具。

## 5. 三个工具注册

### `apps/server/src/opencode-plugins/lexorder-tools.ts`

在导入区添加；`randomUUID`、`z`、`nativeTool`、`request`、`casePath`、`toolResult` 均已存在：

```ts
import {
  FeeArrangementToolSchema,
  FapiaoToolSchema,
  FinanceLedgerToolSchema,
  feeToolRequest,
  fapiaoToolRequest,
} from "../lexorder/billing/tools.js";
```

在 `await ctx.tool.transform(editor => { ... })` 中，现有 `lexorder_ledger` 注册之后、该回调闭合之前插入全部三项：

```ts
      editor.add(nativeTool(ctx, {
        name: "lexorder_fee_arrangement",
        description: "读取当前案件收费约定和账务；按用户要求登记计时、按件、风险或混合收费、应收、收退款与对账。先 read 获取 revision 和新 UUID；累计用量只填累计值；quote 仅预览，assess 登记差额。风险参考只展示，不改写约定。金额用元字符串，费率用整数基点。",
        schema: FeeArrangementToolSchema,
        permission: "domain",
        execute: (input, context) => toolResult(async () => {
          const route = feeToolRequest(input);
          const result = await request(route.method, await casePath(context) + route.suffix, route.body, context);
          if (!result.ok || input.operation !== "read") return result;
          return {
            ok: true,
            referenceData: {
              ...z.record(z.string(), z.unknown()).parse(result.referenceData),
              newIds: {
                arrangementId: randomUUID(),
                receivableId: randomUUID(),
                paymentId: randomUUID(),
              },
            },
          };
        }),
      }));
      editor.add(nativeTool(ctx, {
        name: "lexorder_fapiao_record",
        description: "读取或登记当前案件开票申请、实际票号与日期、作废或红字票事实。只记录对账，不调用税务开票接口。先 read 获取 revision 与新 UUID；企业税号和实际税率按票面填写；纸质票填代码，数电票号码为20位。红冲不自动退款。",
        schema: FapiaoToolSchema,
        permission: "domain",
        execute: (input, context) => toolResult(async () => {
          const route = fapiaoToolRequest(input);
          const result = await request(route.method, await casePath(context) + route.suffix, route.body, context);
          if (!result.ok || input.operation !== "read") return result;
          return {
            ok: true,
            referenceData: {
              ...z.record(z.string(), z.unknown()).parse(result.referenceData),
              newIds: { fapiaoId: randomUUID(), redId: randomUUID() },
            },
          };
        }),
      }));
      editor.add(nativeTool(ctx, {
        name: "lexorder_finance_ledger",
        description: "读取当前案件截至指定业务日期的应收、净已开票、净实收、核销、未收和账龄；asOf为YYYY-MM-DD，省略时为中国日期。不跨案件或跨币种合计；重新分配按当前关联回算，读取问题会单列。",
        schema: FinanceLedgerToolSchema,
        permission: "domain",
        execute: ({ asOf }, context) => toolResult(async () => {
          const query = asOf ? "?" + new URLSearchParams({ asOf }).toString() : "";
          return request("GET", await casePath(context) + "/billing/finance-ledger" + query, undefined, context);
        }),
      }));
```

工具不自行推定收款、开票、触发条件或代替用户决定登记；这里复用原工具权限机制，没有新的确认流程。相同业务重试复用 UUID；再次 read 返回的 `newIds` 是下一条记录候选，不用于覆盖原记录。原收退款一起调账时，用 `relatedPayments` 在同一修订中提供其余流水的完整两轴分配。

## 6. 案件、后台、设置入口

### `apps/app/src/react-app/domains/workspace/project-home.tsx`

在导入区添加：

```tsx
import { BillingPanel } from "@/lexorder/billing/billing-panel";
```

在案件正文已有 `<MatterFeedPanel client={client} workspaceId={workspaceId} />` 之后插入（不要放进标题栏按钮容器）：

```tsx
        <BillingPanel key={workspaceId} client={client} workspaceId={workspaceId} />
```

组件标题为“收费与发票”，含“收费约定”“应收与账单”“开票登记”“收款与对账”四个功能页签，切换案件重新初始化。

### `apps/app/src/react-app/domains/settings/pages/shell-view.tsx`

在导入区添加：

```tsx
import { BillingSettingsSection } from "@/lexorder/billing/settings-section";
```

在现有 `<ModelSourceSection>` 后插入：

```tsx
      {client && <BillingSettingsSection client={client} />}
```

入口为现有应用设置 `/settings/shell` 中的“律所收费与收款账户”。保存律所名称、税号、所在地、默认币种、开户名、银行、账号、默认开票项目。

### `apps/app/src/react-app/shell/session-route.tsx`

在导入区添加：

```tsx
import { FinanceLedgerPage } from "@/lexorder/ledger/finance-ledger-page";
```

该文件已有 `lexorderPage` 和 `openLexorderMatter`。在 `mainView` 三元表达式里，紧接 `calendarPage` 分支之后，原 `) : lexorderPage === "ledger" || ...` 之前加下列分支。片段包含与前一分支衔接的 `) :`，其末尾原有的 `) : lexorderPage === "ledger" ...` 保留：

```tsx
        ) : lexorderPage === "finance" ? (
          client
            ? <FinanceLedgerPage client={client} onOpenMatter={openLexorderMatter} />
            : <PageLoading><PageLoadingSpinner /></PageLoading>
```

访问地址为 `/home?lexorder=finance`，复用现有 `/home` 路由，不增加另一套 Router。只汇总当前服务器中用户可见的案件。

### `apps/app/src/react-app/domains/back-office/back-office-page.tsx`

此文件已有 `Link`；在导入区为共享按钮增加别名，避免与原 `twenty-ui` Button 冲突：

```tsx
import { Button as BillingNavButton } from "@/components/ui/button";
```

在 `<nav className="bo-tabs" aria-label="Back Office">` 内，现有 `Array.from(primaryObjectIcons.keys(), ...)` 完成后的 `))}` 与 `<DirectoryMenu` 之间插入：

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

使用共享按钮的 `render` 链接能力，不把全局跳转送进仅处理后台子路径的 `useBackOfficeNavigate`。案件与设置面板直接复用 `components/ui` 以及现有 `--lw-*` 变量；本包没有 CSS 文件与 i18n 修改。

## 7. 跨窗口刷新

### `apps/app/src/react-app/kernel/sync-events.ts`

在 `useSyncEvents()` 中已有 `const roots = [` 列表，`project-notes` 成员旁增加：

```ts
              ...(poke.projects || poke.resync ? ["lexorder-p8"] : []),
```

查询键为 `["lexorder-p8", client.baseUrl, client.credentialScope, ...parts]`；同页保存已主动重读案件并失效台账，以上连接其他窗口或工具写入通知。沿用现有同步事件，不增加轮询或独立总线。

## 8. 中文账单与两份 P4 模板

### 中文账单注册

第 3 节路由注册会启用 `GET /lexorder/billing/templates` 和账单生成接口；第 6 节 `BillingPanel` 已包含“导出中文账单”。注册项为 `CHINESE_INVOICE_TEMPLATE`：`id = zh-CN`、`locale = zh-CN`、`engine = lexorder-drafting`。

`apps/server/resources/lexorder/invoice-templates/zh-CN.docx` 使用 P4 的 `{{field}}`／`{{#each lines}}` 段落与表格语法，由 `billing/invoice-template.ts` 调用 `renderDocxTemplate` 渲染；不是原生 `invoice-word.ts` 的 `{% for line in lines %}` 引擎，不能把这个文件直接塞进原生模板上传器。中文账单入口直接可生成，不需要修改原有英／德模板注册。

模板含律所、委托人、案名／案号、服务日期与明细、币种、金额合计、人民币大写、开户名、银行、账号；金额采用 `Intl.NumberFormat("zh-CN")` 的 BigInt 整数部分及分位替换，人民币大写复用 `toChineseUppercaseAmount`。账单为确定性数据套版，不标记为 AI 撰写；不是增值税发票或收款证明。

### P4 文书模板

追加的 `engagement-agreement.json/.docx` 与 `fee-confirmation.json/.docx` 已符合现有 P4 模板目录约定。当前 `drafting/service.ts` 逐个扫描 JSON，无需改索引；完成既有 P4 集成后，文书模板选择器会显示“委托代理合同”“收费确认书”。合同／确认书导出不自动写收费约定，表单保存收费也不代签合同。AI 参与撰写时沿用 P4 `generatedByAi` 标识。

生成脚本已随包提交并执行生成资源。重生成命令如下，仅用于资源维护，本次不运行构建或测试：

```sh
python apps/server/resources/lexorder/invoice-templates/_build/build_zh_cn.py
python apps/server/resources/lexorder/templates/_build/build_billing_templates.py
```

脚本使用 `python-docx`，固定 ZIP 与文档元数据时间，保留已有 P4 构建脚本不动；不需要 Python 作为生产运行依赖。

## 9. 帮助与注册点清单

### `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md`

在现有中文案件台账帮助表格行后插入：

```md
| 人民币计费、按件或风险代理、中文账单、开票登记、收退款与收费台账 | [14-billing.md](references/14-billing.md) |
```

### `scripts/help-docs.mjs`

在 `generateHelpScreens()` 的 `panels` 数组，既有 `lexorder-ledger` 项旁加入下面三个完整元素；保留原成员：

```js
{ id: "lexorder-billing", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/billing/billing-panel.tsx" },
{ id: "lexorder-finance", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/ledger/finance-ledger-page.tsx" },
{ id: "lexorder-billing-settings", guide: "lexorder-mainland.md", source: "apps/app/src/lexorder/billing/settings-section.tsx" },
```

`helpDocFiles()` 已扫描 `docs/user-guide-zh/*.md`，会自动收录 `14-billing.md`；不要再重复复制。既有 `/home` 和 `/settings/*` 路由覆盖继续适用。

### `docs/user-guide/lexorder-mainland.md`

在现有中国内地功能导航列表末尾增加：

```md
- [人民币计费、发票与收费台账](14-billing.md)：四种收费约定、累计应收、中文账单、发票记录、收退款分配及账龄。
```

### `docs/lexorder/registration-points.md`

上面使用 `14-billing.md` 平级链接，是因为 `helpDocFiles()` 将中英文指南平铺进同一个 `references/` 目录，沿用现有中文指南链接方式。

在现有阶段登记表之后追加以下小节：

```md
## LW-P8

| 接入点 | 实现／入口 |
| --- | --- |
| 共享类型 | `@legalwork/types/lexorder-billing`；服务端 `billing/schema.ts` leaf bundle |
| 路由 | `registerP8BillingRoutes`；`/lexorder/billing/*` 与当前案件 `/billing/*` |
| 工具 | `lexorder_fee_arrangement`、`lexorder_fapiao_record`、`lexorder_finance_ledger` |
| 案件 | `BillingPanel` |
| 设置 | `BillingSettingsSection`；`/settings/shell` |
| 后台 | `FinanceLedgerPage`；`/home?lexorder=finance` |
| 中文账单 | `zh-CN`，`engine=lexorder-drafting`，P8 专用导出 |
| P4 模板 | `engagement-agreement`、`fee-confirmation`，目录自动发现 |
| 同步／帮助 | `lexorder-p8` 查询根；`14-billing.md` |

完整增量见 [INTEGRATION-P8.md](integration/INTEGRATION-P8.md)。
```

## 10. 数据、金额与业务决定

- 案件账务存于既有项目配置目录下的 `lexorder/billing.json`，由 `projectLexorderPath` 定位；设置使用既有 `lexorderSettingsPath`。沿用私有 JSON、文件写锁和原子替换，不引入数据库。
- API 金额为非负元字符串、最多两位小数、最多十二位整数；计算一律 BigInt 分。比例为整数基点（100 = 1%）。明确支持 CNY/EUR/USD/HKD/GBP，不猜三位或零位小数币种，不换汇；金额的显示差额可为负，流水方向单独表示收／退款。
- 计时累计分钟、已完成按件阶段、风险结果基数均按同一收费约定的累计值计算。基础费只计一次，新增应收等于本次累计应收减已登记有效应收，避免分批回款重复收费。每笔应收保存收费约定快照与版本、输入、过程，后续修订不会改写旧金额与委托人。
- 收费模式可为计时、整案／分阶段按件、风险、混合。风险合同支持回款、判决、减免债务三种约定基数；全国参考另填最终实现／减免金额，绝不把判决额自动当成实现额。混合收费的其他组成及另填其他环节服务费计入参考比较；比较只显示。
- 法律来源与禁用范围均为草稿。全国参考采用 2021 意见第（六）项累计分段 18%/15%/12%/9%/6%；2006 办法第十三条旧 30% 不作当前默认。详情、可访问全文与地区待核项见 [P8-SOURCES.md](./P8-SOURCES.md)。
- 开票金额是含税价税合计，`FapiaoRecord.netAmount` 是不含税金额，不能拿它当净已开票额。净已开票额由蓝字金额减红字金额得出；红冲后不自动改实收。发票号码及代码为字符串，纸质票按代码＋号码识别，数电票为 20 位且不强制传统代码。企业购买方税号必填，个人等不一律强制；税率不预设为 6%。
- 发票申请中的应收关联是业务来源说明，不是应收核销或金额预留；可在重开时继续关联原应收。只有付款分配改变已核销及未收。待开、纸质作废与数电红冲分别记录，已开数电票只能登记红冲事实。
- 每笔资金可独立分配到多项应收以及多张发票；两个轴各自不超过该笔金额，不能把两轴相加判断。退款引用原收款，按相同目标冲回分配；家族退款不超过原收款、各目标退款不超过原分配、净分配不超过净实收。`relatedPayments` 允许一次原子更正原收与多笔退款，避免完全退款后无可行逐条调整顺序。
- 应收更正保留旧记录，只允许同一约定最后一笔有效累计应收且无资金／有效票据引用；已有后续金额时从后往前处理。收费历史、实际税务票据与退款不通过删除改写。
- 台账按业务日期 `asOf` 汇总：应收按登记日期，收退款按收付日期，发票按实际开票／红冲／作废日期。它使用当前分配关系回算历史业务日期，不是历史核销操作日志；界面与 Excel 均说明此口径。默认日期复用中国日期约定。
- 未收为逐项有效应收减净核销的余额；净实收为收款减退款；未分配预收单列，不跨案件、币种或应收暗抵。账龄按实际未收与到期日分未到期、1–30、31–60、61–90、90 天以上；无到期日单列，不推断逾期。
- 读取失败的案件进入 `issues` 并排除合计，不返回伪零余额。没有任何账务币种记录的案件不制造 CNY 零行；有约定、尚无发生额的案件按约定币种显示零行及说明。
- XLSX 有收费台账、分币种合计、问题与说明三张表；金额合计仍由 BigInt 得出，超过 Excel 15 位有效数字的数值改为精确文本并列明位置；所有用户文本为 inline string，避免被解释为公式。
- 已实际读取旧仓库 `zaenzhang/LexOrder` main 的 `src/lib/finance/{contracts,invoice-reconciliation}.ts` 与 `src/server/finance/{aging,allocation,ledger-contracts}.ts`，参考其应收／票据／现金分离及账龄口径；实现适配当前文件存储与现有 schema，没有移植 Prisma 或创建第二套案件模型。

## 11. 复查、验证边界与后续事项

最终定向检查覆盖服务端 15 个新增 TS 文件、前端 10 个新增 TS/TSX 文件及共享类型文件，共 26 个新增代码文件；本包文件诊断为 0。局部依赖图另有服务端 55 项、前端 31 项缺失既有模块／生成环境声明及其衍生诊断，未将它们计为本包通过或全工程通过。

已按任务单做两轮静态复查，并交叉核对金额分配、部分红冲、纸质代码＋号码、补录发票历史口径、委托人快照、引用完整性、同请求重试和原收退款原子调整。只对本包新增 TS/TSX 与共享类型做 strict/noEmit 定向类型检查；没有运行任何测试、构建、DOCX 渲染测试或浏览器测试。资源生成脚本仅用于产出任务要求的 DOCX。

检查环境通过 GitHub 插件读取私有仓库源文件；命令行 clone 缺少私有仓库凭据，使用已授权的插件提交兜底。局部依赖图缺少完整工程的部分既有模块／生成环境声明，不能把定向检查当作全工程 typecheck 通过。统一集成时需先完成包出口和 leaf bundle，再在完整工程中核验整体类型与发布接线；本包不越过“不跑测试”的要求。

本包不直接自动导入原生计时后台已审核工时：使用明确的累计分钟计费；旧币种导入的无币种金额改读律所默认值，原有显式币种保留。不开税务接口、不做税务查验或银行自动对账、不生成汇率。安徽原发全文、广东附件全文与地方条号仍待核，未将二手文本冒充核验依据。集成者只需执行上文已有文件接线；功能实现、资源与指南均已随本包提交。
