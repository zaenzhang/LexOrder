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

## 进度（只追加）

- 2026-12-07 · 阶段 1：完成任务规则、基线、搜索索引限制、文件树校验和分类方法；下一步汇入桌面发行、界面/帮助、服务端/时区的逐项证据。
- 2026-12-07 · 阶段 2：完成桌面/安装/发行 10 组 (a) 清单及已生效覆盖反证；下一步汇入界面、帮助、服务端/时区，并完善同编号集成方案。
