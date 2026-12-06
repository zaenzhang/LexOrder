# lawoss 借鉴清单综合复核：对照律迹自身与国内参考项目

日期：2026-12-06。复核的是 `lawoss-borrow-list-20261206.md`。只读，没有改代码。

## 复核了哪些材料

- **我们自己**：
  - 老仓库 `zaenzhang/LexOrder` 的 `lexorder/electron-main` 分支：
    - Rust 引擎：`crates/lexorder-*` 共 30 个 crate，其中包括 `lexorder-mcp`、`lexorder-vault`、`lexorder-procedure`、`lexorder-jurisdiction`
    - 现有插件 `lexorder/plugins/lexorder-casework`
    - 法域档案 `lexorder/jurisdictions/cn-mainland`
  - Lexorder-lw 的阶段计划 v2。计划 v2 已经吸收了 CODEX_CN_GAP_ANALYSIS 和 FABLE 复核。那两份报告本身在 PC 上，这次没有重新打开。
- **国内参考**：
  - sunyifeisb-art/legalwork：现有 1,360 份 SKILL.md、court-sms、evidence-catalog、chinese_law_verifier，以及 Codex 的移植评估
  - wesky820/rmfy-case-reader：引注引擎
- **lawoss**：lawoss 主仓库和 lawoss-marketplace，同时对照 legalwork 上游 dev 6169cb99 的插件安装代码

## 总判断

张说得对：**插件库这个做法可以学，但我们比它走得更深。** lawoss 的 24 个插件基本是“无状态查询”，比如查法规、查登记、查判例，读完就走。我们的插件背后是一个**有状态的案件引擎**，有这些东西：

- 案卷存储 `lexorder-vault`：原件不可变，并带 SHA-256；还有固定出处、回执和请求日志
- 运行（run）和人审流程
- 法域档案：条文引注规则、案号规则、期限规则、法院名录

所以对 lawoss 的分工应该是：**学它的“分发层”，不学它的“内容层”。** 分发层包括插件目录仓库、套餐、固定提交号、来源哈希、各平台运行文件、用上游安装器安装、定期查更新。内容层由我们的引擎来做，比他们深。

## 逐项复核

### 1. 插件库：我们已经有了同格式的插件，差的是分发

**新发现：** 老仓库里已经有 `lexorder/plugins/lexorder-casework` v0.2.1，和 lawoss 是**同一种格式**：

- `.claude-plugin/plugin.json`、`.codex-plugin/plugin.json`、`.mcp.json`
- `goose-extension.json`、`codex-mcp.toml`、`workbuddy-mcp.json`
- `skills/cite-check`、`skills/chronology`，以及 `recipes/`

它背后是 `lexorder mcp` 这个 Rust stdio 服务，已经在 Codex CLI 和 Goose CLI 上做过真实的 stdio 验收（见插件 README）。这一点 lawoss 没有：他们只做到“查资料”，我们的插件能创建核引和时间线运行。

和 lawoss 比，我们缺的是三样分发上的东西：

| 问题 | 我们现在 | lawoss 的做法 | 建议 |
|---|---|---|---|
| 引擎文件从哪来 | `.mcp.json` 写 `"command": "lexorder"`，要求用户事先把引擎放进 PATH | 插件里自带运行文件，`.mcp.json` 写 `"command": "node", "args": ["scripts/run.mjs","mcp"], "cwd": "."`；`run.mjs` 先核对每个文件的 SHA-256，再启动 | 插件里按平台放引擎（先做 `bin/win-x64/lexorder.exe`），配一个 `scripts/run.mjs` 启动器，按平台挑选文件、核对哈希后启动 |
| 案卷配置 | `"args": ["mcp","--config","@LEXORDER_HOST_CONFIG@"]`，要先用 Python 脚本 `casework.py configure/prepare` 生成单个案件的配置，换案件后要重新生成、重新连接 | 不需要配置 | 改成由宿主自动给出：legalwork 每个工作区就是一个案件，启动时把工作区路径传给引擎。不能依赖 Python，Windows 律师电脑上一般没有 |
| 一个引擎管几个案件 | 一份配置只对应一个案件 | 无状态，不存在这个问题 | 引擎要支持“按打开的工作区各起一个”，或者一个进程管多个案件。lawoss 在 `engine-mcp-budget.ts` 里专门限制：只为打开的工作区启动 MCP，不要一次全部启动。我们照这个做 |

**更正我们计划里的一处判断。** 计划 §15.2 写的是：“可移植插件格式的本地 MCP 命令不允许带变量（`plugin-import-format.ts:33`），所以 Rust 引擎不能靠装一个插件接入，要由 fork 代码注册。”我核对了上游代码：

- 规则确实如此：`command` 里不能出现 `${`。
- 但 lawoss 绕开了这个限制，靠的是不用变量：`command` 写 `node`，参数里写相对路径，`cwd` 写 `.`，这几项都在上游允许的范围内。另外上游 `plugin-imports.ts:396` 启动时本来就会把 `CLAUDE_PLUGIN_ROOT` 等环境变量注入进程，启动器可以直接读取。
- lawoss 为了另一条安装路径（`cloud-plugins.ts`），还在上游文件里加了一个带 🟡 标记的小改动，把 `${CLAUDE_PLUGIN_ROOT}` 换成真实路径。

**结论：** Rust 引擎**可以作为插件接入**，大概率不需要 fork 代码另外注册。阶段 10 可以改成“出插件”，而不是“改安装包”。这一点要在 PC 上实际装一次确认，还有两件事要一起验：

- 上游运行的 Node 能不能直接调用；
- 技能名会被加上哈希前缀（`plugin-imports.ts:296`）。

**还有一个要张注意的冲突。** `lexorder-casework` 的 README 和 `lexorder-mcp` 的 README 里还写着一整套门槛：

- 服务商白名单（`allowedProviders`）；
- 未知厂商直接阻断（`provider_vendor_unknown`）；
- 所在地声明；
- 只有在律迹里才能做人审和出件（`HUMAN_ACTION_REQUIRED`）。

张 12-04 的规定是删掉所有门槛。后端的删除交给了 Codex R21c，我这次看的是分支最新的 README，没有核对代码里是否已经删干净。**移植成插件之前，要先确认这些门槛在引擎代码里已经去掉**，不然装进 legalwork 后会处处被拦。

**插件怎么分：**

- **引擎插件**（一个，Rust）：法规原文和核对、核引、期限计算、证据目录和页码合订本、时间线。这就是 `lexorder-casework` 的升级版。
- **资料源插件**（轻量，只有技能，或者带一个小 MCP）：国家法律法规数据库、人民法院案例库、中国裁判文书网、国家企业信用信息公示系统、12368 诉讼服务。这一类最像 lawoss 的插件。官方网站对程序访问经常返回 403，所以先做成“检索方法 + 打开官网 + 人工导入”的技能。
- **套餐：**“中国内地基础包”= 引擎插件 + 上面这些资料源。

**国内参考项目放在哪：**

- sunyifeisb-art/legalwork 的技能是它自定义的 `skill.json` 格式（用 promptPatterns 触发），不是 Claude 插件格式，不能直接装。Codex 评估里列的 7 个优先技能（evidence-catalog、court-sms、chinese_law_verifier 等），**说明部分改写成我们插件里的 SKILL.md，真正执行交给 Rust 引擎**。这和 Codex 评估的“B 方案”一致。
- rmfy-case-reader 的 `citations.js` 引注引擎，按之前的决定（AD-22）写进 Rust 的 `lexorder-jurisdiction`，随引擎插件一起发，不单独做插件。

### 2. 合并上游：原建议不变，补一条我们自己的经验

- 原建议保留：每周合并一次上游最新的发布标签；上游文件里写行尾标记；用台账记录注册点；配守卫脚本。
- 我们自己的经验：老仓库就是在 Goose 上 fork 的（`crates/goose-*` 和我们的 crate 放在同一个工作区），也碰到过同样的问题，所以阶段 10 才要“把对 Goose 的依赖切掉”。lawoss 和我们的老仓库说明了同一件事：**自己的代码越是写进上游的目录，以后越难合并。** 引擎作为独立插件，正是避开这个问题的办法。
- lawoss 每次合并会单独开一个分支 `sync/upstream-*`。张的规定是没有授权不建分支，所以我们照旧：先更新 `upstream` 分支，再合并进 main，不另开分支。

### 3. 案件文件夹与案件记忆：我们更深，只学“给人看的那一层”

- lawoss 的案件记忆（OKF）是放在案件文件夹里的 markdown 卡片，加上一套锁、快照和日志。
- 我们老仓库的 `lexorder-vault` 更严格：
  - 案件身份放在 `.lexorder/case.json`；
  - 原件不可变、带哈希；
  - 有固定出处 `SourcePin`；
  - 回执只追加、不修改；
  - 请求可以从日志恢复；
  - 内容按地址存储。
- **建议：**
  - 存储不学 OKF，用我们的 vault。
  - 学两件事：
    - 从 vault 生成律师能看的 `案件.md` 和 `_STATUS.md`，只读，相当于给人看的投影；
    - 记忆分三层，律所规则只有人能写。
  - OKF 里“主张—证据双向关联、自动校验”的做法，用到阶段 3 的证据目录上。这和 Codex 评估第 1 项的验收要求（同一份页码映射同时生成目录和 PDF）可以合在一起做。

**发现一个计划内部的不一致，需要定下来：**

- 计划阶段 1 用 TS 写案件信息，存到 `.legalwork/lexorder/matter-facts.json`；
- 阶段 10 的引擎有自己的 vault，存到 `.lexorder/case.json`。

这样一个案件会有**两套存储**。

**建议：** 以引擎的 vault 为准，TS 侧只读写引擎的接口；如果引擎还没有就位，就让 TS 先按 vault 的文件格式写，等引擎接上后直接接管。这一点要写进阶段 1。

### 4. 今日页：我们之前设计过，只补一处

- 我们老仓库的 Gallery 里已经有今日页和概览页（截图在 `/mnt/project-files/g8-today-overview/`），引擎契约 §17 里也有“来源分区、概览与今日”。
- 从 lawoss 补一处：**登记的期限、任务里的日期、助手建议但还没确认的期限，三样分开显示。** 法院短信（court-sms）解析出来的日期，先放进“待确认”。
- 不学 lawoss“期限规则要律师审核过才能用”的门槛。我们的 `cn-mainland/periods.toml` 和 `lexorder-procedure` 本来就会算期限，lawoss 只记录、不计算。

### 5. AI 生成内容标识：三个项目都没有，建议加

- 我们的老仓库、sunyifeisb-art/legalwork、rmfy-case-reader，**按文件名搜都没找到**相关实现，只搜了文件名，没有搜代码内容。
- 原建议不变：生成 docx 和 md 文件时，按 GB 45438-2025 在元数据里加隐式标识，放在阶段 4 统一的出件位置做。引擎插件导出的文件（`lexorder-export`）也要经过同一个写入点。

### 6. 用户手册、内测安装包、功能开关：原建议不变

- 手册：按页面对应关系写中文手册，上游新增页面而手册里没有对应页就报错。老仓库没有现成的中文手册可以直接搬。
- 安装包：先只做 Windows x64，这和我们之前 `claude/win-builds` 分支的交付方式一致。lawoss 那种“给律师看的版本说明 + 合成案件”的写法值得学。
- 功能开关：订阅、遥测改成在一个文件里统一隐藏，不删文件（阶段 0B）。

## 建议修改计划的地方

| 位置 | 改什么 |
|---|---|
| §1.3 fork 代码放在哪里 | 增加“插件仓库”一行：引擎插件和资料源插件放在单独的仓库里，用上游安装器安装 |
| 阶段 1 | 案件信息以引擎 vault 为准，不另建 `matter-facts.json` 存储；法条查引交给引擎插件 |
| 阶段 5 | 检索来源做成资料源插件；sunyifeisb 的 7 个技能改写成插件里的 SKILL.md |
| 阶段 10 | 从“装进安装包 + fork 代码注册”改成“出引擎插件”：按平台的引擎文件 + `run.mjs` 启动器 + 来源哈希 + 宿主自动给出工作区路径；先在 PC 上试装一次验证；移植前确认引擎里的门槛已经删除 |
| 阶段 4 | 新增 AI 生成内容隐式标识 |
| 阶段 2 / 6 | 今日页把期限分成三类；短信解析出的日期先放进“待确认” |

## 来源

- 老仓库：`zaenzhang/LexOrder` 分支 `lexorder/electron-main`，`lexorder/plugins/lexorder-casework/`、`crates/lexorder-mcp/README.md`、`crates/lexorder-vault/README.md`、`lexorder/jurisdictions/cn-mainland/`
- legalwork 上游：`apps/server/src/plugin-import-format.ts`、`plugin-imports.ts:396`、`cloud-plugins.ts`
- lawoss-marketplace：`plugins/slovlex/.mcp.json`、`plugins/slovlex/scripts/run.mjs`
- sunyifeisb-art/legalwork：`skills/court-sms/skill.json`、`skills/evidence-catalog/SKILL.md`
- 之前的评估：`/mnt/project-files/research/legalwork-integration-eval.md`、`reference-projects.md`
