# LW-P9A-N 接入：群机器人、日历说明、WPS

本包只新增文件。下列已有文件的代码由集成对话追加；不要把“新模块已交付”当作“入口已经启用”。定位基于 `ae41daef`，并复核 `df746f5b` 的既有入口没有移动。没有新增运行时依赖、分支、PR、定时器或外发确认流程。

## 1. 共享类型导出

在 `packages/types/package.json` 的 `exports` 对象中，与其他 `./lexorder-*` 同级追加：

```json
"./lexorder-notify": "./src/lexorder-notify.ts"
```

`lexorder-notify.ts` 只包含类型。服务端的 Zod 校验器在 `lexorder/notify/store.ts`，不会在生产 Node 里运行工作区的共享 TypeScript；不用给 `lexorder/schema.ts` 或打包命令增加运行时 re-export/bundle。

## 2. 设置与测试消息路由

在 `apps/server/src/routes/lexorder.ts` 的 import 区追加：

```ts
import { registerLexorderNotifyRoutes } from "../lexorder/notify/routes.js";
```

在 `registerLexorderRoutes(options)` 函数末尾，紧接现有 `registerP6Routes(options);` 追加：

```ts
  registerLexorderNotifyRoutes(options);
```

新模块直接消费现有 `routes/config/jsonResponse/readJsonBodyLimited/ensureWritable/requireClientScope`。复用 P6 凭据设置已有的 `host-token + owner` 边界，助手会话不能读取凭据或主动测试。无需在 `lexorder-tools.ts` 注册发送工具。

| 路由 | 输入 | 结果 |
| --- | --- | --- |
| `GET /lexorder/notify/settings` | 无 | `NotifySettingsView`，仅配置存在性、目标主机名、内容选项、修订号和脱敏发送状态。 |
| `PUT /lexorder/notify/settings` | `{ expectedRevision, channel: { platform, ...patch } }` | 返回保存后的脱敏设置；修订号不匹配为 409 `lexorder_notify_revision`。 |
| `POST /lexorder/notify/test` | `{ platform, expectedRevision }` | 使用该修订号对应的已保存通道，返回 `NotifyDeliveryView`；平台发送失败也明确返回 `status: "failed"`，不能把 HTTP 200 当发送成功。 |

`platform` 为 `feishu / dingtalk / wecom`；`topics` 为 `{ deadlines, hearings, matterUpdates }`。省略 `webhookUrl/signingSecret` 保留旧值，传空串清除。清除地址一并停用通道。企业微信没有独立加签密钥。测试只发送固定中文示例，不读取案件，也不启用每日发送。

所有响应设置 `Cache-Control: no-store`。读取损坏的 JSON、URL 校验、HTTP 失败、平台业务码和响应解析均不把地址、密钥或平台原文带到界面。设置保存在现有 `lexorderSettingsPath()` 下的 `notify-settings.json`；发送进度保存在同目录 `notify-delivery-state.json`，都复用私有原子文件写入。不会写入案件同步目录。

## 3. 接到 P6 每日检查

本包没有改 `apps/server/src/lexorder/watch/daily-check.ts`。在现有服务器的同一次分钟心跳里，先完成 P6 检查，再调用通知器，能够读取刚形成的案件动态；不新增独立计时器。

在 `apps/server/src/server.ts` 的每日检查 import 旁追加：

```ts
import { createLexorderDailyNotifier } from "./lexorder/notify/index.js";
```

在现有 `const checkLexorder = createLexorderDailyCheck(...);` 后追加：

```ts
  const notifyLexorder = createLexorderDailyNotifier(config, {
    listWorkspaces: () => p6MatterWorkspaces(config, wikiStore, { type: "host", scope: "owner" }),
  });
  const checkLexorderAndNotify = async (signal: AbortSignal): Promise<void> => {
    await checkLexorder(signal);
    if (!signal.aborted) await notifyLexorder(signal);
  };
```

把既有 `scheduledRunner.start` 的回调换成以下完整片段，仅替换数组里 P6 的那一项，其余工作日任务不动：

```ts
    if (!config.readOnly) backgroundStops.push(scheduledRunner.start(async signal => {
      await Promise.allSettled([
        checkScheduledWorkday(config, { signal, startChat: assistantRuntime.startTimeReview }),
        checkLexorderAndNotify(signal),
      ]);
    }));
```

### 已确定的发送口径

- 复用 `watchTimeZone = Asia/Shanghai`、`upcomingDays = 7`、原生日历 `occurrences`、`readWatchDeadlines`、`readMatterFeed` 和法院短信的已登记日历关联；不重算期限、不登记草稿。
- 每个平台每天北京时间 09:00 后首次在线尝试一次；同日重启不会再发。范围是今天到七天后的日期，含两端。仅有选择项但没有事项时跳过空消息。启用/更换地址不会补发该平台当天已经尝试过的摘要。
- 期限取原生日历中 `active`、未删除且落入日期窗口的已登记期限。开庭优先按法院短信关联的日历条目识别，手工日历事项的单次标题含“开庭 / 庭审 / 听证 / hearing”也列入，并标“待核对”。改期候选尚未登记时，继续展示日历当前时间并标待核对。
- 动态取 P6 已有事件（短信、送达、日历变动、外部发现），不另外调用物流或元典接口。首次回溯 24 小时；以后从上次完整成功检查/发送的截止点开始，最多回溯 30 天。失败保留旧截止点；首次失败也保存初始回溯起点，避免次日丢失前一日动态。
- 在网络调用前持久化当天的尝试记录，网络调用在文件锁外执行。结果用尝试 UUID 对比写回，迟到响应不会覆盖新的尝试；每条请求最多等待 8 秒，手动测试总信号截止为 9 秒。已有发送进行中时，手动测试返回“本次未发送”。
- 超时或进程中断后不能判定群中是否已收到，所以当天不自动重试。次日仍可能包含未确认送达的旧动态，不能宣称端到端 exactly-once。`pending` 显示“发送结果待核对”。
- 默认三个通道停用、三个内容项选中、`includeMatterName=false`。匿名模式直接按日期/类别聚合数量，完全不输出任意案件字符串；不靠删除名称的正则做伪脱敏。开启名称后可带案件名、事项标题和已有动态摘要，不发送材料正文、附件、源 URL 或短信全文。
- 摘要最多约 1800 UTF-8 字节，统一传输上限 2048 字节；超出摘要预算的行以条数提示回律迹查看。发送纯文本，不触发全体或指定成员提醒。
- 数据去向只显示，不附加批准或域名白名单；要求 HTTPS、无 URL 登录信息、无片段，属于三个平台的正常传输格式校验。HTTP 重定向不跟随，防止目标地址中的机器人凭据被转发到另一站点。

## 4. 设置界面

在 `apps/app/src/react-app/domains/settings/pages/shell-view.tsx` 的 import 区追加：

```tsx
import { NotifySection } from "@/lexorder/notify-section";
```

紧接 `<MatterWatchSettings client={client} />` 的现有条件渲染后追加：

```tsx
      {client && <NotifySection client={client} />}
```

入口为 **设置 → 自定义 → 群机器人推送**。沿用现有 `LayoutSection`、`Input`、`Button`、`Checkbox`、`Switch` 和 `--lw-*`，文案在新组件内为中文，不改 i18n。查询按服务器与凭据范围隔离，原始地址/密钥只存在当前表单内存，保存成功即清空，不写入浏览器存储或查询缓存。

每个平台独立保存；保存并测试先保存再把返回的 revision 传给测试，期间设置发生变动则本次测试不发送。草稿固定首次编辑的 revision；冲突时显示最新配置摘要并保留输入，不自动覆盖对方修改。

## 5. Windows 的 WPS 发现与实际打开

仅登记发现还不够：上游 `__openWithApp` 也没有 Windows 分支。以下两处必须一起接。

### `apps/desktop/electron/file-applications.mjs`

import 区新增：

```js
import { getWpsApplicationsForFile } from "./lexorder-wps.mjs";
```

在 `getApplicationsForFile(target, platform = process.platform)` 的 `if (!target) return [];` 后新增：

```js
  if (platform === "win32") return getWpsApplicationsForFile(target, platform);
```

### `apps/desktop/electron/main.mjs`

在现有 `getApplicationsForFile` 的导入旁新增：

```js
import { openFileWithWps } from "./lexorder-wps.mjs";
```

在 `__openWithApp` 的 `try` 内、现有 macOS 分支前新增：

```js
        if (platform === "win32") return await openFileWithWps(target, appPath);
```

复用 **打开方式 → WPS** 菜单，不增加 IPC 通道或翻译键。组件匹配为文字 `wps.exe`、表格 `et.exe`、演示 `wpp.exe`、PDF `wpspdf.exe`。检测 HKCU/HKLM、32/64 位 App Paths、当前用户和机器级目录以及版本子目录；从 Writer 的安装目录补查其他组件。注册表用固定只读 PowerShell/.NET 调用并强制 UTF-8，用户路径不会插入脚本。打开使用 `spawn` 的参数数组和 `shell: false`，重新核对已发现的组件，不修改默认程序。

新 `.mjs` 与既有 Electron 文件一同打包；本包无需改 extraResources。

## 6. P7A 的“数据去向”追加条目

本包不创建或修改 `apps/server/src/lexorder/destinations.ts`。截至复核 `df746f5b`，该文件尚未进入 main，不能假设其注册 API 或字段名。以下给出完整的无凭据数据投影；集成者在 P7A 表就绪后将返回行映射到它的条目类型并登记一次。

在该文件的 import 区追加（如已有 `ServerConfig` 类型导入则复用）：

```ts
import type { ServerConfig } from "../types.js";
import { getNotifySettings } from "./notify/store.js";
```

在 P7A 注册表定义旁加入这个投影函数；聚合动态目的地时调用 `await lexorderNotifyDestinationRows(config)`，不要从原始配置读取完整 URL：

```ts
async function lexorderNotifyDestinationRows(config: ServerConfig) {
  const settings = await getNotifySettings(config);
  const names = { feishu: "飞书群机器人", dingtalk: "钉钉群机器人", wecom: "企业微信群机器人" };
  return settings.channels.map(channel => ({
    id: `lexorder-notify-${channel.platform}`,
    label: names[channel.platform],
    category: "消息推送",
    domains: channel.webhookHost ? [channel.webhookHost] : [],
    configured: channel.webhookConfigured,
    enabled: channel.enabled,
    region: "未知；按用户填写的实际服务或组织代理配置说明",
    execution: "由当前连接的律迹服务器发起；该服务器可能位于本机或远程",
    destination: "群机器人 HTTPS 地址；组织代理以实际显示域名为准",
    dataTypes: channel.includeMatterName
      ? ["已选类别的日期与数量", "案件名称", "事项标题", "已有案件动态摘要"]
      : ["已选类别的日期", "类别", "数量"],
    notes: [
      "群内可见成员可以阅读消息；不发送材料正文、附件或短信全文。",
      "测试只发送固定示例；域名显示不包含路径、token、key 或加签密钥。",
      "签名只用于当前消息请求，设置和发送记录保存在服务器私有配置目录。",
    ],
  }));
}
```

三个稳定条目 ID 为 `lexorder-notify-feishu`、`lexorder-notify-dingtalk`、`lexorder-notify-wecom`。不得仅从品牌或域名宣称已确认服务地域。未配置通道仍可显示“未配置”；禁用通道显示已保存目标但不自动发送。

日历订阅的外发范围与群机器人独立：上游平台订阅会发布私有日历快照，合并源会带案件名称；群机器人名称开关不作用于日历。手册已经单独说明，P7A 如展示日历通道应按上游实际账号端点登记。

## 7. 中文帮助入口与日历现状

`docs/user-guide-zh/15-integrations.md` 已完整提供使用步骤。`scripts/help-docs.mjs` 的现有 `helpDocFiles()` 已扫描整个 `docs/user-guide-zh/`，不用重复追加扫描逻辑。

在 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 现有中文工具主题表中，紧接 `09-ledger-watch.md` 行追加：

```md
| 群机器人推送、外部日历订阅、Windows WPS 打开 | [15-integrations.md](references/15-integrations.md) |
```

在 `docs/user-guide/lexorder-mainland.md` 的工具表末尾追加：

```md
| Settings → Customization → group bots; Calendar → Subscribe; Files → Open with → WPS | Configure message destinations, understand calendar subscription availability and open local documents in WPS on Windows. | [Integrations](15-integrations.md) |
```

在 `docs/user-guide/screens.md` 的 Customization 相关表格追加：

```md
| Customization > Group bots; Files > Open with > WPS | Configure daily group reminders and test messages; open local documents in an installed Windows WPS component | [Integrations](15-integrations.md) |
```

整合帮助时沿用仓库原有文档生成流程更新 `screens.json`。本执行者按任务约定只做类型检查，没有运行文档生成、测试或构建。

日历部分没有另写服务：已读上游 `calendar/ical.ts`、`subscriptions.ts`、`routes/calendar.ts`、日历订阅界面与 `calendar-import.ts`。现有普通“订阅”入口依赖账号及远端 entitled；已有本地 feed API 与普通 UI 的平台订阅是两条路径。不能把本地 localhost 地址当作第三方可抓取的 URL。

中文序列化按 UTF-8 的 75 字节折行；全天保日期。中国期限/中国大陆缺省导入用 `Asia/Shanghai`，手工新建取设备时区，通用 schema / 非内地导入仍可能默认 `Europe/Berlin`。本包不改这些既有默认值，手册逐项说明。飞书、钉钉、企业微信的现行资料不足以确认统一的任意 ICS URL 入口；手册明确区分账户同步、文件导入、URL 订阅和 CalDAV，提供可核实的系统日历步骤，不虚构平台菜单。

## 8. registration-points.md 追加表

在 `docs/lexorder/registration-points.md` 末尾追加下面小节；具体最终行号由集成者在合入时补上：

```md
## LW-P9A-N · 群机器人、日历说明与 WPS

| 已有文件与定位 | 接线用途 |
| --- | --- |
| packages/types/package.json / exports | 导出 type-only 的 lexorder-notify。 |
| apps/server/src/routes/lexorder.ts / registerLexorderRoutes | 一次注册 host-owner 的通知设置与测试路由。 |
| apps/server/src/server.ts / checkLexorder、scheduledRunner.start | 在 P6 每日检查完成后运行持久去重的群摘要。 |
| apps/app/src/react-app/domains/settings/pages/shell-view.tsx / MatterWatchSettings 后 | 挂载中文群机器人设置。 |
| apps/desktop/electron/file-applications.mjs / getApplicationsForFile | Windows 按后缀发现 WPS 组件。 |
| apps/desktop/electron/main.mjs / __openWithApp | Windows 使用已发现组件安全打开本地文件。 |
| apps/server/src/lexorder/destinations.ts / P7A 注册表 | 显示三个通道的实际主机名、内容类型与启用状态。 |
| 帮助主题表、lexorder-mainland.md、screens.md | 加入 15-integrations.md 并随原帮助生成流程更新。 |
```

## 9. 核对来源、决定与验证

### 官方资料

- [飞书：自定义机器人使用指南](https://open.feishu.cn/document/client-docs/bot-v3/add-custom-bot?lang=en-US)：已取得完整签名示例。秒级时间戳；HMAC 密钥为 `timestamp + 换行 + secret`，签空串，Base64 放 JSON；兼容 `code / StatusCode`。
- [钉钉：自定义机器人安全设置](https://open.dingtalk.com/document/robots/customize-robot-security-settings)：保留主文档入口；本次抓取未能解析主站正文。实现采用毫秒时间戳、secret 作 HMAC 密钥、`timestamp + 换行 + secret` 作签名数据、Base64 后通过 URLSearchParams 单次编码的群 Webhook 协议；[阿里云钉钉群通知配置](https://help.aliyun.com/zh/yunxiao/user-guide/dingtalk-group-notification-configuration-guide)核对 Webhook 与 SEC 密钥配置。没有宣称已验证所有组织的新建入口或统一下线日期。
- [企业微信：群机器人配置说明](https://developer.work.weixin.qq.com/document/path/91770) / [消息推送配置入口](https://developer.work.weixin.qq.com/document/path/99110)：本次主站正文抓取不可用；使用 text/key/errcode 协议，不虚构 HMAC。[腾讯神笔连接器说明](https://help.apaas.cloud.tencent.com/docs/product/使用指南/流程定义/连接器)可核对 key 和 2048 字节文本上限。2048 是本模块三平台统一产品上限，不宣称它也是飞书或钉钉的官方上限。
- 日历能力、WPS 目录及 Apple URL 订阅的官方来源逐项链接在中文手册；平台资料不能证明任意 ICS URL 入口的地方写明“未核实”。
- 已读取参考仓库 `zaenzhang/LexOrder` 的 main：`src/lib/notifications/email.ts`、`src/server/reports/push-weekly.ts`、`weekly-push-core.ts`。参考“未配置跳过、自动流程与手动入口分离、摘要合并及持久去重”的结构，没有引入其 Prisma/SMTP 运行时。

### 我替你做的决定

每个平台先提供一个群地址；默认匿名且关闭自动发送；测试使用保存的修订版本；按现有每日心跳发送一次合并摘要。仅持久化设置、日期进度、尝试 ID 和脱敏状态，不存外发正文。候选不自动登记，已登记改期仍以日历为准。WPS 必须同时接发现和打开。无法证实的日历入口不写成产品能力。

### 本次验证

完成两轮人工通读及独立交叉复核，修复旧表单绕过修订号、保存后测试换目标、网络持锁排队、失败动态进度前移、损坏配置错误泄露、重复日程单次标题识别和中文注册表路径问题。

严格 `tsc --noEmit` 检查以本包新文件为 roots：服务端 8 个 TS、共享类型、前端 2 个 TS/TSX 和 WPS 的 `allowJs/checkJs` 均通过，无诊断。检查使用工作区外临时配置映射待登记的共享子路径，并复用现有依赖和已生成的帮助类型；没有修改任何已有源码/包清单以促成通过。

按任务要求未运行任何测试、构建、文档生成或真实 Webhook 发送；未在 Windows 实机启动 WPS，也未创建第三方日历订阅。这些是集成后的人工验证事项，不能从类型检查推断已经成功。

集成者人工回查可用合成案件：三平台分别保存/测试；核对暂停后不自动发、匿名消息无名称、已登记开庭改期、全天与北京时间；同日重启不重复、平台拒绝后次日动态仍可出现；确认中文目录中的 DOCX/XLSX/PPTX/PDF 使用正确 WPS 组件；日历先验证可达 URL，再验证对应客户端能力。不要把本说明中的主站抓取限制当成平台接口已停用的结论。
