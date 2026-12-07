# LW-FIX-UI3A · 新增修正版组件接线

日期：2026-12-07。依据：`docs/lexorder/dispatch/batch8/full-FIXUI3A.md`、`UI-REVIEW-3.md` 的 BIL-01–03、OA-01–02、IM-01–03、AN-01。

## 边界与交付方式

任务单通用规则要求只新增文件，专项允许业务目录实现。因此新增修正版业务组件，保留原文件；共享入口、i18n、components/ui、registration-points 和 INT4-REPORT 均未修改。下列接线交集成对话「执行 LW INT4」（或当前接任的唯一共享文件集成者）。**在入口替换前，已有界面仍使用原组件；本包不声称修复已在现有入口生效。** 不增加确认弹窗、门禁或白名单，不更改服务端合同和业务流程。

只运行源码/差异静态审阅；未运行测试、类型检查、构建、浏览器或真实业务请求。以下合成复核步骤均未执行，不构成新增门禁。

## OA-01 / OA-02（已交付）

在 `apps/app/src/react-app/domains/settings/pages/shell-view.tsx` 把现有导入改为：

```ts
import { OaSettings } from "@/lexorder/oa/oa-settings-fixui3a";
```

原 `<OaSettings client={client} />` 保持不变。新模块依赖同目录 `field-display-fixui3a.ts`，沿用原 `client.ts`。

- 冲突的律迹值、OA 值、上次一致值，以及待关联案件字段，按字段名格式化；已知程序类型中文显示，未知程序保留原值，比较/存储/提交值不变。
- 点击冲突处理时记录用户焦点意图，保存并刷新后转到下一条待处理冲突；无下一条或刷新失败时转到冲突标题。用户等待期间移到其他控件则不抢焦点，后台刷新不产生意图。通知和按钮名含案件与字段。
- 合成复核：准备两条程序类型冲突，连续键盘处理；第二条消失后回到标题；等待期间移到其他字段，完成后仍保留用户焦点；另核对刷新失败及未知程序值。

源码基线：`oa/oa-settings.tsx` blob `c7240468ac50497f3e4ac0d0f6bbff10e225d767`。只替换该 import，保留集成者对共享文件的其他并行改动。


## AN-01（已交付）

在同一 `shell-view.tsx` 把通知导入改为：

```ts
import { NotifySection } from "@/lexorder/notify/notify-section-fixui3a";
```

原 `<NotifySection client={client} />` 不变。新增文件复用 `../notify-client`，不改现有客户端或服务端。

- 常驻“刷新发送记录”复用设置 query.refetch，仅 GET，不发送测试消息；读取进度/失败独立呈现，保留设置草稿。
- 未知测试结果提示与普通可清回执分开保存，刷新、修改/保存设置、后续测试均不会据此误宣告旧操作成功。
- 直接测试回执与服务器最近记录分别标明。现有回执无请求 ID，不能仅按时间把 GET 返回记录认定为未知测试的回执；提示保守保留。
- 合成复核：GET 成功后令测试 POST 超时/5xx，点击常驻按钮确认仅 GET；再让 GET 失败，确认读取失败、未知测试提示和编辑草稿均保留。未执行。

源码基线：`notify-section.tsx` blob `bbc5f76b14fed2071d51843d8850f2d3b7fa028e`。


## IM-01 / IM-02 / IM-03（已交付）

在 `apps/app/src/react-app/domains/workspace/project-home.tsx` 将案件企业应用导入及调用调整为：

```tsx
import { NotifyAppsMatterPanel } from "@/lexorder/notify/apps-section-fixui3a";

// 沿用案件页已有的文件打开能力：
<NotifyAppsMatterPanel client={client} workspaceId={workspaceId} onOpenFile={props.onOpenFile} />
```

同目录新增 `apps-state-fixui3a.ts` 为内部依赖。`shell-view` 中现有 `NotifyAppsSection` 导入/调用无须变更；新版也直接 re-export 原设置组件，未复制未受影响的设置页。

- 状态键为连接 baseUrl、credentialScope、workspaceId、平台；纯内存 QueryClient 状态，disabled 查询不自动发请求。平台稳定挂载，离开后操作仍写回发起范围，返回恢复进度/回执，不自动重发，不把离开理解成远端回滚。范围限当前 QueryClient 生命周期，不承诺应用重启恢复。
- 预览携带发起时设置 revision。当前 revision 不同即明确失效（含迟到响应），保留查询条件和已有同步/导入回执；导入回执绑定 snapshotId 与群/页码，避免另一页被误标已导入。旧同步关联继续使用原 expectedRevision，由既有服务端冲突合同处理。
- 两个打开按钮使用现有 `{ kind: "file", name, path }` 案件相对路径合同；保留路径文字，不拼绝对路径。
- 已知消息类型中文显示，未知显示“其他类型（原值）”。只有飞书非 text、且精确匹配适配器生成的占位说明才翻译展示；原文、rawContent、来源 JSON、导入请求不改。
- 合成复核：群 ID/时间/页码填读后切平台返回；同步 pending 时离开再返回；设置 revision 更新并让旧读取迟到，确认提示失效；导入后直接打开两份材料；核对 text/image/post/未知类型及原始内容。未执行。

源码基线：`notify/apps-section.tsx` blob `94b547d4262969be3f582045944b574a7ee4934c`；`project-home.tsx` 读取时 blob `8ebbba53ac94064ea3a1a459c34b47bdd744203f`。入口有并行改动时保留其他修改，仅替换上述 import 并传原回调。

## BIL-01 / BIL-02 / BIL-03（已交付）

在 `apps/app/src/react-app/domains/workspace/project-home.tsx` 仅替换收费入口导入：

```ts
import { BillingPanel } from "@/lexorder/billing/billing-panel-fixui3a";
```

原 `<BillingPanel key={workspaceId} client={client} workspaceId={workspaceId} />` 保持不变。新版入口已连接以下新增叶模块，无需改原业务文件：

- `billing/fee-arrangement-editor-fixui3a.tsx`
- `billing/fee-assessment-panel-fixui3a.tsx`
- `billing/fapiao-panel-fixui3a.tsx`
- `billing/payments-panel-fixui3a.tsx`
- `billing/write-refresh-fixui3a.tsx`

BIL-01：连接身份/案件 key 隔离，已访问的四子页保持挂载；约定、应收和对账编辑器按记录 ID 保留，不再因 revision/updatedAt 重建。后台变化保留当前输入及编辑基线，内联“重新载入（替换当前草稿）”是用户显式操作；预期修订号沿用所保留基线，自身写入成功后按回执更新，不静默覆盖背景修订。状态限当前挂载的收费面板，不承诺离开案件或重启后的草稿恢复。

现有 quote 端点读取当前条款，未核 expectedRevision；新版在用户计算前后只读核对 billing revision，不同则丢弃失效计算、保留草稿并提示重载，不自动重算/登记。已经显示的旧基线计算在后台出现新版本时也有明确说明。收退款共同分配、账务金额算法、幂等请求规则和服务端接口保持原合同；没有客户端重算账务。

收费入口显式传播 refetch 返回的读取错误，叶组件将“写入已完成、随后读取失败”独立呈现；不会把保存成功误报成保存失败，也不会因为刷新失败重发写入。新建成功仍完成原有表单清理。

BIL-02：新动作只清 issue/red/void 操作回执，当前发票按 latestAction 展示一份带对象/动作的反馈；红冲失败后的相同请求 ID 仍保留，不清读取错误，不改账务事实。

BIL-03：增删阶段/比例分段时，按钮 aria 名含名称或序号；新增回焦新行首字段，删除回焦邻行或添加按钮，status 播报数量。焦点意图仅由用户增删或主动重载产生，不用计时器、不随背景刷新抢焦点。

合成复核步骤（未执行）：
1. 填写收费约定后依次切换“应收与账单／开票登记／收款与对账”再返回；切换两条约定或两组分配，核对草稿仍分别保留。
2. 外部更新同一约定或原收款/退款分配，核对草稿、原条款/目标与基线保留，提示新版本；只有点击重载才替换，账户/案件切换不串用输入。
3. 在计算期间更新账务 revision；失效结果不显示为当前计算，输入保留；已有结果遇背景更新有旧基线说明。
4. 纸质已开票先红冲失败再登记作废成功，确认只呈现最新动作回执；让保存成功后的 GET 失败，确认仍保留写入成功且单独报读取错误。
5. 仅 Tab/Enter 连续增删阶段与比例分段，核对对象名称、焦点和数量播报；主动重载后仍能继续键盘编辑。

## 中文操作说明同步

现有用户手册、帮助引用、屏幕索引及 i18n 不在本包改动范围，若集成者同步已有帮助页，可采用以下操作说明：

- 收费页切换子页保留当前输入；出现新版本提示时，“重新载入（替换当前草稿）”会以最新保存记录替换该表单。
- OA 冲突处理后可直接继续下一条，程序类型按中文显示；保存通知注明案件与字段。
- 企业应用返回原平台可继续查看本次操作和导入回执；设置更新后需重新读取预览；导入结果可直接打开文字记录和来源文件。
- 通知的“刷新发送记录”只读取服务器记录，不发送新的测试消息；未知测试结果应结合时间及目标群核对。

本包无必须新增的共享组件或 i18n 键；已有中文业务文案风格保持一致。接线时保留同文件中其他并行任务的修改。

## 交付状态

四组新增修正版实现均已交付；这里只列出交给集成者的入口修改，未直接改共享文件。实际代码 SHA 和每组进度见 [FIXUI3A-REPORT.md](../review/FIXUI3A-REPORT.md)。


## LW-INT9 接入记录（2026-12-07）

已替换设置页 OA/群机器人及案件页收费/企业应用四组入口；企业应用透传案件原有 onOpenFile 回调，设置页 NotifyAppsSection 保持原入口。新增组件与叶依赖的导出/props合同静态核对一致。第14/15/21/22章及同名帮助副本同步实际操作与状态保留范围；共享注册表和 INT4-REPORT 已登记，无新增路由、工具或 i18n 键。未运行测试、构建、类型检查、帮助生成器或真实平台操作。
