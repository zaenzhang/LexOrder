
# LW-BRAND · 用户可见品牌残留集成方案

> 接收方：集成对话「执行LW INT4」。状态：59 组 (a) 逐条替换方案已全部完成，待集成实施。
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
| D01 | 在现有发行配置中形成统一的 feed/repository/assetPrefix 结果；让 `main.mjs` 的发布页和 architecture-download 与 `updater.mjs` 使用同一结果。空配置走 `apps/desktop/electron/architecture.mjs:51-72` 已有 unavailable 分支；feed-only 不偷偷拼上游 GitHub 回退。 | 保留上游发行代码的 fallback，Lexorder 路径不选它；不把私有源码仓库当公开安装源。 | 空配置、独立 feed、feed+repository，分别核对 stable/prerelease/alpha 与 CPU 架构下载、发布页、资产名前缀。无自动/手动路径回到上游安装包。 |
| D02 | 在 `electron-builder.lexorder.yml` 补 `mac.extendInfo` 四项权限说明；用 overlay 的 `extraMetadata` 或现有发行配置覆盖产品描述和真实维护联系人。无需重写上游 package.json author。 | 原许可/作者归属、真实证书 issuer、现有权限用途描述保留。 | 查看打包后的 Info.plist、Windows 文件属性/安装器和包描述，应用名与系统权限项一致。未签名包不能宣称已签名。 |
| D03 | `main.mjs` / `runtime.mjs` 已有 APP_NAME 或发行名可用处直接参数化；其余显示错误由小范围品牌资源导出覆盖。 | 不对用户文档、第三方异常或所有字符串做 replaceAll；IPC/错误码不变。 | 合成启动失败、缺引擎、退出和断连场景，标题与正文不再把本产品称 LegalWork。 |
| D04 | 支持导出新文件名改用 `lexorder-support-*` / `lexorder-diagnostics-*`，标题用产品显示名；改 `support-bundle.mjs` 与 `apps/desktop/electron/main.mjs:404` 配套派生逻辑。 | header、format、schemaVersion 和采集内容原样兼容；不改变上传行为。 | 本地保存框默认名、导出文本头一致；旧诊断消费者仍可读取新文件。 |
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
| U04 | 新增 zh/en/de 按 key 的品牌覆盖表，在 `apps/app/src/i18n/index.ts:213-216,234-242,254-279` 现有查找/复数/插值接点消费。顺序建议：同语覆盖→同语原表→英文覆盖→英文原表。逐 key 核对审计列出的文案族。 | 键名、占位符、复数、语言设置键和回退契约保留；不全局 replaceAll。未加载语种不冒称默认可达。 | 三语主页/启动/帮助/设置/录音/错误路径，变量插值和复数正常；真实外部服务名称不被篡改。 |
| U05 | `apps/app/src/word-addin/office.ts:139-148` 的 OS 启动 URL 从同一发行协议生成，默认 `lexorder://open`；开发模式跟随发行配置。联动 S01/S02 的 manifest 和离线 shell。 | `openLegalworkApp` 函数名、旧入站协议兼容保留；内部 `legalwork://app/...` 导航另有解析器，不能一并重命名。 | 干净机器和装有旧客户端的机器，Office“打开应用”都定位本发行；加载项名称/帮助步骤一致。 |
| U06 | 给录音/语音权限错误和三语权限指引插入实际 prod/dev 应用名；开发环境仍如实区分 Electron/终端。 | 系统权限名、权限申请次数和行为不变。 | 按提示能在 macOS 权限面板找到当前应用，不要求用户寻找不存在的 LegalWork。 |
| U07 | 在新修订/评论/AI回复生成调用点传用户 reviewer 或 Lexorder 默认作者；覆盖 `apps/app/src/word-addin/word-document-tools.ts:113-114` 与 `artifact-docx-editor.tsx` 列出的 fallback。 | 已有作者、历史修订、用户填写 reviewer 不重写。和 H11 的脚本默认作者一起验收。 | 合成新文档、含历史修订文档、显式 reviewer 三种输入，检查输出作者和旧信息保留。 |
| U08 | 草稿卡的错误及 Add/Update/Added 文案改成明确三语 key，例如“添加到案件日历”“更新案件日历”；沿 U04 覆盖。 | `run("legalwork")` 是动作协议值，路由及状态不改。 | 新建、更新、已加入和失败四个状态，显示一致且动作仍到原案件日历。 |
| U09 | 在会话向 provider-auth-modal 注入内置 Eigenwelt 登录 handler 的接点复用 `lexorderFlags.subscription`；false 不注入内置订阅推广，true 维持原功能。 | 不删除用户已配置的 provider、不更名 `eigenwelt` ID 或伪造为“律迹订阅”；不新增开关/门禁。 | 默认开关下常规模型连接不出现上游 Subscription 推广；用户配置的第三方服务仍能如实显示。 |
| U10 | UI 支持菜单、加载恢复页、工单标题与 S04/桌面支持目标共用真实发行支持配置；未配置时保留本地帮助和诊断导出，不回退上游邮箱。 | 若用户显式使用 Eigenwelt 服务，其供应商支持须如实标明；不能只换标题继续发上游。现有流程不新增确认。 | 未登录、有旧上游账户、动态联系人缺失三种状态；显示对象与实际收件/服务目标一致。本轮不发送测试邮件。 |
| U11 | 扩展详情的 discovery 示例展示宿主实际路径，优先现有 bridge 数据；没有可读值时用 Lexorder 发行目录格式，不硬写上游根目录。联动 H13 的 MCP 启动配置。 | `LEGALWORK_UI_CONTROL_DISCOVERY`、`legalwork-ui-control.json` 及工具协议名保留。 | prod/dev 与各系统路径的显示和实际发现相符；显式环境覆盖优先。 |
| U12 | 内置技能徽标、扩展类型的展示说明和控制响应中的应用名由 U01/U04 资源提供。 | extension kind、工具 ref、控制 action ID 不改。 | 扩展/技能列表、详情和控制结果显示一致，工具调用仍兼容。 |
| U13 | 对审计列出的 runtime boot、route/settings、provider-auth、extensions、wiki 等 setError/setStatus/显示错误逐项抽出品牌覆盖 key，必要时使用明确无品牌措辞。 | `LegalworkServerClient`、HTTP 头、类型名和底层调用不改；不要替换外部服务原始报错内容。 | 用合成异常覆盖启动、连接、扩展与 wiki 路径，错误含义和恢复动作不变。 |
| U14 | 在现有 Lexorder 资源层覆盖 browser-setup/skill-creator 的产品自称；会话复制/导出助手头读取产品显示名。服务端提示同 S05 协调。 | `legalwork_skill_*` 工具、技能 slug、内容来源和用户文本保留；不创建平行别名工具。 | 助手回答本产品使用问题、复制会话和导出时称谓一致，实际工具路由仍有效。 |
| U15 | 在产品目录/文案覆盖层把 LegalMemory 明确描述为可选的第三方服务；保留真实服务名、供应商图标及官网，纠正“第一方/默认推荐”的语境。 | 不把提供者/服务 URL 改成虚构 Lexorder 服务；不新增许可白名单。 | 目录说明区分当前应用和服务提供者；未接入服务时不误导为已提供自有服务。 |
| U16 | 模型目录设置中的产品名按 U04 覆盖；来源部分以 S06 记录的实际 catalog endpoint/配置为准。 | 不把真实 Eigenwelt 来源改字冒称 Lexorder；telemetry=false 不等于模型目录来源已替换。 | 显示的目录来源与实际请求目标一致；离线/用户关闭在线更新状态的说明准确。 |

### 3.1 旧入口和真实认证名称的处理

- `release-channels.ts` 是 legacy Tauri helper，`electron-alpha.ts` 的旧迁移节受 `electronMigrationAvailable:false` 隐藏，`web-unavailable-surface.tsx` 当前未见引用。若未来重新挂载这些用户入口，先沿 D01 发行配置生成下载链接；本轮不把它们算作当前默认自动更新问题。
- `apps/app/src/i18n/locales/en.ts:4844` 的 GitHub device 指引及 `7353-7355` 的 Google OAuth 说明必须与实际注册的 OAuth 客户端相符。如果仍使用上游客户端，就明确它的真实名称；只有更换了实际客户端配置后才同步改显示名称。不能仅将认证页面提示改为 Lexorder。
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



## 5. 本地服务端、生成内容与时区：S01–S12

| 对应 ID | 逐条替换方案与接点 | 保持的行为及集成后核对（未执行） |
| --- | --- | --- |
| S01 | 给 `word-addin.ts` 的 manifest 生成函数传发行显示名、真实发布者、真实支持地址；覆盖 DisplayName/Description/GroupLabel/OpenPane/Tooltip 和清缓存回复。可复用同一新增品牌资源，不逐处硬写常量。 | 保留 manifest GUID 和 `LegalWork.*` XML resource ID 的配对；真实发行者未知时不能编造公司。核对 Word/Excel/PowerPoint 的生成 XML、图标与界面文案一致。 |
| S02 | 离线 shell 在生成时内联显示名/协议/三语文本，与 U05 同源；`apps/server/src/word-addin-shell.ts:169` 也生成 `lexorder://open`。按现有契约递增 `WORD_ADDIN_SHELL_VERSION`（基线为 6），利用 bootstrap 升级已缓存 shell；redirector 标题若调整，应配套维护当前 ETag/manifest 导航缓存策略。 | 离线页保持自包含；不依赖在线品牌请求，不只在相同 immutable URL 覆盖内容。分别核对新安装、旧缓存升级、server-down 打开按钮、dev/prod 协议。 |
| S03 | 给 `emptyCalendar()` 的新 PRODID 输入发行生成器名，草稿和导出复用；与数据服务 X02 使用同一生成器身份。 | 只改新输出生成器头，不改 UID、TZID、附件 URI、`x-legalwork-*`、导入事件内容或历史材料。核对普通导出、草稿、再次导入及重复订阅不产生重复事件。 |
| S04 | 让本产品支持入口/工单/联系人说明消费真实发行支持配置；保留原上游服务适配用于用户确实使用的第三方服务支持。目标未配置时走已有本地帮助/诊断能力，不把上游个人邮箱或平台作为本产品默认客服。 | 不能以改品牌为由扩大原认证允许目标、改 token 用途或新增白名单。也不能仅替换“发送给谁”的标题却仍发往原平台。与 U10/D04 联动，使用合成配置静态核对收件/请求目标，不在此任务发送工单。 |
| S05 | 在现有 Lexorder 资源层或窄文本导出中维护产品自称与能力说明；插件初始化/会话创建时消费固定品牌提示，帮助路由复用现有 Lexorder 包和兼容 fallback。按审计 5.1 覆盖所有列出的插件组。 | 不重命名 plugin/tool/agent key，也不在会话进行中修改 system prompt。保留真实第三方身份、恢复 sentinel 及工具 schema；核对助手能按新 UI 标签给出正确步骤。 |
| S06 | 当前仍使用 Eigenwelt 目录时保留真实来源说明，只覆盖本产品名称；若将来有独立目录，则通过既有 `OPENCODE_MODELS_URL` / 独立在线更新设置及实际目录契约接入，先核实当前校验支持的 origin。 | 不为更换目录而改全局 `EIGENWELT_PLATFORM_URL`，不把订阅/遥测 flags 当目录开关，不新增来源名单；没有新服务时不写虚假来源。核对新安装、关闭在线更新、缓存/内置目录和手动刷新显示一致。 |
| S07 | 仅新创建的动态 OAuth 客户端按实际发行配置设置 `client_name`；回调页与连接说明用实际应用显示名。固定客户端指引根据真实注册名称，不以替换文案改变身份。 | 已保存 client_id、secret、redirect URI、账号来源与协议保持不变；Google Workspace 的运营方配置也需如实表达。核对新注册与既有连接两条路径，避免把真实上游认证页面称为律迹自有。 |
| S08 | 对审计所列 server、engine、sandbox、corpus、storage、bridge、extension/import 的自写外显错误逐处提供品牌参数或明确的无品牌措辞。 | 只改自然语言，不改错误码、授权结果、原有提示次数、恢复逻辑或外部原始错误。核对合成失败分支的 API message 与 UI 展示保持含义一致。 |
| S09 | APNs 通用/测试通知标题、无用户/设备名称时的新副本/操作标签回退、计时说明读当前产品显示名。 | 不覆盖用户/设备标签，不改事件类型、稳定标识或通知隐私偏好；不迁移已有文件或记录。已签名审计 actor/name 原文保留，不能批量改账本。检查预览开/关与新输出，旧数据不受影响。 |
| S10 | 对缺少项目目录的独立服务器入口，沿已有 `LEGALWORK_PROJECTS_DIR` / `config.projectsDirectory` 提供发行的新建根目录；已由桌面传入的路径继续优先。 | 不批量改 `~/LegalWork` 旧目录，不改用户显式目录/迁移后缀；仅新建/默认位置说明一致。分别检查桌面已配置与独立服务未配置场景。 |
| S11 | 在首次 schema.parse **之前**保留“省略时区”状态并做 Lexorder 输入适配：工具和 HTTP 同时接入；明确值先验证，已有草稿/回执值优先，其他只用实际存在的案件法域/调用方时区上下文，最后采用拟新增的通用发行默认。之后显式向现有持久化 schema 传入确定时区。普通 import 复用已存在 CN helper 的模式补足其余调用路径。 | 不杜撰用户设置字段；不得让工具先 default(Berlin) 后假装用户显式选择。保留已修 CN import、用户值、TZID/VTIMEZONE、计算回执及德国规则。用省略/明确/无效时区、草稿编辑、浮动时间与 Z/offset 合成样例核对；只写方案未执行。 |
| S12 | 任务聚合在 from/to 日期筛选之前解析有效时区；筛选、返回元数据、任务 ICS 导出和订阅复用同一结果，data-service X01 同步。没有任务自身时区字段时，只采用实际存在的上下文与明确的发行兜底，不能只在 UI 后置转换。 | dueDate 原值、绝对瞬时、全天日期、UID 保留；不统一给所有国家改成上海。合成检查中国时区午夜附近、Berlin 夏令时边界、全天事项、带 Z/offset、案件/全局/助手/订阅同一任务结果。 |

## 6. 数据服务与 CLI/TUI：X01–X07

| 对应 ID | 逐条替换方案 | 集成后核对及保留边界（未执行） |
| --- | --- | --- |
| X01 | `data-service/core/src/calendar/schema.ts:52` 的缺省输入与 `data-service/core/src/calendar/service.ts:25-28` 的任务导出采用 S11/S12 同一策略；同步路由已显式传值的 CalendarItemSchema 保持其语义。 | 订阅 feed 和本地导出对同一任务一致；不宣称每次同步创建都用省略默认，不改存量数据/明确时区/UID。 |
| X02 | `data-service/core/src/calendar/ical.ts:61,92` 的新 PRODID 与本地 S03 同源，从发行配置生成。 | 保留 `@legalwork` UID、`legalwork-file:`、附件与事件扩展；仅生成者元数据改名，不动 LICENSE。 |
| X03 | Back Office 中“Update LegalWork”能力不匹配消息改为实际产品显示名或“请更新客户端”。 | 保留能力参数、conflict 状态码与校验逻辑；核对客户端确实收到同含义错误。 |
| X04 | self-hosted HTTP 503、连接及恢复说明分别使用“本数据服务”“配置的平台”或真实平台显示名；文案与实际 `config.platformUrl()` 来源相符。 | 不把仍连接到 Eigenwelt 的平台改字冒称自有；保持连接配置、token 和镜像契约。部署该组件才核验，不推断默认桌面已启用它。 |
| X05 | updater 返回结果/操作者日志用真实发行方或“受信任的发行密钥”“发行方支持的最低版本”等准确表述。 | **公钥、manifest 字节、digest、信任来源不变**；不把上游签名谎称 Lexorder，也不以品牌替换削弱或新增验证规则。 |
| X06 | TUI 与仍支持的 serve 命令文本标签由发行显示配置覆盖；`apps/server/src/cli.ts:175` 的服务启动日志可沿同样显示层处理。 | `legalwork` 二进制、CLI 参数、JSON property、鉴权令牌字段和 `opencode` 认证用户名保持兼容。只核对文本模式，不重构退役开发命令。 |
| X07 | 若将 orchestrator 包作为 Lexorder 独立分发的用户入口，使用发行包装提供真实 description/homepage/bugs，当前源包 repository/author 仍如实保留。 | 不擅自向上游 npm 名称发布；不存在公开支持目标时不把私有 Issues 伪称公开客服。只有实际采用该发行包装后才声称用户端已覆盖。 |

### 6.1 H13 与 D11 补充接点

| 对应 ID | 逐条替换方案 | 保留与核对（未执行） |
| --- | --- | --- |
| H13 | MCP 工具描述和未连接错误用宿主 appName 或“桌面应用”；外部通用客户端复制示例复用 `getLegalworkUiMcpEnvironment` 的实际 discovery env，不复制 token。旧路径说明显示宿主当前路径。 | 内置 env 链已正确，不当故障修复；保留包/server/tool id 和 discovery 文件名。prod 使用 npm、dev 使用源码，必须经实际发行/启动配置消费本版包再核对，不能只改源码便声称正式版已生效。 |
| D11 | 仅用于 Lexorder 的显式开发演示，通过已有 appName override 注入对应名称。 | 保留隔离 appIdentifier/profile、环境键和进程匹配；不更改清理/kill 范围，不冒称正式版入口残留。 |

### 6.2 三组容易误改的具体字段

- `legalwork://open` 的 OS 目标、Office manifest 的显示资源和缓存 shell 必须一起接线；`legalwork://app/...` 的内部帮助导航保留。
- `PRODID` 和新文档默认作者可以从产品配置生成；`@legalwork` UID、审计 hash domain、HKDF/AAD、签名公钥、历史修订/审计作者字节必须保留。
- 安装器显示名、说明文案可覆盖；真实证书 issuer、OAuth client identity、第三方服务供应商和上游版权不能只做名称替换。



## 7. 建议实施次序与交接边界

| 次序 | 涉及 ID | 集成结果 |
| --- | --- | --- |
| 1 | D01/D09、U05、S01/S02、U10/S04、S11/S12/X01 | 先纠正下载/启动/支持目标与日期范围/省略时区行为，保持明确输入和已有合同 |
| 2 | D02–D08、U01–U08/U11–U14、S03/S05/S07–S10 | 让 UI、权限、安装/导出、助手提示和新生成内容一致消费发行显示资源 |
| 3 | H01–H13、U15/U16、S06 | 同步实际按钮/路径与帮助，明确真实来源/供应商及可用条件 |
| 4 | D10/D11、X02–X07 | 按实际使用的反馈/开发演示/数据服务/CLI 分发入口完成条件覆盖 |

以上次序用于安排工作，不增设任何门禁。跨条目的真实下载、支持、OAuth 与发行者配置尚未由本任务创建；字段不存在时由集成者在现有配置层补窄接点，保留已有 unavailable/本地帮助能力，不能杜撰目标值或要求用户通过新确认流程。

### 7.1 可复核的交付范围

- [BRAND-RESIDUE.md](../review/BRAND-RESIDUE.md) 的 59 组 ID 与本文件完整对应：D 11 组、U 16 组、H 13 组、S 12 组、X 7 组。
- 本文件没有要求批量替换 (b) 包名、IPC、数据格式、历史 UID、OAuth/签名身份，也没有把 (c) 原版权当作待清除品牌。
- 上述验收都是**待集成后执行的步骤**；LW-BRAND 没有改代码、运行产品测试/类型检查/构建、发布产品或发送反馈。
- 基线为 `6284f44d98e7e7367c5a78664f96558800fadaa2`；收尾对照 main `effbcb279e3e8c1cd5683e908d5384d4079ba338` 未发现改变本结论的生产代码变化。发生并行更新的 14 份帮助已补核，其新命中为 (b) 数据/条件配置路径。
- 独立静态复核已纠正默认在线目录状态、工单/联系人资格差异、开发名及模板预填 URL 表述。本方案仍明确保留现有产品功能与真实第三方来源。
- 只有本任务新建的两份 Markdown 文档进入本任务提交；共享接线、现有 zh/en/de、main.mjs、builder、registration-points、INT4-REPORT 和已有手册均由集成者按具体条目处理。


## 进度（只追加）

- 2026-12-07 · 阶段 2：桌面/安装/发行 D01–D10 方案与未执行验收步骤完成；下一步追加 UI、帮助、服务端/时区，同审计 ID 一一对应。
- 2026-12-07 · 阶段 3：U01–U16 逐条接线方案完成，补充内部导航/OS 启动协议及真实 OAuth 客户端的区分；下一步追加帮助与服务端专项。
- 2026-12-07 · 阶段 4：H01–H12 的替换/条件说明/作者方案完成，明确真实第三方主体与许可保留；下一步追加服务端与最终交接。
- 2026-12-07 · 阶段 5：S01–S12、X01–X07 及 H13/D11 方案完成；明确工具端时区解析、Office 缓存升级与真实供应商身份，下一步仅核对文档对应及提交范围。
- 2026-12-07 · 阶段 6：方案全部完成，59 组编号与审计清单一致；下一步为集成者按上表实施和验收，本任务没有待补方案。
