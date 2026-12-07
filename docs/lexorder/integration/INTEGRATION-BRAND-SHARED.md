# LW-BRAND-A · 共享文件品牌接线清单

接收方：当前获授权修改共享文件的集成对话。依据 [full-BRANDA.md](../dispatch/batch9/full-BRANDA.md)、[INTEGRATION-BRAND.md](INTEGRATION-BRAND.md) 与 [BRAND-RESIDUE.md](../review/BRAND-RESIDUE.md)。非共享实现与逐段提交 SHA 见 [BRAND-A-REPORT.md](../review/BRAND-A-REPORT.md)。

**本文件列出的共享接线尚未由 LW-BRAND-A 实施。** 本轮没有修改 `main.mjs`、`electron-builder.lexorder.yml`、settings、project-home、已有 i18n、`components/ui`、`routes/lexorder.ts`、`lexorder-tools.ts`、`registration-points.md`、`INT4-REPORT.md`、中文手册或 `lexorder-help/references/` 的已有文件。不要把非共享代码已推送理解为全部用户入口已改完。

## 1. 下载入口：D01

文件：`apps/desktop/electron/main.mjs`。

- `release-feeds.mjs` 已导出 `RELEASE_PAGE_URL`，它来自 `LEXORDER_RELEASE_CONFIG.releasePageUrl`。将 main 目前只导入 `RELEASE_REPOSITORY` 的接点改为消费该导出，并删除本地 `https://github.com/${RELEASE_REPOSITORY}/releases/latest` 拼接。若文件没有其它仓库变量消费者，移除不用的 import。
- 没有实际发行仓库时保持空发布页地址，沿既有 unavailable/空链接处理；不能把空仓库拼成 `https://github.com//releases/latest`，也不能用私有源码仓库冒充公开安装源。
- updater、release metadata 与 architecture helper 已统一到 Lexorder 配置。空 feed 不发架构下载请求，feed-only 不偷偷回上游 GitHub，匹配本发行 `lexorder-` 资产前缀。
- main 的两处 architecture-download 调用继续复用已有 feed map。原注释若仍称固定 Eigenwelt 站点回退，按实际配置含义修正。
- 静态消费接点完成后，后续运行验证应区分空配置、仅 feed、feed+repository 以及 stable/prerelease/alpha；本轮未运行这些场景。

## 2. 安装元数据与原生提示：D02 / D03 / D04

| 编号 | 共享文件与接点 | 具体接线 |
| --- | --- | --- |
| D02 | `apps/desktop/electron-builder.lexorder.yml` | 在现有 `mac.extendInfo` 覆盖 `NSAppleEventsUsageDescription`、`NSMicrophoneUsageDescription`、`NSAudioCaptureUsageDescription`、`NSInputMonitoringUsageDescription` 四项本产品称谓，保持各自权限用途；通过 overlay 的 `extraMetadata.description` 给出 Lexorder 产品描述。真实发行联系人仅采用已确认内容。保留源包作者、上游许可证、真实证书主体与当前未签名配置；不得写成已经签名。 |
| D03 | `apps/desktop/electron/main.mjs` | 退出遮罩 `Stopping LegalWork services`、启动/引擎错误、恢复及关闭说明中，只将本产品名称参数化为已有 `APP_NAME`；开发覆盖值仍优先。审计基线定位：1238、1298、1328、1331、1334、2029。不得对外部异常、用户文件或整个源码做全局替换。 |
| D04 | 同上，技术诊断保存默认文件名 | 现有 `defaultSupportBundleFileName().replace("support-", "diagnostics-").replace(/\.txt$/, ".json")` 已能把新 `lexorder-support-*.txt` 派生为 `lexorder-diagnostics-*.json`。**这里无需额外改代码**，后续只核对保存框；header、format、schemaVersion 保持。 |

桌面其余恢复提示、原生 HUD、新 Office CA subject 与新旧 CA 正常清理已在非共享代码中处理。未操作证书库、安装或卸载产品。

## 3. 三语主表与相关 settings：U04 / U05 / U06 / U10 / U12 / U13 / U15 / U16

文件：`apps/app/src/i18n/locales/zh.ts`、`en.ts`、`de.ts`，以及需要的既有翻译查找接点。只处理当前加载的中、英、德语，不把未加载语种列作本轮完成范围。

### 3.1 查找与保留约定

可以采用现有方案中的显式按 key 品牌覆盖表：同语覆盖 → 同语原表 → 英文覆盖 → 英文原表。在 `lookupEntry` 这一层接入，使复数候选和插值沿原实现继续工作。也可对明确本产品文案做逐 key 窄改。保留 key、占位符、复数、语言设置键和旧配置兼容。

**不要运行针对 LegalWork/Eigenwelt 的全局字符串替换。** 保留真实第三方服务、固定 OAuth 客户端注册名、历史迁移文件名、内部 `legalwork://app/...` 路由、provider ID、命令、API 和数据字段。

### 3.2 必接条目

| 编号 | 键或文件 | 具体处理 |
| --- | --- | --- |
| U04 | `home.placeholder`、`home.prompt_label`；审计所列 `home.*`、`welcome.*`、`boot.*`、`settings.*`、`support.*`、`recorder.*`、`voice.*`、`config.*`、`providers.*`、`extensions.*`、`calendar.*`、`timeWorkspace.*`、`timesheets.*`、`tasks.*`、`wiki.*`、`control.*`、`mcp.quick_connect_legalwork_ui_*` | 本产品中文称“律迹”，英/德语用 Lexorder。当前三语主表中的启动、准备、隐藏窗口、语言设置、帮助和 Live 等品牌显示仍待集成。账户/套餐隐藏文案按真实第三方语义保留，不能只改品牌宣称自有订阅。 |
| U05 | `office_addins.*` 及 Office 查找/安装说明 | 按已实施的 manifest 和 shell 显示律迹/Lexorder 加载项及 Open Lexorder；OS 打开应用使用 `lexorder://open`。当前生产/开发版都注册 `lexorder`，不自造 `lexorder-dev`。微软等第三方名称和内部帮助协议保持。 |
| U06 | `recorder.dictation_step_permission_mac`、`recorder.perm_dev_hint` 及 mic/screen/automation/login-items 提示 | 系统面板要寻找的应用名为 Lexorder / Lexorder - Dev；保留开发环境可能显示 Electron、终端或 IDE 的真实说明。非共享 capture/voice 错误已采用 `app/lexorder-brand-messages.ts` 三语文案，系统权限行为和请求次数未改。 |
| U10 | `support.description`、`support.description_signed_out`、`support.ask`、`support.starter_label`、troubleshoot/model/ticket 相关说明 | 默认仅承诺应用内帮助和本地诊断/问题描述，不再要求“登录桌面即可向团队发工单”。本轮已停用默认上游联系人/工单，并删除个人邮箱 fallback。若保留可选 Eigenwelt 服务支持，应明确为该第三方服务。 |
| U10 | `support.ticket_confirm_title` | 现有真实目的地仍为 Eigenwelt 的可选第三方工单路径；**不能把确认标题直接改成发送给律迹**。按需要明确“第三方 Eigenwelt Labs”，保持原确认流程与实际对象一致；本轮不发送消息。 |
| U12 | `apps/app/src/react-app/domains/settings/pages/skills-view.tsx` 内置技能徽标 | 仅将产品显示名接 `@/app/lexorder-brand` / 对应三语文案。extension kind、skill/tool 标识不变。 |
| U13 | `apps/app/src/react-app/shell/settings-route.tsx`，审计基线 1026、1040、1054、1097 | server-not-connected、保存 OPENAI_API_KEY 后扩展状态、当前项目连接错误采用同义三语 Lexorder 文案。可复用 `lexorder-brand-messages.ts` 并补必要键；保持配置字段、实际动作与失败条件。 |
| U13 | `apps/app/src/react-app/domains/settings/state/extensions-store.ts`，基线 1376、1455 | `LegalWork server cannot write plugins for this workspace.` 改同义产品说明；权限结果、插件写入路径不改。 |
| U15 | `mcp.quick_connect_legalmemory_desc` | 标为“Eigenwelt Labs 提供的可选第三方知识索引”。目录已直接消费新的三语说明并取消默认 featured；共享 key 可同步。保留 LegalMemory 真名、服务 URL、供应商图标和实际部署前提，不虚构律迹自有服务。 |
| U16 | `settings.model_catalog_updates_desc`、`settings.model_catalog_updates_load_failed`、相关 privacy 文案与 preferences-view | 只覆盖本产品名称；来源仍是实际 Eigenwelt 模型目录。可以写“从第三方 Eigenwelt 获取最新模型列表；关闭后，律迹使用已保存或内置列表”。订阅/遥测关闭不等于目录在线更新已关闭；不替换全局平台 URL，不宣称新目录已部署。 |

U08 草稿卡的三态/错误已直接消费新的三语模块：**添加到案件日历 / 更新案件日历 / 已添加到案件日历**，英文为 **Add to project calendar / Update project calendar / Added to project calendar**。内部 `run("legalwork")` 保持。其它帮助/UI 文案应与这些实际标签对齐。

已保存的个人/组织 branding（包括曾被序列化保存的旧默认名称）继续优先；不得批量覆盖真正的自定义名称。新默认可以通过既有编辑/重置入口恢复。

## 4. 中文手册与随包副本：H07 / H08 / H09 / H10

以下每一项都要同步源目录 `docs/user-guide-zh/` 和包内 `apps/server/resources/lexorder/skills/lexorder-help/references/` 的同名已有文件。**两个目录本轮均未修改。**

| 编号 | 文件 | 具体接线 |
| --- | --- | --- |
| H07 | `10-destinations.md`、`lw-office-addins.md`、`lw-troubleshooting.md` | 产品服务/打开/重连/重启/询问称“律迹”，Office 加载项按新 manifest 名称查找。OS 启动协议采用 lexorder；内部 legalwork://app 导航和旧兼容文件名保持。没有支持目的地时只引导本地帮助/诊断，不留下上游个人邮箱作为律迹客服。 |
| H08 | `lw-workspaces-chats.md` | 原第 11 行的 com.eigenweltlabs.legalwork 默认根指引改成应用显示的实际项目路径或既有显示文件夹动作；安装版/开发版/显式指定目录互相独立。保留 .legalwork、.opencode、迁移后缀和旧目录，不迁移数据。 |
| H09 | `lw-models-fusion.md` | 默认先讲自配模型/本地提供商；“付费律迹账户”改为条件启用的第三方 Eigenwelt 账户。保留真实价格、币种、服务条款/隐私与目录来源，不称律迹订阅。可对齐已更新英文 models-fusion 结构。 |
| H10 | `lw-getting-started.md`、`lw-email.md`、`lw-integrations.md`、`lw-assistant.md`、`lw-feature-availability.md`、`lw-tasks-intake.md`、`lw-settings-privacy.md`、`lw-workspaces-chats.md`、`lw-troubleshooting.md` | 本地/自配提供商前置；第三方账户、托管同步、Gmail Eigenwelt 通道、支持工单都写明启用条件。保留 GitHub/Google/Microsoft 实际 OAuth 客户端注册名；不把真正的第三方服务只改字变成律迹服务。 |

新增英文帮助及技能说明已保留真实第三方身份、许可、工具 slug 和旧导航协议。H06 的英文源已全部按审计覆盖，但本轮未生成随包副本、未运行 `docs:generate` 或 `docs:check`；后续打包仍须沿仓库既有资源生成链消费这些源，不能把未生成的产物写成已验收。

## 5. 中文时区说明：S11 / S12 / X01

文件：`docs/user-guide-zh/15-integrations.md` 与 `apps/server/resources/lexorder/skills/lexorder-help/references/15-integrations.md`（原说明行分别为 154 与 152，按实际内容定位）。

把“通用 API 缺省 Europe/Berlin”的现状说明更新为已实施的行为：

1. 明确填写的时区保持；编辑草稿、同一条目和已有计算回执中的时区优先保留。
2. 只有确实省略时区才读取已有案件法域；当前 cn-hk 使用 Asia/Hong_Kong，其余无上下文输入以 Asia/Shanghai 兜底。没有新造用户设置字段。
3. 任务聚合在日期范围筛选前解析有效时区；返回、日历导出和订阅复用同一结果，全天日期与绝对时间不改。
4. 德国专用期限规则、TZID/VTIMEZONE、UID、明确时区和历史数据均保留。创建与草稿各自的既有校验错误合同也已保持。

## 6. 外部 UI MCP 的正式版消费：H13

文件：`apps/desktop/electron/main.mjs` 与 `apps/desktop/electron-builder.lexorder.yml` 的资源接线。

- 本仓库 `packages/legalwork-ui-mcp` 已覆盖本产品说明、当前 Lexorder discovery 路径和旧安装兼容；外部客户端复制示例使用实际 launch command 及既有 `LEGALWORK_UI_CONTROL_DISCOVERY`。
- 开发版读取本仓库源码，正式版当前仍返回 `npx -y legalwork-ui-mcp`，会消费远端已发布包。**本轮未发布 npm 包，不能称该生产远端包已经更新。**
- 正式发行可沿既有打包方式将本版包加入资源，再让宿主命令指向本版入口；也可使用实际已发布并已确认的发行包。不要虚构包地址或更名现有工具/server/package 标识。
- 保留 `getLegalworkUiMcpEnvironment` 的真实 discovery 环境变量；复制示例仅含该路径，不复制 bridge token 或其它凭据。

## 7. 接入记录与完成范围

共享代码由有权限的集成对话实际修改后，按已有职责维护 `registration-points.md` 与 `INT4-REPORT.md`。本文件本身不表示这些接线已经完成，也不新增门禁、确认弹窗、白名单或发布流程。

本轮非共享工作已分段推送 main，不建分支/PR，未执行测试、类型检查、构建、产品运行、证书操作、发行发布、工单或邮件发送。原版权/许可证、真实服务身份、固定 OAuth 身份、签名密钥、历史作者及稳定协议均保留。
