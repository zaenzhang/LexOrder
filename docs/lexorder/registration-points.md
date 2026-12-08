# Lexorder 上游文件接入点

## 体验版第一批 · 2026-12-08

| 已有入口 | 律迹接入点 |
| --- | --- |
| 首页启动卡、项目工具、右侧文件栏 | 首页在原三张卡后追加本案动作。项目工具目录打开时间线与核引工作页，表格审阅复用原项目路由。文件关闭后恢复发起工具和所选条目。 |
| 内容库与任务启动器 | 同一实际可用内容供普通列表和选择器使用。随包目录经原添加菜单发现，保存或选装后由服务端返回执行身份。 |
| 项目任务、会话和文稿查看器 | 在已有任务和会话关联上记录逐次输入、派发状态及已关联产物。以本次运行和版本读取原件。 |
| 表格审阅单元格详情、证据查询和报告 | 从格子的执行快照取法律范围、实际问题和题库版本。清单、报告数据包和 Word 引用同一组快照。 |

入口实测、合成产物标识及验证边界见[本机验收账本](acceptance/ACCEPTANCE-20261207.md#trial-batch-one)。

## ABC · C 办案工具、核引版本与五步演练（2026-12-07）

| 文件/位置 | 接入内容 |
| --- | --- |
| `case-tool-cards`、`case-tools-controller`、`case-tools-page`、原首页/空聊天/会话工具菜单 | 复用 `lw-task-card` 和原插画：首页一排，项目办案工具按三组纵排。六项动作打开原面板；案件、服务端、凭据、会话和选定来源完整绑定，变更连接拒绝挪案。打开文件后沿原工具或原演练返回。原项目首页任务与即将到期保持上游组件。 |
| 原 `TasksPane`、`TaskDetail`、`StartWorkflowDialog`、`start-workflow` | 原任务入口、筛选、详情和工作流选择不重排。每次会话独立保留任务关联；返回恢复任务和焦点。关联失败只重试记录关联，不重复启动工作流；工作流结束不代替律师完成任务。 |
| 普通 `cite-check` 的服务、存储、面板与 Word/WPS 输入 | 读已保存项目文件时由服务端验证路径并记录本案/会话/完整输入哈希；报告按 ID 保留历史并独立查看、标记、导出。宿主正文明确为宿主快照，旧报告不补造来源；WPS 定位前重读完整正文。工作屏使用其原独立快照。 |
| `trial-practice` 类型/只读路由、原演练案件收据、原文书收据与实际输出 | 五项练习只读同案真实文件、同批映射、同版报告和日历回执；事实或版本变更保持待核，损坏分项显示。首次上手和帮助显式打开，关闭不轮询；不在项目首页增加教学横幅。补两份完全合成的判决/送达回证，短信故意缺日期。 |
| `drafting/apply-style.ts`、两套 `doc-styles` | 实际出件视检后修正签名段防拆分及签名/日期相邻连续；段链遇普通段落、空段或容器边界终止，字体字号和措辞保留。旧产物不覆盖，实际新稿逐页重验。 |
| `accept-practice.mjs`、开发组件验收入口、使用手册和帮助路由 | 隔离配置/本机 HTTP/编译后 Node worker 实际出件，禁止外网请求，不使用已安装用户配置；原生文书编辑器与 PDF 显示另行复核。模型、OCR、Word/WPS 宿主、真实外发及安装版首次启动计时保留实机条件。 |

执行者：工具与原任务子代理、普通核引与宿主子代理、演练界面及独立服务验收子代理；主代理负责真实样例/进度服务、合成材料、全局接线复核和本地提交。具体命令、产物及冒烟问题在 `acceptance/ACCEPTANCE-20261207.md` 的 ABC 追加条目更新。

## ABC · B 首次上手与可写演练案（2026-12-07）

| 接入点 | 本轮所属变更 |
| --- | --- |
| trial-case、trial-case-routes、routes/lexorder | 本机 host owner 显式打开后，沿原生项目目录和登记创建配置隔离的可写副本；分配记录早于复制/登记，失败重试复用原 ID。重开不补回删除或覆盖编辑，目录移除明确报错，独立内地法域不写个人偏好。 |
| WelcomeRoute、local-provider、lexorder/onboarding、SessionRoute 引导块 | 模型、常用办案地区、WPS/Word 三步；原 ProviderAuthModal、八项国内预设、个人 CAS 保存与真实权限/沙箱流程。重进和取消恢复原阶段；旧录音/研究设置仍可达。 |
| OfficeStep、PermissionsStep、WelcomePage | 默认上游行为保留；律迹可选编辑器、稍后配置，安装资源、本机服务和文档连接分开显示；去掉重叠或错误的进度。 |
| SupportMenu、MainActionRail、app-link、帮助与屏幕清单 | 帮助主动打开演练案或首次设置；只新增两种精确的确认页链接，不隐式建案或扩展任意查询导航。初始侧栏删除项不纳入本轮。 |

执行者：首次上手子代理、主代理负责原生样例服务、接线复核与验收。Server 7 项（49 断言，含真实 HTTP、并发、失败重试及旧目录布局），App 32 项（252 断言，含原权限、订阅页边界及手册链接）通过；两端类型检查和 128 份帮助生成/校验通过。真实组件验 1366×900 浅色、390×844 深色，原授权取消返回焦点、无横溢、控制台无错误/警告。Office 宿主、安装版和实际模型请求仍待实机。

## ABC · A3 设置与服务范围（2026-12-07）

| 接入点 | 本轮所属变更 |
| --- | --- |
| settings-route、shell/preferences/environment/advanced、WikiManager/WikiPane | 上游七项设置保持原顺序；律迹新增项分别进入 AI 提供商、计费、隐私、Wiki 法律资料和集成。运行环境展示引擎真实状态，高级设置保留显式停用。 |
| connector-browser/categories、integration-services、research-sources、research-connection-dialog | 同一来源使用原已保存登录记录和安装管理；商业库无统一登录地址时要求确认实际网址，保留原事项范围和返回。邮箱、OA、快递及涉诉查询按用途配置。 |
| watch/settings、authorization 及 routes/lexorder、daily-check | 五个既有凭据按厂商局部更新，独立 CAS 案件授权；保存 key 不授权自动外查，快递 100 保持手动。主注册接线及 schema 叶 bundle 与权限一致。 |
| notify/apps/sync、routes/schema、apps-client、single-sync-dialog、案件企业应用面板 | 预览列实际日历项、写入类型及目标；单条提交验证事项和设置版本，仅给所选项留回执，沿原幂等与不确定结果恢复。失败保留确认页和原选择。 |
| OA 配置/operations、BackOfficePage 与 LedgerPage | 配置和逐案关联操作分开；操作留后台并保留原来路。台账复用原列表，按后台地址恢复筛选、案件行和返回位置。 |

执行者：设置/集成子代理、后台台账子代理与主代理。原台账菜单及其错误路由测试按本轮缺陷接管；开工已有的其它侧栏、今日及规划变更不提交。Server 26、App 37 项定向检查、两端类型检查和 128 份帮助生成/校验通过。使用合成状态检查代表性真实组件；商业登录只验证本机记录，企业平台仅使用模拟适配器，不据此宣称真实登录或外发成功。手册与屏幕清单随同更新；最终检查和提交记录见本轮实施状态。

## ABC · A2 案件执行与复核（2026-12-07）

| 接入点 | 本轮所属变更 |
| --- | --- |
| deadlines/matter-context、matter-service、candidates；routes/lexorder、calendar；calendar/skills、store；calendar Agent 工具 | 共用本案程序与快照判断，保留原计算器、时区及回执；登记前复核，重试复用原项，旧候选可显式重算。 |
| sms/suggestions；sms/client、sms-inbox；project-home 短信回调 | 新粘贴先核归属，确认/改选再归案；助手草稿跟随真实归案回执。既有导出按钮小块保留，提交排除开工已有修改。 |
| engine/binding 及 TS tests | 缺法院地不默认建内地卷，映射真实档案并检查已有绑定；不一致保留原卷待复核。状态测试按既有非阻塞观察契约核后续业务关闭。 |
| 类型包、样例审级、期限/短信/引擎/多法域帮助 | 事实快照、复核原因和原回执历史；样例结构化审级为一审，虚构显示保留。 |

执行者：期限/宿主子代理、短信与期限界面子代理，主代理源码复核并整合。App 18 项定向测试，Server 231 项相关回归及两端类型检查已通过；另核对手工期限与浮动导入的案件缺省时区、显式 TZID/UTC/请求及旧项保留。引擎为 TS 合成传输，Rust、WPS 和桌面完整业务另验。

## ABC · A1 常用地区与资料（2026-12-07）

本轮主代理拥有个人地区前端、共用建案字段及重试、法域选项、中文项目模板和接线；子代理分别拥有服务端偏好、只读资料目录、中文内容选配。开工已有侧栏/今日撤除、后台台账、翻译删除项及手册修改，原补丁单独保留，提交按块选取。

| 接入点 | 本轮所属变更 |
| --- | --- |
| types 的 personal-preferences / resource-catalog / content-catalog；server 对应 schema 叶 bundle 与 routes/lexorder.ts | 本机可信主体偏好及修订、按原目录投影资料、沿原技能/插件安装规则选装；共享远程令牌不冒充个人身份。 |
| default-legal-context、personal-preferences-client、kernel/sync-events | 服务端保存及 SSE/重连刷新，旧浏览器值只供主动采用。 |
| create-project-jurisdiction、new-matter-legal-context、create-project、两个创建入口 | 法院地可选确认、准据法单独选择；已创建项目的法域保存失败后沿原 ID 重试。 |
| research-sources、drafting/template-picker、cite-check/jurisdiction-coverage | 读取实际资料目录、本案优先、单次改选/全部、如实展示覆盖。 |
| skills-install、plugin-imports、技能/工作流页、review-packs | 选装中文说明与工作流；保留个人编辑、删除和原生卸载/固定项。 |

验证与待实机项目在 [本轮执行记录](research/jurisdiction-switch-20261207.md#sol-61-max-执行单) 的实施条目更新。

## LW-ACCEPT-LOCAL · 非 Rust 修复与开发版启动（2026-12-07）

| 接入点 | 本轮变更 |
| --- | --- |
| routes/lexorder.ts、lexorder/schema.ts、lexorder-tools.ts、wiki/agent-access.ts | 证据后台任务的启动/只读轮询、共享进度与错误类型；助手沿同一 job 等待；沿原案件身份与权限限制访问。新增 document-markdown 与 lexorder_markdown_draft，复用文书起草技能。 |
| app/lib/legalwork-server.ts；lexorder/evidence；types/lexorder-evidence | 导出请求快速返回任务，进度轮询；默认关闭隔页，页码映射/目录/书签指向正文；AI 起草条目标志及失败警告传递。 |
| watch/feed.ts、notify/digest.ts；watch/client.ts、p6-copy.ts、三语 locales | 以原法域历史投影动态，局部失败提示；补法域变更通知名称与界面文案。 |
| electron-dev.mjs、electron/runtime.mjs | 显式选择已校验基础 OpenCode 准备模式；Windows 创建隔离 home/Desktop，保持原数据隔离。 |
| 第03/04/05/09章、随包副本、通用文件/证据手册及起草技能 | 对齐工作日期限、后台隔页、AI 标识、Markdown 备忘和法域动态；生成/校验帮助通过。 |

详细修复、检查命令、合成场景和用户待验项见 [本机验收记录](acceptance/ACCEPTANCE-20261207.md)。未跑全量测试、未打包、未改锁文件或 Rust。

## 首位大陆律师内测 · 证据目录（2026-12-06）

| 文件与行号 | 行数 | 用途 |
| --- | ---: | --- |
| `packages/types/package.json:41` | 1 | 导出证据清单、导出快照及实际页码映射共享类型。 |
| `apps/app/src/react-app/domains/workspace/project-home.tsx:7、172` | 2 | 在普通案件标题旁挂载证据目录入口，沿用文件打开动作。 |
| `apps/app/src/i18n/locales/zh.ts:9`、`en.ts:8` | 各 51 | 证据选择、保存、排序、来源和导出状态文案。 |
| `apps/server/src/routes/lexorder.ts:3、10、45、48、64` | 新增 10，调整 2 | 沿用案件范围与写权限，登记清单读写及一次配套导出；元数据根和材料根分别传递。 |
| `apps/server/src/opencode-plugins/lexorder-tools.ts:5、11、17、41、93` | 新增 32，调整 2 | 登记证据清单、配套合订和上次目录读取工具；导出沿用同一页码映射。 |
| `scripts/help-docs.mjs:110` | 1 处追加 | 证据弹窗与帮助页对应，不改现有路由映射。 |
| `apps/server/package.json`；`lexorder/{legal-context-store,model-mirrors,matter/store}.ts`；`ocr/runtime.ts` | 构建追加 1 项，4 处 import | 沿用 schema bundle 把共享 TS 运行时值内联成 JS；安装版不依赖开发期 types 包。证据 store 和 route 使用同一叶模块。 |
| `packages/opencode-release/build/prepare.mjs:14、18、71、124` | 来源校验接入 | 固定生产者及已审阅消费端包装脚本，完整生产 manifest 和单平台接收范围分别保留；声明纳入准备身份。 |
| `.gitignore` | 1 | 忽略本地内测下载缓存，不让固定引擎/构建工具归档进入源码交付。 |
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md:33` | 1 | 证据目录问题路由至对应帮助页。 |
| `docs/user-guide/index.md`、`screens.md`、`projects-sharing.md` | 4 | 普通入口和证据帮助索引；`screens.json` 由 `docs:generate` 生成。 |

其余证据服务、面板、技能、中文手册、合成案件、生产交接声明及专用本地打包入口均为新增文件。没有改 Rust、既有数据归属、应用标识或开关。开发版、实际导出及干净机器核对仍由张执行，typecheck 和打包记录见 [release.md](release.md)。

## 0A 第一步 · 独立发行

| 文件与起始行 | 行数 | 用途 |
| --- | ---: | --- |
| `apps/desktop/electron/main.mjs:1` | 1 | 先加载发行配置，使应用标识读取到 Lexorder 默认值。 |
| `apps/desktop/electron/main.mjs:188` | 1 | 系统协议使用 Lexorder 名称。 |
| `apps/desktop/electron/main.mjs:1071` | 1 | 接收 Lexorder 深链接并保留旧协议入口。 |
| `apps/desktop/scripts/electron-dev.mjs:11` | 2 | 在准备 macOS 开发包和启动子进程前应用开发身份及路径。 |
| `apps/desktop/electron/updater.mjs:7` | 1 | 读取发行配置。 |
| `apps/desktop/electron/updater.mjs:383` | 1 | 更新源为空时返回现有的不可用状态。 |
| `apps/desktop/package.json:18` | 1 | 使用叠加配置生成本地包。 |

## 0A 第二步 · 更新源配置

| 文件与起始行 | 行数 | 用途 |
| --- | ---: | --- |
| `apps/desktop/electron/updater.mjs:38` | 1 | Alpha 使用配置的更新源。 |
| `apps/desktop/electron/updater.mjs:57` | 1 | 覆盖 stable 和 prerelease 的主地址。 |
| `apps/desktop/electron/updater.mjs:60` | 4 | 计算 GitHub 回退地址并识别仅设置更新目录的情况。 |
| `apps/desktop/electron/updater.mjs:72` | 1 | 覆盖 stable 和 prerelease 的回退地址。 |
| `apps/desktop/electron/updater.mjs:159` | 3 | 只有更新目录时直接读清单。 |
| `apps/desktop/electron/updater.mjs:173` | 2 | 优先使用配置地址并合并重复 URL。 |
| `apps/desktop/electron/updater.mjs:183` | 1 | 保留最后一个下载源的失败结果。 |
| `apps/desktop/electron/updater.mjs:204` | 2 | 同一目录只检查一次。 |
| `apps/desktop/electron/updater.mjs:480` | 1 | 只有更新目录时省去额外的 GitHub 重试。 |
| `apps/desktop/electron/updater.mjs:533` | 1 | 下载失败沿用所配置的更新源。 |
| `apps/desktop/electron/release-feeds.mjs:2` | 1 | 读取 GitHub 仓库设置。 |
| `apps/desktop/electron/release-feeds.mjs:4` | 2 | 选择 GitHub 仓库和安装包名前缀。 |
| `apps/desktop/electron/release-feeds.mjs:41` | 3 | 在不同平台上使用所选前缀。 |
| `apps/desktop/electron/release-feeds.mjs:80` | 1 | 原数字仓库路径只用于上游默认仓库。 |
| `apps/desktop/electron/release-feeds.mjs:92` | 2 | 配置仓库的分页保持相同仓库地址。 |
| `apps/desktop/electron/main.mjs:63` | 1 | 与发布元数据共用仓库设置。 |
| `apps/desktop/electron/main.mjs:204` | 1 | 架构不匹配的发布页跟随仓库设置。 |
| `apps/desktop/electron/main.mjs:3132` | 1 | 架构下载只读取一次相同的源。 |

## 0B 第三步 · 订阅与遥测开关

两个开关在 `packages/types/src/lexorder-flags.ts` 定义，默认关闭。表中列出接线的源码行。历史文件按 `6169cb99` 恢复，路由保留后续中文的内容语言映射，服务端保留后续配置写入修复。

| 文件与行号 | 列出的行数 | 用途 |
| --- | ---: | --- |
| `packages/types/package.json:38、39、42` | 3 | 导出两个开关以及恢复的用量和结账类型。 |
| `packages/types/src/main-assistant.ts:2、148` | 2 | 订阅关闭时，助手立即可用。 |
| `apps/server/src/native-shared-values.ts:4、5` | 2 | 复用服务器已有的 JavaScript 打包出口。 |
| `apps/server/src/assistant-subscription.ts:1、7、12、18、25` | 5 | 保留四个服务端入口在订阅关闭时的放行语义。 |
| `apps/server/src/eigenwelt-auth.ts:3、55` | 2 | 从已有打包出口读取结账配置，按开关选择登录超时提示。 |
| `apps/server/src/server.ts:34、2249、2960、2961、2962、3199` | 6 | 仅在启用对应功能时注册分析身份和用量接口，保留普通登录。 |
| `apps/server/src/word-addin.ts:8、455` | 2 | 仅在启用遥测时生成 Office 分析身份。 |
| `apps/server/src/eigenwelt-paid-manifest.ts:1、196` | 2 | 遥测关闭时省去网关分析请求头。 |
| `apps/app/src/app/lib/analytics.ts:26、51、104、123、180、199、254` | 7 | 遥测关闭时密钥为空，保留本地事件镜像。 |
| `apps/app/src/react-app/kernel/local-provider.tsx:2、223` | 2 | 遥测关闭时跳过本地身份同步。 |
| `apps/app/src/word-addin/index.tsx:2、117` | 2 | 遥测关闭时跳过 Office 的身份读取和轮询。 |
| `apps/app/src/react-app/domains/onboarding/welcome-page.tsx:2、119` | 2 | 按遥测开关挂载欢迎页同意选项。 |
| `apps/app/src/react-app/shell/welcome-route.tsx:2、50、92` | 3 | 遥测关闭时省去欢迎页同意写入。 |
| `apps/app/src/react-app/domains/settings/pages/preferences-view.tsx:2、64` | 2 | 按遥测开关挂载隐私设置选项。 |
| `apps/app/src/react-app/shell/session-route.tsx:1、1201、1203、1227、1235、1283、1284、1293、1306、1567、1571、2732、3199、3202` | 14 | 按订阅开关挂载计划、助手升级和录音升级入口，关闭时继续原引导流程。 |
| `apps/app/src/react-app/domains/session/surface/session-surface.tsx:1、368、563、568、571、584、596、609、630、632、2130、2137` | 12 | 关闭订阅时保留通用模型连接和错误通知。 |
| `apps/app/src/components/chat/message-list.tsx:1、838` | 2 | 按订阅开关挂载旧会话的付费用量恢复。 |
| `apps/app/src/react-app/domains/session/sync/eigenwelt-provider-error.ts:1、79` | 2 | 按订阅开关显示计划到期提示。 |
| `apps/app/src/react-app/domains/connections/usage-control/provider-limit-message.tsx:2、60` | 2 | 订阅关闭时返回通用用量提示。 |
| `apps/app/src/react-app/domains/session/sidebar/eigenwelt-account-menu.tsx:1、38、55、65、71、76、82` | 7 | 订阅关闭时保留当前设置菜单。 |
| `apps/app/src/react-app/shell/settings-route.tsx:1、2029、2561` | 3 | 按订阅开关挂载账户和录音升级入口。 |
| `apps/app/src/react-app/domains/settings/shell/settings-page.tsx:2、276、277、278、280` | 5 | 按订阅开关显示账户标签并保留标签顺序。 |
| `apps/app/src/react-app/domains/settings/pages/ai-view.tsx:2、106` | 2 | 按订阅开关挂载账户管理入口。 |
| `apps/app/src/react-app/domains/settings/pages/systemone-view.tsx:2、206` | 2 | 按订阅开关挂载托管服务管理入口。 |
| `apps/app/src/react-app/domains/settings/pages/hub-download-section.tsx:2、292` | 2 | 按订阅开关挂载团队资料库升级提示。 |
| `apps/app/src/react-app/domains/recorder/model-tiers.ts:6、86、99` | 3 | 订阅关闭时开放所有转写档位。 |
| `apps/app/src/onboarding-preview.tsx:4、88、91、93、131` | 5 | 按订阅开关切换开发预览的引导内容。 |
| `apps/app/src/session-preview.tsx:1、85、86、1006、1169` | 5 | 按订阅开关挂载会话内升级预览。 |
| `apps/desktop/electron/runtime.mjs:47、49、50、51` | 4 | 从已有服务端打包产物读取相同的开关。 |
| `apps/desktop/electron/main.mjs:52、205、1841、3071` | 4 | 把开关传给桌面窗口的上游支付帧处理。 |
| `apps/desktop/electron/app-url.mjs:81、93、95、98` | 4 | 按订阅开关恢复原有支付帧处理。 |
| `scripts/release/report-download-stats.mjs:28、30` | 2 | 遥测关闭时在下载统计联网前退出。 |
| `apps/app/src/app/lib/provider-usage-limit.ts:91` | 1 | 接回订阅方案选项并保留通用限额中断处理。 |
| `apps/app/src/app/lib/eigenwelt-budget.ts:2、4、73` | 3 | 复用通用限额中断状态。 |
| `apps/app/scripts/i18n-check.ts:75` | 1 | 恢复上游允许德文沿用英文的键。 |

`33074997` 中与功能有关的支付帧支持随订阅开关恢复，README 和隐私手册按默认功能状态编写。套餐价格和订阅入口说明未写回默认用户手册。`21743d90` 移除的独立结账构建入口保持删除状态，结账校验由现有 `native-shared-values.js` 构建产物提供。

## 简体中文英文占位

下列 388 个键已于 2026-12-06 补译为简体中文（原为英文占位）。

```text
account.benefit_models
account.connect_body
account.connect_title
account.connected_title
account.connecting
account.credit_usage
account.credit_usage_amount
account.disconnect_failed
account.disconnected
account.eyebrow
account.included_usage
account.manage
account.managed_notice
account.models_count_one
account.models_count_other
account.models_label
account.models_not_in_plan
account.no_models
account.organization
account.plan_inactive
account.plan_label
account.reconnecting
account.reconnecting_description
account.refresh
account.refresh_failed
account.refresh_loaded
account.refresh_none
account.refresh_uptodate
account.server_required
account.sign_in
account.sign_out
account.sign_out_anyway
account.sign_out_keep
account.sign_out_pending_body_one
account.sign_out_pending_body_other
account.sign_out_pending_title
account.signed_in
account.signed_out
account.status_unavailable
account.trial_ended_body
account.trial_ended_cta
account.trial_ended_eyebrow
account.trial_ends_in
account.trial_ends_in_one
account.trial_ends_today
account.usage_left
account.usage_not_included
account.usage_unavailable
ai_plans.ai_tier
ai_plans.back_to_sign_in
ai_plans.byo_cta
ai_plans.byo_feature_requirement
ai_plans.byo_name
ai_plans.byo_price
ai_plans.byo_price_suffix
ai_plans.byo_tagline
ai_plans.cancel
ai_plans.confirm_add_seat
ai_plans.confirm_after_trial
ai_plans.confirm_change
ai_plans.confirm_continue
ai_plans.confirm_footnote
ai_plans.confirm_interval
ai_plans.confirm_month
ai_plans.confirm_monthly
ai_plans.confirm_monthly_note
ai_plans.confirm_remove_seat
ai_plans.confirm_saving
ai_plans.confirm_seats
ai_plans.confirm_title
ai_plans.confirm_total
ai_plans.confirm_trial
ai_plans.confirm_trial_footnote
ai_plans.confirm_year
ai_plans.confirm_yearly
ai_plans.confirm_yearly_note
ai_plans.connecting
ai_plans.everything_in_plus
ai_plans.everything_in_sync
ai_plans.feature_admin
ai_plans.feature_ai_tasks
ai_plans.feature_confidentiality
ai_plans.feature_hosting_retention
ai_plans.feature_hub
ai_plans.feature_matter_management
ai_plans.feature_model_controls
ai_plans.feature_models
ai_plans.feature_office
ai_plans.feature_priority_support
ai_plans.feature_pro_headroom
ai_plans.feature_usage
ai_plans.features_title
ai_plans.free_banner
ai_plans.free_description
ai_plans.get
ai_plans.included_usage
ai_plans.open_again
ai_plans.other_options
ai_plans.per_month
ai_plans.per_seat_month
ai_plans.price_note
ai_plans.provider_description
ai_plans.provider_openai
ai_plans.provider_other
ai_plans.provider_title
ai_plans.restart
ai_plans.server_starting
ai_plans.sign_in_again
ai_plans.sign_in_cta
ai_plans.sign_in_expired_body
ai_plans.sign_in_expired_checkout
ai_plans.sign_in_expired_title
ai_plans.sign_in_link
ai_plans.sign_in_prompt
ai_plans.signed_in_as
ai_plans.subtitle
ai_plans.subtitle_ended
ai_plans.subtitle_no_models
ai_plans.subtitle_returning
ai_plans.summary_admin
ai_plans.summary_team
ai_plans.sync_no_usage
ai_plans.sync_own_ai
ai_plans.tagline_max
ai_plans.tagline_plus
ai_plans.tagline_pro
ai_plans.tagline_sync
ai_plans.title
ai_plans.title_ended
ai_plans.title_no_models
ai_plans.try
ai_plans.upgrade
ai_plans.upgrade_include_ai
ai_plans.upgrade_ready
ai_plans.upgrade_timeout
ai_plans.use_other_account
ai_plans.view_features
ai_plans.waiting_body_plan
ai_plans.waiting_body_sign_in
ai_plans.waiting_body_upgrade
ai_plans.waiting_title
ai_plans.welcome_account
ai_plans.welcome_body
ai_plans.welcome_title
ai_plans.your_firm
assistant.upgrade_action
assistant.upgrade_description
assistant.upgrade_eyebrow
assistant.upgrade_follow_up
assistant.upgrade_included
assistant.upgrade_organise
assistant.upgrade_personal
assistant.upgrade_plans_description
assistant.upgrade_plans_title
assistant.upgrade_title
budget.exceeded_body
budget.exceeded_title
budget.upgrade_label
chat.no_ai_plan_body
chat.no_ai_plan_title
chat.no_ai_plan_upgrade
chat.no_model_login
chat.no_model_trial
chat.signed_out_body
chat.signed_out_title
firm_hub.billing
firm_hub.free_plan
firm_hub.learn_more
firm_hub.locked_body
firm_hub.locked_eyebrow
firm_hub.locked_feature_integrations
firm_hub.locked_feature_workflows
firm_hub.locked_title
firm_hub.members
firm_hub.org_body
firm_hub.seats
firm_hub.subscription_title
firm_hub.upgrade
firm_hub.upsell_body
firm_hub.upsell_title
firm_hub.usage_label
firm_hub.usage_label_month
firm_hub.usage_label_week
firm_hub.usage_resets
firm_hub.usage_this_month
firm_hub.usage_this_week
firm_hub.usage_today
limits.action_error
limits.add_card
limits.admin_plan_required
limits.amount
limits.back_to_chat
limits.blocked
limits.blocked_disabled
limits.blocked_disabled_admin
limits.blocked_member
limits.blocked_member_admin
limits.blocked_organization
limits.blocked_organization_admin
limits.blocked_seat
limits.blocked_seat_admin
limits.blocked_wallet
limits.blocked_wallet_admin
limits.cancel_member_payment
limits.cancel_topup
limits.cancel_topup_hint
limits.card_declined
limits.card_expires
limits.card_security
limits.change_card
limits.change_topup_amount
limits.check_credits
limits.check_payment
limits.complete_payment
limits.confirm_change
limits.confirm_topup
limits.continue_checkout
limits.credits_added
limits.credits_ready
limits.done
limits.due_today
limits.intent_checking
limits.intent_current
limits.intent_enable
limits.intent_enable_hint
limits.intent_enabled
limits.intent_increase
limits.intent_increased
limits.intent_invalid_limit
limits.intent_new_limit
limits.intent_organization_hint
limits.intent_personal_hint
limits.intent_ready
limits.intent_refresh_error
limits.intent_saved
limits.intent_unlimited
limits.invalid_amount
limits.invalid_topup
limits.kind
limits.load_error
limits.loading
limits.manage_platform
limits.member_card_required
limits.member_change_error
limits.member_payment_canceled_hint
limits.member_payment_check_error
limits.member_payment_hint
limits.no_card_checkout
limits.organization_total
limits.other_payment
limits.payment_changed
limits.payment_load_error
limits.payment_loading
limits.payment_processing
limits.pending
limits.pending_topup_hint
limits.per_month
limits.per_year
limits.preview_purchase
limits.quote_hint
limits.reason
limits.recurring
limits.refresh
limits.request
limits.request_hint
limits.request_member
limits.request_member_admin
limits.request_organization
limits.request_organization_admin
limits.request_ready
limits.request_service
limits.request_wallet
limits.request_wallet_admin
limits.resume_topup
limits.review_topup
limits.saved_card_charge_hint
limits.seat
limits.send
limits.tax
limits.temporary
limits.topup
limits.topup_amount
limits.topup_confirmed_hint
limits.topup_external_hint
limits.topup_hint
limits.topup_paid
limits.topup_paid_hint
limits.topup_quote_expired
limits.topup_ready_hint
limits.topup_refresh_error
limits.topup_retry_hint
limits.topup_verify_hint
limits.total_charge
limits.trial_admin_hint
limits.trial_allowance_ready
limits.trial_cancel_payment
limits.trial_card_required
limits.trial_confirmation
limits.trial_due_today
limits.trial_pay_start
limits.trial_payment_canceled
limits.trial_payment_pending
limits.trial_price_month
limits.trial_price_year
limits.trial_start
limits.trial_start_error
limits.trial_start_hint
limits.trial_start_title
limits.trial_started
limits.trial_started_hint
limits.trial_topup_hint
limits.trial_topup_permission
limits.trial_used_body
limits.trial_used_title
limits.try_payment_again
limits.updating_credits
limits.upgrade
limits.usable_credits
limits.usage_attention
premium_upsell.audio_body
premium_upsell.audio_title
premium_upsell.checkout_link
premium_upsell.copy_link
premium_upsell.cta
premium_upsell.cta_upgrade
premium_upsell.dismiss
premium_upsell.eu_body
premium_upsell.eu_title
premium_upsell.eyebrow
premium_upsell.headline
premium_upsell.headline_upgrade
premium_upsell.intro
premium_upsell.intro_signin
premium_upsell.intro_upgrade
premium_upsell.open_again
premium_upsell.share_body
premium_upsell.share_title
premium_upsell.sign_in
premium_upsell.signing_in
premium_upsell.success_body
premium_upsell.success_title
premium_upsell.timeout_body
premium_upsell.timeout_dismiss
premium_upsell.timeout_title
premium_upsell.waiting_body
premium_upsell.waiting_cancel
premium_upsell.waiting_title
provider_limit.admin_hint
provider_limit.back_to_chat
provider_limit.choose_ai
provider_limit.disabled_title
provider_limit.eigenwelt_admin_body
provider_limit.eigenwelt_body
provider_limit.eigenwelt_unknown_body
provider_limit.enable_extra
provider_limit.error
provider_limit.manage_member
provider_limit.manage_organization
provider_limit.member_request_title
provider_limit.member_title
provider_limit.organization_request_title
provider_limit.organization_title
provider_limit.plan_now
provider_limit.plan_price
provider_limit.plan_updated
provider_limit.plans_body
provider_limit.plans_title
provider_limit.refreshing_usage
provider_limit.request
provider_limit.request_title
provider_limit.search_body
provider_limit.search_ready
provider_limit.upgrade_pro
provider_limit.upgrade_refresh_error
provider_limit.usage_available
provider_limit.usage_ready
provider_limit.waiting
provider_limit.wallet_request_title
provider_limit.wallet_title
subscription_ended.admin_body
subscription_ended.member_body
subscription_ended.restart
subscription_ended.restored
subscription_ended.view_plans
systemone.manage
trial.notice_body
trial.notice_cta
trial.notice_title
```

## 阶段 1 · 案件底座后端

| 文件与行号 | 行数 | 用途 |
| --- | ---: | --- |
| `packages/types/package.json:39、40` | 2 | 导出法域和案件信息的共享类型。 |
| `apps/server/src/server.ts:177、178、2057、2058` | 4 | 挂载 Lexorder 接口，在服务启动时安装随包技能。 |
| `apps/server/scripts/build-opencode-plugins.ts:14` | 1 | 构建 Lexorder OpenCode 插件。 |
| `apps/server/src/legalwork-extensions-plugin-path.ts:55` | 1 | 解析开发版和安装包的插件入口。 |
| `apps/server/src/legalwork-runtime-config.ts:57、373` | 2 | 在运行时加载三个工具和法域提醒。 |
| `apps/server/src/wiki/agent-access.ts:219、220` | 2 | 复用现有会话所属案件和访问范围，供案件工具读写。 |

## 阶段 1 · 案件底座界面

| 文件与行号 | 行数 | 用途 |
| --- | ---: | --- |
| `apps/app/src/app/lib/legalwork-server.ts:1768` | 1 | 沿用已有服务器客户端和凭据发送 Lexorder 请求。 |
| `apps/app/src/react-app/domains/workspace/project-home.tsx:5、6、169、170` | 4 | 把法域和案件信息入口放在项目标题旁。 |
| `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:18、19、39、40` | 4 | 在语言下方挂载默认法域和外部法规目录。 |
| `apps/app/src/react-app/domains/workspace/create-project-modal.tsx:5、6、7、37、69、70、71、98、156、168` | 10 | 预填并传递本次新建项目的法域。 |
| `apps/app/src/react-app/shell/session-route.tsx:183、2407、2408、2412` | 4 | 创建项目成功后独立保存法域，随后进入项目。 |
| `apps/app/src/react-app/shell/welcome-route.tsx:12、76、77、81` | 4 | 首次创建项目成功后保存默认适用法域。 |
| `apps/app/src/i18n/locales/zh.ts:9–50` | 42 | 登记简体中文案件界面文案。 |
| `apps/app/src/i18n/locales/en.ts:8–49` | 42 | 登记英文案件界面文案。 |

## 阶段 1B · 国内模型与下载源

| 文件与行号 | 行数 | 用途 |
| --- | ---: | --- |
| `packages/types/package.json:41` | 1 | 导出共享下载源类型及错误标记读取函数。 |
| `packages/types/src/ocr.ts:22` | 1 | 让 OCR 下载状态携带来源校验错误。 |
| `apps/server/src/server.ts:179、928` | 2 | 向 OCR 安装器传入按当前设置选择来源的传输函数。 |
| `apps/server/src/embedded.ts:50` | 1 | 向桌面录音下载器提供同一来源设置和取文件逻辑。 |
| `apps/server/src/ocr/models.ts:34–35` | 2 | 区分传输失败和文件超出预期大小，保留原始校验标准。 |
| `apps/server/src/ocr/runtime.ts:6、92–95` | 5 | 把确认属于下载源的失败原因送到已有 OCR 状态界面。 |
| `apps/desktop/electron/runtime.mjs:32` | 1 | 复用当前开发版或安装包中的服务端模块路径。 |
| `apps/desktop/electron/audio/model-manager.mjs:22、199、362、415、426` | 5 | 在语音和说话人模型下载链路读取当前来源、校验固定版本和检查续用文件。 |
| `apps/app/src/react-app/domains/connections/provider-auth/provider-auth-modal.tsx:68–69、147、1106、1446` | 5 | 接入供应商列表、模型表单预选及域名与地域显示。 |
| `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:20、41` | 2 | 在设置的自定义页挂载模型下载源。 |
| `apps/app/src/react-app/domains/settings/pages/ocr-settings-section.tsx:3、268` | 2 | 在 OCR 安装状态显示校验失败或缺少离线文件的说明。 |
| `apps/app/src/react-app/domains/recorder/model-manager.tsx:20、108` | 2 | 在语音模型管理里显示本地文件和校验错误。 |
| `apps/app/src/react-app/domains/recorder/recorder-setup.tsx:32、528` | 2 | 在首次录音设置里显示同样的来源错误。 |
| `apps/app/src/i18n/locales/zh.ts:51–80` | 30 | 登记简体中文模型与下载源文案。 |
| `apps/app/src/i18n/locales/en.ts:50–79` | 30 | 登记英文模型与下载源文案。 |

## LW-3T-R + P2/P4/P5/P5C/P6 集成（2026-12-06）

本轮仅主对话编码。先核对 162 个上游新增路径与 62 个本地路径无重叠，再无冲突合入 origin/main；保持 main、MERGE_HEAD 与全部未提交修改。下表为本轮对已有文件的注册或契约接线点，行号对应当前源码；新功能集中在 lexorder 命名空间。

| 已有文件与注册行号 | 本轮接线用途 |
| --- | --- |
| `apps/app/src/app/lib/legalwork-server.ts:1768、1769、2044` | 台账导入超时；沿用客户端及会话凭据 |
| `apps/app/src/i18n/locales/de.ts:18、19、85、86、87` | 补入阶段提供的德文翻译 |
| `apps/app/src/i18n/locales/en.ts:8、9、439、440、441` | 英文新入口/状态/设置/错误及文书操作翻译 |
| `apps/app/src/i18n/locales/zh.ts:9、10、440、441、442` | 中文新入口/状态/设置/错误及文书操作翻译 |
| `apps/app/src/lexorder/legal-context-badge.tsx:14、29、33、34` | 法域切换复核期限，与期限面板使用同一查询键 |
| `apps/app/src/lexorder/matter/matter-facts-form.tsx:12、51、180、184、185` | 法院/案由/区域及台账字段；排除 ledgerImport 对输入类型的污染 |
| `apps/app/src/lexorder/statute-library-section.tsx:18、19、36、37、50` | 法规库覆盖说明 |
| `apps/app/src/react-app/domains/reviews/review-library-picker.tsx:2、3、24、60` | 库选择器实际内容语言及英文内置内容说明 |
| `apps/app/src/react-app/domains/reviews/review-prompt-library.tsx:1、3、36、87、91` | 审阅包导入、实际内容语言及说明 |
| `apps/app/src/react-app/domains/session/chat/session-page.tsx:214、1251` | 向案件首页传递 SMS 助手动作 |
| `apps/app/src/react-app/domains/session/sidebar/main-action-rail.tsx`、`apps/app/src/react-app/domains/back-office/back-office-page.tsx` | 12 月 7 日复审后撤下三个左侧快捷入口与独立“今日”页面。台账位于“后台 → 更多 → 案件台账”，法院短信从案件首页进入。 |
| `apps/app/src/react-app/domains/session/surface/session-surface.tsx:1、3、2019、2143、2150` | 普通项目会话头追加核引入口 |
| `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:4、5、23、24、25` | 自定义页追加研究来源、资料包及服务凭据设置 |
| `apps/app/src/react-app/domains/wiki/use-research-wiki.ts:1、13` | 研究 Wiki 内容语言统一解析 |
| `apps/app/src/react-app/domains/wiki/wiki-dialogs.tsx:1、73` | 研究 Wiki 创建使用同一内容语言 |
| `apps/app/src/react-app/domains/wiki/wiki-pane.tsx:1、403` | 研究 Wiki 英文内容说明 |
| `apps/app/src/react-app/domains/workspace/create-project-modal.tsx:2、8、76、84、161` | 项目模板内容语言独立于案件法域及界面语言 |
| `apps/app/src/react-app/domains/workspace/project-home.tsx:1、2、13、91、181` | 期限、文书、短信、送达和动态共用同一首页；保留证据和既有内容 |
| `apps/app/src/react-app/domains/workspace/project-template-select.tsx:1、2、19、34` | 模板名称实际内容语言及英文内容说明 |
| `apps/app/src/react-app/kernel/sync-events.ts:65、66` | 资料包/审阅库变化时刷新根查询 |
| `apps/app/src/react-app/shell/session-route.tsx` | 台账和短信继续使用原有查询参数主视图；案件短信可带入本案助手会话。旧“今日”地址打开常规首页。 |
| `apps/app/src/react-app/shell/settings-route.tsx:1、1855、2029、2565` | 仅实际 ShellCustomizationView 渲染处追加案件/连接状态参数 |
| `apps/desktop/electron-builder.lexorder.yml:2、8、27、28、34` | 固定样例过滤，拒绝历史案件文件进入安装器；保留 Lexorder 标识 |
| `apps/server/package.json:15、33` | 阶段资源随服务端分发；继续用 schema 叶 bundle 构建运行时校验器 |
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md:1` | 助手帮助主题映射 |
| `apps/server/resources/lexorder/statutes/index.json:1` | 法规索引保留既有条目并追加 P5C 版本 |
| `apps/server/src/lexorder/skills-install.ts:11、27、31、43、49` | 首次技能及资料源包复用原导入器及锁，不覆盖既有安装 |
| `apps/server/src/opencode-plugins/lexorder-tools.ts:2、3、284、292、299` | 统一追加五阶段工具，旧法规工具补齐会话上下文，保留证据及上游工具 |
| `apps/server/src/request-resource-change.ts:4` | 审阅包导入映射到 reviews 资源变更 |
| `apps/server/src/routes/calendar.ts:1、2` | 无显式时区的内地案件日历导入使用中国时区 |
| `apps/server/src/routes/lexorder.ts:1、4、402、413、416` | 统一注册 P2/P4/P5/P5C/P6 路由；原有证据路由保留 |
| `apps/server/src/server.ts:34、177、2984、2985、3222` | 挂载五阶段路由回调、可见案件集合、启动安装资源、scheduled runner 追加日检 |
| `apps/server/src/wiki/agent-access.ts:183、184、225、230、233` | 合并五阶段当前案件/无案件工具路径，补齐证据工具，沿用原会话和范围校验 |
| `docs/user-guide/index.md:21` | 统一大陆工具手册入口 |
| `docs/user-guide/screens.json:7、8、104、105、106` | 由生成器重建完整屏幕清单 |
| `docs/user-guide/screens.md:27、28、29、67` | 补普通入口与设置位置 |
| `packages/types/package.json:38、39、93、94、95` | 追加 dates/review-pack/cite-check/service/matter-ledger 共享导出 |
| `packages/types/src/lexorder-matter.ts:2` | 五项台账字段和导入来源；补丁表单排除导入元数据 |
| `scripts/help-docs.mjs:110、111` | 新增面板/对话框屏幕清单及九篇中文帮助打包 |

重复接线统一为一套首页/设置/助手工具注册，不覆盖上游功能。新云端模块 apps/server/src/lexorder/review-packs.ts:8 另改用现有 reviews/schema.js 的通用审阅校验器，避免在安装版加载开发期共享 TS 包。现有共享 schema 构建入口继续汇总新阶段校验器，服务端阶段模块的运行时引用改为本地 schema.js；新增模块属于独立文件。证据的路径、界面修订、来源状态和资源预算修复见 VERIFICATION.md。

打包专属维护脚本位于 scripts/lexorder/：trial-samples.mjs 固定八个数据文件及两个说明文件；trial-delivery.mjs 留存实际检查、封包/来源、工作区快照和摘要；package-trial.mjs 固定 trial.2、三端检查及原构建链。旧引擎暂存清理严格限定到 apps/desktop/resources/opencode-engine 下已解析的生成目录。

依赖沿用各阶段说明中的已有包，无锁文件改动。确定性证据 Word 目录不含 AI 说明，P4 的条件式标识调用不适用；不伪造内容编号。原有四个生成文件及 .planning 保留，检查日志不将它们计作本轮功能源码。

## LW-INT2 · LW-P3R 已接入

证据目录历史下载、主张关系、大事记、同实例材料提取器、助手工具、首页、桌面 Word/WPS 转 PDF、共享类型与帮助；大事记入口/标题三语。

由 LW-INT2 接入现有 main；保留 P2/P4/P5/P5C/P6 与先前已接包。下列行号对应本包接入提交，后续包可能使位置移动。

| 实际修改文件 | 接点所在行 |
| --- | --- |
| `apps/app/src/app/lib/legalwork-server.ts` | 1769 |
| `apps/app/src/i18n/locales/de.ts` | 18 |
| `apps/app/src/i18n/locales/en.ts` | 8 |
| `apps/app/src/i18n/locales/zh.ts` | 9 |
| `apps/app/src/lexorder/chronology/chronology-panel.tsx` | 1、263、265 |
| `apps/app/src/react-app/domains/workspace/project-home.tsx` | 1、184 |
| `apps/app/src/react-app/kernel/sync-events.ts` | 64 |
| `apps/desktop/electron/lexorder-office-convert.mjs` | 256、264、294 |
| `apps/desktop/electron/main.mjs` | 80、1920 |
| `apps/server/package.json` | 15 |
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` | 39 |
| `apps/server/src/opencode-plugins/lexorder-tools.ts` | 1、141、149、157 |
| `apps/server/src/routes/lexorder.ts` | 1、67、295、456 |
| `apps/server/src/server.ts` | 2071 |
| `apps/server/src/wiki/agent-access.ts` | 226 |
| `docs/user-guide/evidence-catalog.md` | 1、3、5、7、9、11、13、15 |
| `docs/user-guide/screens.json` | 26、78 |
| `docs/user-guide/screens.md` | 26 |
| `packages/types/package.json` | 42 |
| `packages/types/src/desktop-ipc.ts` | 1、439 |
| `scripts/help-docs.mjs` | 110 |

LW-INT3 接续核对与校验见 `integration/INT3-REPORT.md`；本任务不运行测试，不新增外发确认或门禁。

## LW-INT2 · LW-P7A 已接入

数据去向及实际配置来源、发行默认、系统密钥、中文模型与固定摘要、百炼云转写、录音所有入口、设置/输入框及帮助。

由 LW-INT2 接入现有 main；保留 P2/P4/P5/P5C/P6 与先前已接包。下列行号对应本包接入提交，后续包可能使位置移动。

| 实际修改文件 | 接点所在行 |
| --- | --- |
| `apps/app/src/react-app/domains/recorder/model-tiers.ts` | 10、23、39、56 |
| `apps/app/src/react-app/domains/recorder/recorder-pane.tsx` | 53、427、718、727、735 |
| `apps/app/src/react-app/domains/recorder/recorder-setup.tsx` | 1、45、187、562 |
| `apps/app/src/react-app/domains/recorder/recorder-store.ts` | 285、332、450、896、1183、1357 |
| `apps/app/src/react-app/domains/recorder/recording-transcript-panel.tsx` | 200、205 |
| `apps/app/src/react-app/domains/session/surface/composer/composer.tsx` | 1、1161 |
| `apps/app/src/react-app/domains/settings/pages/recorder-view.tsx` | 1、148、197、228、265 |
| `apps/app/src/react-app/domains/settings/pages/shell-view.tsx` | 1、54 |
| `apps/desktop/electron/audio/cloud-transcriber.mjs` | 1、14 |
| `apps/desktop/electron/audio/model-catalog.mjs` | 1、40 |
| `apps/desktop/electron/audio/recorder-service.mjs` | 1、96、104、472、920、963、966、1150 |
| `apps/desktop/electron/audio/transcription-worker.cjs` | 209 |
| `apps/desktop/electron/lexorder-model-fetch.mjs` | 1、12 |
| `apps/desktop/electron/main.mjs` | 788、2564 |
| `apps/desktop/electron/runtime.mjs` | 1、1368、1384、1430 |
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` | 38 |
| `apps/server/src/agent-sandbox/settings-schema.ts` | 1、7 |
| `apps/server/src/routes/lexorder.ts` | 5、65、271 |
| `apps/server/src/server.ts` | 1、192、196、277、324、2085、2117 |
| `docs/user-guide/screens.json` | 26 |
| `packages/types/package.json` | 39 |
| `packages/types/src/audio.ts` | 1、15、117、159 |
| `scripts/help-docs.mjs` | 111 |

LW-INT3 接续核对与校验见 `integration/INT3-REPORT.md`；本任务不运行测试，不新增外发确认或门禁。

## LW-INT2 · LW-P7BR 已接入

脱敏路由、助手工具、现有 OCR、内部识别会话隐藏、首页/会话入口、请求取消、共享出口及帮助。

由 LW-INT2 接入现有 main；保留 P2/P4/P5/P5C/P6 与先前已接包。下列行号对应本包接入提交，后续包可能使位置移动。

| 实际修改文件 | 接点所在行 |
| --- | --- |
| `apps/app/src/app/lib/legalwork-server.ts` | 1773 |
| `apps/app/src/react-app/domains/session/surface/session-surface.tsx` | 1、2014、2022 |
| `apps/app/src/react-app/domains/workspace/project-home.tsx` | 3、199 |
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` | 38 |
| `apps/server/src/opencode-plugins/lexorder-tools.ts` | 7、55、119 |
| `apps/server/src/routes/lexorder.ts` | 5、41、76、330 |
| `apps/server/src/server.ts` | 2085 |
| `apps/server/src/wiki/agent-access.ts` | 241 |
| `docs/user-guide/index.md` | 21 |
| `docs/user-guide/screens.json` | 26 |
| `docs/user-guide/screens.md` | 29 |
| `packages/types/package.json` | 47 |
| `packages/types/src/session-visibility.ts` | 16 |
| `scripts/help-docs.mjs` | 111 |

LW-INT3 接续核对与校验见 `integration/INT3-REPORT.md`；本任务不运行测试，不新增外发确认或门禁。

## LW-INT2 · LW-P7BO 已接入

高精度 OCR 枚举/默认值、工厂、下载/安装/就绪、所选引擎语言、设置及三语帮助。资源沿用既有整包收录。

由 LW-INT2 接入现有 main；保留 P2/P4/P5/P5C/P6 与先前已接包。下列行号对应本包接入提交，后续包可能使位置移动。

| 实际修改文件 | 接点所在行 |
| --- | --- |
| `apps/app/src/i18n/locales/de.ts` | 20 |
| `apps/app/src/i18n/locales/en.ts` | 10 |
| `apps/app/src/i18n/locales/zh.ts` | 11 |
| `apps/app/src/react-app/domains/recorder/recorder-pane.tsx` | 741 |
| `apps/app/src/react-app/domains/settings/pages/ocr-settings-section.tsx` | 56、184 |
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` | 38 |
| `apps/server/src/ocr/local.ts` | 1、53 |
| `apps/server/src/ocr/models.ts` | 108 |
| `apps/server/src/ocr/runtime.ts` | 11、44、47、55、114、125 |
| `apps/server/src/ocr/settings.ts` | 1、14、47、55 |
| `docs/user-guide/index.md` | 19 |
| `docs/user-guide/models-fusion.md` | 103 |
| `docs/user-guide/screens.json` | 93 |
| `docs/user-guide/screens.md` | 57 |
| `scripts/help-docs.mjs` | 116 |

LW-INT3 接续核对与校验见 `integration/INT3-REPORT.md`；本任务不运行测试，不新增外发确认或门禁。

## LW-INT3 · 上轮四包复核

P3R、P7A、P7BR、P7BO 的现有路由、助手工具、首页/设置/录音入口、桌面接点、共享出口及帮助登记已逐项复核。补齐 P7A 数据去向和 P7BR 材料脱敏入口的 zh/en/de 实际消费词条；P3R 大事记和 P7BO OCR 词条已存在。后续本轮类型检查见 INT3-REPORT。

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

INT3：上述接点已接入；入口标题使用 zh/en/de `lexorder.billing.*`；未执行资源生成器。

## P9A-M · 国内邮箱与微信聊天材料

| 文件与锚点 | 用途 |
| --- | --- |
| packages/types/package.json exports；apps/server/package.json build/devDependencies | 导出通信契约，内联 schema 与邮件运行时。 |
| apps/desktop/electron/main.mjs import；scripts/electron-build.mjs 与 electron-dev.mjs 的 actaport 准备步骤后 | 注册并准备随包本地邮箱 MCP。 |
| apps/desktop/electron-builder.lexorder.yml extraResources | 分发 lexorder-mail-mcp dist。 |
| apps/server/src/routes/lexorder.ts registerP6Routes 后；server.ts 路由参数/stop | 挂载路由、现有 OCR、账号刷新、关闭桥。 |
| apps/server/src/legalwork-runtime-config.ts connectors 合并 | 在既有组织策略过滤前加入限定案件 local MCP。 |
| apps/server/src/opencode-plugins/lexorder-tools.ts；wiki/agent-access.ts workspaceToolPath | 注册微信/EML/快照/证据工具及已有案件访问路径。 |
| apps/app/src/react-app/domains/settings/pages/shell-view.tsx；domains/workspace/project-home.tsx | 邮箱设置、邮件和微信导入入口。 |
| apps/app/src/app/lib/legalwork-server.ts lexorder | 邮件及 OCR/PDF 长操作超时，保留台账行为。 |
| apps/server/src/lexorder/destinations.ts collector（另一个任务所有） | 追加真实 IMAP/SMTP 端点和字段去向，仅展示。 |
| scripts/help-docs.mjs；legalwork-help/SKILL.md；docs/user-guide/index.md、screens.md | 帮助覆盖和中文指南索引。 |

INT3：全部接点已接；保留 P3R/P7BR 长请求例外，邮箱/微信使用300秒等待。B2-08 邮箱源按当前服务配置读取公开账号摘要，仅展示协议主机/端口，不读取密码或探测网络。入口消费 zh/en/de 词条。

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

INT3：全部接点已接；通知复用同一个分钟 runner 并在 P6 检查后执行。B2-08 群机器人按实际公开配置投影为 push 类型；来源读取失败由通用读取器独立标 unknown，不影响其它来源。入口消费 zh/en/de。

## LW-P11-ARB · 仲裁与内容扩充

| 文件 | 接入内容 |
| --- | --- |
| `packages/types/src/lexorder-legal-context.ts`、`lexorder-matter.ts` | 可选受理机关详情及程序类型，保留原法域和案件字段含义。 |
| `apps/server/src/routes/lexorder.ts` | 完整法域输入写入及两个只读目录接口。 |
| `apps/server/src/lexorder/deadlines/service.ts` | 机构起算规则、送达地日历参数及可追溯回执。 |
| `apps/server/src/lexorder/drafting/service.ts` | 仲裁机构预填，继续原模板、摘要及 AIGC 链路。 |
| `apps/server/src/opencode-plugins/lexorder-tools.ts` | 机构、术语及受理机关工具；原案件状态动态提醒。 |
| `apps/server/src/wiki/agent-access.ts` | 两条只读目录路径接入现有会话访问机制。 |
| `apps/app/src/lexorder/matter/matter-facts-form.tsx` | 程序类型控件与独立变化保存。 |
| `apps/app/src/react-app/domains/workspace/project-home.tsx` | 受理机关编辑入口。 |
| `scripts/help-docs.mjs`、随包 legalwork-help skill 与用户手册索引 | 仲裁操作帮助与屏幕映射。 |

完整变更、法源及边界见 `docs/lexorder/integration/INTEGRATION-P11ARB.md`。

INT3/B2-06：PUT、助手更新和兼容仲裁接口统一使用 `LegalContextUpdateSchema` / `writeLegalContext`；`forumDetails` 参与同值比较、CAS 与历史，改变法院地不改写已选准据法。编辑器捕获打开时快照，后台刷新保留草稿，409 可主动重读。接入 `lexorder.arbitration.*` 三语入口词条与第 18 章帮助。

## LW-P11-MJ · 多法域、组织默认、律所同步与案件卡

详细接入代码见 [INTEGRATION-P11MJ.md](integration/INTEGRATION-P11MJ.md)。LW-INT3 已接入以下共享入口；沿用 P11ARB 的统一 LegalContextUpdateSchema 与 writeLegalContext，保留 forumDetails、完整并发快照和历史。安装版与双机运行验收另行记录。

| 文件或入口 | 用途 |
| --- | --- |
| packages/types/package.json；apps/server/package.json | 三个共享子路径、两个服务端 schema 叶 bundle。 |
| routes/lexorder.ts；opencode-plugins/lexorder-tools.ts；wiki/agent-access.ts | 完整法域保存、组织默认、原子初始化、案件卡只读路由与工具、每轮法域提醒。 |
| lexorder/cite-check/{extract,service,export}.ts；前端 cite-check-client.ts / cite-check-panel.tsx | 复用原安全分段器，按法域取档案并集，并保留报告、标记、助手输出和 Excel 的覆盖快照。 |
| packages/types/src/org-policy.ts；data-service/core/src/contract/org-policy.ts | language 增加 zh、登记仅 default 模式的 lexorder.defaults。 |
| default-legal-context-store.ts；default-legal-context-section.tsx；create-project-modal.tsx；legal-context-client.ts；session-route.tsx；welcome-route.tsx；routes/workspaces.ts | 个人偏好迁移、恢复律所默认、目标服务器预填、仅新案件初始化。 |
| review-library-picker.tsx；review-prompt-library.tsx；connector-browser.tsx；onboarding/research-databases.tsx；sync-events.ts | 保持提示词身份的相关性排序、主动国家筛选和案件法域缓存刷新。 |
| eigenwelt-project-storage.ts；project-sync.ts | 同步记录索引、metadata 通道、范围变化基线、未上传计数、watcher、正确根目录的冲突恢复。 |
| data-service/core/src/projects/wire.ts；routes/projects/[id]/route.ts | 案件隐藏路径分类、metadata 范围约束及关闭范围后的平台副本清理。 |
| project-home.tsx | 标题旁挂载只读案件卡。 |
| scripts/help-docs.mjs；legalwork-help/SKILL.md；两份既有用户指南 | 新弹窗、帮助主题和第一章法域说明；第十八章自动进入帮助资源。 |

## LW-P10W · 核引工作屏（LW-INT4 接入）

| 既有文件与定位 | 接入内容 |
| --- | --- |
| `packages/types/package.json` / exports；`apps/server/package.json` / build | 导出 lexorder-cite-workbench，并打包 workbench-schema 叶模块；保留 P11MJ 类型及 schema。 |
| `apps/server/src/routes/lexorder.ts` / citeCheckRoute | 同案件、同会话的读取、核对、逐行标记和 Word/Excel 导出；发起方式取认证上下文，写后刷新案件同步。 |
| `apps/server/src/wiki/agent-access.ts` / workspaceToolPath | 工作屏读写/导出复用当前案件工具访问。 |
| `apps/server/src/opencode-plugins/lexorder-tools.ts` / citeWorkbenchToolPath、lexorder_cite_workbench_read/mark | 分页读取报告与当前修订，按明确指示保存标记；共享 UI 的原子存储与并发校验。 |
| `apps/app/src/lexorder/cite-check/cite-check-panel.tsx` / ScopedCiteCheckPanel | 现有引文核对面板挂载工作屏，按服务器、凭据、案件及对话隔离实例；首次可带入文本。 |
| `apps/app/src/app/lib/legalwork-server.ts` / lexorder | 工作屏长请求保留调用方取消信号，保留邮件及原有任务等待配置。 |
| `apps/app/src/i18n/locales/{zh,en,de}.ts` | 每语 119 个静态 lexorder.cite_workbench 词条，占位符一致。 |
| `scripts/help-docs.mjs`；`legalwork-help/SKILL.md`；英文工具/屏幕索引；中文第 07/16 章、总索引、屏幕表及 lexorder-help 副本 | 登记工作屏与真实入口，删除本包过期“未挂载”说明；独立引擎状态仍由 P10B 接入。 |

当前工作屏结果来源仍为 `ts`；P10B 引擎连接不会自动替换核引工作屏实现。类型检查、相关测试与帮助生成结果由 INT4-REPORT 记录，不以本登记代替运行验收。

## LW-P10B · 引擎 TS 宿主（LW-INT4 接入）

| 既有文件与定位 | 接入内容 |
| --- | --- |
| `packages/types/package.json` / exports | 导出 type-only 的 lexorder-engine；运行时 schema 留在本地引擎模块，无需新增叶 bundle 或运行依赖。 |
| `apps/server/src/legalwork-runtime-config.ts` / buildLegalworkRuntimeSettings；`apps/server/src/mcp.ts` / runtimeMcpMapForWorkspace | 最终 MCP 配置和热恢复都调用 projectLexorderEngineConnectors，保留邮件和其他连接器，避免同一个引擎由原生 OpenCode 再启动。 |
| `apps/server/src/routes/lexorder.ts` / registerLexorderRoutes | 注册引擎状态、开关、案卷、工具目录、透传和重建六个路由。 |
| `apps/server/src/wiki/agent-access.ts` / workspaceToolPath；`apps/server/src/opencode-plugins/lexorder-tools.ts` | 当前案件访问及 lexorder_engine_status/case/call 三工具。 |
| `apps/app/src/app/lib/legalwork-server.ts` / lexorder | case/call/rebuild 等待 180 秒，保留已接工作屏、邮件及其他长任务。 |
| `apps/app/src/lexorder/packs-section.tsx` / PacksSection；`engine-status.tsx`；三语 locales | 实际安装 pluginId 精确去重和独立状态区；标题、开关、重建、刷新六个静态入口词条。 |
| `docs/user-guide/index.md`、`screens.md`、两个帮助技能；中文第 16 章、engine-connection、总索引、屏幕表及帮助副本 | 当前入口与模型执行条件说明，保留工作屏 source=ts 和真实引擎验收边界。 |

## LW-FIX-B3-E · 引擎宿主与单案生命周期接线（随 P10B 接入）

| 既有文件与定位 | 接入内容 |
| --- | --- |
| `apps/server/src/routes/workspaces.ts` / unregisterWorkspace | 首步 await revokeCase，清理完成后再修改注册列表；覆盖 HTTP 删除与 project-sync 的共用移除。 |
| `apps/server/src/routes/workspaces.ts` / registerLocalProject | 完成注册持久化和配置发布后 await registerCase，解除旧单案撤销标记。 |
| `apps/server/src/server.ts` / startedServer.stop | 停止后台回调后 await closeAll，再关闭其他资源。 |
| `docs/lexorder/integration/INTEGRATION-P10B.md`；第 16 章及 engine-connection 正本/帮助副本 | 模型目标和 Goose 作为完整可选组；删除案件移除依赖后续状态读取的旧说明。 |

B3-01/02 继续使用 f46da18a 的 host 角色/可选执行配置及旧仓 685602e9 的受理前检查。这里补齐 B3-04 的实际生命周期调用，不增加审批、确认弹窗或业务白名单；真实引擎、模型和 Windows Job 行为不以静态接线宣称通过。

## LW-P9B-W · WPS 加载项接线（LW-INT5）

| 文件 | 用途 |
| --- | --- |
| `apps/app/package.json` | 注册 WPS build/dev/typecheck；Word 先构建、WPS 后构建。 |
| `apps/server/src/word-addin.ts` | WPS 根重定向及 index 映射；WPS 缺失资源返回 404，保留 Word 页面回退。 |
| `scripts/help-docs.mjs`、`docs/user-guide/screens.json` | 登记 WPS 独立宿主面板和第 20 章帮助。 |
| `docs/user-guide/index.md`、`docs/user-guide/screens.md`、`legalwork-help/SKILL.md` | 手册入口、宿主位置及问题路由。 |

沿用现有 `/word-addin/wps/` 静态资源、Word 本机连接与 P4/P5C 业务接口，无新增业务路由或工具；叶面板中文文案不新增公共 i18n。相关测试与宿主验收边界见 INT4-REPORT。

## LW-P9B-OA · 律所 OA 接线（LW-INT5）

| 位置 | 接入内容 |
| --- | --- |
| `packages/types/package.json`、`apps/server/package.json` | lexorder-oa 类型出口、运行时 schema 叶 bundle 与两份映射复制。 |
| `apps/server/src/server.ts` | 一个 OA adapter，共用当前案件解析；独立路由、原分钟回调、停服取消信号和案件变更通知。 |
| `server.ts` / `p7aReadDestinations` | 保留既有来源并追加 OA 推送/拉取的只读目的地投影。 |
| `apps/app/src/app/lib/legalwork-server.ts` | B3-05：push/pull/bind/resolve 不受通用10秒限制，保留 AbortSignal 及其他长请求。 |
| `shell-view.tsx`、`oa-settings.tsx`、三语 locales | 设置 → 自定义 → 律所 OA；标题/描述两组三语词条。 |
| 帮助主题、屏幕清单、第21章及副本 | 当前入口、取消本次等待与远端已执行的边界。 |

OA 路由沿用 host/owner 设置权限，无助手凭据或全所自动同步工具；无需修改 lexorder-tools 或业务路由聚合器。相关行为测试见 INT4-REPORT。

## LW-P9B-IM · 企业自建应用接线（LW-INT6）

| 位置 | 接入内容 |
| --- | --- |
| `packages/types/package.json:111` | 导出 lexorder-im-apps，保留 lexorder-notify。 |
| `apps/server/src/routes/lexorder.ts:665` | 一次挂载七条自建应用路由。 |
| `apps/app/src/app/lib/legalwork-server.ts:1768` | 公开已有透传 timeoutMs 选项，保留全部长请求例外与取消信号。 |
| `apps/app/src/react-app/domains/settings/pages/shell-view.tsx:70` | 设置 → 自定义 → 企业自建应用。 |
| `apps/app/src/react-app/domains/workspace/project-home.tsx:313` | 案件首页同步、回执恢复、群消息分页入卷。 |
| `apps/server/src/lexorder/destinations.ts:324` | 独立注册只读自建应用数据去向来源。 |
| `apps/app/src/i18n/locales/{zh,en,de}.ts` / lexorder.im_apps.* | 每语 19 个词条，保留占位符。 |
| `legalwork-help/SKILL.md`、`docs/user-guide/index.md`、`screens.md`、`scripts/help-docs.mjs`、`docs/user-guide/screens.json` | 帮助主题与两个面板登记。 |
| `docs/user-guide-zh/15-integrations.md` | 从原日历订阅能力表指向企业自建应用说明。 |

沿用现有 host-owner 凭证管理与保管库；动作由案件页面手动触发，不增设后台定时器或助手工具。相关行为测试及真实平台联调边界见 INT4-REPORT。

## LW-INT6 · 日历草稿恢复与 B4-01

| 位置 | 修复内容 |
| --- | --- |
| `apps/server/src/routes/calendar.ts:126` | 恢复日历草稿状态/写入接口；复用原权限、可见性、案件和会话校验、文件锁与两层版本冲突；保留中国时区导入。 |
| `packages/lexorder-mail-mcp/src/parse-source.ts:7` | 派生版本 v3；共用 attachmentBytes 将日历 MIME 的二进制解析结果也标为 converted，普通附件保持原字节路径。 |
| `apps/server/src/lexorder/mail/import.ts:68` | 原信与附件副本的来源说明分开，逐附件记录转换状态。 |
| `apps/server/src/lexorder/mail/materials.ts:142` | v2 日历附件只读提示与历史 legacy 标记；从原 EML 重提取到 v3 新目录，保留旧文件和人工编辑。 |
| `docs/user-guide/calendar.md`、`docs/user-guide-zh/17-mail-wechat.md` | 聊天草稿保存操作、日历附件转换与旧版重新提取说明。 |

日历修复恢复既有接口，不新增入口或确认流程；B4-01 两条邮件解析链继续复用固定 PostalMime 4.0.5 的共享 helper。相关真实存储/合成 EML 测试及边界见 INT4-REPORT。

## LW-CONTENT-B · 行政、执行与常用文书内容包

| 已有文件与定位 | 接入内容 |
| --- | --- |
| `apps/server/src/lexorder/deadlines/service.ts` 的 `loadDeadlineResources` | 在原规则表外读取 CONTENT-B 八条增量，复用 schema、日历和计算核心，保留主表优先及可见诊断。 |
| `apps/server/resources/lexorder/skills/cn-legal-drafting/SKILL.md` 的 description 和第 2 步后 | 补充行政、执行、保全及程序申请的选择和身份核对提示，沿用既有 AIGC 流程。 |
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` 的文书帮助行后 | 新增程序文书使用指南的主题映射。 |
| `docs/user-guide-zh/00-index.md` 的国内版索引 | 核对 DOCS2 已登记的新指南，沿用现有入口。 |
| `docs/user-guide-zh/05-drafting.md` 的模板说明段后 | 关联行政、执行及程序文书说明。 |

18 套 JSON + DOCX 由原模板目录扫描发现；已有四套复用，22 类任务文书覆盖齐全。资源、生成脚本、期限覆盖及法源登记见 `templates/README-CONTENTB.md` 和 `integration/CONTENTB-DEADLINE-COVERAGE.md`。本包不新增路由、工具名、界面、设置或权限机制；AIGC 沿用 P4。中文指南由现有 `helpDocFiles()` 随帮助资源收录。

## LW-INT4 · STATUTES 原款号与法规元数据

| 文件与定位 | 已接入内容 |
| --- | --- |
| `apps/server/src/lexorder/cite-check/verify.ts` 的 `articleSchema`、`articleScope`、历史匹配分支 | 消费原款号映射和部分废止记录；校验映射完整性，保留历史回退前的废止说明。 |
| `apps/server/src/lexorder/statute-library.ts` 的 `metadata` / `statuteArticle` | 通用法规查询保留 draft、汇编来源及原款号/废止元数据，沿用既有路由与工具。 |
| `docs/user-guide-zh/07-cite-check.md` 与对应 `lexorder-help` 副本 | 解释原款号、已废止款及历史引文匹配的结果语义；不新增 UI 或三语键。 |

## LW-INT7 · FIXB2 接入复核与帮助补齐

| 文件与锚点 | 接线结果 |
| --- | --- |
| `apps/server/package.json` 的 `prepare:mail-mcp`、build 与 devDependencies；`pnpm-lock.yaml` 的 mail-mcp importer | 已有工作区依赖、PostalMime 4.0.5 的完整锁条目和先准备 MCP 再内联 runtime 的顺序；保留其他模块的 4.0.1，不重复修改。 |
| `apps/desktop/scripts/electron-build.mjs`、`electron-dev.mjs` 与 `electron-builder.lexorder.yml` | 已有 MCP 构建和独立资源分发，复用 P9AM 接点。 |
| `apps/server/src/routes/lexorder.ts` 的 `registerCorrespondenceRoutes` / `registerLexorderNotifyRoutes`；`apps/desktop/electron/main.mjs` 的 `lexorderOfficeToPdf` | 既有唯一入口已消费历史/重提取、保险库迁移和独立 Office 实例保护，不加重复路由、迁移或锁。 |
| `docs/user-guide-zh/17-mail-wechat.md` 及 `apps/server/resources/lexorder/skills/lexorder-help/references/17-mail-wechat.md` | 按现行章节补齐原始日期状态、一般附件字节和解析说明；同步 INT6 日历转换/历史提示，保留第16章跳转。 |

第04/13/15章的独立实例、脱敏附加文字和通知加密迁移说明已存在。本项不新增界面、工具或 i18n 键；静态核对及运行边界见 `integration/INT4-REPORT.md` 的 LW-INT7 记录。

## LW-INT7 · FIXB3O 接入复核与帮助补齐

| 文件与锚点 | 接线结果 |
| --- | --- |
| `apps/app/src/app/lib/legalwork-server.ts` 的 `lexorder` | 已有 OA push/pull/bind/conflicts/:id/resolve 四类 `timeoutMs: 0`，保留 signal 和其他长请求例外；沿用 `34b75f2`。 |
| `apps/app/src/lexorder/oa/client.ts`、`oa-settings.tsx` | 四类调用传递取消信号，mutation 不自动重试；成功/失败/取消后只刷新已有状态。 |
| `apps/server/src/lexorder/oa/settings.ts`；企业应用原同步/恢复入口 | OA 保险库迁移和远端编号校验由现有路由消费；失败日程继续使用原关联/解除操作，无新增共享合同。 |
| `docs/lexorder/integration/INTEGRATION-P9BO.md`；第21、22章及 `lexorder-help/references/` 同名副本 | 明确单次HTTP超时、凭据加密迁移及备份边界、取消后核对、三平台失败日程恢复；同步当前企业应用入口。 |

本项不新增路由、工具、页面或 i18n 键。代码接点沿用已有集成；静态核对及运行边界见 `integration/INT4-REPORT.md`。

## LW-INT7 · B4-02 法域保存帮助同步

| 文件与锚点 | 同步内容 |
| --- | --- |
| `docs/user-guide-zh/01-jurisdiction.md`、`19-jurisdictions-sync.md` 及 `lexorder-help/references/` 同名副本 | 沿用 P11MJ 已更新正本，补齐滞后副本；完整保存、默认优先级、同步条件与案件卡状态保持一致。 |
| `docs/user-guide-zh/23-faq.md` 及同名帮助副本 | 改为统一保存已接通，说明保存后刷新核对、并发冲突保留输入及“重新加载（替换当前编辑）”。 |

对照现有 `LegalContextUpdateSchema` → `writeLegalContext` 与编辑器完整快照/409处理确认文案；三组正文与 `lw-screens.md` 的已开放状态一致。未新增路由、工具、i18n 或修改已有安装技能的更新策略；后者仍随 DOCS2 后续接入。

## LW-INT8 · B5-01 引擎配置入口（2026-12-07）

| 既有文件与定位 | 接入内容 |
| --- | --- |
| `apps/server/src/mcp.ts` / storedMcpMapForWorkspace、listMcp、listMcpDisplay | 保存配置与原生执行投影分开；宿主配置行优先最新保存值，保留编辑入口；原生去重继续用于生成、热添加和恢复。 |
| `apps/server/src/lexorder/engine/runtime.ts` / readEnginePackageCandidates、lexorderEngineConnectorNames | 共用项目引擎识别；配置展示只读名称，不排业务队列或同步连接。 |
| `packages/types/src/connector-config.ts`；`apps/app/src/app/types.ts`；connector-status、mcp-view；三语 locales | 传递 managedBy，中性管理标识不计作原生离线；实际宿主状态和开关在引擎区块，配置详情保留编辑。 |
| `INTEGRATION-P10B.md` §4.2；第16章正本/帮助副本 | 更正投影适用范围与配置入口说明。 |

## LW-INT8 · B5-02 非阻塞引擎状态（2026-12-07）

| 既有文件与定位 | 接入内容 |
| --- | --- |
| `apps/server/src/lexorder/engine/runtime.ts` / inCase、status、readStatus | 状态绕开业务队列，只读采集且不启停连接；按配置/绑定/现役连接身份过滤旧状态，保留撤销/关闭校验；业务计数提供忙态。 |
| `packages/types/src/lexorder-engine.ts`；`apps/app/src/lexorder/{engine-status,engine-client,packs-section}` | 添加兼容旧服务端的 busy/observedAt；刷新失败保留并标时快照，忙态/重建可关闭，设置回收等待180秒；保留精确包去重。 |
| 三语 locales；`INTEGRATION-P10B.md` §7；第16章正本/帮助副本 | 状态时间、忙态、刷新失败与关闭文案及实际行为说明。 |

## LW-INT8 · DOCS2 中文导航与帮助转接（2026-12-07）

| 既有文件与定位 | 接入内容 |
| --- | --- |
| `docs-site/.vitepress/config.mts` / manualNavigation、themeConfig | 从模块相对路径读取现有 navigation.json 的 nav/sidebar；保留 srcDir、README重写、base、Vue解析、搜索、主题与页脚。 |
| `apps/server/resources/core-opencode/skills/legalwork-help/SKILL.md` / ordinary how-to 前 | 保留网站登录动作优先；中文律迹问题转接 lexorder-help 并读已加载包的确切资源路径；缺包沿用旧包中文页，不声称已安装。 |
| `INTEGRATION-DOCS2.md` | 记录共享接入完成、首次安装stamp及后续构建/运行/用户副本升级边界；自动发现、打包和现有技能工具无需重复注册。 |
| `apps/server/resources/lexorder/skills/lexorder-help/references/15-integrations.md` | 同步正本已存在的企业应用说明；当前68组Markdown正副本一致，未把24/25增量接入导航。 |

## LW-INT8 · UIREVIEW2 共享跟进（2026-12-07）

| 既有文件与定位 | 接入内容 |
| --- | --- |
| `apps/app/package.json`、`pnpm-lock.yaml`、`packages/types/package.json`；shell-view/project-home/session-route/back-office-page/cite-check-panel/packs-section | 静态复核 Zod及邮件锁版本、七项类型出口、OA/企业应用/收费/核引/引擎入口与WPS脚本已接；保留原代码，不重复挂载。 |
| `apps/app/src/lexorder/correspondence/import-result.tsx` / importError | 复核已有中文上下文保留Zod、修订冲突和邮件发送不确定的原始详情，无需重复修改。 |
| `docs/user-guide-zh/{04-evidence,13-redaction,14-billing,16-engine-workbench,17-mail-wechat,20-wps-addin}.md` 及同名帮助副本 | 按当前源码补齐搜索/键盘/重试、批次读取、金额和保存下载反馈、核引读取状态、邮箱焦点和WPS进度说明；保留B5、日历附件和既有手册内容。 |
| `INTEGRATION-UIREVIEW2.md` | 更新实际接线状态，修正过期锁版本与引擎去重片段；§10仍为后续交互建议，本轮不展开。 |

## LW-INT9 · FIXSEC01 金额与导出预算接续（2026-12-07）

| 文件/位置 | 接入内容 |
| --- | --- |
| `apps/server/src/lexorder/calc/cn-amount.ts` / schema、yuanToFen、formatCnAmount | 原始金额128字符及计算结果绝对分值小于10^130；两条计算路由沿用原注册和中文400，无新增工具、权限或i18n键。 |
| `docs/user-guide-zh/{03-deadlines,04-evidence,05-drafting}.md` 及同名帮助副本 | 补齐直接计算、单卷条目/页数/字节、旧目录再生成及文书金额累计预算说明；保留原材料和历史导出。 |

## LW-INT9 · FIXUI3A 业务修正版入口（2026-12-07）

| 文件/位置 | 接入内容 |
| --- | --- |
| `domains/settings/pages/shell-view.tsx` / OaSettings、NotifySection import | 指向 OA 字段/焦点和群机器人只读刷新修正版；原 props 与企业应用设置入口保留。 |
| `domains/workspace/project-home.tsx` / BillingPanel、NotifyAppsMatterPanel | 指向收费草稿/回执/焦点及企业应用状态/预览修正版；企业导入打开动作透传原 onOpenFile。 |
| 第14/15/21/22章及 `lexorder-help/references/` 同名副本 | 同步草稿版本、操作反馈、只读记录刷新、焦点和平台状态保留边界；沿用现有屏幕映射。 |

## LW-INT9 · FIXUI3B 交互修正版接线（2026-12-07）

| 文件/位置 | 接入内容 |
| --- | --- |
| `lexorder/mail/mail-import-dialog.tsx` | 接入保留会话状态的Compose及邮箱/搜索独立错误；旧局部Compose和失效imports删除。 |
| `domains/workspace/project-home.tsx` | 仲裁和微信import指向ui3b，保留原props与FIXUI3A入口。 |
| `lexorder/cite-check/workbench.tsx` | ScopedWorkbench顶层选择恢复hook、列表ref和筛选/分页外选中项提示；保留rowId草稿/保存队列。 |
| `lexorder/wps-addin/index.tsx` | 指向wps-addin-root-ui3，沿用启动/连接合同。 |
| `lexorder/multi-jurisdiction-editor.tsx`；`matter/case-card.tsx` | 使用独立LawsField和实际滚动层CaseCardReadingRegion；保留完整法域保存与只读article。 |
| 第16/17/18/19/20章及同名帮助副本 | 对齐查询/回执/返回焦点及状态恢复范围，沿用现有topic和屏幕映射。 |

## LW-INT9 · UIREVIEW-3 共享收尾（2026-12-07）

| 文件/位置 | 接入内容 |
| --- | --- |
| `apps/app/src/components/ui/switch.tsx` / Root与Thumb className | Root收窄过渡属性，两层使用既有fast/standard动效token；保留状态、RTL、焦点和全局减弱动态。 |
| `project-home.tsx` / 企业应用文件打开 | 复用FIXUI3A已接回调与案件相对路径合同，无重复挂载；其他页面接线沿FIXUI3A/FIXUI3B。 |

## LW-INT9 · DOCS3 导航与帮助索引（2026-12-07）

| 文件/位置 | 接入内容 |
| --- | --- |
| `docs/user-guide-zh/navigation.json` / 17–23组后 | 新增24–25组；VitePress沿用INT8已接navigation.json读取。 |
| 总索引/README/FAQ、第10/14/15/18/22/24/25章、lw-screens及同名帮助副本 | 增补互链、连续阅读、实际入口/下载按钮，纠正企业应用和机构期间待接描述，保持草稿/日历/平台边界。 |
| `lexorder-help/SKILL.md`；`legalwork-help/SKILL.md` | 24入口与恢复、22平台配置、25数据/下载与14业务分别路由；保留15群Webhook及现有中文包回退/登录优先级。 |
| `scripts/help-docs.mjs`；`docs/user-guide/screens.json` | 两个现有企业面板指向24章，matter来源同步修正版；手动同步映射，未运行生成器，不增加UI屏幕。 |

## LW-INT10 · 共享品牌接线（2026-12-07）

| 文件/位置 | 接入内容 |
| --- | --- |
| `apps/desktop/electron/main.mjs` / release import、原生提示 | 直接消费 `RELEASE_PAGE_URL`，空发行配置保持空链接；两处架构下载仍复用原 feed map。退出/启动/恢复的本产品文字使用 `APP_NAME`，HTML 文本转义，开发显式覆盖继续优先；诊断默认文件名原派生已兼容，无需额外改动。 |
| `apps/desktop/electron-builder.lexorder.yml` / extraMetadata、mac.extendInfo | 覆盖产品描述及 Apple Events、麦克风、系统音频、输入监控四项权限用途。作者、许可证、真实证书主体和未签名配置保留。 |
| `apps/app/src/i18n/lexorder-overrides.ts`、`i18n/index.ts` | 中英德各356个静态逐 key 覆盖；lookupEntry 依次取同语覆盖、同语原表、英文覆盖、英文原表，保留复数/插值、语言偏好键及原始表。中文律迹、英德Lexorder；系统权限和Office查找按实际Lexorder名称。第三方Eigenwelt/LegalMemory、固定OAuth注册名、历史路径与内部协议保持真实含义。 |
| `app/lexorder-brand-messages.ts`；`settings-route.tsx`、`settings/pages/skills-view.tsx`、`settings/state/extensions-store.ts` | 五个三语消息接入内置技能徽标、服务连接/插件写入失败和OPENAI_API_KEY保存回执；字段、权限及动作未改。preferences-view继续经既有key消费模型目录来源与隐私说明。 |
| `packages/legalwork-ui-mcp/package.json`、`apps/desktop/scripts/electron-build.mjs`、`apps/desktop/electron-builder.yml`、`main.mjs` | UI MCP沿既有Bun/Node构建方式生成本仓库bundle；三个桌面打包入口共用基础资源配置，Lexorder overlay继承。正式包使用随包Node和本版MCP绝对路径；开发版使用仓库源码，缺资源明确报错，不拉取未更新远端npm包。discovery环境变量及工具/server/package标识保留，不复制bridge token。 |
| `docs/user-guide-zh/` 的10/15章与11份lw帮助，以及同名 `lexorder-help/references/` | H07/H08/H09/H10、S11/S12/X01共13对逐字一致；自配模型/本地工作前置，第三方账号/同步/工单条件与真实OAuth对象明确，路径以应用实际显示为准，显式/已有时区优先与案件缺省时区保持。 |
| `scripts/help-docs.mjs` / generateHelpI18n | 复用现有TypeScript AST静态读取同一显式品牌覆盖，仅合并当前发布三语；保留未发布语种/回退及原表hash，另记录覆盖源与hash，后续gen-core-skills自动消费。屏幕路由映射不变。 |

## LW-INT10 · B6-04 日历局部失败（2026-12-07）

| 文件/位置 | 接入内容 |
| --- | --- |
| `apps/server/src/calendar/service.ts` | 全局/单案任务按日期候选、取消/删除及原权限筛选后懒读法域，按案缓存；失败只跳过相关任务并收集unavailable。导出没有实际任务不读法域，必要读取失败用明确422，保持已有条目时区与ICS身份。 |
| `routes/calendar.ts`、`routes/assistant-search.ts`、`assistant-project-overview.ts` | 日历接口返回兼容的局部unavailable，界面接口用可见案件名，Assistant沿用案件ID；查询/概览不把部分结果当完整结果。 |
| `apps/app/src/app/lib/legalwork-server.ts`、`react-app/domains/calendar/calendar-queries.ts` | 可选unavailable类型与既有提示接通，保留正常occurrences并合并去重局部错误；兼容未提供该字段的服务。 |
| `docs/user-guide/calendar.md`、中文 `lw-calendar.md` 与同名帮助副本 | 明确局部不可用、法域恢复后刷新及导出/订阅错误行为；中文正副本逐字一致。 |

## LW-FEEDBACK · 中文试用与法域内容分类（2026-12-08）

本轮主代理整合，catalogs 执行工作流/Skills/共享分类，content 执行审阅，preferences 执行模板与图标；保留开工已有修改，在原 main 工作区按块叠加，源码大部分尚未提交，首页合并另已提交 `306bc808`，未推送。原 A→B→C 已交付记录保留，D 仍为下一轮。

| 所属接点 | 本轮行为与边界 |
| --- | --- |
| `content-applicability.ts`、WorkflowsWorkspace、原 Workflows/ReviewPromptLibrary/Skills 列表与 StartWorkflowDialog | 三个标签右侧共用法域选择，保留原扁平列表，不按业务、语言或安装来源另分区域。全部法域分类保留并显示数量，空项为0。作者声明与已审原件正文指纹决定通用/具体法域，语言、关键词或名称不反推法域；未标注个人改稿保留。筛选不写本案、不安装、不执行模型。 |
| server `content-applicability.ts`、三个原 runtime 消费者与 `scripts/content-applicability-node.test.mjs` | 沿既有 schema leaf 构建约定打包共享声明；原 types 内部相对 `.js` 约定保留。新增真实 Node 全服务端入口 smoke，防止仅 Bun/tsc 通过但 Electron 无法启动。 |
| `reviews/legal-context.ts`、service/executor、report-data/review-export 与默认 Word report helper | 每轮只读本案范围，进入LLM用户输入/JEV state并逐结果保存；报告保留最近运行及实际结果的快照，默认Word正文追加原生范围。旧无记录不补当前值。标准results查询及格子详情仍缺快照投影，综合审查未结项见[交接](research/workflow-task-tools-review-handoff-20261208.md)。 |
| `reviews/library.ts`、`lexorder/review-pack-catalog.ts`、原审阅库与选列器 | 六份中文只读草稿进入原列表，显式添加个人副本后使用返回 ID/版本。保留修改、删除、旧引用与独立新版；Agent 拒绝未安装随包原件。团队可选条目按真实 payload 分类，与已安装来源去重。 |
| `app/legal-research-mcp.ts`、ConnectorBrowser、ResearchSourcesSection、首次上手与聊天工具选择 | 北大法宝法规/案例、威科综合、元典法规/案例五个官方 remote MCP。使用原生 Token/OAuth 管理链，失败不假报成功。按用户后续要求，四个所指法律库的网站登录入口从这些选择面移除；beck-online 未验证官方 MCP，不伪造预设；已有凭据不删除。 |
| 项目模板共享字典、显示包装、创建表单/HTTP/Agent | 系统模板与字段支持中文，创建语言支持 `en/de/zh`。保留自定义名称/标签、选项原值、明确默认、删除及既有项目，不根据法域切换重写通用模板。 |
| 原品牌资源与 `service-brand-icon.tsx` | 侧栏、应用操作、HTML/Office 图标恢复原蓝花，保留 Lexorder/律迹文字与自定义 logo。原界面控制显示为“本应用操作”。钉钉、飞书、企业微信使用官方站点原资源，来源登记在 nango-connectors.md。 |
| OfficeAddinsView、`wps-addin-settings.tsx`、native `officeAddinWpsStatus` | Office / WPS 共用设置入口，未检测到 MS Office 仍显示 WPS。核对 WPS 原生入口及直接引用资源后显示部署状态，监听器单独展示；安装和当前文档始终留待 WPS 内核验，不安装证书或假报宿主可用。 |
| AI 提供商三语说明、对应英中手册与 screen inventory | SystemOne 明确为结构化判定模型；EU/US 表示服务区域，默认不代表已连接。WPS 设置加入原屏幕映射；官方 MCP 与分类操作说明同步。验收证据见 ACCEPTANCE-20261207.md 的本轮追加条目。 |
