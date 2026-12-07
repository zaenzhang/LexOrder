# LW-BRAND · 品牌残留盘点

> 状态：已完成静态盘点。59 组用户可见/条件可见处理项与 [INTEGRATION-BRAND.md](../integration/INTEGRATION-BRAND.md) 逐一对应；代码与运行行为尚未修改。
>
> 仓库：`zaenzhang/Lexorder-lw`；审计基线：`6284f44d98e7e7367c5a78664f96558800fadaa2`（`main`，2026-12-07）。本任务只新增这两份文档，不改代码、共享文件、发行配置或已有手册。


## 结论与优先处理项

本产品已经有独立的 Lexorder 应用身份、发行 overlay、中文帮助与订阅/遥测开关，不能把仓库里每个上游字符串都判成默认可见问题。仍需优先交集成者处理的是真实操作目标和数据行为：

1. **D01 / D09 / H01–H02**：手动架构下载及部分发布/文档下载入口仍可能导向上游安装包；空源关闭自动更新并未覆盖独立手动路径。
2. **U05 / S01–S02**：活动 Office pane 和离线 shell 两处仍生成旧 OS 协议，manifest 的名称/发布者/支持地址也需同步；缓存 shell 改动需沿现有版本升级机制。
3. **U10 / S04 / H04**：支持对象与实际请求/邮件目标必须一致，不能只把“Eigenwelt”改字后仍作为律迹客服发送。
4. **S11–S12 / X01**：普通创建/草稿的省略时区、任务聚合和订阅导出仍有 Berlin 默认；CN 导入与德国专用规则须保留各自已明确的时区语义。
5. **U01–U08 / H06–H13 / S03 / S05**：统一当前 UI、权限指引、随包帮助、新文档作者及新 ICS 生成者；保留历史作者、内部标识和版权。

替换只针对本产品的展示/新输出及错误目的地。真实第三方服务、OAuth 注册名、证书 issuer、签名密钥、历史审计身份与上游版权均按事实保留。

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
| D01 / 高 | `apps/desktop/electron/release-feeds.mjs:4-6`；`apps/desktop/electron/updater.mjs:39-41,51-52,70-71,383`；`apps/desktop/electron/main.mjs:205-207,567-573,3175-3179` | (a) 独立手动下载路径。空更新源已关闭自动更新，但架构下载 IPC 仍直接使用默认上游 feed；发布页可回落 `eigenweltlabs/legalwork`。 | 统一使用已有 Lexorder 更新/仓库配置；空配置沿用 `unavailable` / 空下载地址，不能把用户导向上游安装器。见集成 D01。 |
| D02 / 中 | `apps/desktop/electron-builder.yml:121,124-126`；`apps/desktop/electron-builder.lexorder.yml:35-36`；`apps/desktop/package.json:5-8` | (a) 安装元数据。四项 macOS 权限解释仍称 LegalWork；Lexorder overlay 未覆盖 extendInfo 或源 package 的描述/author 联系信息。源作者归属和安装发行联系人不是同一含义。 | 用现有 Lexorder builder overlay 提供显示说明、产品描述及真实发行联系人；不冒称新的签名主体，不替换版权。 |
| D03 / 中 | `apps/desktop/electron/main.mjs:1238,1298,1328,1331,1334,2029`；`apps/desktop/electron/runtime.mjs:43,333,336,339,1069,1992,1997` | (a) 退出遮罩 `Stopping LegalWork services`、服务/引擎错误与恢复提示。 | 使用既有 APP_NAME / 发行名称或等义无品牌说明；仅改显示字符串，不更名 IPC、状态码或内部类名。 |
| D04 / 中 | `apps/desktop/electron/support-bundle.mjs:73,80,131,197`；`apps/desktop/electron/main.mjs:404` | (a) 用户导出的 `legalwork-support-*.txt`、`legalwork-diagnostics-*.json` 和 support bundle 标题仍为上游产品。 | 仅新导出文件名、文本头和错误说明走 Lexorder 品牌；`apps/desktop/electron/support-bundle.mjs:122,128` 的请求头和诊断格式标识属 (b)，保留。 |
| D05 / 中 | `apps/desktop/electron/audio/dictation-hud-renderer.js:50,63`；`apps/desktop/electron/audio/recorder-server-request.mjs:1-4`；`apps/desktop/electron/audio/model-manager.mjs:293` | (a) 原生录音 HUD 英/德打开按钮、断连及模型格式错误独立于主 i18n，仍写 LegalWork。 | 通过现有 HUD 初始化数据或共用品牌资源覆盖；保留 ONNX、sherpa-onnx 等真实技术名称。 |
| D06 / 中 | `apps/desktop/electron/host-approvals.mjs:19`；`apps/desktop/electron/mail-draft.mjs:112`；`apps/desktop/electron/office-addin-platform.mjs:345`；`apps/desktop/electron/actaport.mjs:91`；`apps/desktop/electron/open-computer-use.mjs:31` | (a) 已有宿主动作标题与 Office/邮件权限恢复说明。系统应用名已覆盖为 Lexorder，提示却让人寻找 LegalWork。 | 只修改既有标题和说明中的应用名；不新增确认流程、不改权限行为。 |
| D07 / 中 | `apps/desktop/electron/office-addin-cert.mjs:24-26`；`apps/desktop/electron/office-addin-cert-web.mjs:40-41`；`apps/desktop/build/installer.nsh:18,29-30` | (a) 新证书的显示 subject 和卸载进度仍 LegalWork；同文件的旧 CA 清理名称同时承担 (b) 兼容功能。 | 新安装显示名走发行配置，两套证书生成路径保持一致；保留旧证书识别/正常清理，不能给存量证书或 registry GUID 做字符串改名。 |
| D08 / 低 | `apps/desktop/electron/browser-native-host.mjs:163,167,180,196`；`apps/desktop/electron/browser-panel.mjs:1000`；`apps/desktop/electron/ui-control-server.mjs:91,98,117,119,125`；`apps/desktop/electron/opencode-state-dir.mjs:53`；`apps/desktop/electron/app-url.mjs:58` | (a) 浏览器、自动化、重启和连接失败的外显错误仍 LegalWork。 | 由共用品牌资源或不带品牌的明确错误表达；origin/鉴权/工具连接逻辑保持其原有行为。 |
| D09 / 中，条件 | `.github/workflows/release-macos-aarch64.yml:130,137,147`；`.github/workflows/alpha-macos-aarch64.yml:100`；`.github/workflows/alpha-windows-x64.yml:81`；`apps/desktop/package.json:17-19`；`apps/desktop/electron-builder.azure.yml:10-13` | (a) 若沿用上游发布入口，会生成 LegalWork Release 标题、正文和上游下载链接；Azure 模板仍是上游签名身份。没有据此断言当前包已经这样发布或签名。 | 新增 Lexorder 发布包装，复用现有 overlay；发布名、资产前缀、正文链接和更新源来自同一实际配置。证书主体以真实证书为准。 |
| D10 / 低，条件 | `.github/ISSUE_TEMPLATE/bug.yml:2,52-55`；`.github/ISSUE_TEMPLATE/feature.yml:34` | (a) 用户打开该仓库反馈表单时，仍被要求报告 LegalWork 版本。 | Lexorder 专用反馈表单使用本产品称谓；保留 OpenCode 事实。私有源码仓库不自动等于公开客服入口。 |
| D11 / 低，仅演示 | `scripts/dev-electron-regions.mjs:31`；`scripts/dev-two-electron-demo.mjs:18,30` | (a) 显式启动开发演示时的窗口名仍为 LegalWork Onboarding/Regions/Demo A/B，不是正式版默认标题。 | 用已有 appName override 注入对应 Lexorder 演示名称；隔离 profile、appIdentifier、进程匹配及环境键保留 (b)。 |

### 2.1 已生效覆盖及需要保留的桌面标识

| 文件:行 | 分类 / 事实 | 处置 |
| --- | --- | --- |
| `apps/desktop/electron/lexorder-distribution.mjs:4-10,27-37`；`apps/desktop/electron/main.mjs:3,189-198,492-500` | (b) 已有默认覆盖：Lexorder、`com.lexorder.app`、`lexorder` 协议及独立数据目录。`LEGALWORK_*` 是复用的配置接口。 | 保留环境变量和上游 fallback；不误报默认 appId 仍为 `com.eigenweltlabs.legalwork`。 |
| `apps/desktop/electron/main.mjs:431-432,948-949,1781,3013,3035-3045` | (a) 菜单/托盘/初始窗口标题已用 APP_NAME；生产模式仍可被前端 page title 覆盖，只有开发模式阻止该事件。 | 与 U02 的 HTML 默认标题共同处理，不能只改一个常量后声称生产窗口已全部完成。 |
| `apps/desktop/electron-builder.lexorder.yml:1-10,35-40`；`apps/desktop/package.json:18` | (a) 已覆盖的 appId/productName/protocol/artifactName/publish 和独立打包入口。 | 保留现有覆盖，D02 只补遗漏字段。 |
| `apps/desktop/electron/main.mjs:1075-1077` | (b) 接受旧 `legalwork://` / `legalwork-dev://` 启动参数是兼容解析；不是 OS 已注册旧协议的证据。 | 保留旧参数识别；主动生成的 Office 启动链接按 U05/S02 改用实际发行协议。 |
| `apps/desktop/electron/updater.mjs:269,282,290` | (b) `com.eigenweltlabs.legalwork.ShipIt` 是上游 Squirrel preferences/cache domain。 | 不作为普通 UI 文案替换；未来实际更新验收单独核对其与独立 appId 的行为。 |
| `scripts/release/refresh-alpha-feeds.mjs:7,27-28,43,53-56`；`scripts/release/report-download-stats.mjs:28-35` | (b) 旧发布脚本有仓库不匹配退出；遥测关闭会提前结束下载统计。 | 不能据字符串断言 fork 默认会向上游写 release 或上报统计；本轮不改这些协议/源代码。 |
| `apps/desktop/scripts/electron-dev.mjs:11-12`；`apps/desktop/scripts/prepare-electron-dev.mjs:22-23,28` | (b) 开发身份已覆盖，`LegalWork Dev.app` 构建缓存路径仍保留。 | 不把构建缓存、helpers/sidecars 名称当正式产品名，不做无关重命名。 |


## 3. (a) 应用界面、Office 入口与三语文案

下表 (a) 指用户可见；“条件可见/旧入口不可达”不能写成所有默认用户都能看到。编号可由根代理重排。

| 编号 | 文件:行 | 类别、实际状态与证据 | 建议 |
| --- | --- | --- | --- |
| U01 | `apps/app/src/react-app/shell/shell-config.tsx:111-113,193,243-252`；`apps/app/src/react-app/domains/session/sidebar/app-sidebar.tsx:661-668,798-811` | (a)，默认活动入口。`appName`、`sidebarBrandName` 默认 `LegalWork`；未自定义 logo 时加载 `legalworkMarkDark`。组织 `branding` 已能覆盖 appName/sidebarBrandName/logo，侧栏确实消费 sidebarBrandName/logo。 | 走既有 `ShellConfig` / 组织 branding 覆盖产品默认，新增 Lexorder 品牌配置与图标，保留用户和组织自定义优先级。注意 `appName` 字段虽然有注释，目前未发现实际标题消费者，不能认为只设置它即完成 HTML/原生标题替换。 |
| U02 | `apps/app/index.html:6,8-11`；`apps/app/taskpane.html:7`；`apps/app/overlay.html:7`；`apps/app/live-overlay.html:7`；`apps/app/src/react-app/domains/session/chat/session-page.tsx:1310-1328` | (a)，启动/Office/悬浮页可见。HTML 标题仍 `LegalWork` / `LegalWork Overlay` / `LegalWork Live Overlay`。主会话挂载后 `document.title=windowTitle`，会覆盖初始标题为页面/案件名称，所以不能说会话全程固定旧标题。 | 在 Lexorder 构建入口的 HTML 转换/配置覆盖中统一默认标题与 favicon；保留会话中的案件/页面标题。正常 app 与 Word add-in 使用不同 Vite 构建配置，均需接入。无需逐页改上游 HTML。 |
| U03 | `apps/app/public/legalwork-logo.svg:5`；`apps/app/src/react-app/domains/session/sidebar/sidebar-customization.tsx:9,126`；`apps/app/src/app/extensions.ts:192-197` | (a)，图形与默认文案。公开 SVG 内有实际 `LegalWork` 文本；侧栏/自定义预览和内置 voice 图标消费上游命名资源。静态文件名本身是 (b)，是否显示必须看引用。 | 新增 Lexorder 图形资源，并由品牌配置选择；不靠重命名所有旧资源解决。`apps/app/src/react-app/design-system/provider-icon.tsx:44-47` 在真实 Eigenwelt provider 下显示的品牌标识应保留真实供应商含义，不能连带改成 Lexorder。未对 PNG/长路径 SVG 做肉眼图形判定。 |
| U04 | `apps/app/src/i18n/locales/zh.ts:2915-2916,5119-5121,5361-5362,5474,5484,5773-5775,6679,7732-7735`；`apps/app/src/i18n/locales/en.ts:2914-2915,5104-5106,5346-5347,5459,5469,5759-5761,6713,7840-7844`；`apps/app/src/i18n/locales/de.ts:2555-2556,4867-4869,5131-5132,5252,5262,5594-5596,6599,7784-7787` | (a)，当前实际加载的三语言。主页“与 LegalWork 一起工作”、准备/启动、隐藏窗口、语言设置、反馈/帮助、录音 Live 标题等仍用旧产品名。`apps/app/src/i18n/index.ts:1-3,31,46-50` 只注册 en/de/zh；其它语种文件不是默认可达 UI。 | 新增 Lexorder 三语显式 key 覆盖表，在既有翻译查找入口读覆盖后回落上游；品牌纯展示词替换 Lexorder。保持键名、占位符、复数与 locale→en 回退。不要对所有字符串运行全局替换。 |
| U05 | `apps/app/src/i18n/locales/zh.ts:4194-4237`（Office 说明段）；`apps/app/src/i18n/locales/en.ts:4153-4202`；`apps/app/src/i18n/locales/de.ts:3792-3856`；`apps/app/src/word-addin/office.ts:139-148` | (a)，活动 Office 入口。文案要求安装/寻找 LegalWork 加载项；“打开桌面应用”硬编码 `legalwork://open`。桌面子审计证实只注册 `lexorder` 协议；旧参数兼容处理不等于 OS 注册旧协议。 | 按发行协议输出 `lexorder://open`（开发模式跟随已有发行协议）。同步产品描述与安装后可见名称，配合 server Office manifest 元数据一并交集成者，不只改按钮名。函数名 `openLegalworkApp` 保留 (b)。 |
| U06 | `apps/app/src/react-app/domains/recorder/capture.ts:192,236`；`apps/app/src/react-app/domains/session/voice/voice-panel.tsx:424`；`apps/app/src/i18n/locales/en.ts:6524-6638`（对应 zh/de 录音权限文案） | (a)，错误/权限指引可见。要求去 macOS 权限面板找 LegalWork / LegalWork Dev；发行安装名已是 Lexorder，会引导用户找错对象。 | 从发行显示名读取“Lexorder / Lexorder - Dev”后插入三语权限文案；保留系统的权限项名称和开发版可能显示 Electron/终端的实际提示。不是修改权限逻辑，也不新增确认。 |
| U07 | `apps/app/src/word-addin/word-document-tools.ts:113-114`；`apps/app/src/react-app/domains/session/artifacts/artifact-docx-editor.tsx:271,365-368,387,640,781,832` | (a)，会进入用户文档。Word 合成修订作者为 `LegalWork`；编辑器的新修订/评论/AI回复作者为 `LegalWork AI`，空 reviewer 回退旧名。不是 copyright 声明。 | 仅将新生成修订、评论和回退作者改为发行品牌（如 Lexorder / Lexorder AI），已有文档的历史作者和用户填写 reviewer 原样保留。 |
| U08 | `apps/app/src/components/chat/calendar-event-draft-card.tsx:99,173` | (a)，当前日历草稿卡可见。加载错误与“Add/Update/Added to LegalWork calendar”均硬编码英文。 | 抽为 Lexorder 三语 key，显示“添加到案件日历/更新案件日历”等现有功能名称；动作值 `run("legalwork")` 保留为 (b) 内部协议，不更名路由或数据类型。 |
| U09 | `apps/app/src/react-app/shell/session-route.tsx:2837-2839`；`apps/app/src/react-app/domains/connections/provider-auth/provider-auth-modal.tsx:441-455` | (a)，常规模型连接条件可见。会话传入 `onEigenweltSignIn` 不受 subscription=false 控制；模态框见 handler 就添加并置顶 `Eigenwelt Subscription`。因此“订阅关了，所有上游商业入口都隐藏了”不成立。 | 将内置推广/订阅登录注入沿既有 `lexorderFlags.subscription` 接点处理，subscription=false 不注入推广入口；保留用户确实配置的 Eigenwelt provider ID 和真实服务名。不要把 Eigenwelt OAuth/付费服务仅改名成 Lexorder 服务。 |
| U10 | `apps/app/src/react-app/domains/session/sidebar/support-contact-actions.tsx:11,20-34`；`apps/app/src/react-app/domains/session/sidebar/support-menu.tsx:22-30,77-79`；`apps/app/src/react-app/shell/loading-overlay.tsx:23-38`；`apps/app/src/i18n/locales/zh.ts:5796`、`apps/app/src/i18n/locales/en.ts:5782`、`apps/app/src/i18n/locales/de.ts:5617` | (a)，已认证旧账户/条件可见。无动态值班人时邮箱回退 `chris@eigenweltlabs.com`；原有工单确认标题写“向 Eigenwelt Labs 发送”。未认证用户不显示该邮箱按钮。subscription=false 并未直接消除此支持路径。 | 支持目标从 Lexorder 发行配置/真实支持服务读；不得杜撰邮箱/域名。未配置时保留本地帮助与日志导出，不展示指向上游的产品支持动作；如仍为用户显式使用的 Eigenwelt 服务，应如实标识供应商支持，不能只替换标题继续发上游。协调 server/desktop 工单目标；不新增确认或门禁。 |
| U11 | `apps/app/src/react-app/design-system/extension-detail-modal.tsx:637,645,653` | (a)，扩展详情 Discovery 文案。显示 `~/Library/Application Support/com.eigenweltlabs.legalwork[.dev]/legalwork-ui-control.json`，而 Lexorder 安装使用独立身份，照抄路径会读错文件。环境变量名 `LEGALWORK_UI_CONTROL_DISCOVERY` 和 JSON 文件名是 (b)。 | 用桌面实际数据目录/发现路径展示，优先现有 bridge 返回值；新增发行路径格式函数作为回退。保留环境变量和 discovery 文件协议名，不把它们全替换。 |
| U12 | `apps/app/src/react-app/design-system/extension-detail-modal.tsx:111,116,118-119`；`apps/app/src/react-app/domains/settings/pages/skills-view.tsx:750`；`apps/app/src/react-app/shell/control/control-provider.tsx:639,646` | (a)，扩展类型、内置技能徽标和工具能力展示/响应写 LegalWork。 | 通过品牌配置/三语 key 仅替换展示词；扩展 kind、工具 ref、控制 action ID 保持 (b)。 |
| U13 | `apps/app/src/react-app/shell/desktop-runtime-boot.ts:119,137,198`；`apps/app/src/react-app/shell/route-workspaces.ts:135`；`apps/app/src/react-app/shell/settings-route.tsx:1026,1040,1054,1097`；`apps/app/src/react-app/domains/connections/provider-auth/store.ts:301,687,719,738,776`；`apps/app/src/react-app/domains/connections/provider-auth/provider-auth-modal.tsx:1067`；`apps/app/src/react-app/domains/settings/state/extensions-store.ts:1376,1455`；`apps/app/src/react-app/domains/wiki/use-research-wiki.ts:19` | (a)，异常/状态分支仍有硬编码 LegalWork server/worker 文本。不是内部类型名；setError/setStatus 或 throw 后显示给用户。 | 将用户会读到的这些错误/状态抽为品牌覆盖翻译 key，不更名 `LegalworkServerClient`、API请求头或 server 内部标识。 |
| U14 | `apps/app/src/react-app/domains/session/surface/session-surface.tsx:163,261`；`apps/app/src/app/data/commands/browser-setup.md:3,6,9,11`；`apps/app/src/app/data/skill-creator.md:14-20,80` | (a)，可进入助手响应/帮助或复制对话的产品自称。`session-surface` 导出/复制助手头写 LegalWork；内置提示给 agent 的产品名会传导到用户回答。工具名 `legalwork_skill_create/list` 是 (b)。 | 用新增 Lexorder 资源覆盖显示描述/产品自称；底层工具名、路径和原有技能内部 API 不改。skill-creator.md 的工作流前后矛盾另属文档问题，本轮只记录品牌。 |
| U15 | `apps/app/src/app/constants.ts:159-186`；`apps/app/src/i18n/locales/en.ts:4960,4964,7521`、`apps/app/src/i18n/locales/zh.ts:4975,4979,7420`、`apps/app/src/i18n/locales/de.ts:4694-4700,7460` | (a)，真实第三方服务介绍（不要误改）。LegalMemory 配置链接指向 `https://eigenweltlabs.com/legalmemory`，这是该服务说明；“makers of LegalWork”是上游作者事实而非 Lexorder 的作者。 | 在 Lexorder 产品目录呈现为可选第三方 LegalMemory 服务，调整“第一方/默认推荐”定位，不将服务域名、供应商名或 provider logo 伪改为 Lexorder。若产品不展示此可选服务则由既有 catalog 配置控制；不加许可白名单。 |
| U16 | `apps/app/src/i18n/locales/en.ts:5339`、`apps/app/src/i18n/locales/zh.ts:5354`、`apps/app/src/i18n/locales/de.ts:5123`；`apps/app/src/react-app/domains/settings/pages/preferences-view.tsx:64` | (a)，模型目录来源文案与产品名混合。遥测 false 只跳过 telemetry 选项；这不证明模型目录的真实来源已经改成 Lexorder。 | 产品名部分覆盖为 Lexorder；来源供应商按真实 model catalog endpoint 表示，不能仅将“从 Eigenwelt 获取”文字改成虚假的 Lexorder 来源。集成时需对照服务端模型目录的真实配置。 |

### 3.1 条件入口、已覆盖内容与兼容标识

| 文件:行 | 类别与判断 | 建议 |
| --- | --- | --- |
| `packages/types/src/lexorder-flags.ts:6-11`；`apps/app/src/react-app/domains/settings/shell/settings-page.tsx:276-280`；`apps/app/src/react-app/domains/session/sidebar/eigenwelt-account-menu.tsx:38,55,65,71-82`；`apps/app/src/react-app/shell/session-route.tsx:1233-1241,3238-3241` | (a，已有覆盖)，账户标签、计划页/助手升级和侧栏订阅内容被既有 subscription=false 隐藏。telemetry=false 也已接欢迎页和隐私项。 | 保持开关接线；不因源码中仍有 account/plan 文案就再判“默认显示”。U09 是另外未沿此开关处理的入口。 |
| `apps/app/src/app/lib/release-channels.ts:4,10-15,40-47` | (b/旧客户端遗留)。声明仅 legacy Tauri endpoint；此次全 app 匹配未见 resolveUpdaterEndpoint 的消费者。 | 保留兼容代码/历史约定；若将来恢复旧客户端必须另行配置 Lexorder feed，不能把它直接判成当前 Electron 主更新源。 |
| `apps/app/src/app/lib/electron-alpha.ts:13-19,68-79`；`apps/app/src/react-app/domains/settings/state/debug-view-model.ts:450-457,927,934`；`apps/app/src/react-app/domains/settings/pages/debug-view.tsx:922-1036` | (a 的潜在旧入口，当前未挂载)。旧迁移页引用上游 alpha 发布页，但 `electronMigrationAvailable:false` 隐藏整节。当前 Electron alpha 更新功能是另一条 host updater 链。 | 恢复迁移界面时先走发行配置；本轮不要将 dormant helper 描述为默认自动下载。`<LegalWork.app.migrate-bak>` 在这里是旧迁移真实备份名，不能仅改文案造成找不到旧数据。 |
| `apps/app/src/react-app/design-system/web-unavailable-surface.tsx:14,40,45` | (a 的潜在 UI 模板，当前未见任何调用/引用)。硬编码 `legalwork.app` 和 Download LegalWork Desktop，但全 app 同名匹配只在定义内。 | 如果重新挂载才用真实 Lexorder 下载配置；当前没有“用户点击一定导向上游官网”的可达性证据。可在残留表列条件状态，不作为阻断事实。 |
| `apps/app/src/i18n/index.ts:4,129`（4 为 language key；129 行附近为状态声明）以及 `apps/app/src/react-app/shell/shell-config.tsx:129`；`apps/app/index.html:16-17` | (b)。语言/外观/布局存储键 `legalwork.*` 和旧键回退用于现有用户兼容。 | 本轮保留，不做全局更名；品牌替换不迁移用户设置存储。主报告引用精确锚点可用 i18n/index.ts:4，shell-config.tsx:129，index.html:16-17。 |
| `apps/app/src/react-app/domains/back-office/timesheet-clipboard.ts:3-13` | (b)。`application/x-legalwork-time-row+json` 与 `LegalWork time entry v1\n` 是成对编解码协议，虽然剪贴板可贴出文字也不能作为普通文案直接替换。 | 保留 v1 读写兼容；未来若要新格式必须有双读迁移，不属此次品牌替换。 |
| `apps/app/src/react-app/shell/app-menu.tsx:9-11`；`apps/app/src/app/lib/opencode.ts:153-154,207`；各 `@legalwork/types` import 和 `__LEGALWORK_ELECTRON__` | (b)。IPC事件、HTTP头、JS桥、包名和类型标识。 | 保留原名，以免破坏宿主/服务端兼容和增加上游合并冲突。 |
| `apps/app/src/react-app/design-system/provider-icon.tsx:27,44-47`；provider `eigenwelt` / LegalMemory 来源链接 | (a，真实外部服务身份) + (b，provider ID)。 | 不误标为 Lexorder 自有服务。只替换自己的产品默认/推广定位；用户主动配置的外部服务仍如实显示。 |
| `apps/app/*-preview.html`、`src/*-preview.tsx`、测试 fixture | (b)，开发预览/合成示例；不是默认产品入口。 | 保留样例标识，必要时同步界面演示另案处理；不把测试值、测试时区列为生产默认。 |
| `apps/app/public/third-party/*/*LICENSE*`、`*NOTICE*` | (c)，第三方许可/notice。 | 按原文保留，品牌覆盖不能把上游作者/依赖权利人替换为 Lexorder。 |

### 3.2 翻译覆盖范围

`en.ts`、`de.ts`、`zh.ts` 均与 GitHub 基线 blob 完全一致。去掉 import/comment 后，rg 候选中包含 `LegalWork/Eigenwelt/eigenweltlabs/旧协议` 的行分别为 391/390/389。该数是关键词行数，不是独立缺陷数量，也不意味着所有 key 都在默认路径可达。

三语重点键族：`home.*`、`welcome.*`、`boot.*`、`settings.*`、`support.*`、`office_addins.*`、`recorder.*`、`voice.*`、`config.*`、`providers.*`、`extensions.*`、`calendar.*`、`timeWorkspace.*`、`timesheets.*`、`tasks.*`、`wiki.*`、`control.*`、`mcp.quick_connect_legalwork_ui_*`。`account.* / ai_plans.* / trial.* / premium_upsell.*` 需按隐藏状态归类，真实服务商名不能机械换。

已有可接点：`apps/app/src/i18n/index.ts:213-216` 的 `lookupEntry`；`:234-242` 的 plural lookup；`:254-279` 的 `t` 及插值。建议新增只读、显式按 key 的 Lexorder overlay，先 overlay 同语，再同语原表，再英文 overlay / 原表，保持复数与插值契约。不要直接对译文作 `replaceAll(/legalwork|eigenwelt/gi, ...)`，会误改协议、真实第三方说明和旧迁移文件名。三语有些词条是两行，正文行号不是 key 行号，查表时以 key 查找。

### 3.3 UI 时区已显式传值的反证

`apps/app/src/react-app/domains/calendar/deadline-dialog.tsx:63` 为 `item?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone`；`:101` 创建请求显式带 `timeZone`。`apps/app/src/react-app/domains/calendar/calendar-view.tsx:59-60` 将非全天事件按本机时区展示；`apps/app/src/react-app/domains/calendar/calendar-queries.ts:58-60` 查询外部日历也用本机时区。`apps/app/src/components/chat/calendar-event-draft-card.tsx:123-124,151,156` 使用草稿已有 `current.timeZone`，未在 UI 改成 Berlin。所以不能写“全部日历默认 Berlin”；更准确是服务端省略字段的 schema 默认、聚合/导出兜底仍需改，已有事件/个人时区必须保留。


## 4. (a) 产品文档、随包帮助与新文档作者

| ID | 文件:行（基线） | 证据与可达性 | 建议 |
|---|---|---|---|
| H01 | `README.md:1,3,5,9,28` | 根 README 仍自称 LegalWork、from Eigenwelt Labs，5 平台下载链接均到 `eigenweltlabs.com/legalwork/download/*`；本文同时在 33–34 说 Lexorder 默认关闭订阅/遥测，品牌混用。 | 当前产品描述和帮助入口改为律迹 / Lexorder；下载跟随已核验 Lexorder 发行配置/产物，未发布的平台不继续链接上游安装包，不杜撰域名。保留出处/致谢。 |
| H02 | `docs/verify-downloads.md:3-4,19-21` | 下载验证指向 `github.com/eigenweltlabs/legalwork/releases`，命令示例固定 `/Applications/LegalWork.app`；README:11 引导用户到此。 | 给 Lexorder 发行覆盖后的同版产物和 SHA256SUMS 链接；示例使用本发行实际 app 名，证书验证方式保留，不能声称未验证的发行已签名。 |
| H03 | `TERMS.md:1,3-7` | “LegalWork Terms & Conditions”及隐私链接指向上游网站，另有 Eigenwelt Plus 单独条款。 | 区分本产品说明与真正使用上游服务时适用的第三方说明；保留上游条款的真实主体，不把 Eigenwelt Plus 改称自有服务。自有产品条款仅使用项目已批准的真实内容/地址；未有内容时不伪造链接。 |
| H04 | `SECURITY.md:5-6,14-15` | 文档将安全报告引导到 `chris@eigenweltlabs.com`，主题为 LegalWork security，维护分支仍写 dev。 | 使用项目明确配置的维护方和收件入口；没配置联系人时只交付本地诊断/项目维护说明，不猜邮箱，不代发。分支描述按本发行实际维护方式修订。 |
| H05 | `CODE_SIGNING_POLICY.md:3-5,8-9,15,20,30-31`；`README.md:13-15` | 政策自称使用 Eigenwelt Labs UG 的 Azure 证书，签名验证也声明 Eigenwelt；README 却仍称 SignPath 设置中。这是当前发行承诺与来源混用，不能把 issuer 文字替换成 Lexorder。 | 保留为明确标记的上游发行来源说明，另在 Lexorder 发行文档说明实证的签名状态/主体；关于页/下载页只展示本包实际信息。现有第三方证书主体和来源事实不伪造。 |
| H06 | `docs/user-guide/index.md:1,3,5,40`；`docs/user-guide/getting-started.md:3,7,9,14,16,18,20,22`；`docs/user-guide/office-addins.md:3,5,9,11,13,17,23,27,29`；`docs/user-guide/troubleshooting.md:3,7,9,11,13,18,21-22,25,35,40,45,49,57,59,61,65-68,70` | 上游英文手册自称 LegalWork；由 `scripts/help-docs.mjs:231-237` 纳入 `legalwork-help/references`，`scripts/gen-core-skills.mjs:23-24,63-65` 随包。不是仅仓库历史文件。 | 优先用已有 Lexorder 独立帮助包及文档生成接点覆盖展示文本；保持 skill slug 和工具名兼容。默认帮助遵循实际功能状态，逐条保留准确按钮名后与 UI 同批变更。 |
| H07 | `docs/user-guide-zh/10-destinations.md:36`；`docs/user-guide-zh/lw-office-addins.md:17`；`docs/user-guide-zh/lw-troubleshooting.md:49,59,67-68`（对应 `apps/server/resources/lexorder/skills/lexorder-help/references/<同名文件>` 相同行） | 中文手册仍有“LegalWork 服务”“打开 LegalWork”“LegalWork 无法重新连接”“重启 LegalWork”“询问 LegalWork”；既可在 VitePress 读到，也能由中文帮助包返回。 | 与 UI 改名同步改展示名称，服务说明使用“律迹服务”；源文档和包内副本一起处理，不保留一个旧副本继续误导。旧协议/文件名不动。 |
| H08 | `docs/user-guide/workspaces-chats.md:11`；`docs/user-guide-zh/lw-workspaces-chats.md:11`；`apps/server/resources/lexorder/skills/lexorder-help/references/lw-workspaces-chats.md:11` | 文档仍把当前项目主目录写为 `com.eigenweltlabs.legalwork`。这属于给用户的路径指引，须与发行覆盖后的实际 profile 路径匹配，不能因标识看似内部就忽略。 | 优先描述应用内能展示的实际路径；如列默认路径，按 Lexorder 配置的 prod/dev/Linux/macOS/Windows 分别核对。不重命名已有数据、迁移后缀或内部键。 |
| H09 | `docs/user-guide-zh/lw-models-fusion.md:9,15,20,26,86,102,106`；对应包内副本相同行；英文 `docs/user-guide/models-fusion.md:9,15,20,26,87,105,107` | 中文文本“付费律迹账户”实际描述 Eigenwelt 网关、EUR 价格和 Plus 隐私；这是容易把上游服务误当律迹自有服务的一组残留。 | 对应功能默认关闭的文档先说明可用性，默认说明走自配提供商；若保留上游服务章节，清楚称“第三方 Eigenwelt 服务”，保留真实提供者/价格来源，不改成“律迹订阅”。不改变模型/网关 endpoint 作为品牌清理。 |
| H10 | `docs/user-guide-zh/lw-getting-started.md:9,16,18,20,22,24`；`docs/user-guide-zh/lw-email.md:14,18,22,25,31,37,70`；`docs/user-guide-zh/lw-integrations.md:53,117,127,151`；`docs/user-guide-zh/lw-assistant.md:41`；`docs/user-guide-zh/lw-feature-availability.md:26`；`docs/user-guide-zh/lw-tasks-intake.md:23,33`；`docs/user-guide-zh/lw-settings-privacy.md:9,114,158,160`；`docs/user-guide-zh/lw-workspaces-chats.md:72`；`docs/user-guide-zh/lw-troubleshooting.md:45,59,69,74`（同名包内副本相同行） | 真实第三方身份/默认隐藏的账户、OAuth、托管同步、模型/支持描述。很多段落后置“国内版默认关闭”（如 `docs/user-guide-zh/lw-getting-started.md:18,26`、`docs/user-guide-zh/lw-email.md:20,33`、`docs/user-guide-zh/lw-models-fusion.md:104,108`、`docs/user-guide-zh/lw-troubleshooting.md:61,72,76`），但仍以可执行步骤/第一人称服务写在默认手册。`docs/user-guide-zh/lw-troubleshooting.md:74` 明确写上游邮箱。 | 将默认可用操作前置、上游可选功能标明条件；保持真实 OAuth/LegalMemory/Eigenwelt 服务名，不谎称自有。帮助和反馈入口跟统一支持配置，不能靠把邮箱/品牌单纯改名解决路由。 |
| H11 | `apps/server/resources/core-opencode/skills/docx-edit/assets/docx-agent.mjs:148,178`；`apps/server/resources/core-opencode/skills/docx-edit/SKILL.md:210` | apply 的 author 优先级是 `--author > plan.author > "Eigenwelt Reviewer"`，默认名能落入 Word 批注/修订；示例计划同样硬编码。resolve-all:178 也传此 author，但只 accept/reject，未验证产物前不应断言必新增作者。 | 优先利用现有 --author / plan.author 显式传入用户作者或“律迹审阅”，保持用户指定优先。在 Lexorder 技能覆盖/调用适配中纠正示例；如需 fallback 接点再做最小补丁。历史文档作者不得批量重写。 |
| H12 | `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md:3,6,57,72`；`apps/server/resources/core-opencode/skills/benchmark-task/SKILL.md:4,12`；`apps/server/resources/core-opencode/skills/author-review-prompts/SKILL.md:3`；`apps/server/resources/core-opencode/skills/start-tabular-review/SKILL.md:3`；`apps/server/resources/core-opencode/skills/docx-edit/SKILL.md:9,58,61,162` | skill description/标题/使用说明仍称 LegalWork，可能在能力列表或助手回答中出现；不要把工具调用标识与展示文本混淆。 | 优先在现有 Lexorder 资源层覆盖展示文案/帮助路由，保持 slug/tool id 不动，不创建一套别名工具。 |

### 4.1 H06 的其他英文手册展示名称位置（均已匹配远端 blob）

以下文件是随包用户手册，内部 token 与显示名称需逐处区分，不能整个文件机械替换：

- `docs/user-guide/audio.md:3,15,23,33`
- `docs/user-guide/back-office.md:57,67,75,77,115,117`
- `docs/user-guide/calendar.md:3,33,35,57`
- `docs/user-guide/connected-storage.md:3,27,31,33,35,37,41,45,57,61,65`
- `docs/user-guide/dashboards.md:10,28,32,44,52`
- `docs/user-guide/email.md:3,11-12,14,18,20,23,26,29,33,36,38,40,46,48,54,58,60,66-67,76,80`
- `docs/user-guide/feature-availability.md:7,15,18,26`
- `docs/user-guide/files-documents.md:13,17,37,49,69`
- `docs/user-guide/integrations.md:3,13,19,29,38-39,51,53,55,57,61,81,103,105,111,121,123,129,131,133,143`
- `docs/user-guide/localization.md:3,17,20-22`
- `docs/user-guide/projects-sharing.md:3,19,21,23,84,88`
- `docs/user-guide/scheduled-tasks.md:3,22`
- `docs/user-guide/settings-privacy.md:3,9,46,48,50,52,54,58,70,112,140,142,150,152`
- `docs/user-guide/skills-workflows.md:3,29,45,47`
- `docs/user-guide/tasks-intake.md:3,27,35`
- `docs/user-guide/time-tracking.md:23,27,29,31,35,37,41,45,77,79`
- `docs/user-guide/troubleshooting.md`、`workspaces-chats.md` 的一般自然语言称谓与上述专项相同，参见本表 H06、H08、H10 的文件定位。
- `docs/user-guide/assistant.md:17,78,100,113,157,183,219` 含自然语言 LegalWork、真实 Eigenwelt 模型说明和内部路径，应逐句处理。

`docs/user-guide/evaluations.md:3`、`docs/user-guide/recorder-settings.md:3`、`docs/user-guide/reviews.md:3` 都以“Open in LegalWork:”开头：句首产品称谓是 (a)，应覆盖；其 `legalwork://...` 链接是 (b)，保留。

### 4.2 帮助中的兼容接口与真实路径

| 文件:行 | 内容 | 处置 |
|---|---|---|
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md:2,8,10,12,76`；`scripts/gen-core-skills.mjs:23-24,56,65`；`scripts/help-docs.mjs:236` | legalwork-help 包名、legalwork_* 工具、生成资源路径 | 保留路由/slug；只覆盖展示与正文。 |
| `apps/server/resources/lexorder/skills/lexorder-help/SKILL.md:10,89,94`；`docs/user-guide-zh/README.md:21`；`docs/user-guide-zh/lw-localization.md:23,27` | 明确要求当前 `legalwork://app/...` 内部导航及上游标签查询包 | 这些是有意兼容，不造 lexorder://app 替换。 |
| `docs/user-guide-zh/10-destinations.md:47,52,66`；`docs/user-guide-zh/lw-assistant.md:32`；`docs/user-guide-zh/lw-files-documents.md:69`；`docs/user-guide-zh/lw-projects-sharing.md:21,87`；`docs/user-guide-zh/lw-workspaces-chats.md:13`；`docs/user-guide-zh/lw-wiki.md:15`（包内同名相同行） | .legalwork 支持目录、加密配置键、迁移后缀、既有数据位置 | 作为内部协议/数据兼容保留；H08 中对发行根目录的说明另核对，不迁移数据。 |
| `docs/user-guide-zh/lw-dashboards.md:32` | `legalwork-view` fenced reference | 保留渲染格式，不能把格式名当品牌。 |
| `apps/server/resources/core-opencode/skills/author-review-prompts/SKILL.md:10,14,16`；`apps/server/resources/core-opencode/skills/start-tabular-review/SKILL.md:10-13,18,32`；`apps/server/resources/core-opencode/skills/legal-research/SKILL.md:3,8,10,18,20,26,42,48`；`apps/server/resources/core-opencode/skills/libra-research/SKILL.md:12,39`；`apps/server/resources/core-opencode/skills/workflow-assistant-due-diligence/SKILL.md:13-16,20,26`；`apps/server/resources/core-opencode/skills/workflow-firm-knowledge/SKILL.md:16`；`apps/server/resources/core-opencode/skills/workflow-suggest-timesheet/SKILL.md:8` | 工具名/注释锚点/文件布局 | 保留，不属于用户显示品牌替换。 |
| `docs/user-guide-zh/15-integrations.md:154`；`apps/server/resources/lexorder/skills/lexorder-help/references/15-integrations.md:152` | 手册如实描述通用 API 缺省 Europe/Berlin；本身不是时区设置代码 | 留作现状证据；修默认策略后同步说明，不把所有 Berlin 文本删成看似已修。 |
| `CONTRIBUTING.md:1,9`；`docs/release-channels.md:18-27,49,84-85` | 上游贡献/发行流程、源地址、包名命令 | 技术/历史材料，保持来源可辨；若作为本发行操作指南，则加 Lexorder 差异说明，不批量改包名或上游来源 URL。 |

### 4.3 必须保留的来源/版权（c）

- `LICENSE:3,12-13`：`Copyright (c) 2026 Eigenwelt Labs` 与版权/许可随副本保留条款，保留全文。
- `THIRD_PARTY_NOTICES/mike-workflows.txt:1-4,6-26`：上游来源、改编说明与 MIT 许可；不得为清品牌删除真实来源或版权。其“rewritten for LegalWork”是来源说明，不能伪造为本次原创。
- `THIRD_PARTY_NOTICES/opencv.txt`、`paddlex.txt`、`pillow.txt`、`twenty-ui-LICENSE.txt` 等完整声明保持原样（未发现应替换的产品残留，不为零命中删除）。
- `README.md:54-60`：MIT 链接、Different AI 与 Opencode 致谢保留。产品介绍可表达“基于上游 LegalWork”，不要把本产品宣传与版权归属混写。

### 4.4 已有正确帮助覆盖

- `docs-site/.vitepress/config.mts:10-15` 已用 zh-CN、“律迹使用说明”、Lexorder 描述，并从 `docs/user-guide-zh` 取源。不要把它报为待改品牌。
- `apps/server/resources/lexorder/skills/lexorder-help/SKILL.md:2-6` 已是正确独立中文帮助包；默认中文回答应优先这条现有路径。
- `docs/user-guide-zh/lw-index.md:3,5` 已自称律迹并引导 lexorder-help；正文无须改回上游。
- 中文源与绝大多数包内同名副本 blob 完全一致；少数不一致需分别核实，不能想当然套行号。refs/15-integrations 的 Berlin 说明是 152，而中文源是 154。


### 4.5 H13：外部 UI MCP 帮助与旧发现路径（条件可见）

| ID | 文件:行 | 类别与事实 | 建议 |
| --- | --- | --- | --- |
| H13 | `packages/legalwork-ui-mcp/index.mjs:48-50,83-84,165,185,192,200,210,230,235,240,243`；`apps/app/src/react-app/design-system/extension-detail-modal.tsx:122-129,608,637,645,653,656-662` | (a) 启用 MCP 时的工具描述、未连接错误和通用外部客户端复制示例仍有上游名称/旧目录。成功状态 :240 已优先显示 `data.app`；复制的通用示例未带当前 discovery env。 | 复用已有真实环境覆盖及宿主名称；只改展示/示例，不更名协议、文件或工具。正式版与开发版的包消费方式不同，不能只改仓库 package 就声称生产已覆盖。 |

**已有覆盖反证**：`apps/desktop/electron/ui-control-server.mjs:175,182,205` 已向实际 userData 写 discovery 并设置 `LEGALWORK_UI_CONTROL_DISCOVERY`；`apps/desktop/electron/main.mjs:2119-2122`、`apps/app/src/react-app/domains/connections/store.ts:330-339`、`apps/app/src/react-app/design-system/extension-detail-modal.tsx:131-141,585,619` 传递真实环境值。正常内置连接不是已证实故障，剩余风险限于外部客户端照抄无 env 的示例或落到旧默认路径。`apps/desktop/electron/main.mjs:2085-2088` 在 dev 使用源码、prod 使用 `npx -y legalwork-ui-mcp`。

**帮助关联补充**：`docs/word-addin.md:118,133,165` 的手工加载/菜单步骤随 H06/U05/S01 更新；`:202` 的 OOXML fallback 作者属于 U07 的 Word 路径，与 H11 的脚本作者不同。`docs/windows-code-signing.md:29,47,51,93,97,104,107,109` 的真实上游签名主体和验证来源需保留，Lexorder 的实测发行说明按 H05 单独补充。`docs/lexorder/isolation.md:9-14,31` 已记录独立身份及架构下载仍可能回上游的限制，不能先改说明掩盖尚未修复的行为。

## 5. (a) 本地服务端、生成内容与通用时区

| ID / 优先级 | 文件:行 | 类别、实际状态与建议 |
| --- | --- | --- |
| S01 / 高 | `apps/server/src/word-addin.ts:261-267,292-296,472` | (a) Office manifest 的 ProviderName、DisplayName、描述、菜单/按钮/tooltip、SupportUrl 以及清缓存回复仍是 Eigenwelt Labs / LegalWork / 上游网站。由发行配置覆盖展示与真实支持目标；保留 GUID 和 XML resource ID 的稳定引用。ProviderName 必须是真实发行者。 |
| S02 / 高 | `apps/server/src/word-addin-shell.ts:35-43,52,92-98,112-116,169,217`；`apps/server/src/word-addin.ts:415-425,430-438` | (a) 离线 shell 独立硬编码 `legalwork://open`，并显示旧产品名。只修前端 U05 不足。使用自包含的发行名/协议/三语文本；现有 shell-vN 不可变 URL 当前版本为 6，改 HTML 必须递增版本。redirector 标题还需协调既有 ETag/导航缓存，不能覆盖同一 immutable URL 后声称老安装已更新。 |
| S03 / 中 | `apps/server/src/calendar/ical.ts:49-50,80-81`；`apps/server/src/calendar-event-drafts/ics.ts:2,18`；`apps/server/src/calendar/store.ts:231-233` | (a) 新建、草稿及合并导出的 ICS 生成者仍为 `-//Eigenwelt Labs//LegalWork//EN`。它不是版权声明，可通过品牌配置更新新生成 PRODID；事件 UID、附件 URI、用户导入内容和扩展字段属另层合同，保留。 |
| S04 / 高，条件 | `apps/server/src/support-ticket.ts:20-39,51-70,113-168`；`apps/server/src/opencode-plugins/legalwork-support-tools.ts:9,31,36,44,48` | (a) 支持资格和联系人/工单目标仍绑定上游平台与已认证 Eigenwelt 账户；工单提交需 desktopSupport、非只读及符合账户和交互会话条件；联系人查询另按 host-token、账户与允许平台条件可达（`apps/server/src/routes/support.ts:24-28`）。上游邮箱/工单不能只改显示名称后继续作为律迹客服。复用真实支持配置与本地帮助/诊断路径，区分本产品支持和用户明确使用的第三方服务支持。 |
| S05 / 中 | `apps/server/src/opencode-plugins/legalwork-capabilities-knowledge.ts:14-22,102,112-114`；`apps/server/src/opencode-plugins/legalwork-assistant-tools.ts:29`；`apps/server/src/legalwork-runtime-config.ts:361,367-386`；下方插件明细 | (a) 产品提示、默认 agent 描述和能力说明会引导助手自称 LegalWork；这不是只有内部类名。现有 runtime 实际加载这些插件，含文件名为 extensions-preview 的生产插件。使用 Lexorder 资源/会话初始化覆盖自然语言，保留工具与 plugin ID；不在进行中的会话动态改 system prompt。 |
| S06 / 中，真实来源 | `apps/server/src/provider-model-catalog.ts:4-15`；`apps/server/src/eigenwelt-endpoints.ts:4-7`；`packages/types/src/eigenwelt-deployment.ts:2`；`apps/server/src/model-catalog.ts:41-48,77-81,100-111,125` | (a) 默认模型目录确实来自 `https://platform.eigenweltlabs.com/api/public/model-catalog/api.json`；设置文件缺失时独立的 onlineUpdatesEnabled 为 true。subscription/telemetry=false 不关闭此来源。可覆盖自己的产品自称，来源必须据实；更换目录不能仅改全局平台 URL，因为它也影响账号/同步/连接身份。 |
| S07 / 中，条件 | `apps/server/src/mcp-probe.ts:100-120,273,477-482,513-514`；`apps/server/src/extensions/google-workspace.ts:12-16,526,1108,1132,1154`；`apps/server/src/plugin-import-checks.ts:67,82-100` | (a) 新 OAuth 动态注册的 client_name 为 LegalWork，客户端返回页/连接说明也含产品名。新动态客户端的显示名可来自真实发行配置；固定的 GitHub/Google 等客户端名称应匹配实际注册身份，不能靠改提示把上游 OAuth 冒称自有。保留 client_id、redirect URI、已有凭据和协议语义。 |
| S08 / 中 | `apps/server/src/server.ts:1172,3126`；`apps/server/src/engine-project.ts:34,74,310,343`；`apps/server/src/agent-sandbox/service.ts:116,319,367`；`apps/server/src/corpus/folder-access.ts:60`；`apps/server/src/file-storage/file-servers.ts:308`；`apps/server/src/inapp-document-bridge.ts:60`；`apps/server/src/native-command-control.ts:13`；`apps/server/src/managed-opencode-service.ts:34`；`apps/server/src/extensions/index.ts:62`；`apps/server/src/plugin-imports.ts:382` | (a) 自有可显示错误、恢复步骤仍把本产品称 LegalWork。通过窄文案覆盖/等义无品牌说明处理；API 错误码、鉴权、已有权限行为、数据路径及外部服务原始错误不改。 |
| S09 / 中，条件 | `apps/server/src/push/apns.ts:28`；`apps/server/src/push/service.ts:58,77,87,96`；`apps/server/src/project-file-sync.ts:205`；`apps/server/src/project-sync.ts:740`；`apps/server/src/time-capture/routes.ts:916` | (a) APNs 未展示预览时的通用通知标题、测试通知、新生成副本/操作标签回退和计时说明仍含产品名。只给新输出/展示提供产品名称，保留真实用户/设备标签、通知事件类型、既有文件和记录。`apps/server/src/back-office/journal.ts:301-308` 的历史审计 actor 另归 (b)，不得重写已签名历史来清品牌。 |
| S10 / 低，条件 | `apps/server/src/project-store.ts:214-216,223`；`apps/server/src/routes/workspaces.ts:181,270`；`apps/server/src/project-sync.ts:457,611` | (a) 无显式项目目录/发行路径时，新建目录仍可回落 `~/LegalWork/Projects`。桌面通常已有 projectsDirectory/发行覆盖，不据此声称当前桌面都落旧目录。独立服务器入口沿已有配置提供实际新建根目录；既有路径和用户配置不迁移。 |
| S11 / 高 | `packages/types/src/calendar.ts:49-57`；`packages/types/src/calendar-event-draft.ts:5-13`；`apps/server/src/calendar/store.ts:108-117,217-219`；`apps/server/src/routes/calendar.ts:105-123`；`apps/server/src/routes/calendar-event-drafts.ts:19-23,36-45`；`apps/server/src/opencode-plugins/legalwork-calendar-tools.ts:29,55-61`；`apps/server/src/opencode-plugins/legalwork-draft-tools.ts:31,39-42,49-52` | (a) 通用创建/草稿省略 timeZone 会在 schema.parse 时补 Berlin，工具端可能先补，不能只在 HTTP handler 后置判断。按既有个人/案件/发行上下文先解析并显式传值，保留明确输入及计算回执。CN 导入已通过 `apps/server/src/lexorder/calendar-import.ts:4-9` 显式用 Asia/Shanghai；只处理其余缺省路径，不重复报告中国案件导入未修。 |
| S12 / 高 | `apps/server/src/calendar/service.ts:19-31,35-55,69-85`；`apps/server/src/routes/calendar.ts:62-63,161-164,183-187`；`apps/server/src/routes/assistant-search.ts:76-92`；`apps/server/src/calendar/subscriptions.ts:57,62` | (a) 任务聚合按 Berlin 日界线筛选后返回 Berlin 元数据，导出/订阅也沿用。UI 后置转本地显示无法补回已被日期过滤的项。聚合筛选、返回字段和导出使用同一有效时区；明确 offset 保持绝对时刻、全天日期保持日期值，不批量平移旧事项或更改 UID。 |

### 5.1 S05 插件自然语言的具体定位

这些条目按同一 Lexorder 提示/资源覆盖接点归组，不改工具标识：

- `apps/server/src/opencode-plugins/legalwork-extensions-preview.ts:130,133,136,259,389,393,472,482,487,502,522,565,589,610,617,625,633,640,655,671,680,689,724,737`：实际运行插件的产品自称、工具描述和编辑/控制提醒；`apps/server/src/legalwork-runtime-config.ts:368` 是生产加载依据。
- `apps/server/src/opencode-plugins/legalwork-word-tools.ts:34,38,155,174`；`apps/server/src/opencode-plugins/legalwork-excel-tools.ts:29,105,114`；`apps/server/src/opencode-plugins/legalwork-powerpoint-tools.ts:33,46,49,107,123,132`：Office pane/内置编辑器指引随 S01/U05 同步。
- `apps/server/src/opencode-plugins/legalwork-draft-tools.ts:36,40`；`apps/server/src/opencode-plugins/legalwork-calendar-tools.ts:55`：与 U08 草稿按钮文案同步，避免助手指引寻找已不存在的旧标签。
- `apps/server/src/opencode-plugins/legalwork-project-tools.ts:126`；`apps/server/src/opencode-plugins/legalwork-skill-tools.ts:295`；`apps/server/src/opencode-plugins/legalwork-task-tools.ts:87,522`；`apps/server/src/opencode-plugins/legalwork-benchmark-tools.ts:171`：本产品的项目/技能/任务/基准能力说明。
- `apps/server/src/opencode-plugins/legalwork-legalmemory-knowledge.ts:22,38`：把 LegalMemory 明确表述为可选第三方服务，保留 Eigenwelt Labs 真实供应商事实。

### 5.2 时区与输出身份的保留项

| 文件:行 | 类别与处置 |
| --- | --- |
| `apps/server/src/calendar/deadline-rules.ts:8`；`apps/server/src/calendar/calculator-code.ts:2` | (b) 德国专用规则的 Berlin 是规则上下文；生成 bundle 还含 (c) 第三方许可。全部保留，不把 Berlin 全局替换成 Shanghai。 |
| `apps/server/src/lexorder/calendar-import.ts:4-9`；`packages/types/src/lexorder-dates.ts:4`；`apps/server/src/routes/calendar.ts:114-123` | (a 已覆盖) CN forum 且没有显式时区时已用 Asia/Shanghai；显式用户值仍优先。ICS 的 VTIMEZONE/TZID/absolute time 原语义不改。 |
| `apps/server/src/calendar/store.ts:117,231-233`；`apps/server/src/calendar/service.ts:29,52,76`；`apps/server/src/calendar-event-drafts/ics.ts:21`；`apps/server/src/calendar/ical.ts:64-76,90-92,115-116,130-135` | (b) `@legalwork` / `@legalwork.local` UID、`legalwork-file:` 附件和 `x-legalwork-*` 扩展参与去重/导入/同步，保留。PRODID 的 (a) 身份不能被扩大到这些字段。 |
| `apps/server/src/opencode-plugins/tool-progress-guard.ts:28,54,62`；`apps/server/src/opencode-plugins/legalwork-legalmemory.ts:252`；`apps/server/src/legalwork-runtime-config.ts:359` | (b) 成对恢复标记、MCP clientInfo/agent key 保留；自然语言产品自称单独处理。 |
| `apps/server/src/extensions/google-workspace.ts:988-1012` | 条件诊断样例的文件/草稿标题有 LegalWork；本次未发现从该函数定义到正常用户操作的调用证据，不当作已发生外发或默认入口。保留样例性质；将来重新暴露操作时再同步展示资源。 |


## 6. (a) 数据服务与 CLI/TUI（X01–X07）

仅部署或运行相应组件时可见，不能把条件残留描述为默认桌面已经访问该服务。

| 编号 | 位置 | 证据、可达性与建议 |
| --- | --- | --- |
| X01 | `data-service/core/src/calendar/schema.ts:52`；`data-service/core/src/calendar/service.ts:25-28` | schema 省略 timeZone 默认 `Europe/Berlin`；服务端把有截止日期的任务转换成日历项时直接写 `timeZone: "Europe/Berlin"`。后者生产路径可达：`data-service/core/src/routes/calendar/feed/[token]/route.ts:24` → `data-service/core/src/calendar/feeds.ts:51` → `visibleCalendarExportItems`。应与桌面/服务器日历一起使用用户/案件/律所既有明确时区，兜底由 Lexorder 配置提供，不要把每个 Berlin 生硬替换为 Shanghai。创建/导出解析新默认时区，保存的事项、导入 ICS、全天日期、现有 UID 不做迁移。注意当前 projects calendar sync route 用显式 `CalendarItemSchema`（`data-service/core/src/routes/projects/[id]/calendar/route.ts:28-32`），不能声称 data-service 的每次创建都使用 :52 的省略默认。 |
| X02 | `data-service/core/src/calendar/ical.ts:60-62,91-93` | `emptyCalendar()` 生成 `PRODID:-//Eigenwelt Labs//LegalWork//EN`，用于新日历项和合并导出。它是生成器显示元数据，不是版权声明；可通过 Lexorder 日历输出品牌配置替换新输出的 PRODID，与服务器端同一选择一致。`data-service/core/src/calendar/ical.ts:75-89` 的 legalwork-file 附件协议和 `data-service/core/src/calendar/service.ts:25` / `data-service/core/src/calendar/feeds.ts:57` 的 `@legalwork` UID 是机器识别契约，保留。 |
| X03 | `data-service/core/src/back-office/service.ts:209,326,347,480` | 有序列表能力不匹配返回 `IntakeError(..., "Update LegalWork ...")`，属于客户端能看到的业务错误。仅把这些显示消息接到品牌文案/等义“请更新客户端”；不得改 conflict 状态码、能力参数或校验行为。 |
| X04 | `data-service/self-hosted/src/http/server.ts:69,78`；`data-service/self-hosted/src/main.ts:29,31-33,102`；`data-service/self-hosted/src/eigenwelt/client.ts:32`、`data-service/self-hosted/src/eigenwelt/connect.ts:59,87`、`data-service/self-hosted/src/eigenwelt/state.ts:37` | self-hosted 服务 HTTP 503 的 message、运营者连接恢复提示及连接错误固定称 Eigenwelt/LegalWork。这是“部署该服务并触发相应状态时”才可见，不等同桌面默认已启用云服务。建议显示“配置的平台”“数据服务”“客户端”或使用实际平台显示名；已连接的上游服务仍应真实识别为 Eigenwelt，不能改字后假称连接到了 Lexorder。连接 URL 已通过 `config.platformUrl()` 读取，文案应同来源。 |
| X05 | `data-service/updater/src/updater.ts:87,103`；`data-service/updater/src/main.ts:40` | updater 的拒绝结果和操作者日志硬编码“Eigenwelt 的发布密钥/最低支持版本”。`data-service/updater/src/updater.ts:86-87` 调用 `report()`，并非仅注释。对 Lexorder 呈现可改为真实发行方/“受信任的发行密钥”“发行方支持的最低版本”；不把签名验证键直接换掉，不把上游签名谎称为 Lexorder 签名。发布密钥和镜像身份为(b)，具体区别见下节。 |
| X06 | `apps/orchestrator/src/tui/app.tsx:476,478,481,484`；`apps/orchestrator/src/cli.ts:2493,2510,5641,5646-5651` | 仍支持的 CLI/TUI 状态面板显示 LegalWork URL/Collaborator Token/Owner Token/Host Admin Token，serve 文本模式“LegalWork orchestrator running”等。新增品牌配置只接显示标签，`legalwork` 命令、`--legalwork-*` 参数、JSON property、鉴权令牌名称都保留。该项为 CLI 操作者界面，不应夸大为桌面启动必见。 |
| X07（条件） | `apps/orchestrator/package.json:4,33,35` | 包描述/主页/bugs URL指向上游。在当前源包归属仍为上游命名时，不凭名称擅自向该 npm 包发布。若将其作为 Lexorder 独立分发的人类帮助/反馈入口，使用发行包装提供真实维护地址；保留源 repository / 原作者来源信息，不把私有仓库 Issues 当然视为公开支持入口。该项优先级低于实际日历/错误显示。 |

### 6.1 自托管镜像与更新身份

- `data-service/self-hosted/compose/.env.example:6,9-16`：上游 attestation/镜像写在注释示例中，`DATA_SERVICE_IMAGE=`、`UPDATER_IMAGE=` 实际为空；区域平台 URL 示例为 `https://eu.platform.eigenweltlabs.com`。
- `data-service/self-hosted/compose/docker-compose.yml:67,77,102`：镜像变量为空，需明确填写；平台 URL 从 `.env` 传入，原样复制 `data-service/self-hosted/compose/.env.example:16` 会选用上游 EU 区域。运行代码要求该配置，但没有额外的缺省 URL 回退，也不自动推导 `ghcr.io/eigenweltlabs` 镜像。原有容器/数据库/桶名 `legalwork` 是内部部署资源，不做品牌重命名。
- `data-service/self-hosted/src/config.ts:16-19,50-52`：`DATA_SERVICE_PLATFORM_URL` 是必填环境设置，URL 示例不是编译进运行时的缺省回退。`data-service/self-hosted/src/main.ts:27` 的管理员链接从该配置生成。
- `data-service/updater/src/config.ts:44-49`：目标 DATA_SERVICE_URL/令牌为明确配置，`UPDATER_IMAGE_REPOSITORY` 是已有镜像仓库覆盖；`data-service/updater/src/release.ts:50-53` 使用**已验证 release.image**，或只把同一 digest 改走明确配置的镜像。
- `data-service/updater/src/release.ts:21-24,28-40` 与 `data-service/core/src/contract/data-service.ts:380-395`：发布构建使用内置的上游 Ed25519 公钥；本地构建/测试可读显式公钥配置。公钥、manifest 字节和 digest 是真实性契约，不是标题；本任务不变更其信任关系、不添加/削减校验。独立发行数据服务是另一个实际发行身份工作，不能仅改上游 URL/公钥注释便认为已完成。
- `data-service/RELEASING.md:22,29-36`、各 package 的 `@teameigenweltlabs/data-service-core` 是上游来源/包发布定位。保留，不在(a)清品牌计划里批量替换 npm 组织或镜像地址。

### 6.2 认证与默认邮箱

- 本次两域品牌命中记录中没有发现默认认证邮箱常量。不能据此扩张为“全仓没有默认邮箱”。
- 已核实 `apps/orchestrator/src/cli.ts:1112-1115` 使用固定 `username: "opencode"` 与随机生成密码；`:1156-1162` 校验该固定 username，属于引擎契约而不是应改成 Lexorder 的品牌账号。
- `data-service/self-hosted/src/auth/data-tokens.ts:16-24,39-45,54-58` 采用连接时设定 issuer/JWKS/org，验证 bearer JWT claims，不预置邮箱登录。
- `data-service/core/src/contract/data-service.ts:13,65` 的 audience、`data-service/self-hosted/src/eigenwelt/client.ts:49` 的 User-Agent、`data-service/self-hosted/src/http/server.ts:45` 的 `X-LegalWork-Storage-Capabilities`、DB notify/lock 名称属于(b)。

### 6.3 哈希、签名与稳定标识

- `data-service/core/src/back-office/audit-authority.js:19`、`data-service/core/src/back-office/audit-integrity.ts:23`、`data-service/core/src/back-office/history-export.ts:20`、`data-service/core/src/back-office/revision-history.ts:72,139-143,543`，以及 `data-service/core/migrations/0000_init.sql:152,285` 的 `LegalWork.*` domain/lock 常量不改。这些即便出现在导出 JSON，也参与密码学/版本合同，不能按“用户能看见字节”就视作显示品牌。
- `data-service/core/src/secrets/moving.ts:30` HKDF INFO、`data-service/self-hosted/src/eigenwelt/identity.ts:18` AAD、`data-service/self-hosted/src/database/leader.ts:9` / `data-service/self-hosted/src/database/migrate.ts:56,117` 锁名同理保留。
- `apps/orchestrator` 包名、二进制、CLI参数、`LEGALWORK_*` env、旧配置路径与退役开发器恢复提示保留。只对确实呈现的通用产品标签提供覆盖，不扩展退役命令。


## 7. (b)/(c) 全仓保留清单与容易误判的命中

前面各章节已就混合文件拆分显示层和内部合同。下表补齐跨模块的保留项；这些不是待全局改名的缺陷。

| 分类 | 文件:行 / 范围 | 建议与理由 |
| --- | --- | --- |
| (b) 包/命令/桥接合同 | `apps/desktop/package.json:2,93,102`；`apps/app/src/react-app/shell/app-menu.tsx:9-11`；`apps/app/src/app/lib/opencode.ts:153-154,207`；`packages/legalwork-ui-mcp/package.json:2,5,9` | 保留 `@legalwork/*`、CLI/bin、IPC、JS bridge、HTTP 头、MCP server/tool 名与稳定 JSON 字段；新增品牌资源只消费显示层，不扩大上游差异。 |
| (b) 已存设置与数据格式 | `apps/app/src/i18n/index.ts:4`；`apps/app/src/react-app/shell/shell-config.tsx:129`；`apps/app/index.html:16-17`；`apps/app/src/react-app/domains/back-office/timesheet-clipboard.ts:3-13` | 保留 `legalwork.*` 存储键和剪贴板 v1 配对编解码；可见字节不等于任意可改的产品说明。 |
| (b) 密码学/历史来源 | `apps/server/src/back-office/journal.ts:301-308`；`data-service/core/src/back-office/audit-authority.js:19`；`data-service/core/src/back-office/audit-integrity.ts:23`；`data-service/core/src/back-office/history-export.ts:20`；`data-service/core/src/back-office/revision-history.ts:72,139-143,543`；`data-service/core/src/secrets/moving.ts:30`；`data-service/self-hosted/src/eigenwelt/identity.ts:18` | 审计 actor、哈希 domain、签名/AAD/HKDF、历史来源和记录字节保留；不能重写历史账本或签名身份来清除品牌字符串。 |
| (b) 工具恢复与供应商身份 | `apps/server/src/opencode-plugins/tool-progress-guard.ts:28,54,62`；`apps/server/src/eigenwelt-endpoints.ts:65-66`；`apps/server/src/mcp-probe.ts:273`；`packages/types/src/provider-usage-limit.ts:14,25` | 保留恢复标记、token issuer/audience、协议 clientInfo、限额消息解析前缀；真实 provider ID 和上游 OAuth/平台身份不隐瞒。 |
| (b) 上游来源与内部构建 | `packages/opencode-release/build/README.md`；`scripts/ci/native-package-artifacts.mjs:20,45,110,119`；`scripts/ci/production-engine-handoff.mjs:11`；`scripts/ci/production-opencode-cache.mjs:26,47`；`patches/` | 包组织、固定源地址、构建产物来源/身份、依赖补丁、测试和历史审查保留；它们不是产品官网下载入口，不借本轮更改来源关系。 |
| (b) 测试与示例时区 | `scripts/preview-scheduled-tasks.ts:58-60`；`apps/server/scripts/connector-preview.ts:23,97,181`；测试/fixture 中的 Europe/Berlin | 合成演示及预期值保留；不能拿它们证明当前用户默认时区，也不能替换后冒称生产已修复。 |
| (c) 根及嵌套许可证 | `LICENSE:3,12-13`；`data-service/core/LICENSE:3,12-13`；`THIRD_PARTY_NOTICES/mike-workflows.txt:1-4,6-26` | 保留 Eigenwelt 原版权、MIT 全文和真实改编来源。产品说明可新增清晰的本发行身份，不改写权利人。 |
| (c) 随包 RIS 归属 | `apps/server/resources/licenses/ris-mcp-worker-NOTICE.txt:3-17`；`apps/server/src/ris/NOTICE:3-17`；`apps/desktop/resources/licenses/THIRD_PARTY_NOTICES.txt:126,128` | LegalWork adapts / Modifications by Eigenwelt Labs 是历史改编记录；保留源仓库/commit、Apache 声明和 RIS 数据的 CC BY 归属，不能只保留一端副本。 |
| (c) 依赖作者与 Berlin 误匹配 | `apps/app/public/third-party/office-editors/DEPENDENCY_LICENSES.txt:1,61,86,111,136,161,186,211` | 多处 Berlin 是作者邮箱 `marijn@haverbeke.berlin`，不是时区设置；完整保留。关于页若需本产品标题，另加展示包装，不改原许可证。 |
| (c) 其他第三方许可 | `THIRD_PARTY_NOTICES/`；`apps/app/public/third-party/`；`apps/desktop/resources/licenses/`；`apps/desktop/electron/browser-native/upstream/LICENSE`；`apps/desktop/electron/vendor/open-computer-use/LICENSE` | 即使没有命中所搜品牌词，也不删除、改名权利人或裁剪许可证。 |

## 8. 全仓搜索覆盖与收尾复核

### 8.1 基线覆盖

基线文件树没有截断。4,322 个基线 blob 复用已验证的本地只读 `rg` 命中；另外 890 个本地不能直接复用的文本文件通过 GitHub 插件补检，**只保留命中行及必要调用片段**。其余 512 个二进制对象仅检查路径/引用/元数据范围，没有下载全仓快照、解包产品、做 OCR 或宣称图形/安装界面已实测。

检索式涵盖大小写不敏感的 `legalwork|eigenwelt|com\.eigenweltlabs|Europe/Berlin|Berlin`，并沿命中的下载、支持、认证、帮助和生成内容追查消费者。基线共 **2,940 个文本命中文件、23,479 个命中行**；同一行多个词只计一行。这是搜索覆盖统计，**不是 23,479 个缺陷**。大量 import、内部格式、测试、旧预览及来源声明按 (b)/(c) 保留；可行动项按同一消费/覆盖接点归为 **59 组 (a)**，与集成文档逐一对应。

| 范围 | 命中文件 | 命中行 | 归类重点 |
| --- | ---: | ---: | --- |
| 根文件 | 10 | 72 | 当前介绍/下载/支持说明与原始版权分开 |
| .github | 29 | 218 | 发布/反馈显示 (a)，内部 workflow 定位 (b) |
| apps/app | 1,096 | 9,166 | 当前 UI/文案/Office/生成内容，兼容标识和旧入口分别处理 |
| apps/desktop | 179 | 1,385 | 发行覆盖、手动下载、权限/错误/导出；保留宿主协议 |
| apps/orchestrator | 19 | 698 | CLI/TUI 标签与命令/鉴权字段分开 |
| apps/server | 1,056 | 8,192 | Office、提示、时区、输出及已存数据合同 |
| data-service | 125 | 744 | 条件部署界面、订阅导出；保留签名和镜像身份 |
| docs | 248 | 2,211 | 随包用户帮助可见；历史技术证据与当前步骤分开 |
| packages | 82 | 309 | 通用 schema/显示名/MCP 指引与包名合同分开 |
| scripts | 90 | 469 | 发行/显式演示的显示层；CI/fixture 保留 |
| patches | 4 | 12 | 依赖补丁与生成代码来源保留，不直接全局改名 |
| evidence / THIRD_PARTY_NOTICES | 2 | 3 | 历史证据和许可证来源保留 |
| **合计** | **2,940** | **23,479** | **59 组 (a)，不以匹配次数替代可达性判断** |

### 8.2 并行 main 的收尾比对

收尾元数据核对点：`effbcb279e3e8c1cd5683e908d5384d4079ba338`。相对审计基线，未出现会改变上述结论的生产代码变更；并行任务新增了测试、审查/集成文档并更新了部分中文帮助。重新核查其中 14 份发生变化的帮助源/副本：

- `docs/user-guide-zh/21-oa.md:309` 与同名 `lexorder-help/references/21-oa.md` 的 `.config/legalwork/lexorder/oa-mappings/` 明确限定为“未指定配置文件路径的服务”，不是对已覆盖桌面数据目录的误报，归 (b) 条件兼容路径。
- `docs/user-guide-zh/24-im-apps-connected.md:59`、`docs/user-guide-zh/25-billing-data-and-exports.md:16` 及对应包内副本仅命中 `.legalwork` 数据格式，归 (b)，保留。
- 其余变更帮助未命中目标词；本文件的核心源码行号仍以起始基线为准。收尾并行新增测试/历史报告不计入上表基线命中数，不把其他执行者的提交算成本任务改动。

### 8.3 任务完成与验证范围

- 已完成 (a)/(b)/(c) 分类、精确文件/行定位、当前/条件/不可达入口区分，以及只针对 (a) 的替换方案。
- 两份文档的 D01–D11、U01–U16、H01–H13、S01–S12、X01–X07 共 59 个 ID 完整对应，无重复或缺项。
- 经过独立静态复核，修正了开发名称、discovery 的 .dev 后缀、模型目录默认启用、工单与联系人不同资格条件，以及自托管示例预填平台地址的表述。
- 已逐个核对本任务前五个 GitHub commit 的 changed-files，只涉及本任务新建的两份文档；分段后仅继续完善自己的文档。没有修改源代码、共享文件、已有手册、注册表、INT4-REPORT，也没有创建分支或 PR。
- 未运行应用、产品测试、类型检查、构建、文档生成、安装器、真实下载或外发反馈；本任务交付是静态盘点和待集成方案，不是已消除品牌残留或运行验收通过的声明。
- 没有新增门禁、确认流程或白名单，没有上传真实案件材料、截图或录屏。示例均为源码中的通用/合成配置。

### 8.4 分段提交记录

| 阶段 | 提交 SHA | 内容 |
| --- | --- | --- |
| 1 | `e385d5d353c4725d8d97cd3d97d39a57d64720bf` | 基线、分类方法与搜索索引限制 |
| 2 | `74ba4870ba1f219b8b06ca5f934da170c877fb7a` | 桌面发行清单与首段集成方案 |
| 3 | `dfb16de086576e52c4532d0efd696c1e8bdc4f10` | UI、三语、Office 入口与新增文档作者 |
| 4 | `7f234412c6a7e8af82e4201f24502162c5691b07` | 帮助、文档、条款/签名来源及许可证 |
| 5 | `1adc7d9f8d9f06523b11db3fd6fa3052d8075b8a` | 服务端、时区、数据服务与 CLI/TUI |
| 收尾 | 本文件最新提交 | 搜索覆盖、编号对应、独立复核修订及最终结论 |


## 进度（只追加）

- 2026-12-07 · 阶段 1：完成任务规则、基线、搜索索引限制、文件树校验和分类方法；下一步汇入桌面发行、界面/帮助、服务端/时区的逐项证据。
- 2026-12-07 · 阶段 2：完成桌面/安装/发行 10 组 (a) 清单及已生效覆盖反证；下一步汇入界面、帮助、服务端/时区，并完善同编号集成方案。
- 2026-12-07 · 阶段 3：完成 UI U01–U16、三语覆盖、Office 旧协议、新文档作者与条件入口反证；下一步汇入文档/帮助和服务端/时区。
- 2026-12-07 · 阶段 4：完成帮助/文档 H01–H12、用户目录说明、新 DOCX 作者与许可来源分类；下一步汇入服务端、数据服务和全仓搜索收尾。
- 2026-12-07 · 阶段 5：补齐 H13、D11、本地服务端 S01–S12 与数据服务/CLI X01–X07；全仓文本检索完成，下一步仅做条目对应、引用路径与提交范围复核并写收尾结论。
- 2026-12-07 · 阶段 6：LW-BRAND 全部完成；两份新增文档已完成 59 组对应、来源/行号及本任务提交范围的静态复核。后续只需集成对话「执行LW INT4」按 INTEGRATION-BRAND.md 实施，本任务没有待续审计小节。
