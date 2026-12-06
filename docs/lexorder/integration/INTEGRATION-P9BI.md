# LW-P9B-IM：飞书、钉钉、企业微信自建应用接入

## 0. 交付边界与接入顺序

按 `docs/lexorder/dispatch/batch3/full-P9BI.md` 交付，仅新增文件；没有修改群机器人 `notify/index.ts`、既有路由、设置页、案件页、翻译、桌面密钥入口或其他并行包文件。实现不等于已在发布版挂载；本节代码供集成者一次接好。

顺序：共享类型出口 → 路由 → 设置和案件入口 → 翻译 → 数据去向 → 帮助索引。以文件内函数名和相邻语句定位，不依赖易变行号。不增加审批、确认弹窗、白名单或数据外发阻断；沿用现有 host-owner 凭证管理权限。

| 平台 | 待办 | 日程 | 指定群消息 |
| --- | --- | --- | --- |
| 飞书自建应用 | 创建任务 | 应用可写日历内创建、更新 | 机器人所在群的分页历史；不含话题回复和媒体下载 |
| 钉钉企业内部应用 | 工作待办，须真实详情链接 | 组织者主日历创建、更新 | 当前企业应用 token 模式返回 `unsupported` |
| 企业微信自建应用 | 当前 CorpID + Secret 模式返回 `unsupported` | 应用日程创建、读取后更新 | 普通应用凭证返回 `unsupported`；会话存档不是本接口 |

本包选择由案件页手动触发，不增设后台定时器、OAuth 用户登录或事件接收服务。群机器人每日摘要保持原逻辑。`AppConnector` 的 `sendTodo`、`syncEvent`、`readGroupMessages` 三个入口结构统一，另有只取 token 的 `testConnection`。

## 1. 共享类型、模块与打包

在 `packages/types/package.json` 的 `exports` 中，紧接现有 `./lexorder-notify`；如 LW-INT2 尚未登记它，一并加以下两项，已存在的不重复加：

```json
"./lexorder-notify": "./src/lexorder-notify.ts",
"./lexorder-im-apps": "./src/lexorder-im-apps.ts"
```

服务端只有 type import 读取这两份共享契约，运行时校验在新增 `notify/apps/schema.ts` 内使用已有 `zod`。无需新增依赖、改锁文件或给公共 schema bundle 加入口。新增 server/app 源码随现有 TypeScript/Vite 路径编译。

凭证保存在现有 `storage-oauth.vault` 的独立条目 `lexorder:notify:apps:v1`；复用 `oauthVaultPath`、`OAuthVault.setEntry/getEntry`，不新建另一个加密方案。设置版本和凭证同条目原子保存，Secret 不回显。access token 仅在内存缓存，按完整凭据隔离、提前刷新、并发单飞；换密钥会失效旧缓存。

P7A 的 `prepareLexorderVaultKey` 仍在原有启动点执行；本包不改 `main.mjs`，不将解密后的密钥交给渲染进程，不写环境配置 JSON。系统密钥链、既有 `.key` 或独立服务器环境变量的行为完全沿用上游。

## 2. 服务端路由

在 `apps/server/src/routes/lexorder.ts` import 区加入：

```ts
import { registerLexorderImAppRoutes } from "../lexorder/notify/apps/routes.js";
```

在 `registerLexorderRoutes(options)` 函数末尾、现有 `registerLexorderNotifyRoutes(options)` 后加入一次；如果该行尚未由 LW-INT2 接入，放在 `registerP6Routes(options)` 后即可：

```ts
  registerLexorderImAppRoutes(options);
```

新增注册函数复用 `RouteOptions` 已有的 `routes/config/jsonResponse/readJsonBodyLimited/ensureWritable/requireClientScope/listP6Workspaces`，不需要给 `server.ts` 的路由调用新增参数。案件从 `listP6Workspaces(ctx)` 的可访问集合解析，不信任客户端传入本地路径。全部路由为现有 host-token + owner，拒绝 agentAccess；不新增助手工具。

| 方法及路径（带 `/lexorder` 前缀） | 请求契约 | 返回 |
| --- | --- | --- |
| `GET /notify/apps/settings` | 无 | `AppSettingsView`，不含 Secret/token |
| `PUT /notify/apps/settings` | `AppSettingsPatch` | 更新后版本；空 Secret 明确清除并停用，省略保留 |
| `POST /notify/apps/test` | `AppOperationInput` | `AppConnectionResult`；只重新取令牌 |
| `POST /workspaces/:id/notify/apps/sync` | `AppMatterSyncInput` | 逐项 `AppMatterSyncResult` |
| `POST /workspaces/:id/notify/apps/resolve` | `AppSyncResolutionInput` | `{ message }`；核对结果后的恢复 |
| `POST /workspaces/:id/notify/apps/messages/preview` | `AppMessagesReadInput` | `AppMessagesPreview` 或明确不支持 |
| `POST /workspaces/:id/notify/apps/messages/import` | `AppMessagesImportInput` | `AppMessagesImportResult` |

所有读取响应 `Cache-Control: no-store`；请求体上限 32 KiB。只有配置保存、同步、恢复关联和材料导入执行现有 `ensureWritable`。测试及预览不在案件写文件。错误只返回本地中文说明/数字状态码，不透传平台正文、token-bearing URL 或异常 cause。

### 客户端超时公开签名

`apps/app/src/app/lib/legalwork-server.ts` 中，返回客户端对象的 `lexorder` 方法已有 `...options` 转发。仅将该方法 `options` 参数的内联类型替换为以下完整类型，保留参数默认值 `= {}` 及现有 `requestJson` 方法体：

```ts
{
  method?: "GET" | "POST" | "PUT";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}
```

不要改动方法体对台账导入、chronology、evidence/export、redaction preview/apply/restore 的已有 `timeoutMs: 0` 例外，也不要删掉其他并行包后续增加的例外。新增客户端通过现有 wrapper 传递这些字段：测试/群预览/材料导入 45 秒，同步 300 秒。现有 wrapper 已实际展开这些 options，所以新增文件可独立通过类型检查；公开签名补齐是为其他调用者和维护者明确能力。服务端批次另有四分钟处理预算，单个平台 HTTP 请求 15 秒，不无限重试。

## 3. 设置入口和案件入口

### 设置 → 自定义

在 `apps/app/src/react-app/domains/settings/pages/shell-view.tsx` import 区加入：

```tsx
import { NotifyAppsSection } from "@/lexorder/notify/apps-section";
```

在 `ShellCustomizationView` 的现有 `<NotifySection client={client} />` 之后插入；该入口未接入时放在 `<MatterWatchSettings client={client} />` 后，保留既有条目：

```tsx
      {client && <NotifyAppsSection client={client} />}
```

本区含三张卡片：平台凭证、启用、期限/开庭、待办/日历选择、日历/负责人/群编号及钉钉详情页。企业微信参与人留空时不改平台参与人，明确填写才管理名单。Secret 空白保留，普通“清除”按钮明确删除；连接测试不发送示例消息。设置冲突保留编辑并提示刷新，不把旧修改自动覆盖到新版本。

### 案件首页

在 `apps/app/src/react-app/domains/workspace/project-home.tsx` import 区加入：

```tsx
import { NotifyAppsMatterPanel } from "@/lexorder/notify/apps-section";
```

在 `ProjectHome` 已有案件动态/期限面板旁插入以下 JSX，沿用本函数已有的 `client`、`workspaceId`：

```tsx
      <NotifyAppsMatterPanel client={client} workspaceId={workspaceId} />
```

该面板展示平台、同步回执、待核对项的关联恢复、群消息分页预览及当前页入卷。组件内部按服务器 URL、凭据 scope、案件 ID 隔离状态，卸载取消请求，不将上案快照或结果带到下一案。未配置时提示前往自建应用设置；缺少 host-owner 连接时沿用服务器权限提示。

不挂入 `opencode-plugins/lexorder-tools.ts`，也不修改群机器人 `notify/index.ts`、P6 定时检查或原生期限计算。群读取与发送的所有动作都由这里的明确按钮发起。

## 4. i18n

新增界面默认中文；共享翻译登记片段在本节末尾列出。将 `lexorder.im_apps.*` 条目插入 `apps/app/src/i18n/locales/zh.ts`、`en.ts`、`de.ts` 的默认导出对象，放在已有 `lexorder.*` 条目旁。新增组件使用这些键并保留中文未登记兜底；不修改现有词条。

### `apps/app/src/i18n/locales/zh.ts`

```ts
  "lexorder.im_apps.title": "企业自建应用",
  "lexorder.im_apps.matter_title": "企业自建应用",
  "lexorder.im_apps.matter_sync_title": "{platform}案件同步",
  "lexorder.im_apps.save": "保存设置",
  "lexorder.im_apps.test": "测试连接",
  "lexorder.im_apps.save_test": "保存并测试连接",
  "lexorder.im_apps.sync": "同步本案期限与开庭",
  "lexorder.im_apps.read": "读取群消息",
  "lexorder.im_apps.import": "将当前页存入案件材料",
  "lexorder.im_apps.next_page": "读取下一页",
  "lexorder.im_apps.refresh": "刷新应用设置",
  "lexorder.im_apps.working": "正在处理…",
  "lexorder.im_apps.imported": "本页已存入材料",
  "lexorder.im_apps.reload": "重新加载",
  "lexorder.im_apps.discard": "放弃本页修改",
  "lexorder.im_apps.read_title": "读取指定群消息",
  "lexorder.im_apps.revision_conflict": "应用设置已有变更，本次操作未开始。请刷新后核对设置。",
  "lexorder.im_apps.request_failed": "操作未完成，请检查服务器连接和平台配置后重试。",
  "lexorder.im_apps.write_uncertain": "未能取得操作结果。请先核对平台记录；再次同步会显示已记录的结果，结果待核对项可关联平台记录后继续。",
```

### `apps/app/src/i18n/locales/en.ts`

```ts
  "lexorder.im_apps.title": "Enterprise custom apps",
  "lexorder.im_apps.matter_title": "Enterprise custom apps",
  "lexorder.im_apps.matter_sync_title": "{platform} case sync",
  "lexorder.im_apps.save": "Save settings",
  "lexorder.im_apps.test": "Test connection",
  "lexorder.im_apps.save_test": "Save and test connection",
  "lexorder.im_apps.sync": "Sync this case's deadlines and hearings",
  "lexorder.im_apps.read": "Read group messages",
  "lexorder.im_apps.import": "Save this page to case materials",
  "lexorder.im_apps.next_page": "Read next page",
  "lexorder.im_apps.refresh": "Refresh app settings",
  "lexorder.im_apps.working": "Processing…",
  "lexorder.im_apps.imported": "This page is saved",
  "lexorder.im_apps.reload": "Reload",
  "lexorder.im_apps.discard": "Discard page changes",
  "lexorder.im_apps.read_title": "Read messages from a selected group",
  "lexorder.im_apps.revision_conflict": "App settings have changed. This operation has not started. Refresh and review the settings.",
  "lexorder.im_apps.request_failed": "The operation did not complete. Check the server connection and app configuration, then try again.",
  "lexorder.im_apps.write_uncertain": "The operation result could not be retrieved. Check the platform records first. Sync again to see saved results; link any existing platform record for items with an uncertain result before continuing.",
```

### `apps/app/src/i18n/locales/de.ts`

```ts
  "lexorder.im_apps.title": "Unternehmenseigene Apps",
  "lexorder.im_apps.matter_title": "Unternehmenseigene Apps",
  "lexorder.im_apps.matter_sync_title": "Aktensynchronisierung mit {platform}",
  "lexorder.im_apps.save": "Einstellungen speichern",
  "lexorder.im_apps.test": "Verbindung testen",
  "lexorder.im_apps.save_test": "Speichern und Verbindung testen",
  "lexorder.im_apps.sync": "Fristen und Verhandlungstermine dieser Akte synchronisieren",
  "lexorder.im_apps.read": "Gruppennachrichten lesen",
  "lexorder.im_apps.import": "Diese Seite als Aktenmaterial speichern",
  "lexorder.im_apps.next_page": "Nächste Seite lesen",
  "lexorder.im_apps.refresh": "App-Einstellungen aktualisieren",
  "lexorder.im_apps.working": "Wird verarbeitet…",
  "lexorder.im_apps.imported": "Diese Seite ist gespeichert",
  "lexorder.im_apps.reload": "Neu laden",
  "lexorder.im_apps.discard": "Änderungen auf dieser Seite verwerfen",
  "lexorder.im_apps.read_title": "Nachrichten einer bestimmten Gruppe lesen",
  "lexorder.im_apps.revision_conflict": "Die App-Einstellungen wurden geändert. Dieser Vorgang wurde noch nicht gestartet. Aktualisieren und prüfen Sie die Einstellungen.",
  "lexorder.im_apps.request_failed": "Der Vorgang wurde nicht abgeschlossen. Prüfen Sie die Serververbindung und die App-Konfiguration und versuchen Sie es erneut.",
  "lexorder.im_apps.write_uncertain": "Das Ergebnis konnte nicht abgerufen werden. Prüfen Sie zunächst die Einträge auf der Plattform. Synchronisieren Sie erneut, um gespeicherte Ergebnisse anzuzeigen. Bei unklarem Ergebnis können Sie einen vorhandenen Plattform-Eintrag verknüpfen und dann fortfahren.",
```

## 5. P7A 数据去向

新增 `notify/apps/destinations.ts` 提供 `imAppDestinationTargets(config)`，只读取加密配置的脱敏视图，不探测平台、不刷新 token。返回每个平台两个稳定目标：认证 `im-app:<platform>:auth` 和业务 API `im-app:<platform>:api`。域名分别为飞书 `accounts.feishu.cn` / `open.feishu.cn`、钉钉 `api.dingtalk.com`、企业微信 `qyapi.weixin.qq.com`；凭证参数不进入目的地视图，地域保留未知。

为了按 P7A 已有注册 API 独立展示失败而不隐藏其他连接器，在 `apps/server/src/lexorder/destinations.ts` import 区加入：

```ts
import { join as joinDestinationConfigPath } from "node:path";
import { imAppDestinationTargets } from "./notify/apps/destinations.js";
```

若该文件已有 `join` 导入，可直接复用现有 `join` 并把下一段别名改为 `join`；不要重复引入相同绑定。在 `for (const source of builtins) registerDestinationSource(source);` 后加入一次：

```ts
registerDestinationSource({
  id: "lexorder-im-apps",
  channel: "connector",
  read: context => imAppDestinationTargets({
    configPath: joinDestinationConfigPath(context.storage.configDirectory, "config.json"),
  }),
});
```

`configDirectory` 是 P7A 的实际服务器配置目录；`oauthVaultPath` 只依赖配置文件所在目录，并继续遵循 `LEGALWORK_STORAGE_STORE` 覆盖。这里没有创建新 `config.json`。此新增 helper 对 `DestinationTarget` 仅 type import，不构成运行时循环。

数据去向展示应用密钥的认证请求、案件/事项标题和日期、负责人标识、详情页 URL、群号和分页查询条件。群原文由平台返回后按用户动作存本案；不读取其他案件、不传附件。所有目的地项目只显示，无地域白名单或确认门槛。

## 6. 帮助、屏幕清单和注册台账

### 帮助主题

在 `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 的 Question / Read 表内，紧接群机器人或中国内地工具条目追加：

```md
| 飞书、钉钉、企业微信自建应用，待办与日程同步，群消息入卷 | [21-im-apps.md](references/21-im-apps.md) |
```

在 `docs/user-guide/index.md` 的主题表中追加：

```md
| How do I connect Feishu, DingTalk or WeCom custom apps, sync case dates or import group messages? | [IM custom apps](21-im-apps.md) |
```

在 `docs/user-guide/screens.md` 的表中追加：

```md
| Settings > Customization > Enterprise custom apps | Save application credentials, test the token connection and choose sync content | [IM custom apps](21-im-apps.md) |
| Project Home > Enterprise app sync | Sync registered case dates, review delivery results and import the selected page of group messages | [IM custom apps](21-im-apps.md) |
```

在 `scripts/help-docs.mjs` 的屏幕清单 `panels` 数组末尾追加以下两个对象；`helpDocFiles()` 已扫描 `docs/user-guide-zh/`，不用再改扫描函数：

```js
{ id: "lexorder-im-apps-settings", guide: "21-im-apps.md", source: "apps/app/src/lexorder/notify/apps-section.tsx" },
{ id: "lexorder-im-apps-matter", guide: "21-im-apps.md", source: "apps/app/src/lexorder/notify/apps-section.tsx" },
```

集成者随后在本轮约束允许的发布阶段按原流程生成 `docs/user-guide/screens.json`；本执行者没有运行 docs 生成、构建或测试。

### 旧手册能力表

在 `docs/user-guide-zh/15-integrations.md` 的“飞书、钉钉和企业微信日历怎么接”表格后、其“表中‘未核实’……”说明前插入：

```md
已经接入企业自建应用的版本，可以通过 [企业自建应用](21-im-apps.md) 将已登记期限、开庭事项直接写入平台日历，并使用平台实际支持的待办或群历史接口。它与本章的群 Webhook、ICS 订阅是不同入口。应用身份、权限、凭证和不支持的能力请以该章为准。
```

### registration-points.md

在 `docs/lexorder/registration-points.md` 末尾追加，实际行号由集成者接入后填写：

```md
## LW-P9B-IM · 企业自建应用

| 既有文件及锚点 | 接线用途 |
| --- | --- |
| packages/types/package.json / exports | 导出 lexorder-im-apps；保留 lexorder-notify |
| apps/server/src/routes/lexorder.ts / registerLexorderRoutes | 一次挂载 registerLexorderImAppRoutes |
| apps/app/src/app/lib/legalwork-server.ts / lexorder | 公开已有透传 timeoutMs 选项 |
| apps/app/src/react-app/domains/settings/pages/shell-view.tsx | NotifyAppsSection 设置入口 |
| apps/app/src/react-app/domains/workspace/project-home.tsx | NotifyAppsMatterPanel 案件入口 |
| apps/app/src/i18n/locales/zh.ts、en.ts、de.ts | lexorder.im_apps.* 键 |
| apps/server/src/lexorder/destinations.ts / builtins 后 | 注册只读的自建应用数据去向来源 |
| legalwork-help/SKILL.md、docs/user-guide/index.md、screens.md、scripts/help-docs.mjs | 帮助主题与两个面板登记 |
| docs/user-guide-zh/15-integrations.md | 指向新的直接 API 接入说明 |
```

## 7. 同步与材料语义

1. 复用 `readWatchDeadlines`、`occurrences`、`listCourtSmsCandidates` 和现有时区工具，读取已登记且有效的期限和开庭；不推算新的法律期限，也不登记待选候选。范围为北京时间今天至未来三十天；日程显示保留原记录时区。
2. 仅日期事项用原时区 `00:00—次日00:00` 的定时区间；不冒称平台全天标记。可用且仍对应当前日期的既有计算 cutoff 用作待办时间；其余仅日期待办为该时区当日最后一秒的提醒。缺失有效结束时间的事件暂显示一小时并在说明标注，不能作为庭审长度。
3. 已同步日程按平台应用身份、目标日历/管理员、案件和原始事项编号关联更新；密钥轮换不改变关联身份。变更目标日历或账号会建立新目标关联，旧目标记录留在平台，不自动删。
4. 待办为发送时快照，重复同步不会重复创建。来源变化时结果明确提示到平台修改原待办；不声称待办已随日程更新。
5. 网络写入前把 `pending` 原子落盘；成功后保存远端编号。超时/中断/成功回执丢失保留 `uncertain` 或 `pending`，不自动重发。用户在平台核对后关联记录，或标记平台无此记录，下次手动继续。这是结果恢复，不是额外审批。
6. 同步记录在案件 `.legalwork/lexorder/notify/apps-sync.json`，不含应用秘密。保留一万条去重记录；到上限只对新的事项返回未发送，保留本批其他回执，不能清掉旧去重记录后重新发。
7. 平台返回的群消息页在服务端缓存快照，绑定配置位置、案件 ID、案件内容根、平台、设置版本；15 分钟、最多 32 页、总计 16 MiB、单页最多 2 MiB。客户端不能提交任意消息正文冒充平台响应。改群、改时间或翻页时前端清旧预览；未保存的上一页不会自动入卷。
8. 导入时保存原始消息 JSON、Markdown 草稿、来源/内容摘要的导入记录，状态 `draft`；以内容摘要命名目录并原子发布。重复导入先核对已保存文件摘要，内容变化不覆盖。仅存当前页，不下载外链、文件或图片，不自动加入证据清单。飞书 chat 历史不包括话题回复，不能声称完整会话取证。

## 8. 官方依据、决定与复核边界

已读 P9A-N 通知模块、P7A 保管库接点、注册台账和 P2/P4/P5/P5C/P6 集成约定；参考仓库 `zaenzhang/LexOrder` 的 README 可读取，已核对其现有技术栈和交付范围。本包的日期、材料路径、权限及配置直接复用 Lexorder-lw 现有能力，没有复制或依赖参考仓库的业务实现。

| 平台 | 已核对依据 |
| --- | --- |
| 飞书令牌 | [自建应用 tenant token](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/authentication-management/access-token/tenant_access_token)：当前 OAuth client_credentials 接口 `POST https://accounts.feishu.cn/oauth/v3/token`，读取 `access_token/expires_in` |
| 飞书任务、日历、消息 | [任务 v2](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/task-v2/overview)、[日历 v4](https://open.feishu.cn/document/server-docs/calendar-v4/overview)、[群历史](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/message/list)，并对照 [官方 SDK](https://github.com/larksuite/node-sdk/tree/main/code-gen/projects) 的 task/calendar/im 字段 |
| 钉钉 | [企业内部 token](https://open.dingtalk.com/document/orgapp/obtain-the-access_token-of-an-internal-app)、[工作待办](https://open.dingtalk.com/document/orgapp/add-dingtalk-to-do-task)、[创建日程](https://open.dingtalk.com/document/orgapp/create-event)、[修改日程](https://open.dingtalk.com/document/orgapp/modify-event) 的官方 `.md` 原文；[官方 MCP](https://github.com/open-dingtalk/dingtalk-mcp) 交叉核对 `Todo.Todo.Write`、`Calendar.Event.Write` |
| 企业微信 | [官方应用客户端](https://github.com/WecomTeam/wecom-openclaw-plugin/blob/main/src/agent/api-client.ts)、[官方常量](https://github.com/WecomTeam/wecom-openclaw-plugin/blob/main/src/types/constants.ts) 核对 CorpID/Secret token；[创建日程](https://developer.work.weixin.qq.com/document/path/93648)、[更新](https://developer.work.weixin.qq.com/document/path/97720)、[读取](https://developer.work.weixin.qq.com/document/path/97724)、[会话存档](https://developer.work.weixin.qq.com/document/path/91774) 保留官方入口 |

飞书、钉钉的接口路径、请求字段及权限按官方文档和官方 SDK 核对。企业微信开发者站本轮直接读取受访问限制；token 与凭证类型已由官方源码交叉核对，**未声称完整取得其当前日程 schema 正文**。其日程字段与权限仍应在有访问条件的环境按上述官方入口复核。没有真实三平台企业应用凭证，本轮未进行租户 API 联调；没有发送任何真实消息或创建真实日程。

我替你做的决定：国内平台固定官方 API 域名；不提供任意 API 代理地址输入；凭证使用既有保管库；无用户 OAuth/回调服务；同步手动触发；不支持能力原样明确呈现；群资料按页保存；不自动删除或完成远端事项。上述均已体现在代码和中文手册，没有另加发送许可流程。

### 验证记录

新增文件已两轮通读复核，修复令牌失效与在途刷新竞态、写入前取消误报、满额回执丢失、企业微信参与人/提醒保留、消息快照跨案隔离；最后对照最新 main 修正集成片段，保留其他并行包已有的客户端超时配置。新增服务端、前端和适配器三项定向 TypeScript 严格检查均以退出码 0 通过，未产生诊断错误。按本批规定未运行任何测试、构建、文档生成或真实平台业务请求。

在已具备仓库原有依赖、补丁和生成资源声明的环境，定向检查命令：

```sh
pnpm --filter @legalwork/server exec tsc --noEmit -p src/lexorder/notify/apps/tsconfig.typecheck.json
pnpm --filter @legalwork/app exec tsc --noEmit -p src/lexorder/notify/tsconfig.typecheck.json
```

本轮云端无法取得 Git 命令行私有仓库认证，按任务单回退为 GitHub 插件读取固定提交的源码到工作区，并最终通过 GitHub Git Data API 基于提交前最新 `main` 原子创建提交、以 expected-head 更新分支；不新建分支、不建 PR、不强推。类型检查使用实际仓库源码与实际依赖；原有自动生成资源的类型声明直接从现有生成器声明读取，未运行生成器或替换业务实现。
