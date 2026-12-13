# Lexorder-lw 分阶段详细实施计划（2026-12-06，v3）

2026-12-12 更新了 §9.7 的上游进度。稳定性收尾、裁判文书统计与中国法规则核验包见[下一阶段路线图](NEXT-PHASE-20261211.md)。本文保留历史任务拆分和当时状态，当前交付与验证以[验收账本](../acceptance/ACCEPTANCE-20261207.md)为准。

本文是可以直接派工的阶段计划，内容自足。它以《Lexorder-lw 总体路线图（2026-12-05）》为底，按张 2026-12-05 的批注和长期规则改写；两者冲突时以张的规则为准。

v3 依据 2026-12-06 的 lawoss 借鉴研究（借鉴清单、Claude 的综合复核）和 Astra 对这两份报告的审查修订，修订经过见文末第 21 节。v2 原件备份为 `lexorder-lw-phase-plan-20261205.v2.md`，v1 原件是同目录的 `lexorder-lw-phase-plan-20261205.v1.md`，第 1 轮审查记录见第 20 节。

阶段 0A、0B、1、1B 已经交付，在 `main@95e3d18` 及之前：0A、0B 在提交 `c2dc92f..145653a`，1、1B 在提交 `21635f1..95e3d18`。这四个阶段的正文原样保留作记录，里面的将来时写法说的是交付前的安排；v3 对它们只加「交付后的约定」，不返工。

本文只读编写：没有改仓库，没有提交，没有运行测试。v2 留下的代码行号取自 `lexorder-lw` 的 `main@707a685`；v3 新写的内容对照的是 `lexorder-lw` 的 `origin/main@c041d76`、上游 `eigenweltlabs/legalwork` 的 `dev@6169cb99`、老仓库 `lexorder/electron-main@70bc32b2`。「老仓库」指云端的 `/home/user/LexOrder`：它的 main 分支是 Next.js 版（有大量 TS 实现），`origin/lexorder/electron-main` 分支有 Rust 引擎和 cn-mainland 法域档案。

## 0. 通用约定

每个阶段都适用，后文不再重复。

- 只做中国大陆法律业务，香港只占位。
- 叠加式：新增文件加少量注册点，不删上游代码。
- 法律业务内容只放在 fork 里，不向上游提。通用的界面一致性修复可以提上游（张 2026-12-06 的决定）：先在我们的 main 上做好，再逐个移植到基于 `upstream` 的分支，向 eigenweltlabs/legalwork 提 PR；提交由张本人做 DCO 签名，每个 PR 提交前先给张看。
- 都在 main 上做，不新建分支或 worktree。上一条说的上游 PR 移植分支是张已经定下的唯一例外。
- 开发期间不跑任何测试。每个阶段的验收是「张在开发版里核对」加 typecheck（app 和 server，在 PC 上做）。全部测试只在阶段 11 统一跑一次，并且要张同意。
- 不设门槛、审批、拦截和白名单。外发只显示数据发往哪里。法律内容在律师复核前带「草稿」标记，这只是一个标记，不影响交付和使用。
- 律师点「采纳」「标记」「登记」是办案动作，直接改案件记录并留下修订。它不是放行条件：草稿和没处理完的事项照常查看、照常出件；助手按律师的指示代为登记也可以，记录里如实写明是谁发起的。读取不弹确认，也不为读取建回执。
- 只有对来源和时间敏感的结果才固定输入和版本：证据合订本记材料版本和页码映射，核引记条文版本和原文位置，期限记触发事实、规则版本和适用年。一般备注、检索导航、只读查条不建运行和回执。
- 插件库可以支持（张 2026-12-06）。分发方式学 lawoss；内容上我们更进一步，插件背后是 Rust 引擎，不是只写说明的技能。
- 代码由 Opus 执行；Rust 和后端可以交给 Codex。翻译等批量工作用便宜模型。
- 系统提示词不加动态内容；法域等状态通过提醒告诉助手，工具无条件注册，以保住提示缓存。

---

## 1. 一页摘要

### 1.1 阶段表

人日是粗估，按一个熟练执行者计算，不含张核对的时间。

| 阶段 | 状态 | 目标 | 依赖 | 人日 | 做完后张核对什么 |
|---|---|---|---|---|---|
| 0A 快速隔离 | 已交付 | 应用叫 Lexorder，有自己的标识、协议和数据目录；没有我们的更新源时自动更新关闭；更新地址可配置 | 无 | 0.5–1 | 窗口标题是「Lexorder - Dev」；出现新的数据目录；更新页显示不可用 |
| 0B 卫生项与发布源 | 已交付 | 订阅、遥测从「删除」改回「开关，默认关」；修正语言文档；打出第一个 Lexorder 安装包并接通自己的更新源 | 0A | 4 | 界面仍没有订阅和遥测；装上安装包后「检查更新」访问的是我们的地址 |
| 1 案件底座 | 已交付 | 案件有法域和基本信息（当事人、案号、法院、案由）；助手能查到并核对中国法条原文 | 0A | 7.5 | 案件标题旁有「中国内地」标签；问民法典第 577 条能给出原文和版本 |
| 1B 国内模型与下载 | 已交付 | 国内模型选预设、填密钥就能用；OCR 和语音模型在国内下得下来 | 0A | 3 | 选「DeepSeek」只填密钥即可对话；OCR 模型从镜像下载成功 |
| 2 中国期限 | 未开始 | 上诉期、答辩期等按中国规则算出，带依据和顺延过程，写进日历；计算候选、任务日期、已登记期限分开，重复登记不产生第二条；附诉讼费和利息计算 | 1 | 6.5 | 说「12 月 25 日签收一审判决」，得到到期日、条文依据和顺延过程；同一期限登记两次日历里只有一条 |
| 3 证据与大事记 | 未开始 | 用同一份页码映射生成证据目录和连续页码、带书签的合订本；主张和证据的对应关系只维护一处；从材料生成大事记 | 1（扫描件识别需要 1B） | 8 | 选一批材料，得到证据目录（Word、Excel）和一份合订 PDF；按主张、按证据两种看法内容一致 |
| 4 文书模板与排版 | 未开始 | 起诉状、答辩状、代理词、律师函、法律意见书等按中文版式生成；AI 生成的文书带隐式标识 | 1 | 9.5 | 生成的起诉状在 Word 和 WPS 里版式、字体、页码都正确；文件属性里能读到 AI 生成标识 |
| 5 审阅库、检索源、内容语言、对话内核引 | 未开始 | 中文合同审阅问题集；国内检索来源登记，并做成一个可安装的资料源包；英文内容有明示；法规库扩充；对话里核对引文，结果能回到原文并导出 | 1 | 11 | 审阅库里有 6 个中文问题集；让助手核对一份文书的法条引用，每条能看到条号、版本和原文 |
| 6 短信送达、台账、案件动态 | 未开始 | 粘贴法院短信即识别并生成候选，登记后进日历且不重复；送达记录；案件台账；案件动态和每日检查；今日页分列三类日期 | 1、2 | 11 | 粘贴一条 12368 短信得到日程候选；同一条短信贴两次只有一条提醒；台账导出 Excel；动态页列出近期变化 |
| 7A 数据去向与国内转写 | 未开始 | 看得见每类数据发往哪里；中文转写可用；密钥放进系统密钥链 | 1B | 5 | 设置里有「数据去向」页；录一段普通话能转成文字 |
| 7B 个人信息脱敏与 OCR 质量 | 未开始 | 生成脱敏副本，同一主体前后代称一致；OCR 质量有样张和对比表，有高精度可选模型 | 1、1B | 8 | 对一份材料生成脱敏副本；看到 OCR 准确率对比表 |
| 8 人民币计费 | 未开始 | 人民币账单、开票登记与对账、按件收费、风险代理、收费台账 | 1、6 | 7 | 用人民币建一张按件收费账单并导出；登记一张发票并对上收款 |
| 9A 通用集成 | 未开始 | 国内邮箱（IMAP）；飞书、钉钉、企业微信群机器人推送；日历订阅；微信聊天记录导入；用 WPS 打开 | 2、6 | 8 | 期限提醒推到群里；163 或 QQ 邮箱的邮件能存进案件 |
| 9B 应用级接入、律所 OA、WPS 加载项 | 未开始 | 飞书、钉钉、企业微信的自建应用接入；律所 OA 对接；WPS 侧边栏 | 9A；张指定目标 | 8 | 待办同步到指定平台；与指定 OA 互通案件清单；WPS 里有 Lexorder 侧边栏 |
| 10 Rust 引擎插件包与核引工作屏 | 未开始 | 先在干净的 Windows x64 上验证单平台的引擎插件包，再定分发方式；每个案件稳定绑定到引擎案卷；律师的标记和导出在 Lexorder 里完成；核引有专用界面；有中国样本集 | 样机部分只依赖 1，可提前；其余依赖 5 | 14 | 干净电脑上装包后两个案件各自连上引擎、互不串案；在工作屏逐条标记并导出清单 |
| 11 收尾 | 未开始 | 律所同步、多法域、仲裁、中文手册成册、试用包、残留品牌清理、统一测试 | 以上全部 | 10.5 | 仲裁案件有模板和期限；中文手册能连续读下来；看到测试结果清单 |

合计约 122 人日（v2 是 112 人日，v3 增加约 9.5 人日，其中阶段 10 增加 4 人日）。已交付的 0A、0B、1、1B 约 15.5 人日，剩下的阶段约 106.5 人日。阶段 2、3、5、6 都有可以单独交付的律师工作，不等阶段 10 的分发决定。

### 1.2 并行安排

两个执行者各改互不重叠的文件，各自直接推到 main，不建分支。张如果要求严格串行，就按阶段编号顺序做，总量不变（见第 17 节决定 4）。第 1 周的内容（0A、0B、1、1B）已经交付，下表从第 2 周排起。v3 增加的工作量大约多出一周，所以排到第 10 周。v2 安排在第 1 天的 Rust 引擎 Windows 试构建有没有做过，本稿没有核实，并进阶段 10 的样机里。

| 时间 | Claude（界面和 TS） | Codex（Rust 和后端） |
|---|---|---|
| 已交付 | 阶段 0A、0B、1、1B（各部分由谁完成以提交记录为准） | 同左 |
| 第 2 周 | 阶段 2 的工具、技能、界面，三类日期的定义 | 阶段 2 的计算核心和规则表；阶段 3 的合订后端和页码映射 |
| 第 3 周 | 阶段 3 的界面；阶段 4 开始 | 阶段 10 的样机（任务 1–4）；阶段 6 的短信解析、快递查询移植 |
| 第 4 周 | 阶段 4 收尾，含 AI 生成标识；阶段 5 的审阅库、资料源包、内容语言 | 阶段 5 的法规导入和核引后端 |
| 第 5 周 | 阶段 5 收尾；阶段 6 的界面 | 阶段 7A 的转写；阶段 7B 的脱敏后端 |
| 第 6 周 | 阶段 6 的今日页；阶段 7A、7B 的界面 | 阶段 9A 的邮件和推送 |
| 第 7 周 | 阶段 8 | 阶段 10 的分发定型、引擎侧的宿主动作入口、草稿档案放行 |
| 第 8 周 | 阶段 10 的工作屏和清单导出 | 阶段 10 的状态显示和样本对照；阶段 9B 开始 |
| 第 9 周 | 阶段 9A 的界面；阶段 10 的样本集和手册 | 阶段 9B |
| 第 10 周 | 阶段 11 的手册、多法域、试用包 | 阶段 11 的同步；统一测试 |

### 1.3 fork 自有代码放在哪里

新增内容集中在下面几处，上游文件只加注册行。

| 位置 | 放什么 |
|---|---|
| `apps/desktop/electron/lexorder-*.mjs` | 桌面端身份、更新源、外挂引擎、本地 MCP 注册 |
| `apps/server/src/lexorder/` | 服务端模块：法域、案件信息、法规库、期限、证据、文书、短信、台账、脱敏等 |
| `apps/server/src/routes/lexorder.ts` | fork 的全部接口，统一前缀 `/lexorder/` |
| `apps/server/src/opencode-plugins/lexorder-tools.ts` | 给助手用的全部工具和法域提醒 |
| `apps/server/resources/lexorder/` | 随包数据：法域档案、法规库、节假日历、文书模板、审阅问题集、技能 |
| `apps/app/src/lexorder/` | 界面组件 |
| `packages/types/src/lexorder-*.ts` | 共享类型和开关 |
| `docs/user-guide-zh/` | 中文手册（文件名用英文，例如 `01-jurisdiction.md`，避免 Windows 上的编码问题） |
| `docs/lexorder/registration-points.md` | 注册点台账：每改一处上游文件就记一行（文件、行、改了什么、属于哪个阶段） |
| `apps/server/resources/lexorder/plugins/cn-sources/` | 资料源包（阶段 5）：按上游能导入的插件目录格式组织，只有清单和技能，没有程序 |
| `apps/server/src/lexorder/engine/`、`apps/desktop/electron/lexorder-engine.mjs` | 宿主入口（阶段 10）：案件和引擎案卷的绑定、每个案件的引擎配置、连接状态 |
| 老仓库 `lexorder/plugins/lexorder-casework/` 和 Rust 工作区 | 引擎包（阶段 10）：插件清单、技能和 `bin/win-x64/lexorder.exe`，发布物是一份固定版本的 ZIP |

**三样东西各归谁管（v3 新增）。** 台账里另开一段，登记引擎包、资料源包、宿主入口的责任方、版本和发布边界：

| 名称 | 责任方 | 版本怎么记 | 发布边界 |
|---|---|---|---|
| 引擎包 | 老仓库现有的 `lexorder/electron-main` 分支 | 自己的版本号，加提交号和 ZIP 的 sha256；法域档案版本、法规资料版本分开记 | 一份固定版本的 ZIP；能随 Lexorder 安装包带上，也能单独导入 |
| 资料源包 | LW 仓库 | 跟 LW 的发行版本，包里写包版本和核实日期 | 随包安装；同一目录打成 ZIP 后可以导入别的 LegalWork |
| 宿主入口 | LW 仓库 | 跟 LW 的发行版本 | 不单独发布；案件绑定始终由宿主负责，不随插件走 |

现在不建独立的插件仓库。先用上面这两个现成的位置和固定版本的 ZIP；等到要单独发版，或者出现第二个使用方时，再请张决定是否分仓（第 17 节决定 9）。套餐、公开目录、律所层的共享记忆同样等到确有第二个使用方再排。

### 1.4 每周合并上游时做什么

这是常态工作，不是一个阶段。把上游原样代码更新到 `upstream` 分支，再合并进 main，不为合并另开分支。合并后跑 typecheck，由张在开发版里看一眼。

每次合并在台账里记一条，写四样：

- 实际合并到的上游提交 SHA，和它最近的发布标签。上游标签落在我们当前基线之前时不回退。
- 有冲突的文件和冲突原因。
- 受影响的入口：对照注册点台账逐条看注册行还在不在，哪些动过。
- 合并后实际看过哪些运行行为。

重点看五处：OpenCode SDK 和插件协议、鉴权和模型钩子、更新源和签名配置、项目同步协议、插件导入器（`plugin-imports.ts`、`plugin-import-format.ts`、`cloud-plugins.ts`，引擎包和资料源包靠它安装）。

品牌和外发不靠搜索界面文字来判断。合并后在开发版里实际看四样：联网请求发往哪里、更新源是哪个、应用标识是不是 Lexorder、数据目录是不是我们自己的。这是合并后的人工核对清单，不做成拦截提交的检查。

lawoss 的三个做法不照搬：在上游文件每处改动的行尾写标记（我们用台账记，不要求逐行标记）、每次合并开一个同步分支（张的规则是不建分支）、只追发布标签（跨度大了冲突更多）。

---

## 2. 阶段 0A：快速隔离（已交付；半天到 1 天）

### 2.1 结论

能在一天内交付。分两步：第一步约 2–3 小时，做完开发版就已经和上游隔离；第二步约 2–3 小时，把更新地址做成可配置。两步合计改上游文件约 14 行，其余都是新增文件。能这么快有三个原因，都已对照代码核实：

- `main.mjs:188-193` 已经支持用环境变量覆盖应用名和 appId，数据目录由 appId 推出（`main.mjs:499-502`）。
- 其余共用位置都有现成的环境变量入口（见下表）。桌面端启动子进程时会继承这些变量（`runtime.mjs:947-949`），服务端和桌面端在同一个进程里。
- `updater.mjs:369-370` 的 `ensureAutoUpdater()` 在非打包环境直接返回空，界面已有「不可用」状态（`electron-updater-state.ts:269`）。所以关自动更新只要给这个函数多加一个条件。张现在用的开发版本来就不会自动更新，这一条只对安装包起作用。

### 2.2 代码现状

**身份和数据目录**

| 位置 | 内容 | 环境变量入口 |
|---|---|---|
| `apps/desktop/electron/main.mjs:184-185` | appId（正式、开发各一个） | `LEGALWORK_ELECTRON_APP_IDENTIFIER`（`:191-193`） |
| `main.mjs:188-190` | 应用名 | `LEGALWORK_ELECTRON_APP_NAME` |
| `main.mjs:499-502` | 用户数据目录 = 系统应用数据目录 / appId | 跟随 appId |
| `main.mjs:186`、`:494`、`:1068-1069` | 协议名 `legalwork`；只有安装包才向系统注册 | 无，要改 2 行 |
| `apps/desktop/electron/runtime.mjs:113-123` | 服务端配置 `…/legalwork/server.json`。服务端的工作区清单、OCR、wiki、文件存储等都放在这个文件所在的目录 | `LEGALWORK_SERVER_CONFIG` |
| `runtime.mjs:568-577`、`apps/server/src/env-file.ts:57-65` | 环境变量存储 `…/legalwork/env.json` | `LEGALWORK_ENV_STORE` |
| `runtime.mjs:129`、`:659-660`；`apps/server/src/project-storage.ts:24-33` | 默认建在应用目录里的案件：Windows 上是 `%LOCALAPPDATA%\<上游 appId>\Projects`，appId 是写死的 | `LEGALWORK_PROJECT_DATA_DIR`（必须是绝对路径） |
| `runtime.mjs:689-693`；`apps/server/src/audit.ts:14-17`；`opencode-db.ts:27` | `~/.legalwork/…`：编排器状态、审计日志、开发版的 OpenCode 数据 | `LEGALWORK_DATA_DIR` |
| `apps/desktop/scripts/electron-dev.mjs:12-16、264、282` | 开发启动脚本会先把 `LEGALWORK_DATA_DIR` 设成 `~/.legalwork/legalwork-orchestrator-dev` | 见任务 1 的说明 |
| `apps/desktop/scripts/prepare-electron-dev.mjs:22-23` | macOS 开发版的标识和名称 | 读同样的两个变量 |
| `apps/desktop/electron-builder.yml:4-9、152、200` | 安装包的 appId、productName、协议、可执行文件名、文件名 | 用叠加配置覆盖 |

**更新源**

| 位置 | 内容 |
|---|---|
| `apps/desktop/electron/updater.mjs:37-39` | alpha 通道的三个地址 |
| `updater.mjs:49-50`、`:62-63` | stable、prerelease 地址和回退地址。两张表都用 `Object.freeze` 冻结，不能在定义之后再覆盖，只能在表里面加一行 |
| `updater.mjs:161` | 按版本取更新的网站地址 |
| `updater.mjs:256` | macOS 更新助手的配置域名，含上游 appId |
| `apps/desktop/electron/release-feeds.mjs:3-4` | 发布仓库 `eigenweltlabs/legalwork` 和它的 GitHub 接口地址 |
| `release-feeds.mjs:42-44` | 安装包文件名前缀 `legalwork-` |
| `main.mjs:200-202`、`:3125-3129` | 系统架构不匹配时的下载地址和发布页地址。只有在 ARM 电脑上装了 x64 版这类情况才会用到 |
| `electron-builder.yml:102-106` | publish 段指向上游的 GitHub 仓库 |

### 2.3 任务清单

**第一步：隔离（约 2–3 小时）**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 新建发行配置模块，只依赖 `node:os`、`node:path`。导出应用名（`Lexorder`、`Lexorder - Dev`）、appId（`com.lexorder.app`、`com.lexorder.app.dev`）、协议名 `lexorder`、更新源和发布仓库（读环境变量 `LEXORDER_UPDATE_FEED_URL`、`LEXORDER_RELEASE_REPOSITORY`，默认空）、函数 `lexorderUpdateEnabled()`（配置了更新源才返回真）。模块加载时给 6 个环境变量在「未设置」时填 Lexorder 的值：`LEGALWORK_ELECTRON_APP_NAME`、`LEGALWORK_ELECTRON_APP_IDENTIFIER`、`LEGALWORK_SERVER_CONFIG`（配置根目录下的 `lexorder/server.json`）、`LEGALWORK_ENV_STORE`（同目录的 `env.json`）、`LEGALWORK_PROJECT_DATA_DIR`（本地数据根目录下的 `<新 appId>/Projects`）、`LEGALWORK_DATA_DIR`（`~/.lexorder/lexorder-orchestrator`，开发版加 `-dev`）。其中 `LEGALWORK_DATA_DIR` 在开发版里会被启动脚本预先设成上游默认值，所以它等于上游默认值时也要替换 | `apps/desktop/electron/lexorder-distribution.mjs` | 新增 |
| 2 | 在 `main.mjs` 的第一行加 `import "./lexorder-distribution.mjs";`。ES 模块按顺序求值，所以 `main.mjs:188-193` 读到的已经是 Lexorder 的值，那几行不用改 | `apps/desktop/electron/main.mjs:1` | 注册点 1 行 |
| 3 | 协议名改成 `lexorder`；命令行深链接的过滤条件加一行 `lexorder://`，原有的 `legalwork://` 保留（手册和界面里的内部链接还在用） | `main.mjs:186`、`:1068` | 注册点 2 行 |
| 4 | 关自动更新：`ensureAutoUpdater()` 的条件改成「不是安装包，或者没有配置更新源」时返回空 | `updater.mjs:370`，另加 1 行 import | 注册点 2 行 |
| 5 | 打包用叠加配置，不改上游的 yml：`extends: ./electron-builder.yml`（上游的 `electron-builder.azure.yml:2` 就是这个写法），覆盖 appId、productName、protocols、artifactName、linux 的 executableName，publish 设为空。加一条脚本 `package:lexorder` | `apps/desktop/electron-builder.lexorder.yml`；`apps/desktop/package.json` | 新增 + 注册点 1 行 |

**第二步：更新地址可配置（约 2–3 小时）**

没有配置更新源时这些代码不会被执行到，所以可以放在当天后半段。

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 6 | 两张地址表各在最后加一行展开，用发行配置的值覆盖 stable 和 prerelease；`alphaFeedUrl()` 和 `:161` 的网站地址在配置了 Lexorder 更新源时改用它 | `updater.mjs:37、54、63、161` | 注册点约 5 行 |
| 7 | 发布仓库名和安装包文件名前缀改为取发行配置，未配置时保持上游值 | `release-feeds.mjs:3、42-44` | 注册点约 3 行 |
| 8 | 发布页地址改为取发行配置 | `main.mjs:202` | 注册点 1 行 |
| 9 | 写说明：怎么启动、数据在哪、怎么配置更新源、旧数据怎么搬 | `docs/lexorder/isolation.md`、`docs/lexorder/registration-points.md` | 新增 |

### 2.4 本机已有数据

张 PC 上的开发版数据在下面几处。0A 不写自动迁移代码，这是一天内做完的关键。

| 旧位置（Windows） | 新位置 |
|---|---|
| `%APPDATA%\com.eigenweltlabs.legalwork.dev\`（窗口状态、登录态、设置） | `%APPDATA%\com.lexorder.app.dev\` |
| `%LOCALAPPDATA%\com.eigenweltlabs.legalwork.dev\Projects\`（建在应用目录里的案件） | `%LOCALAPPDATA%\com.lexorder.app.dev\Projects\` |
| `%APPDATA%\legalwork\`（`server.json`、`env.json`、OCR 模型等） | `%APPDATA%\lexorder\` |
| `%USERPROFILE%\.legalwork\legalwork-orchestrator-dev\`（开发版会话数据） | `%USERPROFILE%\.lexorder\lexorder-orchestrator-dev\` |

建议从空白开始：新目录首次启动是全新的，旧目录原样保留。建在自己文件夹里的案件，用「打开已有文件夹」加回来即可，案件里的 `.legalwork/` 数据还在；模型密钥要重填一次，OCR 模型要重新下载。如果张想保留现有测试案件，可以关掉应用后把四个旧目录整体复制到新位置，但 `server.json` 里记的案件路径仍指向旧的 `Projects` 目录，两套目录会交叉引用，所以不建议。

### 2.5 验收

张在 PC 上启动开发版后核对：

1. 窗口标题和任务栏名称是「Lexorder - Dev」。
2. `%APPDATA%` 下出现 `com.lexorder.app.dev` 和 `lexorder`，`%LOCALAPPDATA%` 下出现 `com.lexorder.app.dev`，用户目录下出现 `.lexorder`；四个旧目录的修改时间不再变化。
3. 设置里的更新页显示不可用。
4. 新建一个案件、发一条消息、重启，数据还在。
5. 可选：设置环境变量 `LEXORDER_UPDATE_FEED_URL` 后打一个安装包，点「检查更新」，日志里请求的是这个地址。

typecheck：app 和 server；另跑 `pnpm --filter @legalwork/desktop typecheck:electron`（这是类型检查，会先构建一次浏览器面板，不是测试）。

### 2.6 风险和遗留

- `extends` 对 protocols 这种数组是覆盖还是追加，没有核实。打出目录包后看一眼安装包是否只注册了 `lexorder`；如果是追加，就改成在叠加配置里完整重写这一段。
- 界面那一侧在哪里解析深链接的协议名，没有找到（桌面端只按前缀过滤后原样转给界面）。任务 3 做完后用一条 `lexorder://` 链接试一次。
- 现有的 `updater.test.mjs`、`release-feeds.test.mjs` 断言上游地址。本方案保留上游默认值，只在配置了 Lexorder 源时覆盖，这些测试留到最后统一跑时再看。
- 不影响隔离、留到阶段 11 清理的残留：外部 UI 控制 MCP 找控制文件的路径写死了上游 appId（`packages/legalwork-ui-mcp/index.mjs:49-50`，应用内部走环境变量，不受影响）；设置里一段路径说明文字（`extension-detail-modal.tsx:637、645`）；Windows 卸载脚本 `build/installer.nsh` 里的字样；macOS 更新助手域名（`updater.mjs:256`，出 macOS 包时再改）。
- 安装包不签名（上游的签名配置是 Eigenwelt 的证书）。Windows 安装时会有系统提示，见第 17 节决定 3。

---

## 3. 阶段 0B：卫生项与发布源（已交付；约 4 人日）

### 3.1 目标

把此前直接删掉的订阅和遥测恢复成上游原样的代码，再加「默认关闭」的开关，以后上游改这些文件时不再冲突。修正语言文档。打出第一个 Lexorder 安装包，接通我们自己的更新源。

### 3.2 代码现状

- 四个相关提交：`ac67615`（订阅，94 个文件，删 7,748 行）、`85567f2`（遥测，21 个文件，删 1,061 行）、`3307499`（文档清理）、`21743d9`（构建步骤）。合并基点是 `6169cb9`。
- 遥测有集中入口：`apps/app/src/app/lib/analytics.ts`。在 `6169cb9` 的版本里，是否上报由第 49 行算出的密钥决定，密钥为空就什么都不发。现在这个文件是一个不发送的空壳。
- 订阅的服务端有集中入口：`apps/server/src/assistant-subscription.ts` 现在是 4 个直接放行的函数，另有 `packages/types/src/main-assistant.ts:143` 的 `hasAssistantSubscription`。
- 订阅的界面没有集中入口，分散在引导页、会话页、设置页、录音页等处（具体几处，恢复时以 `ac67615` 的改动清单为准）。

### 3.3 任务清单

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 开关模块：`subscription`、`telemetry` 两个布尔值，默认都关 | `packages/types/src/lexorder-flags.ts`；`packages/types/package.json` 加 1 行导出 | 新增 + 注册点 |
| 2 | 遥测：把 `85567f2` 删掉的内容按 `6169cb9` 恢复；在 `analytics.ts` 算密钥的那一行加判断，开关关闭时密钥为空；同意开关和引导页选项在开关关闭时不显示 | `analytics.ts` 等 21 个文件；`preferences-view.tsx`、`welcome-page.tsx` | 恢复上游 + 注册点约 5 行 |
| 3 | 订阅服务端：恢复 `ac67615` 删掉的服务端文件；4 个函数在开关关闭时直接放行；`hasAssistantSubscription` 在开关关闭时返回真 | `assistant-subscription.ts`、`main-assistant.ts` | 恢复上游 + 注册点约 6 行 |
| 4 | 订阅界面：恢复删掉的组件；在各挂载处加「开关关闭则不渲染」 | `session-route.tsx`、`settings-route.tsx`、引导页、录音页等 | 恢复上游 + 每处 1–3 行 |
| 5 | 语言文档：`docs/user-guide/localization.md:7-9、15` 仍写只有英文和德文，改成简体中文已发布。改完在 PC 上运行 `pnpm docs:generate`，否则 server 的 typecheck 第一步（`apps/server/package.json:19` 的 `gen-core-skills.mjs --check`）会失败 | `docs/user-guide/localization.md` | 上游文件改 4 行 |
| 6 | 发布源：用 `package:lexorder` 打出 Windows 安装包，连同更新清单 `latest.yml` 传到选定的发布位置（见决定 3）；把这个位置写进发行配置的默认值 | `lexorder-distribution.mjs`；`docs/lexorder/release.md` | 追加 + 新增 |

恢复时不用 `git revert`（后来的中文提交 `3b2ce7d` 改过同一批语言文件，会冲突），而是按文件从 `6169cb9` 取回，再手工合入中文语言键。`zh.ts` 缺的键交给便宜模型翻译。

### 3.4 验收

张核对：界面和现在一样，没有订阅入口、升级提示和遥测同意选项；开发者工具的网络面板里没有发往 PostHog 的请求；语言文档写明支持简体中文；装上安装包后点「检查更新」，访问的是我们的发布位置，并提示已是最新版。typecheck：app 和 server。

### 3.5 风险

恢复的文件多，`en.ts`、`de.ts` 各有几百行要合回，是最容易出错的地方。只有 typecheck 把关，所以张核对时要把引导页、会话页、设置页、录音页各点一遍。

### 3.6 交付后的约定（v3 新增）

- 0A、0B、1B 已经交付的应用标识、开关、下载源继续沿用，不再建第二套开关或模型目录。
- 以后每次对外发行只出 Windows x64 一个安装包，随包附四样：版本号和提交号、安装包的 sha256、一个合成案件、一页三步试用说明（这一版能完成什么、怎么做、结果在哪里看）。签名沿用决定 3。
- 其他架构、多平台的构建矩阵、内置报错窗口现在不做；报错窗口等试用反馈多起来再考虑（阶段 11）。

---

## 4. 阶段 1：案件底座——法域、案件信息、法条查引（已交付；约 7.5 人日）

### 4.1 目标

每个案件有一个法域，默认「中国内地」，助手每次对话都知道。每个案件有一份基本信息（当事人、案号、法院、案由、代理人），后面的证据目录、文书、短信归案、脱敏、计费都读它。助手能按条号查到法条原文并核对引文。这一阶段同时搭好 fork 的骨架（接口文件、工具插件、技能安装器），后面各阶段往里加。

### 4.2 设计要点

- 设置里有一个全局默认法域（默认中国内地），新建案件继承；案件标题旁有法域标签，点开可改。已有案件显示「未设置法域」，不自动套用。
- 改法域只把已有的计算结果标「需复核」，不静默重算，不要求填理由，不弹确认。
- 香港只占位：选项是「中国香港（占位）」，选中后助手只提示「香港内容尚未提供，不要套用内地法」。
- 数据结构一开始就按多法域存：`{version, forum, governingLaw:[…], comparative:[], asOf, history:[]}`，界面先只写一个主法域。阶段 11 放开多法域时不用迁移。
- 法域存在案件目录的 `.legalwork/legal-context.json`，案件信息存 `.legalwork/lexorder/matter-facts.json`，都不放进上游的案件详情。原因是 `project-store.ts` 的详情结构会丢弃未知字段并整文件重写。
- 法域通过提醒告诉助手，提醒主题是 `legal-context`，用现成的 `appStateReminders`（`apps/server/src/opencode-plugins/app-state-reminders.ts:88`）。
- 法规库只在 PC 上，是给 Rust 引擎用的包，TS 不一定能直接读。所以先在 PC 上把它转成 JSON（每部法规一个文件，含条号、原文、版本 id、公布和施行日期），放进仓库随包分发，约 10 MB。种子库的交付包里有分好条的「准备正文」，优先从它转；老仓库的说明里只列了 `import-package`、`verify-package`、`verify-seed` 三个命令，有没有现成的导出命令要在 PC 上确认。

### 4.3 任务清单

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 法域和案件信息的类型定义。案件信息含当事人（自然人、法人必填项不同）、案由、受理法院、案号、代理人 | `packages/types/src/lexorder-legal-context.ts`、`lexorder-matter.ts`；`packages/types/package.json` 加导出 | 新增 + 注册点 |
| 2 | 法域、案件信息的读写（原子写入，法域保留 history） | `apps/server/src/lexorder/legal-context-store.ts`、`matter/store.ts` | 新增 |
| 3 | fork 接口文件，先放法域和案件信息的 GET、PUT；在服务端注册（照 `server.ts:2050` 注册日历接口的写法） | `apps/server/src/routes/lexorder.ts`；`apps/server/src/server.ts` | 新增 + 注册点 2 行 |
| 4 | fork 工具插件，先放法域提醒。加进构建清单（`scripts/build-opencode-plugins.ts:6-13` 的 `pluginNames`）、路径解析（`legalwork-extensions-plugin-path.ts`，照 `:57` 的写法）和运行时配置（`legalwork-runtime-config.ts:380` 附近） | `apps/server/src/opencode-plugins/lexorder-tools.ts` | 新增 + 注册点共 4 行 |
| 5 | fork 技能安装器：启动时把 `resources/lexorder/skills/` 下的技能写进技能库，照 `calendar/skills.ts:25` 的 `ensureDeadlineSkills` 写。不进 `scripts/gen-core-skills.mjs` 的清单，免得每次都改上游的生成文件 | `apps/server/src/lexorder/skills-install.ts`；`server.ts` 调用 1 行 | 新增 + 注册点 1 行 |
| 6 | 界面：法域客户端、全局默认的本地存储、设置里的默认法域区块、案件标题旁的标签、案件信息表单 | `apps/app/src/lexorder/legal-context-client.ts`、`default-legal-context-store.ts`、`default-legal-context-section.tsx`、`legal-context-badge.tsx`、`matter/matter-facts-form.tsx` | 新增 |
| 7 | 挂载：标签放在项目名和「项目个性化」按钮之间（`project-home.tsx:163-167`）；案件信息入口放在同一处；默认法域区块放进设置页 | `apps/app/src/react-app/domains/workspace/project-home.tsx`；`domains/settings/pages/shell-view.tsx` | 注册点共 5 行 |
| 8 | 新建案件弹窗预填法域，创建成功后再 PUT。创建接口只接受固定的几个字段（`routes/workspaces.ts:318-319`），所以分两步 | `domains/workspace/create-project-modal.tsx` | 注册点约 6 行 |
| 9 | 法域档案：把老仓库 `lexorder/jurisdictions/cn-mainland/` 的 0.1.4 快照整目录复制进来 | `apps/server/resources/lexorder/jurisdictions/cn-mainland/` | 新增 |
| 10 | 法规库：在 PC 上转成 JSON 放进仓库；读取器按法规名和条号取原文，返回版本 id；设置里可以指向外部目录，外部目录优先 | `apps/server/resources/lexorder/statutes/`；`apps/server/src/lexorder/statute-library.ts`；`electron-builder.lexorder.yml` 的 extraResources | 新增 |
| 11 | 两个工具：`lexorder_statute_get`（取原文）、`lexorder_statute_verify`（核对一段引文和条号是否与原文一致）；另加 `lexorder_matter_facts`（读写案件信息） | `lexorder-tools.ts` | 追加 |
| 12 | 中英文语言键各约 30 个；中文手册第一页 | `apps/app/src/i18n/locales/zh.ts`、`en.ts`；`docs/user-guide-zh/01-jurisdiction.md` | 注册点 + 新增 |

### 4.4 数据来源

- 法域档案：老仓库 `origin/lexorder/electron-main` 分支，`versions/` 下已有 0.1.0、0.1.1、0.1.2、0.1.4 四个快照。路线图要求的「先冻结 0.1.2」已经完成；用 0.1.4，它多了案号规则 `case-number.toml`。
- 法规正文：PC 上的种子库 `Lexorder-seeds\W10-L5-core-laws-20261129`，共 4 部、2,216 条（民法典 1,260、民事诉讼法 306、民诉法解释 550、证据规定 100）。清单在老仓库 `crates/lexorder-library/seeds/cn-mainland/`，其中登记的档案版本是 0.1.2，导出时把它原样记进 JSON。
- 引注格式示例：《中华人民共和国民法典》第五百七十七条（2021-01-01 施行；法规库版本 9dac7c72）。

### 4.5 验收

张在开发版里核对：

1. 旧案件显示「未设置法域」；新建案件默认「中国内地」。改掉默认法域后新建，标签跟着变；界面切成英文，默认法域不变。
2. 设置法域后重启，标签还在；再保存一次「项目个性化」，法域和案件信息没有被冲掉。
3. 在案件信息表单里填原告、被告、案号、法院，重启后还在。
4. 问助手「本案适用哪里的法律」，回答是中国内地；让它用德国规则算上诉期，它会说明本案是内地案件、不应套用。
5. 让助手查民法典第 577 条，返回原文和版本 id；查第 1261 条，回答不存在；查库里没有的法规，回答「法规库未收录」。

typecheck：app 和 server。

### 4.6 风险

- 种子库转 JSON 要在 PC 上试一次才知道顺不顺，这是本阶段第一天要做的事。转不出来时的退路：按清单里的四个官方网址重新取正文，用老仓库 `crates/lexorder-library/scripts/core_laws.py` 分条。
- 条号的写法（「第五百七十七条」和「577」）要互转。TS 这边先做这两种写法的精确匹配；阶段 10 接入 Rust 引擎后做对照。
- 每部法规目前只有一个版本。历史版本和失效状态在阶段 5 的法规扩充里做。

### 4.7 交付后的约定（v3 新增）

Claude 的综合复核建议把阶段 1 改成「以引擎 vault 为准」，本轮没有采纳。已交付的存储不动，改为按数据种类各定一个写入方：

| 数据 | 存在哪里 | 谁写 | 谁读 |
|---|---|---|---|
| 案件资料（当事人、案号、法院、案由、审级、法官、律师） | `.legalwork/lexorder/matter-facts.json` | 只有 LW 的案件接口 | 表单、助手工具，以后的台账、案件卡、引擎的只读投影 |
| 办案法域和参考法域 | `.legalwork/legal-context.json` | 只有 LW 的案件接口 | 同上；切换法域时保留旧回执和已登记的日期 |
| 引擎案卷（案卷身份、固定的原件和段落、运行、回执） | 引擎自己的案卷目录（`.lexorder/case.json` 等） | 只有 Rust 引擎 | LW 通过引擎的工具读 |

不改成 vault 的理由有三条，都在老仓库代码里看过：

- 引擎建案要求目录是空的，并且自己分配案件编号（`crates/lexorder-vault/src/lib.rs:239-300`）。律师已有材料的案件目录不能直接变成引擎案卷。
- 引擎的案卷清单只有标题、内部编号、案由、主法域和关联法域这几个有类型的字段（`types.rs:67-100`），没有当事人、法院、案号的位置；读案时还要求主法域和案由有效，而 LW 的案件允许先空着。
- 引擎靠自己的锁和修订号保证写入一致。LW 这边的文件写入锁只在 Node 进程内有效，和 Rust 的锁不互斥。让 TS 仿写引擎的清单，或者两边写同一个字段，都会绕过这层保护。

两边怎么连：LW 给每个案件建一条到引擎案卷的稳定绑定，在阶段 10 任务 3 做。引擎只拿标题、内部编号、案由、主法域这几项的只读投影，并记下投影时 LW 记录的版本。法域或案由没填时，案件表单照常可用，引擎的有状态工具返回「缺主法域」或「缺案由」的说明。

法条查引单独决定：四部法规的接口和助手工具保留。要不要把查条交给 Rust，等阶段 5 和阶段 10 用同一批样本（旧版本、错条号、只引一条里的一部分、原文缺失）比过再定。不依赖案件的通用查法必须能单独使用，不能因为没有引擎案卷就查不了。条文文字相符不等于这个版本适用于案发时，这一点留给律师判断。

---

## 5. 阶段 1B：国内模型预设与模型下载镜像（已交付；约 3 人日）

### 5.1 目标

在中国大陆的网络下，不用翻文档就能配好国内模型；OCR 模型和语音模型能下载下来。这是证据、转写两个阶段的前提。

### 5.2 代码现状

- 模型供应商模板在 `apps/app/src/react-app/domains/connections/provider-auth/local-templates.ts:35` 起的 `localRuntimeTemplates()`，现在只有 llama.cpp 等本地运行时；已支持任意 OpenAI 兼容地址。
- OCR 模型地址写死在 `apps/server/src/ocr/models.ts:9-20`，都是 huggingface.co，每个文件带大小和 sha256。下载用的 fetch 是从桌面端传进来的（`apps/desktop/electron/main.mjs:1211` → `server.ts:921`），在这一处包一层就能换下载源。
- 语音模型地址在 `apps/desktop/electron/audio/model-catalog.mjs:17`（`const HF = "https://huggingface.co"`），目录里已有 whisper-large-v3（`:92-103`）。

### 5.3 任务清单

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 国内模型预设表：显示名、接口地址、接口类型、是否支持工具调用、上下文长度、服务所在地域、核对日期。首批 8 家：DeepSeek、阿里云百炼、智谱、月之暗面、火山方舟、百度千帆、腾讯混元、硅基流动 | `apps/app/src/lexorder/cn-provider-templates.ts` | 新增 |
| 2 | 把预设并入供应商选择界面的模板列表 | `local-templates.ts` 的使用处 | 注册点 1–2 行 |
| 3 | 预设卡片上显示实际接口域名和地域，例如「api.deepseek.com · 中国大陆」。这也是阶段 7A「数据去向」的第一块 | `apps/app/src/lexorder/provider-destination-label.tsx` | 新增 |
| 4 | 设置项「模型下载源」：官方、镜像（默认填 hf-mirror.com，可改）、本地文件夹 | `apps/server/src/lexorder/model-mirrors.ts`；`apps/app/src/lexorder/model-source-section.tsx` | 新增 |
| 5 | OCR 下载走镜像：在桌面端传入 fetch 的地方包一层，把 huggingface.co 换成配置的域名；sha256 校验不变 | `apps/desktop/electron/lexorder-model-fetch.mjs`；`main.mjs:1211` | 新增 + 注册点 1 行 |
| 6 | 语音模型下载走镜像：`HF` 常量改为读配置 | `audio/model-catalog.mjs:17` | 注册点 1 行 |
| 7 | 离线导入：从本地文件夹导入已下载的模型文件，核对 sha256 后放进模型目录 | `apps/server/src/lexorder/model-offline-import.ts` | 新增 |
| 8 | 中文手册：国内模型和模型下载 | `docs/user-guide-zh/02-models.md` | 新增 |

### 5.4 验收

张核对：新增模型时能看到国内预设，选一个只填密钥就能对话；卡片上能看到接口域名和地域；下载源切到镜像后，OCR 模型下载成功并识别一页中文扫描件。typecheck：app 和 server。

### 5.5 风险

各家模型的接口地址和工具调用能力要逐家对照官方文档填，标错会导致助手用不了工具。镜像站的文件和官方不一致时，上游已有的 sha256 核对会报错，界面提示「文件不一致，换一个下载源」。

---

## 6. 阶段 2：中国期限计算（约 6.5 人日）

### 6.1 目标

律师说出触发事件和日期，系统按中国规则算出到期日，列出条文依据、起算和顺延过程，写进案件日历。节假日历覆盖 2025 到 2027 年。附带诉讼费和迟延履行利息两个计算器。

### 6.2 做法

内置期限技能只有德国、英格兰和威尔士、美国联邦三套（`apps/server/src/calendar/deadline-rules.ts:7-13`），并且 `calendar/skills.ts:54-65` 限定了技能名、规则名和代码哈希，往里加中国规则要改上游文件。

系统另有一条记回执的路：自定义计算技能。`apps/server/src/calculations/python-runner.ts:77` 调用 `CalendarStore.recordCalculation`（`calendar/store.ts:156`）记下回执，日历的创建接口凭回执编号接受这条期限（`store.ts:95-116`，要求日期和时区与回执一致）。这条路不看技能名。

所以本阶段在 fork 自己的服务端模块里用 TS 实现中国期限计算，算完调同一个 `recordCalculation`，日历照常显示「计算得出」和过程。上游三套技能一行不动，也不用等 Rust 引擎。Rust 引擎里的期限算法到阶段 10 接入后，用来和 TS 结果对照。

**三类日期分开（v3 新增）。** 系统里带日期的东西有三种，从这一阶段起分开存、分开显示：

- **已登记期限**：在原生日历里，是正式期限。每条只有一个身份，就是日历条目的编号。
- **任务日期**：普通待办上的日期，不是期限，不走期限计算。
- **候选**：算出来或从短信里解析出来、还没有登记的日期。

「登记」是一个办案动作：律师在卡片上点登记，或者让助手登记，候选就写进原生日历。它不是审批，候选不登记也照常显示和使用。

### 6.3 任务清单

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 节假日历：2025、2026 年从法域档案 `periods.toml` 的日历段转成 JSON（61 个休息日、11 个补班日）；录入 2027 年 | `apps/server/resources/lexorder/calendars/cn-mainland-2025.json`、`-2026.json`、`-2027.json` | 新增 |
| 2 | 期间计算核心：开始当日不计入；按日、月、年计算；到期月没有对应日取月末；届满日是休息日则顺延到其后第一个工作日；补班的周末算工作日；超出日历覆盖年份时不外推，给出名义到期日并注明「日历未覆盖，请人工核对」。时区固定 Asia/Shanghai | `apps/server/src/lexorder/deadlines/cn-periods.ts` | 新增 |
| 3 | 规则表：每条含编号、名称、期间、触发事件、依据条文、提醒天数、备注。首批取老仓库的 16 条，再补 4 条（见 6.4） | `apps/server/resources/lexorder/deadlines/cn-rules.json` | 新增 |
| 4 | 计算服务：按规则和触发日算出结果，生成逐步过程（名义到期日、是否顺延、原因），调 `recordCalculation` 记回执 | `apps/server/src/lexorder/deadlines/service.ts` | 新增 |
| 5 | 接口 `POST /lexorder/workspace/:id/deadline/calculate`、`GET /lexorder/deadline/rules`；工具 `lexorder_deadline_calculate`、`lexorder_deadline_rules`；法域提醒里写明「内地案件用这两个工具，不用内置的德英美技能」 | `routes/lexorder.ts`、`lexorder-tools.ts` | 追加 |
| 6 | 技能「中国民事期限」：告诉助手要先确定哪些事实（文书类型、送达方式、签收日、是否涉外），缺事实时先问 | `apps/server/resources/lexorder/skills/cn-civil-deadlines/SKILL.md` | 新增 |
| 7 | 法域变更后的复核清单：标签弹层列出变更前算出的日历条目，逐条标「需复核」 | `apps/app/src/lexorder/legal-context-badge.tsx` | 追加 |
| 8 | 诉讼费计算（按《诉讼费用交纳办法》分段费率）和迟延履行利息计算，各一个工具 | `apps/server/src/lexorder/calc/court-fee.ts`、`late-interest.ts`；`lexorder-tools.ts` | 新增 + 追加 |
| 9 | 日历导入时显式传 Asia/Shanghai。上游导入函数默认 Europe/Berlin（`calendar/store.ts:217`），fork 的导入入口包一层 | `apps/server/src/lexorder/calendar-import.ts` | 新增 |
| 10 | 中文手册：期限 | `docs/user-guide-zh/03-deadlines.md` | 新增 |
| 11 | 候选和去重：定义三类日期的类型；候选存 `.legalwork/lexorder/date-candidates.json`，每条带来源编号（计算回执编号，或阶段 6 的短信原文摘要）和去重键（案件、规则编号、触发事实的日期）。登记时写原生日历，候选记下对应的日历条目；同一去重键再登记时指向已有条目，不新建。改期时保留来源和旧值 | `packages/types/src/lexorder-dates.ts`；`apps/server/src/lexorder/deadlines/candidates.ts`；`routes/lexorder.ts`、`lexorder-tools.ts` 追加 | 新增 + 追加 |
| 12 | 结果里写明用了什么：规则表版本、法域档案版本、节假日历覆盖到哪一年。缺规则、日历没覆盖、缺触发事实时，返回一条说明缺什么的结果，不报笼统的错误 | `apps/server/src/lexorder/deadlines/service.ts` | 追加 |

### 6.4 数据来源

- **规则**：老仓库 main 分支 `prisma/seeds/v49-deadline-rules.ts` 有 16 条带依据的规则：民事上诉期（判决 15 日、裁定 10 日）、一审和二审答辩期、管辖权异议、申请再审、申请强制执行、诉前保全后起诉、申请撤销仲裁裁决、不服劳动仲裁起诉、行政上诉期（判决、裁定）、普通诉讼时效三年、最长保护期二十年、一审和二审举证期限。
- **要补的 4 条**：涉外案件 30 日上诉期、涉外答辩期、劳动仲裁一年时效、行政诉讼起诉期限。
- **要更新的 1 条**：申请撤销仲裁裁决的期限。老仓库写的是六个月；修订后的仲裁法自 2026-03-01 施行，录入时按新法条文核对，并按裁决日期区分新旧法。
- **计算逻辑**：老仓库 `src/lib/deadline-rules.ts`（90 行，纯函数，可直接搬）。`src/lib/calendar/holidays.ts` 依赖数据库，只借算法。
- **节假日**：国务院办公厅每年的放假安排通知。档案里的日历只到 2026-12-31；今天是 2026-12-05，到期日落在 2027 年 1 月的期限现在已经算不了，所以 2027 年日历是本阶段第一项任务。
- **诉讼费和利息**：老仓库 `src/lib/legal-calc.ts`（`calcCourtFee`、`calcLateInterest`、金额大写 `numberToChinese`），纯函数，可直接搬。
- 全部规则带「草稿」标记。

### 6.5 验收

张在开发版里核对：

1. 说「2026 年 12 月 25 日签收一审民事判决，上诉期到哪天」，得到到期日、依据（民事诉讼法第一百七十一条、第八十五条）、计算过程（次日起算、第 15 日、是否顺延）。
2. 说「写进日历」，案件日历出现一条期限，带「计算得出」标记，点开能看到过程和依据。
3. 到期日落在 2027 年春节假期里的例子，顺延到节后第一个工作日；落在补班周末的例子，不顺延。
4. 到期日在 2028 年的例子，系统给出名义到期日并说明日历未覆盖。
5. 改案件法域后，标签弹层列出上面那条期限并标「需复核」。
6. 让助手算一笔 100 万元财产案件的受理费，给出分段过程。
7. 同一个签收日算两次、登记两次，日历里只有一条期限；把签收日改掉后重新登记，这一条更新了，并且能看到旧的日期。
8. 计算结果里能看到规则表版本、法域档案版本和日历覆盖年份。

typecheck：app 和 server。

### 6.6 风险

- 补班日在顺延里怎么处理、电子送达的签收日怎么认定，各地法院做法不完全一致。规则表里把这两点做成可选参数，过程里写明采用了哪种处理。
- 回执的字段是为英德美设计的（技能名、规则名、版本、时区、过程、来源），中国规则都填得进去。日历界面如果对技能名有显示上的假设，张核对时看一眼。

---

## 7. 阶段 3：证据目录、带页码合订本与大事记（约 8 人日）

### 7.1 目标

律师选一批材料，系统生成证据目录（序号、证据名称、来源、证明目的、页码范围、页数、是否原件），并把材料合成一份连续页码、带书签的 PDF。另外能从材料里抽出带日期的事实，生成大事记。

v3 补两点。第一，证据目录和合订本从同一份「材料版本加页码映射」生成，不各算各的。第二，主张和证据的对应关系只存一处，按证据看、按主张看两种视图都从它生成。已有卷宗沿用律师自己的摆放，不要求改成固定的文件夹结构。

### 7.2 代码现状

- 服务端已有 PDF 库 `pdf-lib`（`apps/server/package.json:82`）、`pdfjs-dist`、`@embedpdf/pdfium`，有 `pdf-tools` 技能和逐页引文核验（`reviews/citations.ts`）。
- 有 Word、Excel 读写工具（`opencode-plugins/legalwork-word-tools.ts`、`legalwork-excel-tools.ts`）和 `docx-edit` 技能。
- 表格审阅能把一批文件抽成表并导出（`opencode-plugins/review-export.ts`），证据名称和证明目的可以用它起草。

### 7.3 任务清单

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 证据清单的数据结构：分组、条目、顺序、对应文件、页数、证明目的、是否原件；存 `.legalwork/lexorder/evidence-list.json` | `packages/types/src/lexorder-evidence.ts`；`apps/server/src/lexorder/evidence/store.ts` | 新增 |
| 2 | 合订：PDF 直接并入；图片转成 A4 页；每页底部盖连续页码（位置可选底部居中或右下）；每份证据一个书签；可选在每份证据前插隔页。页码用数字字符绘制，不用嵌入中文字体。大文件放到后台任务里做并显示进度 | `apps/server/src/lexorder/evidence/bundle.ts` | 新增 |
| 3 | Word 文件：本机装有 Word 或 WPS 时提供「转成 PDF」按钮（桌面端调用本机程序）；没装时提示先另存为 PDF | `apps/desktop/electron/lexorder-office-convert.mjs`；`main.mjs` 注册 1 行 | 新增 + 注册点 1 行 |
| 4 | 证据目录输出：Word 版和 Excel 版，表头取阶段 1 的案件信息，页码范围取自合订结果。Word 版先用普通表格样式，阶段 4 的版式做好后可以一键套用 | `apps/server/src/lexorder/evidence/catalog-export.ts` | 新增 |
| 5 | 接口（读写证据清单、生成合订本、导出目录）；工具 `lexorder_evidence_list`、`lexorder_evidence_bundle`、`lexorder_evidence_catalog`；技能「证据目录」：先读材料，起草证据名称和证明目的，给出草稿目录供律师调整 | `routes/lexorder.ts`、`lexorder-tools.ts` 追加；`resources/lexorder/skills/cn-evidence-catalog/SKILL.md` | 追加 + 新增 |
| 6 | 界面：证据清单面板（拖动排序、分组、编辑证明目的、生成按钮） | `apps/app/src/lexorder/evidence/evidence-panel.tsx`；`project-home.tsx` 注册 2 行 | 新增 + 注册点 2 行 |
| 7 | 大事记：从材料里抽取「日期、事件、出处页码」，日期保留原文精度（只有年月的不补日）；律师逐条取舍；导出 Word | `apps/server/src/lexorder/chronology/extract.ts`、`export.ts`；`skills/cn-chronology/SKILL.md`；`apps/app/src/lexorder/chronology/chronology-panel.tsx` | 新增 |
| 8 | 中文手册：证据目录与合订本、大事记 | `docs/user-guide-zh/04-evidence.md` | 新增 |
| 9 | 页码映射：生成合订本时记下每份材料的文件 sha256、原文件第几页对应合订本第几页、生成时间，存 `.legalwork/lexorder/evidence-bundle-map.json`。证据目录导出（任务 4）只读这份映射，不另算页码。材料文件之后被改动或删除时，面板在这一条上显示「来源已变化」；只是显示，不阻止继续导出 | `apps/server/src/lexorder/evidence/bundle-map.ts`；`bundle.ts`、`catalog-export.ts` 追加 | 新增 + 追加 |
| 10 | 主张与证据的关系：一张关系表，每行是一项主张、一条证据、证明目的、原件的页或段，存 `.legalwork/lexorder/claim-evidence.json`。「按证据看证明什么」和「按主张看有哪些证据」两个视图都从这张表生成，不分开维护。没有证据的主张、没有挂到任何主张的证据，在面板上各给一条提示，只是提示 | `packages/types/src/lexorder-evidence.ts` 追加；`apps/server/src/lexorder/evidence/claims.ts`；`evidence-panel.tsx` 追加 | 新增 + 追加 |

### 7.4 数据来源

- 证据目录的栏目按《最高人民法院关于民事诉讼证据的若干规定》对证据逐一分类编号、说明来源和证明对象的要求设计。
- 老仓库 main 分支可搬的纯函数：`src/lib/evidence/event-date.ts`（日期精度）、`chronology-assessment.ts`、`case-grouping.ts`、`src/lib/documents/pdf-inspection.ts`、`watermark.ts`；可参考的：`src/server/evidence/chronology-word.ts`（大事记导出 Word）。Rust 侧有 `crates/lexorder-chronology`。

### 7.5 验收

张在开发版里核对：

1. 选 5 份材料（3 份 PDF、2 张图片），让助手起草证据目录；在面板里调顺序、改一条证明目的。
2. 点「生成合订本」，得到一份 PDF：页码从 1 连续到末页，书签是证据名称，图片排成了 A4 页。
3. 导出的 Word 版证据目录里，每条证据的页码范围和合订本一致；调换两份证据的顺序后重新生成，两边同步变化。
4. 让助手从同一批材料生成大事记，每条带出处（文件和页码），只有年月的日期没有被补成具体日子；导出 Word。
5. 生成合订本后把其中一份材料换成另一个文件，面板在这条证据上显示「来源已变化」，仍然可以导出。
6. 给两项主张各挂上证据，切换「按主张看」和「按证据看」，两边内容一致；改一处，另一边跟着变。

typecheck：app 和 server。

### 7.6 风险

扫描件方向和尺寸不一，合订时统一缩放到 A4 并保持比例；页码压到页面已有文字的情况先不处理，靠页码位置选项避开。

老仓库工作台里有证据目录的接口约定，但它不能说明真实的编目和合订已经能产出，所以这一阶段不依赖它，也不等 Rust 引擎。

---

## 8. 阶段 4：文书模板与排版（约 9.5 人日）

### 8.1 目标

助手按案件信息生成起诉状、答辩状、上诉状、代理词、律师函、法律意见书、授权委托书等文书，版式符合中文法律文书的通行做法，在 Word 和 WPS 里打开都正确。AI 生成的文书按国内规定带隐式标识（v3 新增）。

### 8.2 做法

- 模板是带占位符的 docx，放在 fork 的资源目录；生成时用阶段 1 的案件信息和对话内容填充。
- 版式做成两套可选：「法院文书通行版式」（默认）和「公文版式（GB/T 9704-2012）」。法院诉讼文书不是党政公文，GB/T 9704 对它是参照。公文版式的参数：A4；页边距上 37、下 35、左 28、右 26 毫米；正文三号仿宋；标题二号小标宋；一级标题黑体、二级标题楷体；固定行距约 28 磅，每页 22 行左右；页码四号宋体，「— 1 —」样式。两套的差别主要在标题字体和页边距。律师函和法律意见书另加律所抬头和落款区。
- 当事人信息栏、诉讼请求、事实与理由这些段落结构，按最高人民法院的民事诉讼文书样式和要素式起诉状、答辩状示范文本搭。

**AI 生成内容的隐式标识（v3 新增）**

依据是《人工智能生成合成内容标识办法》和强制性国家标准 GB 45438-2025。隐式标识写在文件的元数据里，读者在正文里看不到。做法分五点：

- **哪些文件要标**，按「谁生成的、是什么内容、交付到哪里、输出成什么格式」对应，见下表。源证据、律师自己写的文件、只改版式的文件不能被误标。
- **写在哪里**：DOCX 写进 `docProps/custom.xml`；Markdown 写在文件头部。这两个位置取自 Astra 报告引用的网安标委文本文件实践指南（6.1 和 6.5），本轮没有打开指南原文，实现前对照原文核对字段名和写法。lawoss 把 Markdown 标记放在文件末尾，那是按欧盟规定做的，不照搬。
- **稳定的内容编号**：文书生成时就定下一个编号，存进这份文书的记录。重试导出、重新套版式都用同一个编号，不因为重试变出第二个身份。
- **先标记，后算摘要**：凡是对最终文件算 sha256 的地方（证据清单里的材料版本、引擎回执），都对带上标识之后的字节算。
- **回读验证**：写完以后重新打开文件，读出标识，和记录的内容编号一致才算写好。读不回来时在结果里注明「标识未写入」，文件照常交付，不拦。

| 内容 | 谁生成 | 输出格式 | 隐式标识 |
|---|---|---|---|
| 助手起草的文书（起诉状、答辩状、代理词、律师函、法律意见书等） | AI | DOCX | 写 |
| 助手写的 Markdown 文稿和备忘 | AI | Markdown | 写在文件头部 |
| 大事记、助手起草了证据名称和证明目的的证据目录 | AI 起草，律师调整 | DOCX | 写 |
| 同上，Excel 版 | AI 起草，律师调整 | XLSX | 写法有依据（实践指南第 6.1 节 OOXML 的 AIGC 属性，附录 B.2 有 .xlsx 示例），本阶段排期暂缓，后续按同一字段契约补上 |
| AI 文书导出的 PDF | AI | PDF | 按实践指南 6.3 的写法做，实现前核对原文 |
| 证据合订本（原始材料合并加页码） | 不是 AI 生成 | PDF | 不标 |
| 源证据、律师自己写的文件、只「套用版式」的文件、脱敏副本 | 人或原件 | 各种 | 不标 |
| 期限计算过程、核验清单这类确定性计算的结果 | 程序 | 各种 | 不标 |
| Rust 引擎导出的、含 AI 生成内容的文件（阶段 10） | AI | DOCX、Markdown | 写，由 Rust 那一端写最终字节，用同一份字段约定和样例 |

显式标识（正文里看得见的提示）另行判断：默认不在文书正文里加可见标记，延续「不加水印、在对话里注明草稿」的做法。《标识办法》第 2、4、5、9 条按服务类型和交付场景区分义务，本应用的哪些场景需要显式标识，本轮没有逐条核对，按默认做法写进第 17 节 B 组。

### 8.3 任务清单

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 版式定义：两套样式的页面、字体、行距、页码参数和字体回退链（仿宋_GB2312 → 仿宋 → 宋体） | `apps/server/resources/lexorder/doc-styles/court-common.json`、`gbt9704.json` | 新增 |
| 2 | 版式应用器：对一个 docx 套用样式（页面设置、段落样式、页码域），并报告实际用了哪种字体 | `apps/server/src/lexorder/drafting/apply-style.ts` | 新增 |
| 3 | 首批模板 10 个：民事起诉状、民事答辩状、民事上诉状、代理词、律师函、法律意见书、授权委托书、法定代表人身份证明、证据目录、财产保全申请书。要素式文书先做通用版和 3 个高频案由（买卖合同、民间借贷、劳动争议） | `apps/server/resources/lexorder/templates/*.docx` 和同名 `.json`（字段说明） | 新增 |
| 4 | 模板填充：占位符替换、循环段（多名当事人、多项诉讼请求）、金额大写 | `apps/server/src/lexorder/drafting/render.ts` | 新增 |
| 5 | 法院名录（四级法院和专门法院）、案由表（民事、行政、刑事，三级结构）、省市区地址；案件信息表单用它们做下拉 | `apps/server/resources/lexorder/courts.json`、`causes.json`、`regions.json`；`matter-facts-form.tsx` 追加 | 新增 + 追加 |
| 6 | 接口和工具：`lexorder_document_templates`（列模板）、`lexorder_document_draft`（生成）、`lexorder_document_restyle`（对已有 docx 套版式）；技能「中文法律文书」。生成的文书不加水印，在对话里注明「草稿，待律师复核」 | `routes/lexorder.ts`、`lexorder-tools.ts` 追加；`resources/lexorder/skills/cn-legal-drafting/SKILL.md` | 追加 + 新增 |
| 7 | 界面：新建文书时选模板和版式 | `apps/app/src/lexorder/drafting/template-picker.tsx`；`project-home.tsx` 注册 2 行 | 新增 + 注册点 2 行 |
| 8 | WPS 对照：10 个模板各生成一份，在 Word、WPS、导出 PDF 三处对照版式，把差异记成清单并修正 | `docs/lexorder/wps-render-checklist.md` | 新增 |
| 9 | 中文手册：文书 | `docs/user-guide-zh/05-drafting.md` | 新增 |
| 10 | AI 生成内容隐式标识：一份字段约定和格式样例（生成属性、生成方、内容编号、传播方等，字段名照国标附录）；DOCX 写入器、Markdown 写入器、回读器；内容编号在生成时定并存进文书记录。先接 fork 自己的出件通路：本阶段的文书生成、阶段 3 的大事记和证据目录导出，都在算摘要之前调用它。助手用上游 Word 工具直接新建的文件是第二步，要在上游写入处加 1–2 行注册点，位置实现时确定。全部在 fork 内实现 | `apps/server/src/lexorder/aigc-label/contract.ts`、`docx.ts`、`markdown.ts`、`readback.ts`；`apps/server/resources/lexorder/aigc-label/samples/`；`drafting/render.ts`、`evidence/catalog-export.ts`、`chronology/export.ts` 追加 | 新增 + 追加 + 注册点 1–2 行 |

### 8.4 数据来源

- 文书结构：最高人民法院的民事诉讼文书样式；最高人民法院、司法部、中华全国律师协会联合发布的要素式起诉状、答辩状示范文本。录入时核对现行版本。
- 案由：老仓库 main 分支有三份整理好的表，`prisma/seeds/causes-civil.ts`（1,064 行）、`causes-administrative.ts`、`causes-criminal.ts`，转成 JSON 即可。
- 地址：老仓库 `src/lib/china-regions.ts`。法院名录在法域档案的 `courts.toml` 里还是空的，要从最高人民法院和各高院网站整理。
- 模板引擎：老仓库 `src/lib/template-engine.ts`（docx 占位符渲染、字段检查）、`template-builder.ts`、`prisma/seeds/v08-templates-and-seals.ts`（内置模板清单）；Rust 侧 `crates/lexorder-drafting`、`lexorder-export`。
- 参考仓库 sunyifeisb-art/legalwork（中文版）里的中文文书做法可以对照学习。

### 8.5 验收

张在开发版里核对：

1. 让助手「起草民事起诉状」，生成的 docx 里当事人栏、诉讼请求、事实与理由、落款、附项齐全，法院名称和案由来自案件信息。
2. 在 Word 和 WPS 里各打开一次：页边距、字体字号、行距、页码样式一致，没有乱码和跑版。
3. 对一份自己写的 docx 点「套用版式」，版式变成选定的那套，正文内容不变。
4. 律师函带律所抬头和落款区；法律意见书有编号、致送对象、声明事项。
5. 起诉状里引用的法条，能用阶段 1 的工具核对。
6. 把生成的起诉状解压，`docProps/custom.xml` 里有 AI 生成标识和内容编号；同一份文书再导出一次，内容编号不变。
7. 对自己写的 docx 点「套用版式」，文件里没有被加上标识。让助手写一份 Markdown 备忘，标识在文件头部。

typecheck：app 和 server。

### 8.6 风险

仿宋_GB2312、方正小标宋不是每台机器都有，所以要有回退链并提示实际字体。WPS 对页码域、固定行距、分节的处理和 Word 有细微差别，任务 8 的清单就是为此准备的。

文件元数据里的标识不牢靠：把文字复制到别的文档、另存为新文件都可能丢掉它。手册里如实写明这一点。WPS 另存后自定义属性是否保留，放进任务 8 的对照清单一起看。

---

## 9. 阶段 5：审阅库、检索源、内容语言、对话内核引（约 11 人日）

### 9.1 目标

中文合同审阅问题集能在表格审阅里直接选用；国内检索来源有登记表，助手引用时带官方链接；界面是中文而内容还是英文的地方有明示；法规库从 4 部扩到常用的十几部；助手能在对话里核对一份文书的法条引用。

v3 补两点。第一，国内检索来源做成一个可以安装的资料源包，离线也能看。第二，核引先交一条律师能自己复核的链：对文书里的每处引用，看得到识别出的条号、法规版本和库内原文，发现错了可以标出来，结果能导出成可以回查的清单。这条链用阶段 1 已有的查引就能做到，不等 Rust 引擎；阶段 10 只替换确实有增益的部分。

### 9.2 代码现状

- 内置审阅库只有英文和德文（`apps/server/src/reviews/builtin-library.ts:6`），条目的 `language` 只接受 en 或 de（`packages/types/src/reviews.ts:157`）。`reviews/library.ts:29` 的 `list()` 把内置、律所、个人三类条目拼在一起，律所和个人条目不按语言过滤。
- 检索源的国家只有欧盟 27 国、英国、美国（`packages/types/src/legal-research.ts:4-7`）；自定义来源必须有登录地址和密码条目（`:17-20`），免登录的官方站放不进去。
- 内容语言由界面语言决定，中文映射成英文（`apps/app/src/i18n/index.ts:138`）；服务端多处只接受 en 或 de（`project-templates.ts:57-58` 等）。

### 9.3 任务清单

**审阅库**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 问题集包格式：每集一个 JSON，含包编号、版本、法域档案版本、问题集正文、每列的条文依据、复核记录 | `packages/types/src/lexorder-review-pack.ts` | 新增 |
| 2 | 首批 6 集，按中国法撰写：买卖合同、借款与担保、劳动合同、股权转让、租赁、数据处理条款。每集 7 到 12 列，列只回答「文件里写了什么」，每列自带「未找到、不适用、不明确」选项 | `apps/server/resources/lexorder/review-packs/*.json` | 新增 |
| 3 | 导入：把包写进个人审阅库（走现有的保存路径）。`language` 字段填 en（上游枚举只有 en、de），真实语言写进标签 `zh-Hans`、`cn-mainland`、`lexorder@版本`；按包编号更新同一副本。如果混在英文条目里造成困扰，再在 fork 里给枚举加一个值（`reviews.ts:157` 改 1 行） | `apps/server/src/lexorder/review-packs.ts`；`routes/lexorder.ts` 追加 | 新增 |
| 4 | 界面：审阅库里加「导入 Lexorder 中文问题集」按钮，显示已导入的版本 | `apps/app/src/lexorder/review-pack-import.tsx`；审阅库页注册 1–2 行 | 新增 + 注册点 |

**检索源**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 5 | 来源登记表：以法域档案的 `sources.toml` 为底，每个来源记名称、类别（官方免费、官方需登录、商业）、网址、是否需要登录、核实日期，并分开写明这个来源是只能打开、能查询、还是能取到原文。补上人民法院案例库、裁判文书网、各省人大的地方性法规入口、各省司法厅和律协的收费指引入口 | `resources/lexorder/jurisdictions/cn-mainland/sources.toml`；`apps/server/src/lexorder/research-sources.ts` | 追加 + 新增 |
| 6 | 设置页「国内检索来源」：列出来源、状态和「打开官网」按钮。商业库（北大法宝、威科先行、元典）用上游现成的「自定义数据库」配置，国家选「其他」，不改上游 | `apps/app/src/lexorder/research-sources-section.tsx`；设置页注册 2 行 | 新增 + 注册点 |
| 7 | 法域提醒里附来源清单；工具 `lexorder_research_sources`；技能「中国法引注」规定输出格式：法规写全称、条号、施行日期和法规库版本，案例写案号和法院，都带官方链接和取得日期 | `lexorder-tools.ts` 追加；`resources/lexorder/skills/cn-citation-format/SKILL.md` | 追加 + 新增 |
| 8 | 法规扩充：补公司法、劳动法、劳动合同法、劳动争议调解仲裁法、个人信息保护法、数据安全法、仲裁法、企业破产法、行政诉讼法，以及民法典各编司法解释、公司法司法解释、劳动争议司法解释、诉讼费用交纳办法。流程是下载官方正文、分条、导入、定版；每部登记公布日期、施行日期、是否现行有效，有修正的保留旧版本和施行区间 | `apps/server/resources/lexorder/statutes/`；`scripts/lexorder/import-statute.mjs` | 新增 |

**资料源包（v3 新增）**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 15 | 资料源包：按上游能导入的插件目录格式组织，只有清单和技能，没有程序。内容是来源登记表、「来源导航」技能（每个来源怎么打开、能做到哪一步）、「人工导入正文」技能（从官网复制或下载正文后怎么导入法规库）。随 Lexorder 发行时由阶段 1 的技能安装器装入；同一目录打成固定版本的 ZIP 后，可以用上游的「导入插件」装到别的 LegalWork 上。包里写明包版本和核实日期 | `apps/server/resources/lexorder/plugins/cn-sources/`；`apps/server/src/lexorder/skills-install.ts` 追加 | 新增 + 追加 |
| 16 | 包的状态显示：设置里列出已装的 Lexorder 包，状态分四种：已安装、待配置、已连接、实际查询成功。只有技能的包只会是「已安装」；带程序的包（阶段 10 的引擎包）四种都用。移除一个包不动案件材料，也不动用户自己改过的内容 | `apps/app/src/lexorder/packs-section.tsx`；设置页注册 2 行 | 新增 + 注册点 |

**内容语言**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 9 | 内容语言查表：界面语言、内容语言、法域三者分开。fork 自有内容（中文问题集、模板、技能）按 zh 提供；上游内容仍按 en、de 请求。代码里不写 `if (locale === "zh")` | `apps/app/src/lexorder/content-locale.ts` | 新增 |
| 10 | 界面是中文而某块内容回退到英文时，显示小字「此内容为英文」 | `apps/app/src/lexorder/content-language-note.tsx`；在项目模板选择、内置审阅库、检索百科三处各注册 1 行 | 新增 + 注册点 3 行 |

**对话内核引**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 11 | 引文抽取：从 docx 或文本里找出法条引用（法规名加条号）和案号，用法域档案的 `citation.toml`、`case-number.toml` 规则。每条引用记下它在文书里的位置（第几段或第几页）。把 rmfy-case-reader 的简称、并列引用、案号样例拿来比一遍，只补真的漏认的写法 | `apps/server/src/lexorder/cite-check/extract.ts` | 新增 |
| 12 | 确定性核对：法规是否在库、条号是否存在、引用的原文和库内原文是否一致（列出差异）、引用的版本是否现行有效。「这条法条是否支持文中的论点」不判断，标为「待律师判断」 | `apps/server/src/lexorder/cite-check/verify.ts` | 新增 |
| 13 | 工具 `lexorder_cite_check`（输入文件，输出逐条结果表）；技能「核对引文」。结果表每行有：引用在文书里的位置、识别出的法规和条号、法规版本和施行日期、库内原文、核对结果。律师可以在某一行标「识别错了」。结果表能导出成 Excel 清单，清单里带位置，能回到文书原处。三种状态分开显示：还没核对、核对过但没有找到引用、核对过并有结果 | `lexorder-tools.ts` 追加；`resources/lexorder/skills/cn-cite-check/SKILL.md`；`apps/server/src/lexorder/cite-check/export.ts` | 追加 + 新增 |
| 14 | 中文手册：审阅、检索、核引 | `docs/user-guide-zh/06-reviews-research.md`、`07-cite-check.md` | 新增 |

**候选技能各归哪个阶段（v3 新增）**

sunyifeisb-art/legalwork 里 Codex 评估过的七项优先技能不集中放在本阶段，按它们产出什么分到各阶段：

| 技能产出什么 | 归哪个阶段 | 已知的例子 |
|---|---|---|
| 证据目录、页码 | 阶段 3 | evidence-catalog |
| 文书 | 阶段 4 | |
| 核引说明、原文核对 | 阶段 5，引擎部分在阶段 10 | chinese_law_verifier |
| 法院短信、送达 | 阶段 6 | court-sms |

七项里另外四项的名字本稿没有逐一核对，改写时按上表归到对应阶段。那个仓库的技能用自己的 `skill.json` 触发，触发方式不会随 Markdown 一起搬过来。每个技能改写成我们的 SKILL.md 时写清四件事：要什么输入、谁来执行（助手、TS 服务还是 Rust 引擎）、输出什么、结果回到哪里查。

### 9.4 数据来源

- 官方来源：国家法律法规数据库、最高人民法院网站、司法部行政法规库、人民法院案例库、中国裁判文书网。各站对程序访问是否放行，逐站核实后记进登记表；本轮没有逐站核实，所以默认交互一律是「打开官网」加「人工导入正文」。
- 商业库：老仓库 main 分支已有元典开放平台的客户端（`src/lib/yuandian/client.ts`）和法规检索（`src/server/yuandian/regulations.ts`），以及本地裁判文书检索适配器（`src/lib/cncases/client.ts`）。
- 核引：老仓库 `src/server/cite-check/`（定位、引文差异 `quote-difference.ts`、导出）；Rust 侧 `crates/lexorder-pipeline/src/cite_check/`。引文抽取可参考 freelawproject/eyecite，法规目录组织可参考 LawRefBook/Laws。

### 9.5 验收

张在开发版里核对：

1. 审阅库里点「导入 Lexorder 中文问题集」，出现 6 个中文问题集；用「买卖合同」对一份合同跑一遍，各列有值和出处。
2. 设置里有「国内检索来源」页，能点开官网。让助手查一个法律问题，回答里的法规引用带官方链接和取得日期。
3. 新建案件选项目模板时，英文模板旁有「此内容为英文」。
4. 把阶段 4 生成的起诉状交给助手「核对引文」，得到一张表；故意改错一个条号，表里能标出来。
5. 查公司法的一条，返回原文和施行日期。
6. 核引结果表里点一条引用，能看到它在文书里的位置、条号、法规版本和库内原文；把一条标成「识别错了」；导出 Excel 清单，清单里有位置。
7. 一份没有任何法条引用的文书，核对后显示「没有找到引用」，和「还没核对」不一样。
8. 设置里能看到资料源包「已安装」和版本；把同一个包的 ZIP 用「导入插件」装一次，能看到里面的技能。

typecheck：app 和 server。

### 9.6 风险

法规扩充是持续的内容工作。本阶段保证流程和上面列出的首批，之后每补一部出一个新的库版本。

通过上游导入器安装的技能，名字会带上一段哈希前缀，换了包的来源或安装范围名字还会变。提示词和别的技能引用资料源包里的技能时，通过安装时留下的名字映射找，不把名字写死。

### 9.7 Lean 中国法形式化（持续参与）

截至 2026-12-12 核对时，`zaenzhang` 在 [lean-cn-law](https://github.com/lean-cn-law/lean-cn-law/pulls?q=is%3Apr+author%3Azaenzhang) 的 19 个 PR 已合并，另有 2 个开放草稿。首批四项贡献均已合并，LexOrder 首版选择民间借贷。

| 方向 | 已合并的工作 | 上游合并提交 |
| --- | --- | --- |
| 民间借贷 | [PR #198](https://github.com/lean-cn-law/lean-cn-law/pull/198) 对应 [Issue #178](https://github.com/lean-cn-law/lean-cn-law/issues/178)，核验第 24、28 条的借期内利息与逾期责任，保留计息单位等事实待查分支 | `72b77f1753aa2ebf93ca23ea90404ebdef13eb25` |
| 重复保险 | [PR #199](https://github.com/lean-cn-law/lean-cn-law/pull/199) 对应 [Issue #179](https://github.com/lean-cn-law/lean-cn-law/issues/179)，核验第 56 条的认定与默认比例分摊，保留合同另约及资料不足边界 | `7f84f1db01bfb677e1253b0e389c0d6126d52e91` |
| 第三人致工伤 | [PR #200](https://github.com/lean-cn-law/lean-cn-law/pull/200) 对应 [Issue #180](https://github.com/lean-cn-law/lean-cn-law/issues/180)，分别建模认定申请、工伤认定、待遇请求及已付医疗费用 | `b2f9b728f62cc4dc293641ed663be119a6f0b4db` |
| 核验基础设施 | [PR #196](https://github.com/lean-cn-law/lean-cn-law/pull/196) 对应 [Issue #193](https://github.com/lean-cn-law/lean-cn-law/issues/193)，统一核验入口执行独立判例回放并传播失败 | `bb63b679a0b7f2562a1f8eb939942e58f28551be` |

其余已合并贡献包括语料校验与导入、部门独立构建和公司法分片、建工合同计价、按日查询效力、反查引用与废止范围复核。两项草稿分别涉及历史引用统计和司法解释上位法核对。[已合并列表](https://github.com/lean-cn-law/lean-cn-law/pulls?q=is%3Apr+author%3Azaenzhang+is%3Amerged) · [#453](https://github.com/lean-cn-law/lean-cn-law/pull/453) · [#455](https://github.com/lean-cn-law/lean-cn-law/pull/455)

贡献验收按上游约定固定提交和法源版本，保留条文到定义、定理、案例的中英映射。逐项复核法律语义、适用期间、事实缺失与矛盾、金额精度，运行语料、站点、贡献者与统一核验检查，并记录公理审计及正反例结果。

LexOrder 已完成民间借贷专题的本地回放与模型边界检查。ChinaLaw 按通用核验包设计，首版在本仓库内部维护并随律迹交付。下一步用同一组结构化样例验证包可脱离律迹调用，再通过服务端接通案件事实及来源回查。未来按需适配其他应用或助手。[本地验证记录](../acceptance/ACCEPTANCE-20261207.md#lean-package-20261212) · [核验包设计与验收](NEXT-PHASE-20261211.md#lean-中国法形式化接入)


---

## 10. 阶段 6：法院短信与送达、台账、案件动态（约 11 人日）

### 10.1 目标

- 把法院短信粘贴进来，系统识别法院、案号、开庭时间、送达文书链接、取件码，归到对应案件，给出日程和期限的候选；律师登记后写进原生日历，同一件事不出现第二条提醒。
- 电子送达和邮寄送达有记录：哪天送达了什么文书，快递到哪了，触发了哪些期限。
- 案件台账：全部案件的案号、案由、法院、当事人、阶段、承办人、最近期限，可筛选、可导出 Excel、可批量导入。
- 案件动态：近期的期限、新到的短信、送达状态变化、日历变动集中在一处，每天自动检查一次。「今日」视图把已登记期限、任务日期、未登记候选分三栏显示。

### 10.2 任务清单

**法院短信与送达**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 短信解析：识别来源平台（12368、人民法院在线服务、各地法院电子送达）、案号、法院、开庭时间和地点、文书名称、送达链接、取件码；支持一次粘贴多条。规则解析不出来的，原文保留并交给助手用模型识别 | `apps/server/src/lexorder/sms/parser.ts` | 新增（移植） |
| 2 | 短信归案：按案号匹配阶段 1 的案件信息；匹配不上时让律师选案件 | `apps/server/src/lexorder/sms/match.ts` | 新增 |
| 3 | 短信建议：开庭短信生成一张日程建议卡；送达短信生成一条送达记录和相应期限（调用阶段 2 的计算）。建议以阶段 2 的「候选」保存，短信原文一起留存，来源编号是短信原文的摘要。建议卡上一键登记（也可以让助手登记），因为短信解析可能出错，先给律师看一眼；这不是审批，不登记的候选照常显示。同一条短信贴两次、同一件事来了第二条短信，都落到已有的那一条上，不生成第二条提醒。改期短信更新同一条，保留旧值和两条短信的来源 | `apps/server/src/lexorder/sms/suggestions.ts` | 新增 |
| 4 | 送达记录：文书名称、送达方式（电子、邮寄、直接、公告）、送达日、签收日、关联期限；存 `.legalwork/lexorder/service-records.json` | `packages/types/src/lexorder-service.ts`；`apps/server/src/lexorder/service-records/store.ts` | 新增 |
| 5 | 快递查询：按运单号查物流轨迹，自动识别快递公司；用于邮寄送达和寄给法院的材料 | `apps/server/src/lexorder/express/track.ts`、`companies.ts` | 新增（移植） |
| 6 | 接口和工具：`lexorder_sms_parse`、`lexorder_service_record`、`lexorder_express_track` | `routes/lexorder.ts`、`lexorder-tools.ts` | 追加 |
| 7 | 界面：「粘贴法院短信」入口（全局和案件内各一个）、解析结果卡片、送达记录列表 | `apps/app/src/lexorder/sms/sms-inbox.tsx`、`service-records-panel.tsx`；注册 2–3 行 | 新增 + 注册点 |

**台账**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 8 | 案件信息补字段：收案日期、案件阶段（一审、二审、再审、执行、仲裁）、承办人、内部编号、归档号 | `packages/types/src/lexorder-matter.ts` | 追加 |
| 9 | 台账汇总：遍历全部案件，读案件信息、法域、日历里最近的期限，拼成行；结果做缓存，案件信息变化时刷新 | `apps/server/src/lexorder/ledger/matters.ts` | 新增 |
| 10 | 台账页：表格、按阶段和承办人筛选、导出 Excel；从 CSV 或 Excel 批量导入已有案件 | `apps/app/src/lexorder/ledger/ledger-page.tsx`；侧栏入口注册 2 行；`apps/server/src/lexorder/ledger/import.ts`、`export-xlsx.ts` | 新增 + 注册点 |

**案件动态与监控**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 11 | 动态汇总：每个案件近 30 天的事件（新期限、期限临近、新短信、送达状态变化、日历变动、法域变更） | `apps/server/src/lexorder/watch/feed.ts` | 新增 |
| 12 | 每日检查：用上游现成的定时任务（`apps/server/src/scheduled-tasks/`）每天跑一次，做期限临近提醒、未签收的邮寄送达查一次物流、外部案件信息查询 | `apps/server/src/lexorder/watch/daily-check.ts` | 新增 |
| 13 | 外部案件信息查询：通过元典开放平台按案号或当事人查新增的裁判文书和企业涉诉信息，结果进动态。填了元典密钥就启用 | `apps/server/src/lexorder/watch/yuandian.ts` | 新增（移植） |
| 14 | 界面：案件页的「动态」区块；全局「今日」视图汇总所有案件的近期动态。「今日」分三栏：已登记期限、任务日期、未登记候选；每条带案件链接，期限和候选带规则版本。「还在加载」「加载失败」「没有紧急事项」是三种不同的显示，不能把没加载完显示成没有事 | `apps/app/src/lexorder/watch/feed-panel.tsx`、`today-page.tsx`；注册 2–3 行 | 新增 + 注册点 |
| 15 | 中文手册：短信与送达、台账、动态 | `docs/user-guide-zh/08-sms-service.md`、`09-ledger-watch.md` | 新增 |

### 10.3 数据来源

老仓库 main 分支在这一块最完整。`src/lib/` 下的是纯函数，可以直接搬；`src/server/` 下的依赖数据库（Prisma），只搬逻辑，存储改成案件目录里的 JSON。

- 短信：`src/lib/sms-parser.ts`（586 行，含平台识别表、日期解析）、`sms-parser-ai.ts`（模型兜底）、`src/server/sms/`（归案、建议）。
- 送达：`src/server/deliveries/`。快递：`src/lib/express/track.ts`（快递鸟为主、快递100 为备）、`companies.ts`。
- 台账：`src/lib/imports/matter-import.ts`、`src/server/reports/export-xlsx.ts`、`src/lib/archive/archive-no.ts`（归档号）、`src/lib/procedure-stage-defaults.ts`。
- 动态：`src/server/yuandian/cases.ts`、`enterprise.ts`；Rust 侧 `crates/lexorder-watch`、`lexorder-scheduler`。

### 10.4 验收

张在开发版里核对：

1. 粘贴一条开庭短信，识别出法院、案号、开庭时间，归到对应案件，出现日程建议卡；点写入后日历里出现。
2. 粘贴一条电子送达短信，识别出文书名称和链接，出现送达记录和上诉期建议；写入后期限带依据。
3. 一次粘贴三条不同案件的短信，分别归案。
4. 输入一个运单号，看到物流轨迹。
5. 台账页列出所有案件，按阶段筛选，导出的 Excel 列完整；用一张 Excel 导入 5 个案件。
6. 案件页「动态」里能看到刚才的短信、期限和送达；「今日」视图汇总各案件。
7. 同一条开庭短信贴两次，日历里只有一条日程；再贴一条改期短信，这一条的时间更新了，能看到原来的时间和两条短信原文。
8. 「今日」视图里已登记期限、任务日期、未登记候选分三栏；没有紧急事项时明确写「没有紧急事项」。

typecheck：app 和 server。

### 10.5 风险

各地法院短信格式不统一，解析表要持续补。快递查询和元典查询要用户自己的接口密钥，没填时功能显示「未配置」。

---

## 11. 阶段 7A：数据去向显示、国内转写、密钥存储（约 5 人日）

### 11.1 目标

用户看得见每类数据发往哪里：哪个域名、哪个地域、本机还是远程。只显示，不拦截，不审批，不弹确认。中文语音转写可用，本地模型和国内云服务各至少一种。密钥优先放进系统密钥链。

### 11.2 代码现状

- 云转写只有 Gemini 的欧盟和美国两个地域（`apps/server/src/cloud-transcription.ts:12-13`）；OCR 可以把整页图像发到配置的地址（`ocr/server-engine.ts`）；搜索地域只有欧盟和美国（`agent-sandbox/search-provider.ts`）。
- 转写语言类型只有 `auto | en | de`（`packages/types/src/audio.ts:157`）。本地语音模型目录里已有 whisper-large-v3（`audio/model-catalog.mjs:92-103`），它是多语言模型，能识别中文；缺的是语言选项和下载源（下载源在阶段 1B 解决）。
- 两个保管库的默认密钥都是旁边的 `.key` 文件，但都认环境变量 `LEGALWORK_ENCRYPTION_KEY`（`file-storage/oauth/vault.ts:66-68`、`ocr/vault.ts:19-21`）。
- 沙箱默认关闭、网络默认放行（`agent-sandbox/settings-schema.ts:6`）。

### 11.3 任务清单

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 去向汇总：按当前配置列出每条外发通道的目的地。通道包括对话模型、OCR 服务、云转写、网页搜索、连接器、检索数据库、快递查询、元典查询、模型下载源、消息推送、邮箱服务器。每条给出域名、地域（能判断时）、本机或远程、发送的内容类型 | `apps/server/src/lexorder/destinations.ts`；`GET /lexorder/destinations` | 新增 |
| 2 | 设置页「数据去向」：把汇总列成表。页面上同时写明各类数据存在本机哪里、怎么删除（案件目录、配置目录、模型目录、脱敏映射表），并提供「打开所在文件夹」按钮 | `apps/app/src/lexorder/destinations-section.tsx`；设置页注册 2 行 | 新增 + 注册点 |
| 3 | 对话输入框旁的小标签：显示当前模型的目的地（例如「发送至 api.deepseek.com」或「本机」），点开看完整表 | `apps/app/src/lexorder/destination-chip.tsx`；会话页注册 2 行 | 新增 + 注册点 |
| 4 | 沙箱默认值：做成发行配置里的一个可配置项，默认保持上游行为，在设置页显示当前值 | `packages/types/src/lexorder-flags.ts` 追加；设置读取处注册 1 行 | 追加 + 注册点 |
| 5 | 密钥存储：保管库密钥优先存进系统密钥链（Electron 的 safeStorage），通过 `LEGALWORK_ENCRYPTION_KEY` 注入，不改保管库代码；已有 `.key` 文件的继续用原文件，避免旧数据打不开 | `apps/desktop/electron/lexorder-vault-key.mjs`；`main.mjs` 注册 1 行 | 新增 + 注册点 1 行 |
| 6 | 转写语言加中文 | `packages/types/src/audio.ts:157` | 注册点 1 行 |
| 7 | 本地模型：追加针对中文的 sherpa-onnx 模型（SenseVoice、Paraformer 中文），放在 fork 的列表里再并入目录；whisper-large-v3 保留为高精度选项 | `apps/desktop/electron/audio/lexorder-models.mjs`；`model-catalog.mjs` 并入 1 行 | 新增 + 注册点 1 行 |
| 8 | 国内云转写：做一个转写服务适配层，先接一家（建议阿里云百炼，和阶段 1B 的模型预设共用密钥），留出讯飞、腾讯云的适配位；录音页的转写服务选择里并入，选中时显示目的地 | `apps/server/src/lexorder/transcription/provider.ts`、`dashscope.ts`；`routes/lexorder.ts` 追加；录音设置处注册 2 行 | 新增 + 注册点 |
| 9 | 笔录技能：把转写结果整理成「问、答」或「审判员、原告代理人」的笔录格式 | `resources/lexorder/skills/cn-transcript/SKILL.md` | 新增 |
| 10 | 中文手册：数据去向、转写。手册里提示两点，不做成拦截：向境外司法或执法机构提供境内数据有专门规定（数据安全法第三十六条、个人信息保护法第四十一条）；用远程模型时材料会离开本机 | `docs/user-guide-zh/10-destinations.md`、`11-transcription.md` | 新增 |

### 11.4 验收

张在开发版里核对：

1. 「数据去向」页列出当前所有外发通道和目的地；换一个模型后表里跟着变；输入框旁的小标签显示当前目的地。整个过程没有任何弹窗或确认。
2. 录一段普通话，本地模型转出中文；切到国内云服务再转一次，界面显示了目的地。
3. 重启后已保存的模型密钥还能用。

typecheck：app 和 server。

### 11.5 风险

密钥链在不同系统上的行为不同，换机器后密钥链里的密钥带不走，所以手册要写明迁移办法。老仓库 `src/lib/external-call-log.ts`（外部调用记录）可以作为去向页的运行时补充。

---

## 12. 阶段 7B：个人信息脱敏与 OCR 质量（约 8 人日）

### 12.1 目标

能对一份或一批材料生成脱敏副本，同一个人或公司在多份文件里的代称保持一致，原件不动。中文 OCR 有一套样张和对比表，知道印章、手写、表格等情况下的表现，并提供高精度可选模型。

### 12.2 任务清单

**个人信息脱敏**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 规则识别：身份证号（含校验位）、手机号、固定电话、银行卡号（Luhn 校验）、统一社会信用代码、护照号、车牌、邮箱、详细地址；案号和法院名称默认保留 | `apps/server/src/lexorder/redaction/detectors.ts` | 新增 |
| 2 | 名称识别：先用案件信息里的当事人名单做词典；再用本地模型或当前对话模型补充识别人名和机构名（用远程模型时界面显示目的地） | `apps/server/src/lexorder/redaction/names.ts` | 新增 |
| 3 | 一致替换：同一主体在整批文件里换成同一个代称（张某、甲公司；身份证号保留前 6 位和后 4 位等），映射表存 `.legalwork/lexorder/redaction-map.json`，可据此还原 | `apps/server/src/lexorder/redaction/mapping.ts` | 新增 |
| 4 | 输出：文本和 docx 直接替换；PDF 同时处理文字层、批注和文档属性，扫描页按 OCR 坐标盖黑块；结果写成副本 | `apps/server/src/lexorder/redaction/apply-docx.ts`、`apply-pdf.ts` | 新增 |
| 5 | 预览界面：左右对照，逐项勾选要不要替换，改代称，然后生成副本；工具 `lexorder_redact` | `apps/app/src/lexorder/redaction/redaction-preview.tsx`；`lexorder-tools.ts` 追加 | 新增 + 追加 |

**OCR 质量**

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 6 | 样张集：约 40 页自制样张，覆盖清晰打印件、低分辨率扫描、盖章压字、手写签名和批注、表格、竖排、身份证和营业执照样式、传真件；每页有标准文本 | `apps/server/resources/lexorder/ocr-samples/` | 新增 |
| 7 | 对比脚本：对样张跑当前模型和候选模型，输出字符准确率表。这是数据脚本，不属于测试套件，由张决定什么时候在 PC 上运行 | `scripts/lexorder/ocr-compare.mjs` | 新增 |
| 8 | 高精度可选模型：OCR 模型选择里加一档（PaddleOCR 的服务器版识别模型），按阶段 1B 的下载源下载 | `apps/server/src/lexorder/ocr-models.ts`；`ocr/models.ts` 并入 1–2 行 | 新增 + 注册点 |
| 9 | 外部版面解析服务的预设：上游已支持把页面发到配置的 OCR 地址，提供本机部署 MinerU 或 PaddleOCR 服务的预设和说明 | `docs/user-guide-zh/12-ocr.md` | 新增 |
| 10 | 中文手册：脱敏。提示一点：保留了映射表的脱敏材料仍然可以还原 | `docs/user-guide-zh/13-redaction.md` | 新增 |

### 12.3 数据来源

脱敏的类别参照《个人信息保护法》对个人信息和敏感个人信息的界定，以及最高人民法院公开裁判文书时隐去信息的做法（姓名的代称方式、证件号码和住址的处理）。老仓库可参考：`src/lib/identity-documents/`（证件识别）、`src/lib/conflicts/name-normalize.ts`（名称规范化）、`tools/material-ocr/mineru-worker.py`（MinerU 调用）。

### 12.4 验收

张在开发版里核对：

1. 对一份含身份证号、手机号、当事人姓名的材料点「生成脱敏副本」，预览里逐项列出，改一个代称后生成；副本里同一个人前后代称一致，原件没变。
2. 对一份扫描 PDF 生成脱敏副本：敏感位置被盖住；在副本里搜索原姓名搜不到；文档属性里的作者被清掉。
3. 看到当前模型和高精度模型的 OCR 准确率对比表。

typecheck：app 和 server。

### 12.5 风险

人名识别是最不可靠的一环，所以以「当事人名单加人工预览」为主，模型识别为辅。PDF 如果只盖黑块不删文字层，文字还能被复制出来，实现时两者都要处理。

---

## 13. 阶段 8：人民币计费、发票、风险代理、按件（约 7 人日）

### 13.1 目标

律所后台能用人民币记工时和收费，出中文账单；支持按件收费和风险代理；能登记开票信息并和收款对账；有一张收费台账。

### 13.2 代码现状

- 两处写死欧元：CSV 导入（`apps/server/src/back-office/import.ts:142`）和账单的 Word 生成（`back-office/invoice-word.ts:249`）。
- 账单按模板的 `locale` 格式化金额（`invoice-word.ts:126`），现有模板语言是奥地利德语和英国英语。
- 工时和费率本身带币种字段，数据层支持人民币，缺的是默认值、模板和中国特有的收费方式。

### 13.3 任务清单

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 律所默认币种设置（默认人民币）；两处写死的欧元改为读这个设置 | `apps/server/src/lexorder/billing/settings.ts`；`import.ts:142`、`invoice-word.ts:249` | 新增 + 注册点 2 行 |
| 2 | 中文账单模板：律所抬头、委托人、案件、服务明细、金额大写、收款账户；金额按 zh-CN 格式化 | `apps/server/resources/lexorder/invoice-templates/zh-CN.docx`；模板注册 1–2 行 | 新增 + 注册点 |
| 3 | 收费方式：计时、按件（整案或分阶段固定收费）、风险代理（基础费用加按结果比例的费用，记录约定比例、计算基数、触发条件）、混合 | `packages/types/src/lexorder-billing.ts`；`apps/server/src/lexorder/billing/fee-arrangements.ts` | 新增 |
| 4 | 风险代理计算：按回款或判决金额算应收，支持分段比例；界面上并排显示约定比例和所在地收费指引的参考数字（只作显示） | `apps/server/src/lexorder/billing/contingency.ts` | 新增 |
| 5 | 开票登记：开票申请（抬头、税号、金额、税率、项目名称）、发票号码和开票日期回填、状态（待开、已开、作废、红冲）；与收款对账。系统只做登记和对账，不连税务开票接口 | `apps/server/src/lexorder/billing/fapiao.ts`、`reconciliation.ts` | 新增 |
| 6 | 收费台账：按案件汇总应收、已开票、已收、未收、账龄；导出 Excel | `apps/server/src/lexorder/ledger/finance.ts`；`apps/app/src/lexorder/ledger/finance-ledger-page.tsx` | 新增 |
| 7 | 接口、工具（`lexorder_fee_arrangement`、`lexorder_fapiao_record`、`lexorder_finance_ledger`）和界面入口 | `routes/lexorder.ts`、`lexorder-tools.ts` 追加；后台页面注册 2–3 行 | 追加 + 注册点 |
| 8 | 委托代理合同和收费确认书模板，并入阶段 4 的模板库 | `resources/lexorder/templates/` | 新增 |
| 9 | 中文手册：计费与开票 | `docs/user-guide-zh/14-billing.md` | 新增 |

### 13.4 数据来源

- 老仓库 main 分支：`src/lib/finance/`（合同、台账、`invoice-reconciliation.ts`）、`src/server/finance/`（`commissions.ts`、`aging.ts`）、`src/server/invoices/`；Rust 侧 `crates/lexorder-ledger-calc` 和法域档案里的 `ledger-calc/rules.json`。
- 收费方式的依据：《律师服务收费管理办法》和关于规范律师服务收费、风险代理的意见；各省收费指引在阶段 5 的来源登记表里给链接。
- 发票字段按增值税发票（含数电发票）的票面信息设计。

### 13.5 验收

张在开发版里核对：

1. 律所设置里默认币种是人民币；导入一张工时 CSV，金额是人民币。
2. 给一个案件设「按件收费，分两期」，生成中文账单，金额有大写。
3. 给另一个案件设「风险代理：基础 2 万元，回款的 10%」，录入回款 100 万元，系统算出应收并列出过程。
4. 登记一张发票，与一笔收款对上；收费台账里这个案件的已开票、已收、未收正确；导出 Excel。

typecheck：app 和 server。

### 13.6 风险

上游的后台模块近期改动频繁。fork 的收费方式和开票数据放在自己的存储里，只在两处写死货币的地方动上游文件。

---

## 14. 阶段 9A 和 9B：国内集成（8 + 8 人日）

### 14.1 目标

9A 做不依赖具体律所的通用部分：国内邮箱、群机器人推送、日历订阅、微信聊天记录导入、用 WPS 打开。9B 做要看具体目标的部分：三个平台的自建应用接入、律所 OA、WPS 侧边栏。

### 14.2 代码现状

- 内置连接器有 8 个：Gmail、Outlook 邮件、Google 日历、Outlook 日历、Google Drive、两种 OneDrive、SharePoint，定义在 `packages/types/src/connectors.ts:10-17`，后面的设置结构按它们写死了字段，往里加新连接器要改多处。
- 系统已有随包分发本地 MCP 的先例：actaport（`electron-builder.yml:33-34` 的 extraResources、`main.mjs:131-140`）。fork 的集成照这个模式做成本地 MCP，由 fork 代码注册，不动连接器的类型定义。
- 上游已有 iCal 订阅和导出（`calendar/ical.ts`、`subscriptions.ts`）和按应用打开文件的机制（`apps/desktop/electron/file-applications.mjs`）。

### 14.3 任务清单（9A）

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 邮件（IMAP、SMTP）：一个本地 MCP，支持 163、QQ、阿里企业邮、腾讯企业邮等，用授权码登录；提供搜索、读信、下载附件到案件、写草稿、发送；预置常见邮箱的服务器地址。同步按需拉取，不保持常驻连接 | `packages/lexorder-mail-mcp/`（新包）；`apps/desktop/electron/lexorder-mcp.mjs`；`main.mjs` 注册 1 行；叠加打包配置加资源 | 新增 + 注册点 1 行 |
| 2 | 邮件入案：把一封邮件和附件存进案件材料，记录发件人、时间、主题，可进证据清单和大事记 | `apps/server/src/lexorder/mail/import.ts` | 新增 |
| 3 | 消息推送：统一的推送模块加三个适配器（飞书、钉钉、企业微信的群机器人），都是向用户填的 webhook 地址发消息；内容是期限临近、开庭提醒、案件动态摘要，可选是否带案件名称；接入阶段 6 的每日检查 | `apps/server/src/lexorder/notify/index.ts`、`feishu.ts`、`dingtalk.ts`、`wecom.ts`；`apps/app/src/lexorder/notify-section.tsx`；`watch/daily-check.ts` 追加 | 新增 + 追加 |
| 4 | 日历订阅：手册写明飞书、钉钉、企业微信日历怎么订阅 Lexorder 的日历地址，并核对中文和时区显示 | `docs/user-guide-zh/15-integrations.md` | 新增 |
| 5 | 微信聊天记录导入：个人微信没有开放接口，所以支持导入微信导出的文本、截图、合并转发的消息文件，识别发言人和时间，生成带原图页码的聊天记录整理稿，可进证据清单 | `apps/server/src/lexorder/wechat/import.ts`；`skills/cn-wechat-evidence/SKILL.md` | 新增 |
| 6 | WPS：把「用 WPS 打开」登记进文件打开方式；延续阶段 4 的版式对照清单 | `apps/desktop/electron/lexorder-wps.mjs`；`file-applications.mjs` 注册 1–2 行 | 新增 + 注册点 |
| 7 | 新通道登记进「数据去向」 | `apps/server/src/lexorder/destinations.ts` | 追加 |

### 14.4 任务清单（9B）

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 8 | 飞书、钉钉、企业微信的应用级接入（发待办、同步日程、读指定群的消息）：同一套接口下的三个适配器，用户在平台上自建应用后填凭证。先做张指定的那一家，另两家按同样结构补齐 | `apps/server/src/lexorder/notify/` 下各适配器追加 | 追加 |
| 9 | 律所 OA：一个 HTTP 推送和拉取的适配层，按配置把案件变更发到 OA 的接口，或定时从 OA 拉案件清单；字段映射按张指定的目标系统做一份。CSV、Excel 的导入导出在阶段 6、8 已有 | `apps/server/src/lexorder/oa/adapter.ts`、`mappings/*.json` | 新增 |
| 10 | WPS 加载项：参照现有的 Word 加载项，做出 WPS 里的文书侧边栏最小版本（选模板、套版式、核对引文） | `apps/app/src/lexorder/wps-addin/` | 新增 |

### 14.5 数据来源

飞书开放平台、钉钉开放平台、企业微信开发者中心的群机器人和应用接口文档；各邮箱服务商公布的 IMAP、SMTP 地址和授权码说明；WPS 开放平台的加载项文档。老仓库 main 分支：`src/lib/notifications/`、`src/server/reports/push-weekly.ts`、`src/lib/imports/`。

### 14.6 验收

张在开发版里核对。9A：

1. 用授权码接上一个 163 或 QQ 邮箱，让助手找一封带附件的邮件存进案件，再写一封草稿。
2. 填一个飞书（或钉钉、企业微信）群机器人的地址，点「发送测试」，群里收到；第二天的期限提醒按时推到群里。
3. 在飞书或钉钉日历里订阅 Lexorder 的日历地址，期限显示正确、时间没有偏移。
4. 导入一段微信聊天记录，得到带发言人和时间的整理稿，可加进证据清单。
5. 在文件上点「用 WPS 打开」。「数据去向」页里出现了邮箱服务器和推送地址。

9B：在指定平台的自建应用里收到一条待办；与指定 OA 互通一次案件清单；WPS 里出现 Lexorder 侧边栏并能套版式。

typecheck：app 和 server。

### 14.7 风险

9B 最容易膨胀，所以单独成段、按张指定的目标做。WPS 加载项和 Word 加载项的接口不同，移植量要实测后才知道，8 人日里给它留了 3 天。

---

## 15. 阶段 10：Rust 引擎插件包与核引工作屏（约 14 人日）

### 15.1 目标

把 Rust 引擎做成一份固定版本的插件包，先只做 Windows x64，用上游的项目级导入装进去，经真实的 stdio 连接为每个打开的案件提供服务。Lexorder 里接通律师的标记、采纳、登记和导出，不用回旧律迹去点。核引有专用的工作界面。建立中国样本集。不移植 Goose 宿主。

分发方式先不定死：先做一个样机，在干净的 Windows x64 电脑上验证，再决定引擎是放在插件包里，还是改成随安装包带的 sidecar。sidecar 方案留作后备。

### 15.2 代码现状

v2 在这里写「Rust 引擎不能靠装一个插件接入，要由 fork 代码注册」，这个结论说得太绝对，v3 改写如下。

**插件包能带上引擎并让宿主找到它。** 对照上游 `dev@6169cb99` 看过：

- 可移植格式里本地命令不能带 `${` 变量（`apps/server/src/plugin-import-format.ts:33`），这一条没变。但命令可以写成 `./` 开头的包内相对路径，安装时会接到包的安装目录上变成绝对路径；不写工作目录时默认是包根；启动时还会把包目录放进 `PLUGIN_ROOT` 等环境变量（`plugin-imports.ts:391-398`）。所以包里直接放 `bin/win-x64/lexorder.exe`，命令写 `./bin/win-x64/lexorder.exe`，不用变量，也不用 Node 启动器。
- 导入时的检查只看程序在不在，不启动它，也不握手（`plugin-import-checks.ts:103-109`）。「装上了」不等于「连上了」，这两件事要分开验收。
- 导入读取的上限是 64 MiB、5,000 个文件（`plugin-imports.ts:20-21`）。引擎加法规资料会不会超，要实测。
- 插件装的技能名会带哈希前缀（v2 已经写过），固定提示词和工作流要通过安装时留下的名字映射找技能。
- lawoss 的品牌市场一键安装走的是它自己的加载器，只带文本资源，不能原样分发 Rust 程序（这一条取自 Astra 报告，本轮没有复核）。我们不抄那一套，用上游的项目级导入。

**插件包解决不了的是「这是哪个案件」。** 旧插件的配置写的是 `lexorder mcp --config @LEXORDER_HOST_CONFIG@`，命令 `lexorder` 要求事先装进系统路径，配置路径靠一个 Python 脚本在安装时替换，换案件要重新生成、重新连接。律师的电脑上一般没有 Python。所以每个案件的配置要由宿主生成，这是一层薄的 fork 代码，仍然需要。准确的说法是：引擎可以靠插件包分发和定位，案件绑定和每案配置由 fork 代码负责。干净电脑上真实连通，到本稿为止没有人验证过。

**引擎自己的现状。** 对照老仓库 `lexorder/electron-main@70bc32b2` 看过：

- 可执行程序是 `lexorder`（`crates/lexorder`），子命令 `lexorder mcp`；`lexorder-mcp` 是库。同一个工作区里还有 Goose 的 crate，构建时要把对它们的依赖切掉。
- 模型请求的策略门槛已经退役：策略判断直接返回「允许」，没有待确认项（`crates/lexorder-judge/src/policy.rs:65-91`）。不用再为确定性工具收集厂商和所在地。
- 给外部助手的通道（`external_agent`）还有限制：只开放一份读工具名单，`run.create` 只接受核引和时间线，名单外的调用返回 `HUMAN_ACTION_REQUIRED`，并给出一条回旧工作台的链接（`crates/lexorder-mcp/src/plugin.rs:8-55、85-115`，`server.rs:673-684`）。原样装进 Lexorder，律师会被引回旧律迹，这和我们的规则不符，要改。
- 大陆法域档案默认是 0.1.3（状态 enabled），0.1.4 的状态是 draft（两份 `profile.toml`）。据 Astra 报告，draft 版本在加载规则时就会被拒，连单独的提引都做不了。LW 用的是 0.1.4，「草稿只是标记」，所以这里也要改。
- 引擎建案要求空目录，并自己分配案件编号（见第 4.7 节）。

**后备模式。** 安装包已有两种现成模式：sidecar 可执行文件（`resources/sidecars`）和随包本地 MCP（actaport）。样机走不通时用它们。

### 15.3 做法

- **先样机，后定型。** 样机只回答一个问题：一台干净的 Windows x64 电脑，能不能用一份合成案卷，经真实的 stdio 连接完成一次可以回查的核引。回答了再决定分发方式。样机不依赖阶段 5，可以提前做。
- **一份程序，每案一条连接。** 引擎程序只有一份。每个打开并且确实用到引擎的案件各起一条 stdio 连接，关案后进程退出。进程之间不共享「当前案件」这样的变量。
- **稳定绑定。** LW 给每个案件建一条 `workspaceId → 引擎案件编号和引擎案卷目录` 的绑定，存在案件目录的 `.legalwork/lexorder/engine-binding.json`。第一次用到有状态工具时建立；重试得到的是同一个案件；重开时用引擎的 `case.info` 核对案件编号还是原来那个。删除或重装插件包，绑定和律师的材料都不动。
- **已有文件的案件目录。** 引擎不能在非空目录里建案，所以引擎案卷放在宿主管理的独立目录（应用数据目录下的 `lexorder-engine/cases/<workspaceId>/`），用到哪些材料再把它们导入引擎。只引用不复制是否可行，没有核实。案件目录搬到另一台电脑后，引擎案卷不在本机，界面显示「引擎案卷不在本机」，可以重新建立。
- **同一个文件只有一个写入方。** 分工见第 4.7 节。
- **律师的动作在 Lexorder 里完成。** 引擎给出原文和候选；律师标记一条引用、采纳一个时间线事件，引擎直接留下修订。记录里写明是谁发起的（律师点击，或助手按律师指示）。不弹审批，读取不建回执。Astra 报告建议「模型通道无权代律师采纳或登记」，本稿没有采纳这个限制：它是一道拦截，和张的规则冲突；如实记录发起人就够了。
- **数据去向。** 引擎只做确定性的部分，模型调用由 LW 的助手完成，发往哪里由阶段 7A 的去向页如实显示，不知道就写「未知」，不用旧宿主填的默认值去推断「境内」。
- **TS 和 Rust 的对照放在样本集上做。** 用来发现两边的分歧，决定哪些查询交给 Rust。律师日常的每一次计算不跑两套。

### 15.4 任务清单

**第一部分：样机（约 4 人日，可以提前到第 3 周）**

| # | 任务 | 文件 | 执行者 |
|---|---|---|---|
| 1 | 在 Windows x64 上构建 `lexorder` 可执行程序的发布版。去掉对 Goose 宿主的依赖，并在任务记录里写清去掉了哪些 crate、哪些功能跟着没有了（模型判断那一段改由宿主的助手完成，引擎只做确定性部分）。记下版本、提交号、sha256、体积 | 老仓库的 Rust 工作区，提交到现有的 `lexorder/electron-main` 分支 | Codex |
| 2 | 插件包：在 `lexorder-casework` 的基础上出一份固定版本的 ZIP，里面是清单、技能和 `bin/win-x64/lexorder.exe`。命令写 `./bin/win-x64/lexorder.exe`，不写工作目录，参数一项一项分开写。不带启动器，不依赖 Python；以后真要一个包带多个平台时再加启动器。实测引擎、依赖和法规资料的体积，超过导入上限就把法规资料拆成单独的资料包 | 老仓库 `lexorder/plugins/lexorder-casework/` | Codex |
| 3 | 案件绑定和每案配置：fork 代码为案件建立并保存绑定，生成放在案件目录之外的引擎配置（案卷目录、引擎案件编号、资料库目录、引擎可写目录），让这个案件的连接带上 `--config`。连接后用 `case.info` 和 `plugin.status` 核对身份。项目编号、包目录、引擎可写目录、材料目录各有各的用途，都不用进程的当前目录代替 | `apps/server/src/lexorder/engine/binding.ts`、`host-config.ts`；连接配置处注册 1–2 行，位置在样机时确定 | Codex |
| 4 | 样机验收记录：按 15.5 的样机清单在干净电脑上走一遍，把每一步的结果和几个时间、内存数字写下来 | `docs/lexorder/engine-prototype.md` | Codex |

**第二部分：定型和接通（约 10 人日）**

| # | 任务 | 文件 | 执行者 |
|---|---|---|---|
| 5 | 分发定型。样机清单全部走通：以插件包为准，Lexorder 安装包里带同一份固定 ZIP，首次启动时装入，别的 LegalWork 用户也可以自己导入。有一项被包体上限或启动链路挡住：改用随包 sidecar，由 fork 代码登记为本地 stdio MCP，业务接口不变。张看过样机结果后定（第 17 节决定 8） | `electron-builder.lexorder.yml`；`apps/desktop/electron/lexorder-engine.mjs` | Codex |
| 6 | 引擎侧的宿主动作入口：给 Lexorder 开一个精简的入口，放开首批要用的动作（创建核引运行、读候选、律师标记、导出）。这些动作不再返回 `HUMAN_ACTION_REQUIRED`，状态和链接改成指向 Lexorder，不再指向旧工作台。旧配置脚本里「必须是律师角色」的要求不带过来。只接首批用到的动作，其余以后按需要加 | 老仓库 `crates/lexorder-mcp/src/plugin.rs`、`server.rs` | Codex |
| 7 | 草稿档案照常运行：0.1.4 能加载规则、通过可用性检查、做提引，结果里带档案版本和「草稿」标记。缺规则、没有适用年份、缺原文时，返回一条说明缺什么的结果。香港仍然只占位 | 老仓库 `crates/lexorder-jurisdiction/`、`crates/lexorder-mcp/src/availability.rs` | Codex |
| 8 | 状态显示：并进阶段 5 的包状态页，分开显示已安装、待配置、已连接、实际查询成功，加上引擎版本和 sha256（只显示，不做启动校验）。设置里有开关，默认开。包不在时显示「未安装」，其他功能照常 | `apps/app/src/lexorder/packs-section.tsx` 追加；`lexorder-engine.mjs` | Codex |
| 9 | 样本对照：期限计算、条号规范化、引文抽取，用任务 12 的样本让 TS 和 Rust 各算一遍，出一张分歧表，据此决定哪些查询交给 Rust。这是数据脚本，不属于测试套件，由张决定什么时候在 PC 上运行 | `scripts/lexorder/engine-compare.mjs`；`docs/lexorder/engine-compare.md` | Codex |
| 10 | 核引工作屏：左边文书，右边引用列表，每条显示确定性核对结果和库内原文；律师逐条标「确认无误、需修改、存疑」，标记直接保存并留下修订；支持 PDF 输入（先转文本再定位页码）。引擎没装时，用阶段 5 的 TS 核对结果照常工作 | `apps/app/src/lexorder/cite-check/workbench.tsx`；路由注册 2 行 | Claude |
| 11 | 核验清单导出：在阶段 5 的清单上加律师标记这一列，出 Word 和 Excel 两种 | `apps/server/src/lexorder/cite-check/export.ts` 追加 | Claude |
| 12 | 中国样本集：合成的文书和材料，每个样本有预期结果。首批四类按出错的代价选：有补班日的期限、过时法条、原文缺失、重复短信。再补错误条号、错误案号、文件里夹带指令，以及 rmfy-case-reader 的简称和并列引用样例。供张人工核对；自动化运行留到最后统一测试 | `apps/server/resources/lexorder/samples/`；`docs/lexorder/sample-set.md` | Claude |
| 13 | 中文手册：Lexorder 引擎、核引工作屏 | `docs/user-guide-zh/16-engine-workbench.md` | Claude |

v2 的任务 4 是「期限计算和条号规范化，TS 和 Rust 每次各算一次，不一致时在回执过程里注明」。v3 把它改成任务 9 的样本对照，原因见 15.3 最后一条。

### 15.5 验收

**样机。** 张在一台干净的 Windows x64 电脑上看一次完整操作，这台电脑没装过开发环境：

1. 装入固定版本的包。打开案件 A，它的路径里有空格和中文。能看到真实引擎进程的版本，`initialize` 和 `tools/list` 有返回。
2. 在 A 的材料里定位一处引文，并看到对应的原文。
3. 再打开案件 B。两个案件各有自己的连接，在 B 里看不到 A 的结果。
4. 把应用关掉重开，A 的结果还在，并且仍然归 A。关掉案件后，引擎进程退出了。
5. 把包删掉再打开，显示「未安装」，其他功能照常。

同时记下几个数：首次启动到可用用了多久、首次拿到内容用了多久、A 和 B 同时打开时占多少内存、关案后还剩几个引擎进程、在一份大卷宗里定位一次要等多久。这些数只记录，用来判断瓶颈在哪里，不设及格线。

**定型以后。** 设置里引擎包分开显示四种状态和版本；关掉开关后助手照常工作。打开核引工作屏，对一份文书逐条标记并导出清单，全程不用打开旧律迹。用 0.1.4 档案能提引，结果带「草稿」标记。选三个样本（错误条号、补班日、过时法条）人工走一遍，结果和预期一致。typecheck：app 和 server。

### 15.6 风险

- Rust 引擎只在 Linux 上验证过，Windows 构建和法规库读取是最大的不确定项，所以样机排在第 3 周。
- 旧协议只为外部助手的 stdio 通道特许了一个历史的协议版本。换了宿主以后，要验证上游所用 OpenCode 实际协商出来的版本引擎认不认。
- 包体可能超过导入上限，对策见任务 2。
- 旧律迹里没走完的运行不接续：只显示旧结果，要继续就发起新的运行。有没有这样的用户记录，没有核实。
- 引擎是可选外挂，这一阶段延后不影响前面各阶段。

---

## 16. 阶段 11：收尾（约 10.5 人日）

### 16.1 任务清单

| # | 任务 | 文件 | 类型 |
|---|---|---|---|
| 1 | 律所同步：法域、案件信息、证据清单、送达记录、收费条款目前只在本机。接入上游的项目同步（`apps/server/src/project-sync.ts`），把 `.legalwork/lexorder/` 和 `legal-context.json` 加进同步范围 | 同步范围定义处注册 1–2 行；`apps/server/src/lexorder/sync.ts` | 新增 + 注册点 |
| 2 | 组织策略：律所可以下发默认法域和中文界面语言。语言枚举加 zh | `packages/types/src/org-policy.ts:236` 改 1 行；`apps/server/src/lexorder/org-defaults.ts` | 注册点 1 行 + 新增 |
| 3 | 多法域：界面放开 `governingLaw` 多项和 `comparative`；涉外案件可标「法院地：中国内地，准据法：某外国法」；引注规则取并集，多个档案同时命中的引用进「待核」；审阅库和检索来源按案件法域排在前面；加一张上游三套英国法域代码（GB-EW、GB-EAW、GB）的对照表，不改上游代码；香港保持占位 | `apps/app/src/lexorder/legal-context-badge.tsx`；`apps/server/src/lexorder/legal-context-store.ts`、`jurisdiction-map.ts` | 追加 + 新增 |
| 4 | 仲裁：程序类型加商事仲裁和劳动仲裁；仲裁机构名录（贸仲、北仲、上海国际仲裁中心、深圳国际仲裁院等）；仲裁申请书、答辩书、撤销仲裁裁决申请书、不予执行申请书模板；期限规则（答辩、选定仲裁员、申请撤裁、劳动仲裁时效和不服裁决起诉）；法域的 `forum` 支持「仲裁机构」 | `resources/lexorder/arbitration-institutions.json`、`templates/`、`deadlines/cn-rules.json` 追加；`packages/types/src/lexorder-legal-context.ts` | 新增 + 追加 |
| 5 | 内容扩充：要素式文书的其余高频案由；行政诉讼和执行类期限；双语术语表（档案里 44 条）复核并补实体法术语 | `resources/lexorder/` | 追加 |
| 6 | 中文手册成册：把各阶段写的 16 页整理成完整手册，补入门和常见问题；帮助技能能检索中文手册。把实际开放的界面逐页对应到手册页，隐藏的页面和动态生成的页面单独列出来，不假装都覆盖了 | `docs/user-guide-zh/`；`resources/lexorder/skills/lexorder-help/` | 新增 |
| 7 | 残留品牌字样清理：安装器、权限说明、关于页，以及阶段 0A 第 2.6 节列的几处 | 叠加打包配置、语言键、对应文件各 1–2 行 | 追加 |
| 8 | 统一测试：张同意后，在 PC 上跑一次全部测试；对失败项分类（断言上游地址的、fork 改动引起的、环境问题）并出清单。另外在真实安装版上把各阶段的验收要点再过一遍，结果记进同一份报告 | `docs/lexorder/final-test-report.md` | 新增 |
| 9 | 试用包：按第 3.6 节的约定出收尾版的 Windows x64 安装包，附版本和提交号、sha256、一个合成案件、三步试用说明。试用反馈多起来的话，再考虑内置的报错窗口（可选择是否附诊断信息） | `docs/lexorder/release.md` 追加；`apps/server/resources/lexorder/samples/trial-case/` | 追加 + 新增 |
| 10 | 案件卡：需要的话，从案件资料和法域生成一份给人看的 `案件.md`。它是只读的投影，改案件资料仍然走案件接口。律所层的共享记忆等有跨案复用的需求再做 | `apps/server/src/lexorder/matter/case-card.ts` | 新增 |

### 16.2 数据来源

仲裁：修订后的《仲裁法》（2026-03-01 施行）、各仲裁机构现行规则、《劳动争议调解仲裁法》。多法域的档案继承结构在老仓库 `lexorder/jurisdictions/_families/`。

### 16.3 验收

张核对：在第二台机器或律所数据服务上，案件的法域和证据清单同步过来；给一个涉外案件标两个法域；新建一个贸仲仲裁案件，有申请书模板和答辩期限；中文手册从入门到各功能可以连续读下来，问助手「期限在哪里算」这类问题，它能把人带到正确的页面；看到统一测试和安装版核对的结果清单。typecheck：app 和 server。

### 16.4 风险

同步是上游变动最频繁的模块之一。fork 只加「同步范围」这一处注册；上游改同步协议时，每周合并要先看这里。

---

## 17. 需要张决定的事项

**A. 需要张拍板（不定就卡住对应阶段）**

| # | 事项 | 建议 | 影响 |
|---|---|---|---|
| 1 | 应用怎么命名 | 名称 Lexorder；appId `com.lexorder.app`（开发版加 `.dev`）；协议 `lexorder`；配置目录名 `lexorder` | 0A，今天就要定 |
| 2 | PC 上现有的开发版数据 | 从空白开始，旧目录原样保留 | 0A |
| 3 | 更新源放哪里，安装包签不签名 | 先放 GitHub Releases（`zaenzhang/Lexorder-lw`），更新地址可配置，以后可以换成国内镜像；在此之前自动更新保持关闭。安装包暂不签名，发给别人前再定 | 0B |
| 4 | 是否允许两个执行者并行、各自直接推 main | 允许（文件不重叠，不建分支）。不允许就按阶段编号串行 | 全部 |
| 5 | 国内云转写先接哪家 | 阿里云百炼，和模型预设共用密钥 | 7A |
| 6 | 发票做到哪一步 | 只做开票登记和对账，不连税务开票接口 | 8 |
| 7 | 应用级接入和律所 OA 的具体目标 | 群机器人推送三家都做（9A）；应用级接入请张在飞书、钉钉、企业微信里指定一家先做，OA 请指定具体系统 | 9B |
| 8 | Rust 引擎最后怎么分发：插件包，还是随安装包的 sidecar | 样机清单全部走通就用插件包，并在 Lexorder 安装包里带同一份包；有一项走不通就用 sidecar。样机结果出来后请张看一次再定 | 10 的任务 5；不影响阶段 2–9 |
| 9 | 插件要不要单独建一个仓库，什么时候建 | 现在不建：资料源包放 LW 仓库，引擎包放老仓库现有分支。要单独发版或出现第二个使用方时再请张定；建仓库和建分支都要张授权 | 5、10 |

第 1–3 项对应的 0A、0B 已经交付，保留作记录。第 8、9 项是 v3 新增的。

**B. 已按建议写进计划，张不同意再改**

| 事项 | 计划里的做法 |
|---|---|
| 法域档案基线 | 用 0.1.4 快照，不用路线图写的 0.1.2 |
| 法规库放哪里 | 随安装包分发（约 10 MB），同时可在设置里指向外部目录 |
| 中国期限先用哪种实现 | fork 的 TS 计算先上，Rust 引擎后接并做对照 |
| 审阅问题集的语言标记 | 先标成 en、真实语言写进标签；出现混淆再在 fork 里加枚举值 |
| 案件动态的外部数据源 | 沿用老仓库已接的元典开放平台，填了密钥就启用 |
| 法律内容的复核 | 所有规则、模板、问题集带「草稿」标记，照常交付；张确定复核律师后逐项去掉标记 |
| 案件资料由谁写（v3） | LW 写案件资料和法域，Rust 引擎写案卷、原件和运行，两边用稳定绑定连接；不改成以引擎 vault 为准 |
| AI 生成标识（v3） | 默认只写文件元数据里的隐式标识，不在正文加可见标记；源材料、律师自己写的文件、只改版式的文件不标 |
| 每周合并上游（v3） | 继续把上游更新到 `upstream` 再并进 main，记下 SHA 和最近的标签；不改成只追发布标签，不逐行写标记 |
| 旧律迹里没走完的运行（v3） | 不接续，只显示旧结果，要继续就发起新的运行 |
| 助手代律师登记（v3） | 允许，记录里写明是助手按律师指示做的；不设「只有律师本人点击才算」的限制 |

**C. 需要张提供的材料**

- 阶段 1：PC 上的法规种子库（转成 JSON 放进仓库）。
- 阶段 2：国务院办公厅 2027 年放假安排通知的原文或链接。
- 阶段 4、8：律所抬头信息（名称、地址、电话、收款账户），用于律师函和账单模板。
- 阶段 1B、6、7A、9A：各服务的测试密钥或账号（一家国内模型、快递查询、元典、阿里云百炼、一个 163 或 QQ 邮箱的授权码、一个群机器人地址）。
- 阶段 10：一台干净的 Windows x64 电脑或虚拟机（没装过开发环境），用于样机验收。

---

## 18. 覆盖对照

**张批注的「全部纳入」各项**

| 批注项 | 阶段 | 任务 |
|---|---|---|
| 更新源可配置、标识和数据目录隔离（要求快速做） | 0A；发布源在 0B | 第 2.3 节任务 1–9；第 3.3 节任务 6 |
| 文书模板与排版 | 4 | 第 8.3 节全部 |
| 证据目录与合订本 | 3 | 第 7.3 节任务 1–6 |
| 法院短信与送达 | 6 | 第 10.2 节任务 1–7 |
| 个人信息脱敏 | 7B | 第 12.2 节任务 1–5 |
| 集成：飞书、钉钉、企业微信 | 9A（群机器人、日历订阅）、9B（应用级） | 第 14.3 节任务 3、4；第 14.4 节任务 8 |
| 集成：微信 | 9A | 第 14.3 节任务 5 |
| 集成：IMAP | 9A | 第 14.3 节任务 1、2 |
| 集成：律所 OA | 9B | 第 14.4 节任务 9 |
| 集成：WPS | 4（版式对照）、9A（打开方式）、9B（加载项） | 第 8.3 节任务 8；第 14.3 节任务 6；第 14.4 节任务 10 |
| 计费：人民币、发票、风险代理、按件 | 8 | 第 13.3 节任务 1–6 |
| 转写：国内转写服务、whisper-large-v3 | 1B（下载）、7A（中文和国内服务） | 第 5.3 节任务 6；第 11.3 节任务 6–9 |
| 模型与下载：国内供应商预设、模型国内镜像 | 1B | 第 5.3 节全部 |
| 台账 | 6（案件台账）、8（收费台账） | 第 10.2 节任务 8–10；第 13.3 节任务 6 |
| 案件动态、监控 | 6 | 第 10.2 节任务 11–14 |

**路线图第 7 节各条**

| 路线图条目 | 阶段 | 说明 |
|---|---|---|
| 统一外发治理 | 7A | 按张的规则改成只显示数据去向 |
| OCR 和音频旁路 | 7A | OCR 服务和云转写都列进去向页 |
| 中文个人信息脱敏 | 7B | |
| 国内模型配置 | 1B | |
| 密钥与生命周期 | 7A | 密钥链；去向页写明数据存在哪、怎么删 |
| 沙箱默认值 | 7A | 可配置，默认保持上游行为 |
| 中国期限计算 | 2 | 仲裁、行政、执行类期限在 11 补 |
| cite-check | 5（对话内）、10（工作屏） | |
| Rust 引擎打包 | 10 | 先做插件包样机，分发方式看样机结果定 |
| 内容语言 | 5 | |
| 文书模板与排版 | 4 | |
| 中文 OCR 质量 | 7B | |
| 人民币计费 | 8 | |
| 中文手册 | 各阶段各写一页，11 成册 | |
| 国内下载 | 1B | |
| 律所同步、组织策略 | 11 | |
| 多法域、仲裁 | 11 | 数据结构在阶段 1 就按多法域存 |
| 国内办公集成 | 9A、9B | |
| 评估（中国样本集） | 10 | 自动化运行留到统一测试 |

**v3 新增的各项（lawoss 借鉴和 Astra 审查）**

| 新增项 | 阶段 | 任务 |
|---|---|---|
| 三类日期分开、登记去重 | 2、6 | 第 6.3 节任务 11、12；第 10.2 节任务 3、14 |
| 同一份页码映射、主张与证据的关系 | 3 | 第 7.3 节任务 9、10 |
| AI 生成内容隐式标识 | 4；引擎导出在 10 | 第 8.3 节任务 10 |
| 资料源包、包的状态显示 | 5 | 第 9.3 节任务 15、16 |
| 核引结果能回到原文并导出 | 5 | 第 9.3 节任务 11、13 |
| 候选技能按产出归阶段 | 3、4、5、6、10 | 第 9.3 节的归属表 |
| 案件资料和引擎案卷各有一个写入方 | 1 的约定；绑定在 10 | 第 4.7 节；第 15.4 节任务 3 |
| 引擎插件包样机、分发定型 | 10 | 第 15.4 节任务 1–5 |
| 律师动作在 Lexorder 里完成、草稿档案照常运行 | 10 | 第 15.4 节任务 6、7 |
| 每周合并的记录内容；三样东西的责任方 | 常态工作 | 第 1.3、1.4 节 |
| 试用包、手册逐页对应、案件卡 | 0B 的约定；11 | 第 3.6 节；第 16.1 节任务 6、9、10 |
| 通用界面修复提上游 | 常态工作 | 第 0 节 |

**路线图第 6 节的内容缺口**：法律和司法解释扩充、效力与沿革、指导性案例和裁判文书的入口、地方性法规入口、引注输出格式在阶段 5；期限规则、节假日历、诉讼费用在阶段 2；案由、法院名录、文书样式在阶段 4；律师收费指引的入口在阶段 5 登记、阶段 8 显示；双语术语在阶段 11。

**路线图第 3.5 节原来写「不做」的各项**：多法域、仲裁、组织策略、按法域分流审阅集和检索源在阶段 11；中国期限自动计算在阶段 2；打包 Rust 引擎在阶段 10。仍然不做的只有两项，都是张的规则直接规定的：不移植 Goose 宿主；不改上游的英国法域代码（阶段 11 只加一张对照表）。

---

## 19. 与路线图的主要差异

| 改了什么 | 路线图原来的写法 | 现在的写法 | 原因 |
|---|---|---|---|
| 第 0 批拆开 | 更新源、身份、订阅遥测、文档合在一批，估 1–2 人周 | 0A 只做隔离，半天到 1 天；其余放 0B | 张要求快速做、放最前；代码里有环境变量入口 |
| 门槛 | 每批有「门槛」列和阻塞条件 | 没有门槛；律师复核只是「草稿」标记 | 张的规则 |
| 外发治理 | 服务端统一决策：审批、审计，地域不明的不放行 | 只显示数据去向 | 张的规则 |
| 检索源 | 连接器默认关闭，列了开启条件 | 只有来源登记和展示 | 张的规则 |
| 法域变更 | 要填理由，已入日历的期限要求重新确认 | 只标「需复核」 | 张的规则 |
| 香港 | 标「草稿」，有提示价值 | 只占位 | 张的规则 |
| 「不做」「后续」 | 多项排在第 8、9 批且只有一行，另有「不做」清单 | 每项有阶段、任务表和验收（见第 18 节） | 张的批注 |
| 排序 | 法域 → 审阅库 → 检索源 → 内容补缺 → 外发治理 → 期限 → 核引 → 文书 | 隔离 → 案件底座 → 期限 → 证据 → 文书 → 审阅和检索 → 短信台账 → 去向和脱敏 → 计费 → 集成 → Rust → 收尾 | 先让张用到看得见的中国大陆功能 |
| 中国期限的实现 | Rust 算法经 MCP 提供，新增回执适配，排第 6 批 | fork 的 TS 计算直接记回执，排阶段 2 | 代码里有不看技能名的回执路径；老仓库有现成规则 |
| 内容补缺 | 单独一批，持续 | 拆进用到它的阶段 | 内容跟着功能走 |
| 验收 | 人工检查，另有 `docs:check`、评估分数 | 张在开发版里核对加 typecheck；测试只在最后跑一次 | 张的规则 |
| 许可和来源 | 多处写「许可待核」「不得复制」 | 不写 | 张的规则 |
| 合规要点 | 单列一节作为判断依据 | 不单列；两点提示写进中文手册 | 张的规则 |
| 同步基线 | 新建只快进的上游跟踪分支 | 用已有的 `upstream` 分支，不新建分支 | 张的规则 |

---

## 20. 审查记录（第 1 轮，2026-12-05）

审查人独立于 v1 作者。做法：通读 v1、张的规则、路线图；对照 `lexorder-lw` 的 `main@707a685` 和老仓库抽查引用；直接改出 v2。没有改仓库，没有提交，没有跑测试和 typecheck。

### 20.1 发现的问题和对应改动

**事实错误（已改）**

| # | v1 的写法 | 实际情况 | v2 的处理 |
|---|---|---|---|
| 1 | 0A 任务 5：在两张更新地址表「定义之后各加一行」覆盖 | 两张表都用 `Object.freeze` 冻结（`updater.mjs:44-55、61-64`），定义之后改不了 | 改为在表里面最后加一行展开 |
| 2 | 0A 旧数据表：案件在 `…\com.eigenweltlabs.legalwork.dev\Projects\`，上下文指 `%APPDATA%` | Windows 上在 `%LOCALAPPDATA%` 下（`runtime.mjs:659-660`、`project-storage.ts:31-33`） | 改正，验收里也加了这个目录 |
| 3 | 0A：6 个环境变量「未设置时填默认值」即可 | 开发启动脚本会先把 `LEGALWORK_DATA_DIR` 设成 `~/.legalwork/legalwork-orchestrator-dev`（`electron-dev.mjs:12-16、264、282`），只判断「未设置」对开发版无效 | 任务 1 写明：等于上游默认值时也替换 |
| 4 | 0A 风险：环境变量可能传不到子进程，要在 `runtime.mjs` 确认 | 已确认会继承：`runtime.mjs:947-949` 展开了 `process.env` | 从风险里删掉，写进结论 |
| 5 | 0A 漏列的上游地址和 appId | `main.mjs:202`（发布页）、`release-feeds.mjs:4`（GitHub 接口）、`apps/server/src/project-storage.ts:30`（写死 appId，已被环境变量覆盖）、`packages/legalwork-ui-mcp/index.mjs:49-50`、`extension-detail-modal.tsx:637、645` | 前两处进任务表，后三处进说明和遗留清单 |
| 6 | 阶段 2：老仓库有 17 条期限规则 | `prisma/seeds/v49-deadline-rules.ts` 里是 16 条（v1 自己列出的名目数出来也是 16） | 改为 16 条，另补 4 条 |
| 7 | 阶段 9：内置连接器只有 4 个，在 `connectors.ts:10-13` | 有 8 个（另有 Google Drive、两种 OneDrive、SharePoint），在 `:10-17` | 改正 |
| 8 | 阶段 3：`review-export.ts`、`legalwork-word-tools.ts` 没写目录 | 都在 `apps/server/src/opencode-plugins/` 下 | 补全路径 |
| 9 | 阶段 1B 任务 5：在「`apps/server/src/ocr/` 里调用下载处」包一层 fetch | 下载用的 fetch 是桌面端传进来的：`main.mjs:1211` → `embedded.ts:205` → `server.ts:921` | 注册点改到 `main.mjs:1211` |
| 10 | 阶段 3：Rust 侧 `tools/workbench-m1/evidence-preprocess` | 这个路径只在老仓库 main 分支；`electron-main` 分支上在 `desktop/Lexorder-Goose-Desktop/lexorder/evidence-preprocess/` | 从来源里删掉，不依赖它 |
| 11 | 老仓库的 TS「基本是移植」 | `src/lib/` 下多是纯函数；`src/server/` 下和 `src/lib/calendar/holidays.ts` 依赖 Prisma 数据库，只能搬逻辑 | 第 6.4、10.3 节分开写明 |
| 12 | 阶段 1：TS 读取器直接读种子库 | 种子库是给 Rust 引擎导入用的包，正文不在仓库里，只在 PC 上 | 改为先在 PC 上转成 JSON 再入仓库，并列为张要提供的材料 |

**违反或贴近张的规则的写法（已改）**

| # | v1 的写法 | v2 的处理 |
|---|---|---|
| 13 | 阶段 6：短信建议「都要律师点采纳才写入」 | 改成建议卡一键写入，并说明原因是解析可能出错，不是审批 |
| 14 | 阶段 9 任务 11：「邮件发送和消息推送都由用户的明确操作……触发」，单列一行没有文件 | 删除这一行 |
| 15 | 阶段 10：启动时校验引擎 sha256，校验失败显示「未安装」 | 改为只显示版本和 sha256，文件不在时才显示「未安装」 |
| 16 | 阶段 3 技能：「让律师确认顺序后再合订」 | 改成给出草稿目录供律师调整 |
| 17 | 阶段 5：「按中国法独立撰写」 | 去掉「独立」，避免读成来源限制 |
| 18 | 路线图的「新建只快进的上游跟踪分支」在 v1 里没有交代 | 写明用已有的 `upstream` 分支，不新建；加了第 1.4 节每周合并的做法 |

没有发现 v1 写了跑测试、测试门槛、向上游提 issue 或 PR、新建分支、删除上游代码、许可证围栏。

**覆盖缺口（已补）**

| # | 缺什么 | 补在哪里 |
|---|---|---|
| 19 | 「我们自己的发布源」本身：v1 只做了地址可配置，没有任何阶段打包和发布 | 0B 任务 6，决定 3 |
| 20 | 路线图「密钥与生命周期」里的保存和删除 | 7A 任务 2 |
| 21 | 引注输出格式；地方性法规入口；收费指引入口；诉讼费用交纳办法入库 | 阶段 5 任务 5、7、8 |
| 22 | 路线图 3.5 节的「按法域分流审阅集和检索源」、英国法域代码对照表 | 阶段 11 任务 3 |
| 23 | 每周合并上游的检查点；注册点台账 | 第 1.3、1.4 节 |
| 24 | 没有逐项覆盖对照 | 新增第 18 节 |

**结构和工作量（已改）**

| # | 问题 | v2 的处理 |
|---|---|---|
| 25 | 案件基本信息（当事人、案号、法院）在阶段 4 才建，但阶段 3（目录表头）、6（短信按案号归案、台账）、7（脱敏名单）、8 都要读它；v1 的阶段 6 依赖只写了阶段 2 | 案件信息的类型、存储和表单提前到阶段 1；阶段 4 只给表单加名录下拉。阶段 1 从 6 人日加到 7.5 |
| 26 | 阶段 3 的 Word 版证据目录依赖阶段 4 的版式，顺序倒了 | 阶段 3 先用普通表格样式，阶段 4 后可一键套用 |
| 27 | 阶段 7（10 人日）包了去向、脱敏、转写、OCR 质量、密钥五件事，明显偏紧；PDF 脱敏一项就要 3 天左右 | 拆成 7A（5 人日）和 7B（8 人日） |
| 28 | 阶段 9（12 人日）把通用集成和依赖具体目标的集成混在一起 | 拆成 9A（8 人日，可直接做）和 9B（8 人日，等张指定目标） |
| 29 | 0B 没算发布源和恢复后的界面核对 | 3 人日加到 4 |
| 30 | 阶段 5 加了法规扩充的沿革和引注格式 | 9 人日加到 10 |
| 31 | 合计 | 约 100 人日改为约 112 人日 |
| 32 | 待决定 12 项里有 5 项是技术选择或规则已定的事（期限实现、档案版本、语言标记、元典、统一测试时间） | 分成三组：7 项要张拍板，6 项按建议默认处理，另列张要提供的材料 |
| 33 | 中文手册文件名用中文 | 改成英文文件名 |
| 34 | 篇幅和重复：v1 第 15 节（与路线图不符之处）和各阶段「代码现状」大量重复 | 第 15 节并入各阶段和本节；各阶段的来源、风险压缩 |

### 20.2 已核实的事实

以下都在 `lexorder-lw` 的 `main@707a685` 或老仓库里逐条看过，相符：

- **0A**：`updater.mjs:37-39、49-50、62-63、161、256、369-370`；`release-feeds.mjs:3、42-44`；`main.mjs:184-193、200-202、491-502、1068-1069、1211`；`runtime.mjs:113-123、129、568-577、659-660、689-693、947-949`；`electron-builder.yml:4-9、102-106、152、200`；`electron-builder.azure.yml:2`（`extends` 写法）；`prepare-electron-dev.mjs:22-23`；`electron-updater-state.ts:269`；`apps/desktop/package.json` 里的 `typecheck:electron`。`updater.mjs:430-438` 确认更新器为空时检查更新返回「不可用」。服务端的配置、OCR、wiki、文件存储等目录都从 `server.json` 所在目录推出（`server.ts:921` 等二十余处），所以 `LEGALWORK_SERVER_CONFIG` 一个变量就能整体搬走。
- **0B**：四个提交的文件数和删除行数；合并基点 `6169cb9`；`6169cb9` 版 `analytics.ts:49`；`assistant-subscription.ts` 的 4 个函数；`main-assistant.ts:143`；`localization.md:7-9`；`apps/server/package.json:19`。
- **服务端和类型**：`app-state-reminders.ts:88`；`build-opencode-plugins.ts:6-13` 及它按名字找 `src/opencode-plugins/<名字>.ts`；`legalwork-extensions-plugin-path.ts:57`；`legalwork-runtime-config.ts:380`；`calendar/skills.ts:25、54-65`；`python-runner.ts:77`；`calendar/store.ts:95-116、156、217`；`routes/workspaces.ts:318-319`；`project-home.tsx:163-167`；`local-templates.ts:35`；`ocr/models.ts:9-22`；`audio/model-catalog.mjs:17、92-103`；`audio.ts:157`；`cloud-transcription.ts:12-13`；`reviews.ts:157`；`i18n/index.ts:138`；`org-policy.ts:236`；`back-office/import.ts:142`；`invoice-word.ts:126、249`；`vault.ts:66-68`；`ocr/vault.ts:19-21`；`settings-schema.ts:6`；`connectors.ts:10-17`；`package.json:82`（pdf-lib）；`scheduled-tasks/`、`calendar/ical.ts`、`subscriptions.ts`、`project-sync.ts`、`file-applications.mjs` 存在。
- **老仓库 main 分支**：v1 列的 40 多个 TS 文件和目录全部存在，行数相符（如 `sms-parser.ts` 586 行、`causes-civil.ts` 1,064 行、`deadline-rules.ts` 90 行、`legal-calc.ts` 261 行、`template-engine.ts` 471 行）。
- **老仓库 `origin/lexorder/electron-main` 分支**：`versions/` 下有 0.1.0、0.1.1、0.1.2、0.1.4；工作副本 `profile.toml` 标 0.1.3；`case-number.toml`、`citation.toml`、`sources.toml`、`ledger-calc/rules.json`、`_families/` 存在；`periods.toml` 的日历有效期到 2026-12-31；v1 列的各个 crate 都在；种子清单登记 4 部法规，条数 1,260、306、550、100，档案版本 0.1.2，正文不在仓库里。

### 20.3 没能核实的事实

- 法规种子库的实际文件格式、能否顺利转成 JSON、版本 id `9dac7c72`（都只在 PC 上）。
- 界面一侧在哪里解析深链接的协议名（没找到）；electron-builder 的 `extends` 对 protocols 数组是覆盖还是追加。
- 订阅界面的挂载处数量（v1 写约 8 处）和 `preferences-view.tsx`、`welcome-page.tsx` 这两个文件名，没有对照 `ac67615` 逐一看。
- 2027 年放假安排通知的内容；修订后《仲裁法》里申请撤销裁决的具体期限；要素式示范文本和诉讼文书样式的现行版本；《律师服务收费管理办法》等收费依据的现行效力。
- 各家国内模型的接口地址和工具调用能力；hf-mirror.com、魔搭上是否有同名同哈希的模型文件；sherpa-onnx 中文模型的下载位置。
- GB/T 9704-2012 的版式参数是凭记忆写的，和标准的版心尺寸能对上，但没有对照原文。
- 老仓库 `src/server/` 下各模块对数据库的依赖程度（只看了 `holidays.ts`）；Rust 引擎能否在 Windows 上构建、能否干净地切掉 Goose 依赖。
- WPS 加载项的移植量；飞书、钉钉、企业微信日历对 iCal 订阅的支持情况。
- GitHub 上 `upstream` 分支是否已建好（本地克隆只有 `origin/main`）。
- 各阶段的人日是估算，没有任何实测依据。

---

## 21. 审查记录（第 2 轮，2026-12-06，lawoss 借鉴 + Astra 审查）

这一轮复核的对象是 Astra（GPT-6.2 Astra Ultra）对两份研究报告的审查。两份研究报告是 Claude 写的 lawoss 借鉴清单和综合复核。复核由 Fable 做，没有参与这三份文件的撰写。做法：通读三份文件和计划 v2；对拿不准的结论到本地的只读克隆里抽查；把认可的结论直接改进计划，成为 v3。没有改仓库，没有提交，没有跑测试和 typecheck，没有联网提交任何东西。

### 21.1 采纳的结论

| # | Astra 的结论 | 理由 | 落在计划哪里 |
|---|---|---|---|
| 1 | 上游的项目级导入能带上并定位包里的引擎程序；导入检查不启动、不握手 | 抽查上游代码属实（见 21.5） | 第 15.2 节 |
| 2 | 不把阶段 1 改成以引擎 vault 为准；按数据种类各定一个写入方，用 workspaceId 到引擎案件编号的稳定绑定连接 | 抽查老仓库属实：建案要空目录、自己分配编号；已交付的接口有用户入口，改写会丢语义 | 第 4.7 节；第 15.3 节；第 15.4 节任务 3 |
| 3 | 策略门槛已经退役，不用重做一次；外部助手通道的限制和回旧工作台的链接还在，要改 | 抽查老仓库属实 | 第 15.2 节；第 15.4 节任务 6 |
| 4 | 大陆档案 0.1.4 是 draft，要能照常运行并带标记 | 状态抽查属实；与「草稿只是标记」一致 | 第 15.4 节任务 7 |
| 5 | 阶段 10 先在干净的 Windows x64 上验证单平台的项目级插件包：直接带 exe，真实 stdio，两案隔离，重开，缺包；sidecar 留作后备 | 这是把「能不能做成插件」从推断变成事实的最短路径；直接跑 exe 比先做多平台启动器更容易找到问题 | 第 15 节全节 |
| 6 | 启动器只在一个包要带多个平台时才加 | 首包只有一个平台，启动器是多余的一层 | 第 15.4 节任务 2 |
| 7 | 阶段 2、6 区分候选、任务日期、已登记期限；短信先成候选；登记用来源编号去重；改期保留旧值 | 与张的规则不冲突，登记是办案动作 | 第 6 节；第 10 节 |
| 8 | 今日页把「没加载完」和「没有紧急事项」分开 | 把没加载显示成没事，会让律师漏期限 | 第 10.2 节任务 14 |
| 9 | 证据目录和合订本用同一份材料版本和页码映射；主张和证据的两种视图从同一份关系生成 | 避免两处各算各的、各维护各的 | 第 7.3 节任务 9、10 |
| 10 | 候选技能按产出分到各阶段；`skill.json` 的触发方式不随 Markdown 移植 | 技能跟着功能走，和 v2「内容跟着功能走」一致 | 第 9.3 节 |
| 11 | 阅读器的价值在样例：拿样例比已有抽取，只补真的漏认 | 引注抽取已按 AD-22 进了 Rust，不重写 | 第 9.3 节任务 11；第 15.4 节任务 12 |
| 12 | 每周合并记实际的 SHA、冲突原因、受影响入口、看过的运行行为；标签落在基线之前不回退 | 比只记「合并了哪个标签」有用 | 第 1.4 节 |
| 13 | 插件包的版本分开记：发行提交和包摘要、规则和语料版本、具体条文位置 | 三样东西变化的节奏不同 | 第 1.3 节 |
| 14 | 包的状态分已安装、待配置、已连接、实际查询成功 | 上游的导入检查本身就不验证连通 | 第 9.3 节任务 16；第 15.4 节任务 8 |
| 15 | 以后的发行只出 Windows x64 单包，附版本、摘要、合成案件、三步试用 | 工作量小，律师拿到就知道能做什么 | 第 3.6 节；第 16.1 节任务 9 |
| 16 | 手册沿用 `docs/user-guide-zh/`，收尾时逐页对应并列出隐藏页和动态页 | lawoss 的脚本也跳过动态页，不能承诺「新增页面都会报错」 | 第 16.1 节任务 6 |
| 17 | 开关、模型目录、OCR 不再建第二套 | 0B、1B 已交付 | 第 3.6 节 |
| 18 | 只有对来源和时间敏感的结果才固定输入 | 一般备注和只读查条不需要整套运行和回执 | 第 0 节 |
| 19 | 资源问题用一次可测量的操作回答，样机记时间、内存、进程数 | 目前没有任何实测数字 | 第 15.5 节 |
| 20 | 样本按出错的代价选；TS 和 Rust 的对照用来发现分歧，不是每次线上计算跑两套 | 两套同跑增加等待，对律师没有直接好处 | 第 15.3 节；第 15.4 节任务 9、12 |
| 21 | 公开目录、套餐、律所层记忆、独立市场等到有第二个使用方再排 | 现在只有我们自己一个使用方 | 第 1.3 节 |
| 22 | 新案不接续旧律迹的在途运行 | 确认策略的旧入口已退役，原地恢复不了 | 第 15.6 节；第 17 节 B 组 |

### 21.2 修改后采纳的结论

| # | Astra 的结论 | 改了什么 | 理由 |
|---|---|---|---|
| 1 | vault 的清单「无法容纳」现有字段 | 结论采纳，理由改写：清单其实有一个兜底的扩展字段，不是完全装不下；真正的理由是建案要空目录、自己分配编号、没有当事人等有类型的字段、锁和修订只在 Rust 里有效 | 抽查 `types.rs:67-100` 看到 `extra` 兜底字段 |
| 2 | 绑定和已有非空案夹的接入写成「阶段 1 后续」 | 约定写在第 4.7 节，实际任务放到阶段 10 任务 3 | 绑定只有引擎来了才用得上；阶段 1 已交付，不返工 |
| 3 | 插件仓库「有独立发布需求时再由张定」 | 采纳，并写明现在放哪里：资料源包放 LW 仓库，引擎包放老仓库现有分支；列为决定 9 | 计划要能直接派工，不能只写「以后再定」 |
| 4 | 阶段 5 先交一个可安装的来源导航和人工导入包 | 采纳，并定成一份内容两种装法：随包由技能安装器装入，打成 ZIP 可用上游导入器装 | 不维护两份内容，同时提前走通一次导入这条路 |
| 5 | 第 6 节第 1 条：阶段 5 就让律师「点一处引用立即看到条号、版本、原文，可标记并导出」 | 阶段 5 交带位置的结果表、标错和 Excel 导出；逐条点选的专用工作屏仍在阶段 10，但写明引擎没装时也能用 | 把整个工作屏搬到阶段 5 会让阶段 5 过大；结果表已经能让律师复核 |
| 6 | 第 6 节第 3 条：「律师确认放在会改变案件记录的位置」 | 改写成「律师的采纳、标记、登记是办案动作，直接留修订；不是放行条件」，写进第 0 节 | 「确认」容易被做成审批门槛，和张 12-04 的规定冲突 |
| 7 | AI 生成标识「不能一律承诺没有正文提示」，显式和隐式分别判断 | 采纳分别判断；默认做法定为只写隐式标识，正文不加可见标记，写进 B 组 | 适用范围是法律判断，本轮没有逐条核对；先给一个可以改的默认做法，不卡住阶段 4 |
| 8 | AI 生成标识「TS 与 Rust 各在本端写最终字节」 | 采纳；补一条：回读失败只注明，不拦交付；Excel 先不承诺 | 回读不能变成门槛；Excel 只是排期暂缓：网安标委实践指南第 6.1 节给出了 OOXML 的 AIGC 属性写法，附录 B.2 有 .xlsx 示例（2026-12-06 Codex 补正，张转达） |
| 9 | 合并上游时「守卫盯真的联网发送、更新源、应用标识和数据目录」 | 改成合并后的人工核对清单，不做成拦截提交的检查 | 开发期间只做 typecheck，不加新的检查关口 |
| 10 | 样机验收「未来由张在干净 Windows x64 安装版上看一次」 | 采纳，并把样机提前到第 3 周，拆成任务 1–4，另列张要提供的电脑 | 样机不依赖阶段 5，越早知道结果越好 |
| 11 | 法条查引「先保留现有实现，比过样本再决定 Rust 承担哪些」 | 采纳；对照做成数据脚本，由张决定何时运行 | 不能变成开发期间跑测试 |
| 12 | 证据部分「可看到来源失效」 | 做成显示「来源已变化」，不阻止导出 | 不设拦截 |

### 21.3 驳回的结论

| # | 结论 | 出处 | 理由 |
|---|---|---|---|
| 1 | 模型通道无权代律师采纳、修改或登记，必须是实际登录者本人操作 | Astra 第 3 节 | 这是一道拦截。v2 就允许律师说「写进日历」由助手登记。改为如实记录发起人，不拦 |
| 2 | 旧配置脚本里「必须是律师角色」的要求 | Astra 第 3 节提到的旧行为 | 不带进 Lexorder，同上 |
| 3 | 阶段 1 改成以引擎 vault 为准，引擎没到位时由 TS 按 vault 的格式先写 | Claude 综合复核建议 2 | 同意 Astra 的反对意见，理由见第 4.7 节 |
| 4 | 阶段 10 一律改成「出引擎插件」，带 `run.mjs` 启动器和来源哈希校验 | Claude 综合复核建议 4 | 插件方向采纳，但要先过样机，sidecar 留作后备；首包不带启动器；启动前的哈希校验第 1 轮审查已经去掉，不恢复 |
| 5 | 现在就建独立的插件仓库 | Claude 综合复核建议 1 | 只有一个使用方，先用现成的位置；建仓库要张授权 |
| 6 | 检索来源和七个技能都在阶段 5 做成插件 | Claude 综合复核建议 3 | 技能按产出分到各阶段；阶段 5 只出资料源包 |
| 7 | 上游文件每处改动写行尾标记、每次合并开同步分支、只合并发布标签 | 借鉴清单对 §1.3、§1.4 的建议 | 台账已经够用；不建分支是张的规则；只追标签跨度大 |
| 8 | 手册做到「上游新增页面没有对应页就报错」 | 借鉴清单和综合复核第 6 项 | lawoss 自己的脚本也跳过动态页，做不到这个承诺；改成逐页对应加明确列出没覆盖的页 |
| 9 | 把 AI 标识做成通用的写入后钩子并提给上游 | 借鉴清单 | 国内标识是法律业务内容，按第 0 节留在 fork 里 |

### 21.4 对 Claude 研究报告的事实更正

这些是 Astra 对研究报告的更正，不进计划，记在这里备查。除注明的以外，本轮没有逐条复核。

| # | 研究报告的说法 | 更正 |
|---|---|---|
| 1 | lawoss 改了 217 个上游文件，有 710 处标记 | 这是标记扫描的口径，没有核实，不能当作全部差异。按同路径文件内容比较，以 v0.3.9 为共同基线，有 661 个已有文件内容变了、7 个原路径消失、2,052 个新路径 |
| 2 | lawoss 三个月有 2,900 多个提交 | 2,900 条历史包含分叉之前的上游提交，不是三个月自己写的 |
| 3 | 2,900 个提交里没有一个以 PR 形式回馈上游 | 没有充分依据 |
| 4 | lawoss 只合并发布标签，所以越落越远、冲突多 | 因果关系没有充分依据。合并基点确实是 v0.3.9，和上游相差 14 个标签 |
| 5 | sunyifeisb-art/legalwork 现有 1,360 份 SKILL.md | 固定提交的全树里是 1,616 份，直接在 `skills/<id>/` 下的是 91 份。本轮复核数到 1,617 份和 91 份；1,360 这个数是统计时漏掉了中文路径 |
| 6 | lawoss 的 Markdown 标识可以照着做 | lawoss 把标识放在文件最后一行，按的是欧盟的规定；国内实践指南给的位置是文件头部。lawoss 的实现只覆盖一个新建文件的工具，不能说它实现了中国标准。本轮在 lawoss 文档里看到「最后一行」，属实 |
| 7 | AI 标识「三个项目都没有」 | 研究报告只按文件名搜过，没有搜代码内容，这个结论没有核实 |
| 8 | lawoss 的 24 个插件基本是「无状态查询」 | 24 个包里 16 个带 MCP（本轮数过，属实），其中有计算器和能建邮件草稿的工具，不能概括成全部是无状态查询 |
| 9 | 「只有律迹才有固定出处」；lawoss「只记录、不计算」期限 | lawoss 自己也核对原件、衍生文件、页码和引用片段；它有一个实验性的期限计算器，会按假日顺延并输出过程 |
| 10 | 用 lawoss 的 SlovLex 包推断「Rust 引擎大概率不需要 fork 代码注册」 | SlovLex 走的是兼容导入，lawoss 的品牌市场另有专门的加载器；两种推断都跳过了「宿主怎样拿到程序、怎样绑定当前案件」。包能带程序，绑定仍要 fork 代码 |
| 11 | 「移植前要先确认门槛已删除」 | 已经核对：策略门槛在 R21c 退役；剩下的是外部助手通道的工具限制和回旧工作台的链接 |
| 12 | 官方网站对程序访问「经常返回 403」 | 本轮没有核实各站的实时访问情况 |
| 13 | lawoss 的绿区约 1,350 个文件 | 固定树上是 1,348 个；它不代表黄区的修改数 |

### 21.5 本轮抽查核实了什么

- 上游 `dev@6169cb99`：`plugin-import-format.ts` 里本地命令不能含 `${`；`plugin-imports.ts` 里 `./` 开头的命令接到包目录、注入包目录的环境变量、上限 64 MiB 和 5,000 个文件；`plugin-import-checks.ts` 只检查程序是否存在。
- 老仓库 `lexorder/electron-main`：vault 建案要求空目录并自己分配案件编号；案卷清单的字段；`external_agent` 的工具名单、`run.create` 只收核引和时间线、`HUMAN_ACTION_REQUIRED` 的返回；策略判断直接返回允许；`profile.toml` 里 0.1.3 是 enabled、0.1.4 是 draft；旧插件 `.mcp.json` 的命令和配置占位符；`lexorder` 是可执行程序、`lexorder-mcp` 是库。
- `lexorder-lw` 的 `origin/main@c041d76`：案件资料和法域的 GET、PUT 接口，法条的取原文和核对接口都在 `routes/lexorder.ts`；手册已有第 1、2 页。
- lawoss `dev@777eb661` 和市场 `c0e38584`：AI 标识文档里 Markdown 是最后一行、依据是欧盟规定；SlovLex 的 `.mcp.json` 写的是 `node` 加 `scripts/run.mjs`；市场有 24 个包，其中 16 个带 `.mcp.json`。
- sunyifeisb-art/legalwork `c3b0dc6c`：SKILL.md 的数量。

### 21.6 没能核实的

- 网安标委实践指南里 DOCX、Markdown、PDF 的具体写法和字段名，GB 45438-2025 附录的字段名，《标识办法》各条对本应用的适用范围。计划里的位置取自 Astra 的引用，实现前要对照原文。
- draft 档案在加载规则时被拒的具体代码路径（只看了档案状态）。
- 上游导入规整后的 128 MiB、10,000 项上限；lawoss 品牌市场加载器的行为；兼容导入生成名字映射的细节。
- 引擎能不能只引用材料而不复制进案卷；老仓库有没有在途的旧运行记录。
- 干净的 Windows 电脑上引擎能否构建、启动、握手；包体会不会超限。这正是阶段 10 样机要回答的。
- 21.4 里的合并数字（661、7、2,052、1,348）。
- v3 新增的人日是估算，没有实测依据。
