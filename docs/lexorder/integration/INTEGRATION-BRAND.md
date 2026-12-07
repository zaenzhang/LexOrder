
# LW-BRAND · 用户可见品牌残留集成方案

> 接收方：集成对话「执行LW INT4」。状态：分段进行中；本节桌面方案已完成，后续追加 UI、帮助、服务端/时区。
>
> 依据 [BRAND-RESIDUE.md](../review/BRAND-RESIDUE.md)，基线 `6284f44d98e7e7367c5a78664f96558800fadaa2`。本任务仅提交方案，以下源码修改和验收均**未执行**。

## 1. 约定及现有接点

本文件只针对审计 (a) 类的显示名称、用户操作目的地、安装/导出元数据和时区行为。包名、IPC、工具名、HTTP 头、稳定数据格式、旧状态和版权保留在审计 (b)/(c) 清单，不纳入品牌替换。当前没有通用 brand flag；下文“新增覆盖字段/资源”均是待集成的设计，不能当作现成 API。

- 桌面优先使用 `apps/desktop/electron/lexorder-distribution.mjs` 和 `electron-builder.lexorder.yml`；原 `LEGALWORK_*` 配置键可继续复用。
- UI 优先沿 `ShellConfig` / 组织 branding 及现有 i18n 查找接点覆盖；保留用户与组织自定义优先级。
- 已有 `lexorderFlags.subscription=false`、`telemetry=false` 不因改品牌而打开；补遗漏的推广入口只接已有开关。
- 下载、支持、签名、OAuth 名称取真实已配置的目标或主体。没有已发布 Lexorder 地址时，使用已有不可用状态/本地帮助/本地导出；不得编造域名、邮箱、发行账户或证书。
- 不新增门禁、确认弹窗或白名单。已有权限和工单对话仅按对应条目纠正现有文本或目标，数量和行为不因品牌任务增加。
- 共享文件的实际接线交集成者，并由其更新 registration-points；本任务没有修改任何共享文件。

## 2. 桌面、安装与发行：D01–D10

| 对应 ID | 最小替换/覆盖方案与接点 | 保持的行为 | 集成后核对（未执行） |
| --- | --- | --- | --- |
| D01 | 在现有发行配置中形成统一的 feed/repository/assetPrefix 结果；让 `main.mjs` 的发布页和 architecture-download 与 `updater.mjs` 使用同一结果。空配置走 `architecture.mjs:51-72` 已有 unavailable 分支；feed-only 不偷偷拼上游 GitHub 回退。 | 保留上游发行代码的 fallback，Lexorder 路径不选它；不把私有源码仓库当公开安装源。 | 空配置、独立 feed、feed+repository，分别核对 stable/prerelease/alpha 与 CPU 架构下载、发布页、资产名前缀。无自动/手动路径回到上游安装包。 |
| D02 | 在 `electron-builder.lexorder.yml` 补 `mac.extendInfo` 四项权限说明；用 overlay 的 `extraMetadata` 或现有发行配置覆盖产品描述和真实维护联系人。无需重写上游 package.json author。 | 原许可/作者归属、真实证书 issuer、现有权限用途描述保留。 | 查看打包后的 Info.plist、Windows 文件属性/安装器和包描述，应用名与系统权限项一致。未签名包不能宣称已签名。 |
| D03 | `main.mjs` / `runtime.mjs` 已有 APP_NAME 或发行名可用处直接参数化；其余显示错误由小范围品牌资源导出覆盖。 | 不对用户文档、第三方异常或所有字符串做 replaceAll；IPC/错误码不变。 | 合成启动失败、缺引擎、退出和断连场景，标题与正文不再把本产品称 LegalWork。 |
| D04 | 支持导出新文件名改用 `lexorder-support-*` / `lexorder-diagnostics-*`，标题用产品显示名；改 `support-bundle.mjs` 与 `main.mjs:404` 配套派生逻辑。 | header、format、schemaVersion 和采集内容原样兼容；不改变上传行为。 | 本地保存框默认名、导出文本头一致；旧诊断消费者仍可读取新文件。 |
| D05 | 沿原生 HUD 既有初始化/状态数据带入显示名；英/德/中文文案采用同一品牌资源。录音请求和模型不兼容错误可使用等义无品牌表达。 | 不改变音频、模型格式检测或权限请求。 | 录音 HUD 打开、断连、不兼容模型三个分支；真实技术名称和错误含义仍准确。 |
| D06 | 给既有宿主动作标题、Automation 恢复、Office/Actaport/电脑操作错误提供当前产品名。 | 不新增任何权限询问、确认步骤或检查名单；保留第三方真实名称。 | 当前动作数量和流程一致；用户能按说明在系统中找到实际安装的应用。 |
| D07 | 在新安装证书生成配置上提供 Lexorder subject；OpenSSL 和 WebCrypto 两路径共用。卸载显示语句覆盖产品名，同时让既有卸载逻辑识别本发行新证书与已有旧证书。 | 不重写存量证书、不更改 registry GUID/旧文件名/指纹，不借品牌任务重建证书。 | 新安装证书显示、旧安装继续识别、两代证书的正常卸载均核对；只验显示不足以认定迁移完成。 |
| D08 | 只将会对用户/助手显示的自有错误说明引到共用品牌资源，或改为清楚的无品牌错误。 | 浏览器 origin、鉴权、连接机制、目录和类名不变。 | 浏览器断连、控制 API、状态目录错误仍有相同错误码和恢复方式。 |
| D09 | 新增 Lexorder 发布包装/配置，使用 `package:lexorder` 的现有 overlay；发布正文、平台下载、资产与更新源共用实际发行参数，保留上游 workflow 供来源参考。 | 不启动工作流、不发布 release、不冒用/改名上游签名账户。当前没有公开站点时只用实际上传资产链接。 | 先静态检查生成标题/正文/配置；真正发布时核对产物、feed、校验文件和证书主体一致。 |
| D10 | Lexorder 专用反馈入口对应表单使用“律迹 / Lexorder”和实际版本入口；有公开支持目标时才让用户前往。 | 保留 OpenCode 等真实依赖名称；不代用户提交 issue。 | 打开表单能判断反馈对象和版本位置，不引导到上游作为默认本产品客服。 |


## 3. 应用界面、Office 入口与三语：U01–U16

| 对应 ID | 最小替换/覆盖方案与接点 | 保持的行为 | 集成后核对（未执行） |
| --- | --- | --- | --- |
| U01 | 新增 Lexorder UI 品牌资源，在 `shell-config.tsx` 的默认 ShellConfig 层提供显示名与图标；已有组织 `branding` 继续最后覆盖，侧栏仍读取 `sidebarBrandName/sidebarBrandLogo`。 | 不重置用户/组织外观；`appName` 目前没有实际 HTML 标题消费者，不能拿它替代 U02。 | 无自定义、个人自定义、组织自定义三种配置均核对名称和图标优先级。 |
| U02 | 在 Lexorder 构建包装或 Vite HTML 转换接点覆盖主 app、taskpane、overlay、live-overlay 的默认 title/favicon；兼顾主 app 与 Word add-in 两套构建入口。 | 保留 `session-page.tsx` 的案件/页面动态标题；原生生产窗口可接收到正确初始标题。 | 冷启动、会话打开、Office、录音两个悬浮页，浏览器及原生窗口标题均正确。 |
| U03 | 新增 Lexorder 图形资源，由上述品牌配置选择；覆盖公开 logo 中实际“LegalWork”文字及本产品默认图标引用。 | 旧资源文件名、真实 Eigenwelt provider 图标和第三方品牌保留；不因文件名判定全部图形都错误。 | 检查侧栏、外观自定义预览、默认扩展及 favicon；正式图形需实际查看，本轮仅静态查引用。 |
| U04 | 新增 zh/en/de 按 key 的品牌覆盖表，在 `i18n/index.ts:213-216,234-242,254-279` 现有查找/复数/插值接点消费。顺序建议：同语覆盖→同语原表→英文覆盖→英文原表。逐 key 核对审计列出的文案族。 | 键名、占位符、复数、语言设置键和回退契约保留；不全局 replaceAll。未加载语种不冒称默认可达。 | 三语主页/启动/帮助/设置/录音/错误路径，变量插值和复数正常；真实外部服务名称不被篡改。 |
| U05 | `word-addin/office.ts:139-148` 的 OS 启动 URL 从同一发行协议生成，默认 `lexorder://open`；开发模式跟随发行配置。联动 S01/S02 的 manifest 和离线 shell。 | `openLegalworkApp` 函数名、旧入站协议兼容保留；内部 `legalwork://app/...` 导航另有解析器，不能一并重命名。 | 干净机器和装有旧客户端的机器，Office“打开应用”都定位本发行；加载项名称/帮助步骤一致。 |
| U06 | 给录音/语音权限错误和三语权限指引插入实际 prod/dev 应用名；开发环境仍如实区分 Electron/终端。 | 系统权限名、权限申请次数和行为不变。 | 按提示能在 macOS 权限面板找到当前应用，不要求用户寻找不存在的 LegalWork。 |
| U07 | 在新修订/评论/AI回复生成调用点传用户 reviewer 或 Lexorder 默认作者；覆盖 `word-document-tools.ts:113-114` 与 `artifact-docx-editor.tsx` 列出的 fallback。 | 已有作者、历史修订、用户填写 reviewer 不重写。和 H11 的脚本默认作者一起验收。 | 合成新文档、含历史修订文档、显式 reviewer 三种输入，检查输出作者和旧信息保留。 |
| U08 | 草稿卡的错误及 Add/Update/Added 文案改成明确三语 key，例如“添加到案件日历”“更新案件日历”；沿 U04 覆盖。 | `run("legalwork")` 是动作协议值，路由及状态不改。 | 新建、更新、已加入和失败四个状态，显示一致且动作仍到原案件日历。 |
| U09 | 在会话向 provider-auth-modal 注入内置 Eigenwelt 登录 handler 的接点复用 `lexorderFlags.subscription`；false 不注入内置订阅推广，true 维持原功能。 | 不删除用户已配置的 provider、不更名 `eigenwelt` ID 或伪造为“律迹订阅”；不新增开关/门禁。 | 默认开关下常规模型连接不出现上游 Subscription 推广；用户配置的第三方服务仍能如实显示。 |
| U10 | UI 支持菜单、加载恢复页、工单标题与 S04/桌面支持目标共用真实发行支持配置；未配置时保留本地帮助和诊断导出，不回退上游邮箱。 | 若用户显式使用 Eigenwelt 服务，其供应商支持须如实标明；不能只换标题继续发上游。现有流程不新增确认。 | 未登录、有旧上游账户、动态联系人缺失三种状态；显示对象与实际收件/服务目标一致。本轮不发送测试邮件。 |
| U11 | 扩展详情的 discovery 示例展示宿主实际路径，优先现有 bridge 数据；没有可读值时用 Lexorder 发行目录格式，不硬写上游根目录。联动 H13 的 MCP 启动配置。 | `LEGALWORK_UI_CONTROL_DISCOVERY`、`legalwork-ui-control.json` 及工具协议名保留。 | prod/dev 与各系统路径的显示和实际发现相符；显式环境覆盖优先。 |
| U12 | 内置技能徽标、扩展类型的展示说明和控制响应中的应用名由 U01/U04 资源提供。 | extension kind、工具 ref、控制 action ID 不改。 | 扩展/技能列表、详情和控制结果显示一致，工具调用仍兼容。 |
| U13 | 对审计列出的 runtime boot、route/settings、provider-auth、extensions、wiki 等 setError/setStatus/显示错误逐项抽出品牌覆盖 key，必要时使用明确无品牌措辞。 | `LegalworkServerClient`、HTTP 头、类型名和底层调用不改；不要替换外部服务原始报错内容。 | 用合成异常覆盖启动、连接、扩展与 wiki 路径，错误含义和恢复动作不变。 |
| U14 | 在现有 Lexorder 资源层覆盖 browser-setup/skill-creator 的产品自称；会话复制/导出助手头读取产品显示名。服务端提示同 S05 协调。 | `legalwork_skill_*` 工具、技能 slug、内容来源和用户文本保留；不创建平行别名工具。 | 助手回答本产品使用问题、复制会话和导出时称谓一致，实际工具路由仍有效。 |
| U15 | 在产品目录/文案覆盖层把 LegalMemory 明确描述为可选的第三方服务；保留真实服务名、供应商图标及官网，纠正“第一方/默认推荐”的语境。 | 不把提供者/服务 URL 改成虚构 Lexorder 服务；不新增许可白名单。 | 目录说明区分当前应用和服务提供者；未接入服务时不误导为已提供自有服务。 |
| U16 | 模型目录设置中的产品名按 U04 覆盖；来源部分以 S06 记录的实际 catalog endpoint/配置为准。 | 不把真实 Eigenwelt 来源改字冒称 Lexorder；telemetry=false 不等于模型目录来源已替换。 | 显示的目录来源与实际请求目标一致；离线/默认关闭状态的说明准确。 |

### 3.1 旧入口和真实认证名称的处理

- `release-channels.ts` 是 legacy Tauri helper，`electron-alpha.ts` 的旧迁移节受 `electronMigrationAvailable:false` 隐藏，`web-unavailable-surface.tsx` 当前未见引用。若未来重新挂载这些用户入口，先沿 D01 发行配置生成下载链接；本轮不把它们算作当前默认自动更新问题。
- `i18n/locales/en.ts:4844` 的 GitHub device 指引及 `7353-7355` 的 Google OAuth 说明必须与实际注册的 OAuth 客户端相符。如果仍使用上游客户端，就明确它的真实名称；只有更换了实际客户端配置后才同步改显示名称。不能仅将认证页面提示改为 Lexorder。
- `legalwork://app/...` 是应用内帮助导航，`legalwork://open` 是 OS 启动链接，两者不是同一接点。仅后者按 U05/S02 改为发行协议。



## 4. 产品文档与随包帮助：H01–H12

| 对应 ID | 逐条替换方案 | 集成接点与验收（未执行） |
| --- | --- | --- |
| H01 | 根 README 的当前产品名、首屏介绍与下载入口使用律迹 / Lexorder；下载跟随 D01/D09 的真实发行产物。上游来源可保留为“基于 LegalWork”的归属说明。 | 未发布平台不继续给上游安装器。保留 MIT/致谢链接，检查各平台目标确为相同本产品发行。 |
| H02 | 下载核验文档指向本次 Lexorder 发行的实际资产及 SHA256SUMS；命令中的应用路径采用本发行实际显示名。 | 不把上游发布页作为本发行校验源；签名验证方法可复用，证书主体必须与包内实物一致。 |
| H03 | 当前产品说明与真实 Eigenwelt 服务条款分开；自有条款只引用项目已存在且确认的内容，第三方章节保留真实主体和链接。 | 不把 Eigenwelt Plus 改成“律迹服务”。尚无本发行条款地址时不虚构 URL，也不把上游条款冒作本产品条款。 |
| H04 | 安全报告说明使用实际维护方/现有支持配置；维护分支与当前 main 工作方式一致；没有联系人时指向本地诊断和项目维护说明。 | 与 U10/S04 同步，去掉把上游个人邮箱作为律迹默认客服的指引；本次不代发邮件/issue。 |
| H05 | 对现有上游签名政策明确标记来源，Lexorder 的发行文档另外陈述本包实证的签名状态/主体；纠正 README 与政策间不一致的当前承诺。 | 只换品牌文字不能更换证书、publisher 或实际签名流程；核对真实打包产物后更新说明。 |
| H06 | 沿现有 Lexorder 帮助资源层和 `scripts/help-docs.mjs` 生成接点覆盖英文随包手册的本产品自称；默认说明按现有功能开关编排。 | `legalwork-help` slug、工具名、资源路由保持兼容；与 U04 的实际按钮标签同步，英文帮助不能因优先中文而继续错误自称。 |
| H07 | 中文源 `docs/user-guide-zh` 及 `lexorder-help/references` 同名副本中列出的“LegalWork 服务/打开/重启/询问”同步改为实际律迹文案。 | 这两个目录的既有文件本任务未动，由集成者修改；核对站点与安装包两条阅读路径。保持内部协议不变。 |
| H08 | 用户数据根目录说明优先展示应用实际路径；如列默认值，按现有 `lexorder-distribution.mjs` 的 prod/dev/platform 覆盖逐项写明。 | 不迁移数据、不改 `.legalwork` 布局、旧后缀或内部键；根目录指引与实际发行身份一致。 |
| H09 | 修正中文“付费律迹账户”实际描述上游网关的主体混用；默认先讲本地/用户自配提供商，保留的可选章节明确“第三方 Eigenwelt 服务”。 | 价格、币种、模型来源、隐私主体据实表达；不改网关 endpoint 作为文案清理，不声称自有订阅已存在。 |
| H10 | 新手、邮件、集成、助手、托管同步、设置和排错中的上游账户/OAuth/支持步骤明确可用条件，默认可用操作前置。 | 三语 UI 与说明一致；OAuth 注册名称/LegalMemory 服务和实际供应商联系方式如实保留在第三方上下文，不改成虚假的律迹主体。 |
| H11 | 利用已有 `--author` / `plan.author`，在 Lexorder 调用适配/技能说明中给新 DOCX 修订传入用户作者或“律迹审阅”；修正示例默认名。 | 用户显式值优先，历史作者不重写。先对 apply 产物核验；resolve-all 虽传默认作者，不能未经验证断言 accept/reject 必然新增该作者。与 U07 一起验收。 |
| H12 | 用现有 Lexorder 技能资源覆盖 help、benchmark、review、docx 等的显示名称/description/产品自称，产品帮助优先现有 `lexorder-help`。 | 工具 slug、API、文件布局保持原名；同时沿 S05 修正服务端的产品帮助路由语境，避免助手仍持续加载旧自称。 |

集成者实际修改帮助/UI 翻译后，按仓库 `AGENTS.md` 执行其要求的文档生成与检查（`pnpm docs:generate`、`pnpm docs:check`），只提交属于该次改动的生成映射；这些命令**本轮没有运行**。这里只记录已有仓库要求，不新增门禁或确认流程。


## 进度（只追加）

- 2026-12-07 · 阶段 2：桌面/安装/发行 D01–D10 方案与未执行验收步骤完成；下一步追加 UI、帮助、服务端/时区，同审计 ID 一一对应。
- 2026-12-07 · 阶段 3：U01–U16 逐条接线方案完成，补充内部导航/OS 启动协议及真实 OAuth 客户端的区分；下一步追加帮助与服务端专项。
- 2026-12-07 · 阶段 4：H01–H12 的替换/条件说明/作者方案完成，明确真实第三方主体与许可保留；下一步追加服务端与最终交接。
