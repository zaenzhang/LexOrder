# LW-BRAND · 品牌残留盘点

> 状态：分段进行中。最后一行记录接替点；完整结论和逐条替换方案将在本文件及 `../integration/INTEGRATION-BRAND.md` 汇齐。
>
> 仓库：`zaenzhang/Lexorder-lw`；审计基线：`6284f44d98e7e7367c5a78664f96558800fadaa2`（`main`，2026-12-07）。本任务只新增这两份文档，不改代码、共享文件、发行配置或已有手册。

## 1. 范围、证据与分类

搜索对象包括 LegalWork（大小写不敏感）、Eigenwelt、eigenweltlabs、com.eigenweltlabs、Europe/Berlin，以及它们关联的官网、反馈、下载、更新、安装包身份、窗口标题和帮助入口。不能按字符串批量替换：同一文件可能同时出现以下三类。

| 类别 | 判定 | 处理 |
| --- | --- | --- |
| (a) 用户可见 | 当前入口的品牌、用户下载的产物、安装及权限说明、帮助、反馈目的地；默认关闭但重新启用会露出的入口也单列 | 逐条提出方案，优先使用已有 Lexorder 配置覆盖；实际第三方服务身份须如实说明 |
| (b) 内部标识 | 包名、import、IPC、工具名、配置键、协议、历史目录、数据格式、测试夹具、开发记录；已被 Lexorder 配置覆盖的上游默认值 | 保留兼容性和上游合并边界；不因含品牌字符串而重命名 |
| (c) 上游许可/版权 | LICENSE、THIRD_PARTY_NOTICES、源文件授权头、依赖归属 | 必须保留原始声明；与律迹自身的产品介绍分开呈现 |

### 1.1 搜索办法与边界

- 已读取 `AGENTS.md`、本任务单和 `docs/lexorder/registration-points.md` 的相关接入点；任务限定“只读 + 方案”，不运行构建、产品测试或界面操作。
- GitHub 插件普通搜索返回空结果；REST 代码搜索同时给出 `incomplete_results=true`。这些结果**不能证明没有残留**。
- 用已有本地检索材料执行只读 `rg`，只提取命中行，再与 GitHub 基线的完整**文件树元数据**核对。没有克隆或下载全仓内容快照。
- 基线树返回 `truncated=false`，含 5,724 个文件对象；本地候选源的 4,390 个跟踪路径中，有 4,322 个基线文件 blob 完全一致且不在工作区修改列表中。缺失、不同或正在修改的文件另行通过 GitHub 必要片段核对，不能用旧副本直接作证。
- 下文行号以基线为准；合并者应按符号或文案定位，避免并行 main 新提交造成行号偏移。目录中的历史评审、测试样例及许可来源，不能当作当前界面露出。

### 1.2 已确认的配置边界

| 文件:行 | 类别 | 事实与建议 |
| --- | --- | --- |
| `packages/types/src/lexorder-flags.ts:6-11` | (b) 配置边界 | 现有开关为 `subscription: false`、`telemetry: false` 和 sandbox 默认值；当前没有通用的产品名、网站或反馈地址字段。不能假称某个不存在的品牌开关已覆盖所有入口。 |
| `docs/lexorder/registration-points.md:29-68` | (b) 接入记录 | 已有独立发行、更新源配置的接线记录；后续逐项以实际源码验证，不只看历史行号。 |
| `docs/lexorder/registration-points.md:70-111` | (b) 接入记录 | 订阅与遥测按已有开关接入；隐藏入口和仍可达的支持/下载路径分别判断，不把关闭订阅理解成所有上游网络入口均关闭。 |


## 2. (a) 桌面、安装与发行入口

“当前可见”与“沿用旧发布命令才会生效”分别标注。优先级只表示集成次序，不新增门禁、弹窗或白名单。

| ID / 优先级 | 文件:行 | 类别与实际状态 | 建议 |
| --- | --- | --- | --- |
| D01 / 高 | `apps/desktop/electron/release-feeds.mjs:4-6`；`updater.mjs:39-41,51-52,70-71,383`；`main.mjs:205-207,567-573,3175-3179` | (a) 独立手动下载路径。空更新源已关闭自动更新，但架构下载 IPC 仍直接使用默认上游 feed；发布页可回落 `eigenweltlabs/legalwork`。 | 统一使用已有 Lexorder 更新/仓库配置；空配置沿用 `unavailable` / 空下载地址，不能把用户导向上游安装器。见集成 D01。 |
| D02 / 中 | `apps/desktop/electron-builder.yml:121,124-126`；`electron-builder.lexorder.yml:35-36`；`apps/desktop/package.json:5-8` | (a) 安装元数据。四项 macOS 权限解释仍称 LegalWork；Lexorder overlay 未覆盖 extendInfo 或源 package 的描述/author 联系信息。源作者归属和安装发行联系人不是同一含义。 | 用现有 Lexorder builder overlay 提供显示说明、产品描述及真实发行联系人；不冒称新的签名主体，不替换版权。 |
| D03 / 中 | `apps/desktop/electron/main.mjs:1238,1298,1328,1331,1334,2029`；`runtime.mjs:43,333,336,339,1069,1992,1997` | (a) 退出遮罩 `Stopping LegalWork services`、服务/引擎错误与恢复提示。 | 使用既有 APP_NAME / 发行名称或等义无品牌说明；仅改显示字符串，不更名 IPC、状态码或内部类名。 |
| D04 / 中 | `apps/desktop/electron/support-bundle.mjs:73,80,131,197`；`main.mjs:404` | (a) 用户导出的 `legalwork-support-*.txt`、`legalwork-diagnostics-*.json` 和 support bundle 标题仍为上游产品。 | 仅新导出文件名、文本头和错误说明走 Lexorder 品牌；`support-bundle.mjs:122,128` 的请求头和诊断格式标识属 (b)，保留。 |
| D05 / 中 | `apps/desktop/electron/audio/dictation-hud-renderer.js:50,63`；`recorder-server-request.mjs:1-4`；`model-manager.mjs:293` | (a) 原生录音 HUD 英/德打开按钮、断连及模型格式错误独立于主 i18n，仍写 LegalWork。 | 通过现有 HUD 初始化数据或共用品牌资源覆盖；保留 ONNX、sherpa-onnx 等真实技术名称。 |
| D06 / 中 | `apps/desktop/electron/host-approvals.mjs:19`；`mail-draft.mjs:112`；`office-addin-platform.mjs:345`；`actaport.mjs:91`；`open-computer-use.mjs:31` | (a) 已有宿主动作标题与 Office/邮件权限恢复说明。系统应用名已覆盖为 Lexorder，提示却让人寻找 LegalWork。 | 只修改既有标题和说明中的应用名；不新增确认流程、不改权限行为。 |
| D07 / 中 | `apps/desktop/electron/office-addin-cert.mjs:24-26`；`office-addin-cert-web.mjs:40-41`；`apps/desktop/build/installer.nsh:18,29-30` | (a) 新证书的显示 subject 和卸载进度仍 LegalWork；同文件的旧 CA 清理名称同时承担 (b) 兼容功能。 | 新安装显示名走发行配置，两套证书生成路径保持一致；保留旧证书识别/正常清理，不能给存量证书或 registry GUID 做字符串改名。 |
| D08 / 低 | `apps/desktop/electron/browser-native-host.mjs:163,167,180,196`；`browser-panel.mjs:1000`；`ui-control-server.mjs:91,98,117,119,125`；`opencode-state-dir.mjs:53`；`app-url.mjs:58` | (a) 浏览器、自动化、重启和连接失败的外显错误仍 LegalWork。 | 由共用品牌资源或不带品牌的明确错误表达；origin/鉴权/工具连接逻辑保持其原有行为。 |
| D09 / 中，条件 | `.github/workflows/release-macos-aarch64.yml:130,137,147`；`alpha-macos-aarch64.yml:100`；`alpha-windows-x64.yml:81`；`apps/desktop/package.json:17-19`；`electron-builder.azure.yml:10-13` | (a) 若沿用上游发布入口，会生成 LegalWork Release 标题、正文和上游下载链接；Azure 模板仍是上游签名身份。没有据此断言当前包已经这样发布或签名。 | 新增 Lexorder 发布包装，复用现有 overlay；发布名、资产前缀、正文链接和更新源来自同一实际配置。证书主体以真实证书为准。 |
| D10 / 低，条件 | `.github/ISSUE_TEMPLATE/bug.yml:2,52-55`；`feature.yml:34` | (a) 用户打开该仓库反馈表单时，仍被要求报告 LegalWork 版本。 | Lexorder 专用反馈表单使用本产品称谓；保留 OpenCode 事实。私有源码仓库不自动等于公开客服入口。 |

### 2.1 已生效覆盖及需要保留的桌面标识

| 文件:行 | 分类 / 事实 | 处置 |
| --- | --- | --- |
| `apps/desktop/electron/lexorder-distribution.mjs:4-10,27-37`；`main.mjs:3,189-198,492-500` | (b) 已有默认覆盖：Lexorder、`com.lexorder.app`、`lexorder` 协议及独立数据目录。`LEGALWORK_*` 是复用的配置接口。 | 保留环境变量和上游 fallback；不误报默认 appId 仍为 `com.eigenweltlabs.legalwork`。 |
| `apps/desktop/electron/main.mjs:431-432,948-949,1781,3013,3035-3045` | (a) 菜单/托盘/初始窗口标题已用 APP_NAME；生产模式仍可被前端 page title 覆盖，只有开发模式阻止该事件。 | 与 U02 的 HTML 默认标题共同处理，不能只改一个常量后声称生产窗口已全部完成。 |
| `apps/desktop/electron-builder.lexorder.yml:1-10,35-40`；`apps/desktop/package.json:18` | (a) 已覆盖的 appId/productName/protocol/artifactName/publish 和独立打包入口。 | 保留现有覆盖，D02 只补遗漏字段。 |
| `apps/desktop/electron/main.mjs:1075-1077` | (b) 接受旧 `legalwork://` / `legalwork-dev://` 启动参数是兼容解析；不是 OS 已注册旧协议的证据。 | 保留旧参数识别；主动生成的 Office 启动链接按 U05/S02 改用实际发行协议。 |
| `apps/desktop/electron/updater.mjs:269,282,290` | (b) `com.eigenweltlabs.legalwork.ShipIt` 是上游 Squirrel preferences/cache domain。 | 不作为普通 UI 文案替换；未来实际更新验收单独核对其与独立 appId 的行为。 |
| `scripts/release/refresh-alpha-feeds.mjs:7,27-28,43,53-56`；`report-download-stats.mjs:28-35` | (b) 旧发布脚本有仓库不匹配退出；遥测关闭会提前结束下载统计。 | 不能据字符串断言 fork 默认会向上游写 release 或上报统计；本轮不改这些协议/源代码。 |
| `apps/desktop/scripts/electron-dev.mjs:11-12`；`prepare-electron-dev.mjs:22-23,28` | (b) 开发身份已覆盖，`LegalWork Dev.app` 构建缓存路径仍保留。 | 不把构建缓存、helpers/sidecars 名称当正式产品名，不做无关重命名。 |


## 3. (a) 应用界面、Office 入口与三语文案

下表 (a) 指用户可见；“条件可见/旧入口不可达”不能写成所有默认用户都能看到。编号可由根代理重排。

| 编号 | 文件:行 | 类别、实际状态与证据 | 建议 |
| --- | --- | --- | --- |
| U01 | `apps/app/src/react-app/shell/shell-config.tsx:111-113,193,243-252`；`apps/app/src/react-app/domains/session/sidebar/app-sidebar.tsx:661-668,798-811` | (a)，默认活动入口。`appName`、`sidebarBrandName` 默认 `LegalWork`；未自定义 logo 时加载 `legalworkMarkDark`。组织 `branding` 已能覆盖 appName/sidebarBrandName/logo，侧栏确实消费 sidebarBrandName/logo。 | 走既有 `ShellConfig` / 组织 branding 覆盖产品默认，新增 Lexorder 品牌配置与图标，保留用户和组织自定义优先级。注意 `appName` 字段虽然有注释，目前未发现实际标题消费者，不能认为只设置它即完成 HTML/原生标题替换。 |
| U02 | `apps/app/index.html:6,8-11`；`apps/app/taskpane.html:7`；`apps/app/overlay.html:7`；`apps/app/live-overlay.html:7`；`apps/app/src/react-app/domains/session/chat/session-page.tsx:1310-1328` | (a)，启动/Office/悬浮页可见。HTML 标题仍 `LegalWork` / `LegalWork Overlay` / `LegalWork Live Overlay`。主会话挂载后 `document.title=windowTitle`，会覆盖初始标题为页面/案件名称，所以不能说会话全程固定旧标题。 | 在 Lexorder 构建入口的 HTML 转换/配置覆盖中统一默认标题与 favicon；保留会话中的案件/页面标题。正常 app 与 Word add-in 使用不同 Vite 构建配置，均需接入。无需逐页改上游 HTML。 |
| U03 | `apps/app/public/legalwork-logo.svg:5`；`apps/app/src/react-app/domains/session/sidebar/sidebar-customization.tsx:9,126`；`apps/app/src/app/extensions.ts:192-197` | (a)，图形与默认文案。公开 SVG 内有实际 `LegalWork` 文本；侧栏/自定义预览和内置 voice 图标消费上游命名资源。静态文件名本身是 (b)，是否显示必须看引用。 | 新增 Lexorder 图形资源，并由品牌配置选择；不靠重命名所有旧资源解决。`provider-icon.tsx:44-47` 在真实 Eigenwelt provider 下显示的品牌标识应保留真实供应商含义，不能连带改成 Lexorder。未对 PNG/长路径 SVG 做肉眼图形判定。 |
| U04 | `apps/app/src/i18n/locales/zh.ts:2915-2916,5119-5121,5361-5362,5474,5484,5773-5775,6679,7732-7735`；`en.ts:2914-2915,5104-5106,5346-5347,5459,5469,5759-5761,6713,7840-7844`；`de.ts:2555-2556,4867-4869,5131-5132,5252,5262,5594-5596,6599,7784-7787` | (a)，当前实际加载的三语言。主页“与 LegalWork 一起工作”、准备/启动、隐藏窗口、语言设置、反馈/帮助、录音 Live 标题等仍用旧产品名。`i18n/index.ts:1-3,31,46-50` 只注册 en/de/zh；其它语种文件不是默认可达 UI。 | 新增 Lexorder 三语显式 key 覆盖表，在既有翻译查找入口读覆盖后回落上游；品牌纯展示词替换 Lexorder。保持键名、占位符、复数与 locale→en 回退。不要对所有字符串运行全局替换。 |
| U05 | `apps/app/src/i18n/locales/zh.ts:4194-4237`（Office 说明段）；`en.ts:4153-4202`；`de.ts:3792-3856`；`apps/app/src/word-addin/office.ts:139-148` | (a)，活动 Office 入口。文案要求安装/寻找 LegalWork 加载项；“打开桌面应用”硬编码 `legalwork://open`。桌面子审计证实只注册 `lexorder` 协议；旧参数兼容处理不等于 OS 注册旧协议。 | 按发行协议输出 `lexorder://open`（开发模式跟随已有发行协议）。同步产品描述与安装后可见名称，配合 server Office manifest 元数据一并交集成者，不只改按钮名。函数名 `openLegalworkApp` 保留 (b)。 |
| U06 | `apps/app/src/react-app/domains/recorder/capture.ts:192,236`；`apps/app/src/react-app/domains/session/voice/voice-panel.tsx:424`；`apps/app/src/i18n/locales/en.ts:6524-6638`（对应 zh/de 录音权限文案） | (a)，错误/权限指引可见。要求去 macOS 权限面板找 LegalWork / LegalWork Dev；发行安装名已是 Lexorder，会引导用户找错对象。 | 从发行显示名读取“Lexorder / Lexorder Dev”后插入三语权限文案；保留系统的权限项名称和开发版可能显示 Electron/终端的实际提示。不是修改权限逻辑，也不新增确认。 |
| U07 | `apps/app/src/word-addin/word-document-tools.ts:113-114`；`apps/app/src/react-app/domains/session/artifacts/artifact-docx-editor.tsx:271,365-368,387,640,781,832` | (a)，会进入用户文档。Word 合成修订作者为 `LegalWork`；编辑器的新修订/评论/AI回复作者为 `LegalWork AI`，空 reviewer 回退旧名。不是 copyright 声明。 | 仅将新生成修订、评论和回退作者改为发行品牌（如 Lexorder / Lexorder AI），已有文档的历史作者和用户填写 reviewer 原样保留。 |
| U08 | `apps/app/src/components/chat/calendar-event-draft-card.tsx:99,173` | (a)，当前日历草稿卡可见。加载错误与“Add/Update/Added to LegalWork calendar”均硬编码英文。 | 抽为 Lexorder 三语 key，显示“添加到案件日历/更新案件日历”等现有功能名称；动作值 `run("legalwork")` 保留为 (b) 内部协议，不更名路由或数据类型。 |
| U09 | `apps/app/src/react-app/shell/session-route.tsx:2837-2839`；`apps/app/src/react-app/domains/connections/provider-auth/provider-auth-modal.tsx:441-455` | (a)，常规模型连接条件可见。会话传入 `onEigenweltSignIn` 不受 subscription=false 控制；模态框见 handler 就添加并置顶 `Eigenwelt Subscription`。因此“订阅关了，所有上游商业入口都隐藏了”不成立。 | 将内置推广/订阅登录注入沿既有 `lexorderFlags.subscription` 接点处理，subscription=false 不注入推广入口；保留用户确实配置的 Eigenwelt provider ID 和真实服务名。不要把 Eigenwelt OAuth/付费服务仅改名成 Lexorder 服务。 |
| U10 | `apps/app/src/react-app/domains/session/sidebar/support-contact-actions.tsx:11,20-34`；`support-menu.tsx:22-30,77-79`；`apps/app/src/react-app/shell/loading-overlay.tsx:23-38`；`apps/app/src/i18n/locales/zh.ts:5796`、`en.ts:5782`、`de.ts:5617` | (a)，已认证旧账户/条件可见。无动态值班人时邮箱回退 `chris@eigenweltlabs.com`；原有工单确认标题写“向 Eigenwelt Labs 发送”。未认证用户不显示该邮箱按钮。subscription=false 并未直接消除此支持路径。 | 支持目标从 Lexorder 发行配置/真实支持服务读；不得杜撰邮箱/域名。未配置时保留本地帮助与日志导出，不展示指向上游的产品支持动作；如仍为用户显式使用的 Eigenwelt 服务，应如实标识供应商支持，不能只替换标题继续发上游。协调 server/desktop 工单目标；不新增确认或门禁。 |
| U11 | `apps/app/src/react-app/design-system/extension-detail-modal.tsx:637,645,653` | (a)，扩展详情 Discovery 文案。显示 `~/Library/Application Support/com.eigenweltlabs.legalwork[/dev]/legalwork-ui-control.json`，而 Lexorder 安装使用独立身份，照抄路径会读错文件。环境变量名 `LEGALWORK_UI_CONTROL_DISCOVERY` 和 JSON 文件名是 (b)。 | 用桌面实际数据目录/发现路径展示，优先现有 bridge 返回值；新增发行路径格式函数作为回退。保留环境变量和 discovery 文件协议名，不把它们全替换。 |
| U12 | `apps/app/src/react-app/design-system/extension-detail-modal.tsx:111,116,118-119`；`apps/app/src/react-app/domains/settings/pages/skills-view.tsx:750`；`apps/app/src/react-app/shell/control/control-provider.tsx:639,646` | (a)，扩展类型、内置技能徽标和工具能力展示/响应写 LegalWork。 | 通过品牌配置/三语 key 仅替换展示词；扩展 kind、工具 ref、控制 action ID 保持 (b)。 |
| U13 | `apps/app/src/react-app/shell/desktop-runtime-boot.ts:119,137,198`；`route-workspaces.ts:135`；`settings-route.tsx:1026,1040,1054,1097`；`apps/app/src/react-app/domains/connections/provider-auth/store.ts:301,687,719,738,776`；`apps/app/src/react-app/domains/connections/provider-auth/provider-auth-modal.tsx:1067`；`apps/app/src/react-app/domains/settings/state/extensions-store.ts:1376,1455`；`apps/app/src/react-app/domains/wiki/use-research-wiki.ts:19` | (a)，异常/状态分支仍有硬编码 LegalWork server/worker 文本。不是内部类型名；setError/setStatus 或 throw 后显示给用户。 | 将用户会读到的这些错误/状态抽为品牌覆盖翻译 key，不更名 `LegalworkServerClient`、API请求头或 server 内部标识。 |
| U14 | `apps/app/src/react-app/domains/session/surface/session-surface.tsx:163,261`；`apps/app/src/app/data/commands/browser-setup.md:3,6,9,11`；`apps/app/src/app/data/skill-creator.md:14-20,80` | (a)，可进入助手响应/帮助或复制对话的产品自称。`session-surface` 导出/复制助手头写 LegalWork；内置提示给 agent 的产品名会传导到用户回答。工具名 `legalwork_skill_create/list` 是 (b)。 | 用新增 Lexorder 资源覆盖显示描述/产品自称；底层工具名、路径和原有技能内部 API 不改。skill-creator.md 的工作流前后矛盾另属文档问题，本轮只记录品牌。 |
| U15 | `apps/app/src/app/constants.ts:159-186`；`apps/app/src/i18n/locales/en.ts:4960,4964,7521`、`zh.ts:4975,4979,7420`、`de.ts:4694-4700,7460` | (a)，真实第三方服务介绍（不要误改）。LegalMemory 配置链接指向 `https://eigenweltlabs.com/legalmemory`，这是该服务说明；“makers of LegalWork”是上游作者事实而非 Lexorder 的作者。 | 在 Lexorder 产品目录呈现为可选第三方 LegalMemory 服务，调整“第一方/默认推荐”定位，不将服务域名、供应商名或 provider logo 伪改为 Lexorder。若产品不展示此可选服务则由既有 catalog 配置控制；不加许可白名单。 |
| U16 | `apps/app/src/i18n/locales/en.ts:5339`、`zh.ts:5354`、`de.ts:5123`；`apps/app/src/react-app/domains/settings/pages/preferences-view.tsx:64` | (a)，模型目录来源文案与产品名混合。遥测 false 只跳过 telemetry 选项；这不证明模型目录的真实来源已经改成 Lexorder。 | 产品名部分覆盖为 Lexorder；来源供应商按真实 model catalog endpoint 表示，不能仅将“从 Eigenwelt 获取”文字改成虚假的 Lexorder 来源。集成时需对照服务端模型目录的真实配置。 |

### 3.1 条件入口、已覆盖内容与兼容标识

| 文件:行 | 类别与判断 | 建议 |
| --- | --- | --- |
| `packages/types/src/lexorder-flags.ts:6-11`；`apps/app/src/react-app/domains/settings/shell/settings-page.tsx:276-280`；`apps/app/src/react-app/domains/session/sidebar/eigenwelt-account-menu.tsx:38,55,65,71-82`；`apps/app/src/react-app/shell/session-route.tsx:1233-1241,3238-3241` | (a，已有覆盖)，账户标签、计划页/助手升级和侧栏订阅内容被既有 subscription=false 隐藏。telemetry=false 也已接欢迎页和隐私项。 | 保持开关接线；不因源码中仍有 account/plan 文案就再判“默认显示”。U09 是另外未沿此开关处理的入口。 |
| `apps/app/src/app/lib/release-channels.ts:4,10-15,40-47` | (b/旧客户端遗留)。声明仅 legacy Tauri endpoint；此次全 app 匹配未见 resolveUpdaterEndpoint 的消费者。 | 保留兼容代码/历史约定；若将来恢复旧客户端必须另行配置 Lexorder feed，不能把它直接判成当前 Electron 主更新源。 |
| `apps/app/src/app/lib/electron-alpha.ts:13-19,68-79`；`apps/app/src/react-app/domains/settings/state/debug-view-model.ts:450-457,927,934`；`apps/app/src/react-app/domains/settings/pages/debug-view.tsx:922-1036` | (a 的潜在旧入口，当前未挂载)。旧迁移页引用上游 alpha 发布页，但 `electronMigrationAvailable:false` 隐藏整节。当前 Electron alpha 更新功能是另一条 host updater 链。 | 恢复迁移界面时先走发行配置；本轮不要将 dormant helper 描述为默认自动下载。`<LegalWork.app.migrate-bak>` 在这里是旧迁移真实备份名，不能仅改文案造成找不到旧数据。 |
| `apps/app/src/react-app/design-system/web-unavailable-surface.tsx:14,40,45` | (a 的潜在 UI 模板，当前未见任何调用/引用)。硬编码 `legalwork.app` 和 Download LegalWork Desktop，但全 app 同名匹配只在定义内。 | 如果重新挂载才用真实 Lexorder 下载配置；当前没有“用户点击一定导向上游官网”的可达性证据。可在残留表列条件状态，不作为阻断事实。 |
| `apps/app/src/i18n/index.ts:4,129`（4 为 language key；129 行附近为状态声明）以及 `shell-config.tsx:129`；`apps/app/index.html:16-17` | (b)。语言/外观/布局存储键 `legalwork.*` 和旧键回退用于现有用户兼容。 | 本轮保留，不做全局更名；品牌替换不迁移用户设置存储。主报告引用精确锚点可用 i18n/index.ts:4，shell-config.tsx:129，index.html:16-17。 |
| `apps/app/src/react-app/domains/back-office/timesheet-clipboard.ts:3-13` | (b)。`application/x-legalwork-time-row+json` 与 `LegalWork time entry v1\n` 是成对编解码协议，虽然剪贴板可贴出文字也不能作为普通文案直接替换。 | 保留 v1 读写兼容；未来若要新格式必须有双读迁移，不属此次品牌替换。 |
| `apps/app/src/react-app/shell/app-menu.tsx:9-11`；`apps/app/src/app/lib/opencode.ts:153-154,207`；各 `@legalwork/types` import 和 `__LEGALWORK_ELECTRON__` | (b)。IPC事件、HTTP头、JS桥、包名和类型标识。 | 保留原名，以免破坏宿主/服务端兼容和增加上游合并冲突。 |
| `apps/app/src/react-app/design-system/provider-icon.tsx:27,44-47`；provider `eigenwelt` / LegalMemory 来源链接 | (a，真实外部服务身份) + (b，provider ID)。 | 不误标为 Lexorder 自有服务。只替换自己的产品默认/推广定位；用户主动配置的外部服务仍如实显示。 |
| `apps/app/*-preview.html`、`src/*-preview.tsx`、测试 fixture | (b)，开发预览/合成示例；不是默认产品入口。 | 保留样例标识，必要时同步界面演示另案处理；不把测试值、测试时区列为生产默认。 |
| `apps/app/public/third-party/*/*LICENSE*`、`*NOTICE*` | (c)，第三方许可/notice。 | 按原文保留，品牌覆盖不能把上游作者/依赖权利人替换为 Lexorder。 |

### 3.2 翻译覆盖范围

`en.ts`、`de.ts`、`zh.ts` 均与 GitHub 基线 blob 完全一致。去掉 import/comment 后，rg 候选中包含 `LegalWork/Eigenwelt/eigenweltlabs/旧协议` 的行分别为 391/390/389。该数是关键词行数，不是独立缺陷数量，也不意味着所有 key 都在默认路径可达。

三语重点键族：`home.*`、`welcome.*`、`boot.*`、`settings.*`、`support.*`、`office_addins.*`、`recorder.*`、`voice.*`、`config.*`、`providers.*`、`extensions.*`、`calendar.*`、`timeWorkspace.*`、`timesheets.*`、`tasks.*`、`wiki.*`、`control.*`、`mcp.quick_connect_legalwork_ui_*`。`account.* / ai_plans.* / trial.* / premium_upsell.*` 需按隐藏状态归类，真实服务商名不能机械换。

已有可接点：`i18n/index.ts:213-216` 的 `lookupEntry`；`:234-242` 的 plural lookup；`:254-279` 的 `t` 及插值。建议新增只读、显式按 key 的 Lexorder overlay，先 overlay 同语，再同语原表，再英文 overlay / 原表，保持复数与插值契约。不要直接对译文作 `replaceAll(/legalwork|eigenwelt/gi, ...)`，会误改协议、真实第三方说明和旧迁移文件名。三语有些词条是两行，正文行号不是 key 行号，查表时以 key 查找。

### 3.3 UI 时区已显式传值的反证

`apps/app/src/react-app/domains/calendar/deadline-dialog.tsx:63` 为 `item?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone`；`:101` 创建请求显式带 `timeZone`。`calendar-view.tsx:59-60` 将非全天事件按本机时区展示；`calendar-queries.ts:58-60` 查询外部日历也用本机时区。`components/chat/calendar-event-draft-card.tsx:123-124,151,156` 使用草稿已有 `current.timeZone`，未在 UI 改成 Berlin。所以不能写“全部日历默认 Berlin”；更准确是服务端省略字段的 schema 默认、聚合/导出兜底仍需改，已有事件/个人时区必须保留。

## 进度（只追加）

- 2026-12-07 · 阶段 1：完成任务规则、基线、搜索索引限制、文件树校验和分类方法；下一步汇入桌面发行、界面/帮助、服务端/时区的逐项证据。
- 2026-12-07 · 阶段 2：完成桌面/安装/发行 10 组 (a) 清单及已生效覆盖反证；下一步汇入界面、帮助、服务端/时区，并完善同编号集成方案。
- 2026-12-07 · 阶段 3：完成 UI U01–U16、三语覆盖、Office 旧协议、新文档作者与条件入口反证；下一步汇入文档/帮助和服务端/时区。
