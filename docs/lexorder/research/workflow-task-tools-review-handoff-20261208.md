# 任务、工作流、Skills、审阅提示词与工具集：未结事项审查交接

12 月 8 日合审后，R1–R8 的实施归属、依赖和验收场景已纳入[体验版修复执行计划](../plan/TRIAL-UX-REPAIR-20261208.md)。下文记录交接时的源码状态。

日期：2026-12-08。用途：按 Zhang 要求，把最近几轮尚未完成的事项交给其他 agent 继续综合审查。本文是事实、候选问题与验收边界的交接，**不是最终审查通过结论，也不是删除工具集的实施授权**。

## 1. 审查基线与工作区边界

- 当前目录：`D:\Projects\Lexorder-lw`，在原 `main` 工作区工作。
- 上游对照：本地 `upstream/dev = a2e869df9d8f5541456e096b517625d1f7d478f3`；原方案另对照 `main@18cb5a17`。没有在本轮联网更新远端，因此不是“最新远端已复核”的声明。
- 当前 HEAD：`306bc808 fix(home): merge starter cards into a three-card carousel`。此前 A/B/C 相关提交包括 `e3e5819d`、`5d7fd73f`、`15878fc0`、`0b3395f5`、`ac53c906`。既有实施记录以原验收文档为准，不因这次定位审查重新判定全部完成或全部失败。
- **本轮中文试用反馈的大部分源码仍未提交，必须同时审查当前工作区差异，不能只看 HEAD。** 目录中也有他人既有修改。`sidebar`、`session-route`、back-office、i18n、共享类型、手册等接点存在交叠；先逐块核对，勿整文件覆盖、回滚、清空或把全部差异一起提交。
- 用户已要求优先落文档交接。本次综合审查停在取证与交接，不继续实施新的架构收敛。原方案 D 不自动纳入。
- 本机未运行 cargo、未推送、未打安装包、未真实外发。测试只用合成材料；图片与记录留在私有临时目录，不纳入此文档、仓库或共享媒体。

先读：[AGENTS.md](../../../AGENTS.md)、[设计系统](../../design-system.md)、[接点登记](../registration-points.md)、[既有验收](../acceptance/ACCEPTANCE-20261207.md)、[原地区切换方案及执行单](jurisdiction-switch-20261207.md)。原方案文档由规划方继续维护；不要把本交接中的建议直接写成已批准决策。

## 2. 最近几轮用户要求，后者优先

1. 中文工作流、法域切换、五步演练需要可试用；通过正常命令行启动开发版。
2. 所指法律数据库接入只要 MCP，不要浏览器登录；北大法宝、威科、元典核对官方接入。钉钉等使用官方品牌资源。
3. 工作流页三个标签右边放法域选择，审查真实内容后区分 **通用 / 中国大陆特殊 / 其他具体法域特殊**。不是按语言或任意业务标题分类。
4. 用户明确拒绝新增“审阅与尽职调查／知识库与使用帮助／工时与计费”等业务分组，以及独立“中文办案工作流（可选）”区域。保留原列表。
5. **法域分类不得隐藏。所有支持的分类保留，暂无内容显示 0。** 曾经隐藏空项的实现已撤回，不能再以“空分类不好看”为由隐藏。
6. 审查内容要考虑实际数据、关键词及法律依赖；涉及审查的请求和文稿应明确真实法域，不能只改标签。
7. 项目模板汉化；应用操作名称用“本应用操作”；恢复原蓝花品牌资源，去掉替换的 L 图标。WPS 放在 Office / WPS 设置入口；解释 SystemOne 的实际用途。
8. “通用任务”与“从这里开始”合并，宽布局一行三个。已提交 `306bc808`，不是本次待决定的工具集架构改造。
9. 用户继续质疑工作流与工具集重叠，询问是否全部移除工具集、只采用任务工作流；随后要求结合上游作综合审查，并先把未结项写成文档交给其他 agent。

**交接后的定位更新（12 月 8 日）。** 已移植的 Gallery 通过项目工具卡直接打开本案独立工作页，按用途归类，保留原始工作屏的证据对照和人工判断。表格审阅复用上游同一项目页。任务用于交给助手处理一次具体工作；干净安装默认展示上游四个流程，主例使用尽职调查。时间线和核引也可由律师选择安装为工作流，后续单独验其已选装或自建的场景。原交接提出的“移除独立目录”选项已由此修订。正式接入与逐项迁移验收仍需分别处理。[更新后的定位、原件对照与方案](jurisdiction-switch-20261207.md#workflow-tools-joint-review)

## 3. 上游的实际分层与我们新增工具集的作用

| 对象 | 上游明确职责／源码事实 | 当前应保留的边界 |
| --- | --- | --- |
| 任务 | 跟踪一次具体工作；准备附件、启动会话或工作流、保存运行关联 | 任务状态与某次助手运行、人工完成判断分开 |
| 工作流 | 可复用的完整操作过程，附指令、模板与文件；技术上是标记为 workflow 的普通 SKILL | 库负责创建、编辑、安装与共享；执行发生在具体会话／任务运行 |
| Skills | 助手在相关时加载的辅助能力，与工作流共用发现和安装机制 | 技能说明本身不授予凭据、文件权限，也不代表服务已连接 |
| 审阅提示词 | 有类型、选项、版本的问题／问题集，由原生审阅执行器消费 | 问题库、已保存审阅、逐格结果和证据校验分别有实际数据归属 |
| 工具集六卡 | 上游没有这组业务目录；我们新增的选案、直接开原生面板、打开文件与返回动作 | 不是新的 workflow 执行器，也不是 MCP 或 Skills 的另一种安装方式 |

上游证据固定在 `a2e869df`：

- `docs/user-guide/skills-workflows.md:7,9`：明确区分工作流、技能、连接和任务。
- `apps/server/src/skills.ts:88`：说明 workflows 是面向用户的 skills；`apps/app/src/react-app/domains/settings/pages/skills-view.tsx:205` 说明两页过滤同一份 skill 列表。
- `apps/server/src/opencode-plugins/legalwork-skill-tools.ts:219`：同一创建机制区分完整操作过程与辅助能力。
- `docs/tabular-review.md:95–97`：`author-review-prompts` 不是用户工作流；新建 tabular workflow 已退役，问题集进入原生审阅库。
- `apps/server/resources/core-opencode/skills/author-review-prompts/SKILL.md:8,14`：问题保存为结构化条目，不能仅写成 SKILL／workflow。

“复用一套机制降低重复实现”是从源码推得的好处，**不是已找到的上游作者动机陈述**。不要把推断写成官方理由。

当前实际调用：

- 六卡：`case-tool-cards → requestCaseTool → CaseToolsController → 原领域面板`，不加载 `SKILL.md`。见 [动作定义](../../../apps/app/src/lexorder/case-tools.ts#L5)、[面板挂载](../../../apps/app/src/lexorder/case-tools-controller.tsx#L133)。
- 已装工作流库行：`openWorkflow → readSkill → 编辑器`；可选行先只读预览、显式安装。库中点行不等于立即运行。见 [WorkflowsView](../../../apps/app/src/react-app/domains/settings/pages/workflows-view.tsx#L175)。
- 任务启动前，律师在库中保存可复用的流程说明、模板和范例。已有工作流可以直接启动。本案目的、附件和约束来自这次任务，已关联项目则沿用其目录。选好流程后，应用准备附件、创建运行会话、传入已设的个人默认模型、发送调用所选流程的首条消息，并记录任务与会话的关联。启动器没有单独的助手或模型选择器。助手可按流程在会话中补问缺失事实，原生表格审阅仍按自己的模式和模型运行。[流程定义](../../user-guide/skills-workflows.md#L12) · [启动选择](../../../apps/app/src/react-app/domains/tasks/start-workflow-dialog.tsx#L147) · [模型传入](../../../apps/app/src/react-app/domains/tasks/tasks-pane.tsx#L393) · [创建和派发会话](../../../apps/app/src/react-app/domains/tasks/start-workflow.ts#L141)

工具集原目的，是让已有的原生业务面板可直接到达，并统一案件和返回路径。它没有解决“可复用流程库”，但与工作流同名展示后产生了新的入口理解成本。

## 4. 未结问题与后续审查顺序

这里的 **P1 前置条件** 指“采用只保留任务工作流的收敛方案之前必须解决”，不表示已证实现有数据损坏。P2 为已确认的可核查性缺口或产品冲突。

| ID／级别 | 现象、证据与影响 | 待审结论／最小验收 |
| --- | --- | --- |
| R1 · 定位已纳入预览，正式接入待验 | 时间线工具与工作流可以处理同案的事件；任务需要保留运行关联。普通核引与核引工作台均依赖案件及会话，实际使用的输入、存储和历史读取契约有差异。 | 项目工具目录直达内置工作页，原生表格审阅复用既有项目页。任务工作流按需启动。验目录、首页、任务三条路径的原案、原产物与返回；核引另验普通报告历史、工作台当前结果和输入版本。 |
| R2 · P1 迁移前置条件 | `TaskDetail` 当前主要是启动工作流／会话与打开运行记录；任务关联保存 task/session/workspace/kind/workflowName，六项 native 面板不是同一套任务动作。`CaseToolContext` 没有持久的任务运行产物绑定。 | 逐项决定 native 动作怎样从任务抵达；是否必须创建任务；怎样保存本次文件、报告、日历回执及版本。连续两次运行、关闭重开后，须能回到各自实际产物，不能以“本案最新文件”替代。见 [TaskDetail:214](../../../apps/app/src/react-app/domains/tasks/task-detail.tsx#L214)、[运行列表:826](../../../apps/app/src/react-app/domains/tasks/task-detail.tsx#L826)、[关联结构](../../../apps/app/src/react-app/domains/tasks/task-session-association.ts#L3)。 |
| R3 · P1 核引能力等价前置条件 | 原生面板能传 `project_file + expectedSha256`；`lexorder_cite_check` 的 `CiteCheckToolInputSchema` 实际只有文字／日期，调用时固定提交 `kind:"text"`。工作流不能据此声称服务器读取并核验了同一个保存文件。 | 审查是否扩展原工具契约，或由任务直接调用原 native 动作。保留文本、服务器保存版、Office/WPS 显式读取正文三种来源区别。哈希变更、旧报告重开、未保存宿主缓冲分别验。见 [共享 schema:25](../../../packages/types/src/lexorder-cite-check.ts#L25)、[工具:481](../../../apps/server/src/opencode-plugins/lexorder-tools.ts#L481)、[面板入口:143](../../../apps/app/src/lexorder/case-tools-controller.tsx#L143)。这不等于现有文字报告已被证明错误。 |
| R4 · P2 已确认，未修 | 新法域快照已进入审阅执行、逐结果保存与导出，但标准结果读取 `result-query-pages.ts:54,67,84` 没有投影 `result.legalContext`；格子详情也没有展示。普通聊天可能读到当前案件提醒，再读取旧结果而看不到旧范围。 | 用 DE/CN 两轮局部重跑合成结果，查询 `view:"evidence"`，核对每格实际快照可读；与导出 `executionContexts/contextIndex` 一致。建议只补只读 provenance／contextRef 和现有详情，不自动标 stale、重算或回写案件。也核对 libraryId/libraryVersion 的读取投影。见 [结果分页](../../../apps/server/src/reviews/result-query-pages.ts#L54)、[格子详情](../../../apps/app/src/react-app/domains/reviews/review-grid.tsx#L145)。 |
| R5 · 内容实质审查未完成 | 已按原件正文核对通用与特定法域，但不等于对每个问题、法条版本与法律结论做了法律有效性验收。六套内地问题集引用中国法规，仍是草稿。 | 按问题逐项审关键词、判断标准、适用法／程序／日期／来源、缺失事实和“只提取原文”边界。不能把某条合同选择法、injunction、privilege 等词直接当本案法域。不得为填满分类而改原件标签或造能力。 |
| R6 · 法域链路部分已修，余项待审 | 本案法院地／准据法／比较法／法律基准日，内容适用声明，文档原文中的选择法，是三种不同数据。表格式 worker 原来跳过普通提醒，现已在启动时捕获独立快照。 | 沿“选问题→实际 LLM/JEV 输入→保存→读取→最终文稿”复核；保持动态值进用户输入／JEV state，不改固定 system。确认法律判断缺程序、规则版本、触发事实时保留待确认，机械提取可继续。R4 尚未补齐。 |
| R7 · 原生能力、权限与五步演练覆盖未完成 | 六卡部分操作不需要助手模型，脱敏和短信存在人工取舍／确认。通用路由权限已核实，独立路由及所有只读按钮未逐项审完。五步演练和文件返回仍依赖现有动作控制器。 | 删除独立入口前核对帮助／演练／会话菜单／文件动作的可达性、焦点和返回。模型、OCR、权限、安装状态分别验；不把每个 native 操作强制变成一次模型对话。保留人工确认及用户显式停用。 |
| R8 · 真实服务与宿主条件验收未完成 | 官方 MCP 预设、WPS 设置、SystemOne 说明等已实现本地链路，但没有真实授权检索、WPS 宿主连接或真实模型全流程证据。 | 不把“预设存在／默认／资源已部署／服务监听／已安装”写成已连接或业务完成。真实服务按原授权另验，不为审查发出真实邮件、IM 待办或日历同步。 |

<a id="review-native-small-report-20261208"></a>

### R4 · 四格界面复验与无 corpus 小案原生报告准备（2026-12-08）

执行者：`sol_catalog`。四格验收在独立临时端口挂载生产 `ReviewGrid`、`ReviewCellDetail` 和 `ReviewSourcePanel`，通过只读本地 HTTP 运输调用真实结果分页、来源页和报告数据函数。输入提取自 `report-data.test.ts` 的 `fixture(4)`（当时文件 SHA-256 `86ad68bb186cf81b482f02323b797b1c018f9a6d2a174c32b76d253d552494f6`），设置 DE/v1、CN/v2、版本已知但法域未记录、尚未执行四态，再补合成两页 PDF 验证出处。四格逐项打开及原生前后文档导航通过：德国旧格保留 v1 和旧问题，内地格显示 v2、内地及独立法律截至日；缺快照格保留 v2，四项法域字段均为“未记录”；未执行格仅等待，无生成方式、版本或答案来源。来源页真实渲染并高亮，DE 第 1 页→相关第 2 页→返回引文、CN 引文第 2 页通过。临时分页 inspector 读取真实 `ReviewResultQueries` 的 22 页、43 条记录，原因各 8 块／22,500 UTF-16 字符、问题各 3 块／6,424 或 6,426 字符，偏移连续、完整重组且没有拆开代理对；保留三份历史 provenance，未执行格只有 answer。**分页 inspector 与报告文本展示是临时运输检查，原生表格不消费这些文本块；这不签收模型推断、局部重跑写入、正式 Word 或安装版。** 无媒体加入仓库。

真实小案暴露了额外接点：仅 LLM、两份 PDF 没有 SystemOne corpus job，而原 `legalwork_review_report_prepare` 强制要求 `evidenceIndexes`。现在仍用该工具，省略索引时读取本案已保存审阅，并通过只读 `POST /workspace/:id/reviews/report-evidence` 校验修订、文档归属、当前文件 SHA 和逐格已存页码引文；同一来源只读取／散列一次，PDF 只抽已引页，OCR 只读已保存准备与区域，不渲染页面、不重识别、不新推断。按文档／格子单次建立索引，避免为前置校验先组一次完整报告；原 corpus 分支不进入此路径。原生证据保存当时 review/revision/column/completedAt/citation 索引，并以内容摘要命名，旧包所引证据不会被下一次准备覆盖。原问题、版本、法域、未决格及按案总数仍由原报告组包负责。

应用内调用：`legalwork_review_report_prepare({ reviewIds: [已保存审阅ID], templateFields: "reports/dd-report-data/template-fields.json", outputPrefix: "reports/dd-report-data" })`。按返回的 `classFiles` 修改原生 `draft.json`；加载 `docx-edit` 和本次工作流的实际路径，执行 `report-from-reviews.py --project "<projectRoot>" --support-root "<supportRoot>" --packet reports/dd-report-data/packet.json --data reports/dd-report-data/draft.json --template "<workflow>/resources/DD-Report-Template.docx" --out reports/DD-Report.docx`。报告包／证据／输出只读写实际 contentRoot；`.legalwork`／`.opencode` 原件只从 engine/supportRoot 取，路径与原生包不一致、原件变化或同名内容目录副本不能代替冻结原件。最终校验重新检查 SHA 与原句，不把出件当专业法律结论。集成负责人的同一真实尽调会话、最终 Word 全篇及实际回任务产物由其继续签收。

定向回归：`node scripts/ci/run-tests.mjs server src/reviews/report-evidence.test.ts src/opencode-plugins/legalwork-review-tools.test.ts src/reviews/report-data.test.ts`；覆盖仅 GPT 两份真实合成 PDF、两问题、冻结原件、复用来源、已保存 OCR、错误引文／页码／旧 SHA、修订变化、跨案及原 corpus 分支。捆绑 Python 的 `scripts/test-report-from-reviews.py`（19 项）和 `scripts/test-report-evidence.py`（7 项）通过，含从 engine cwd 用分离的 content/supportRoot 出件、错误根拒绝、冻结原件变化且存在同名内容副本仍拒绝。HTTP routes 的 Windows `EBUSY` 已在本套件生命周期修复。HEAD 原有用例同样在 69 个断言后失败，并非新增报告请求导致。真实 SQLite 开关跟踪及 Win32 DELETE 探针定位到 fixture 的 `runtime.sqlite`（共享冲突 32）：服务停止后仍有进程级配置／组织策略／助手与计划任务连接，以及绕过通用入口的 Eigenwelt 账户缓存。目标测试仅跟踪其精确数据库路径的真实连接，停止服务后调用现有三项缓存关闭器并关闭剩余连接，恢复 spy／环境，清空临时返回值后由 GC 完成 Bun SQLite `close_v2` 延迟语句释放，再删除本次 fixture。不改生产查询、不重试删除、不清理已保留诊断目录。独立 HTTP 用例 74 个断言通过；与上述三套核心回归合跑为 47 项／320 断言通过，外置跟踪显示无未关闭连接、无 DELETE 占用。

<a id="current-seed-localization-20261208"></a>

### ① · 当前发布原件的工作流显示复验（2026-12-08）

执行者：`sol_catalog`。集成负责人在真实 Electron 的「任务详情→再次运行→启动工作流」发现四项计数正确，但当前尽调显示英文。定位到本批小案报告说明更新了原件正文，实际服务与桌面元数据的指纹变为 `39bc32f9ee10155e8fd524e04964a9396dd2a21e74e72b90580dec0da860b98d`，旧声明仅覆盖已核对的 `4def…`／`3f4f…`。当前新原件已补入声明，两个旧版继续保留；当前 docx-edit 和两份帮助路由也补录已复核的新指纹。显示仍以已审核正文为依据，不按名称猜测；H1、说明或正文被用户修改后，保留其实际文本，不覆盖其标题与说明。

回归直接读取当前四份发布 SKILL，验证桌面原生解析器给出的标题／说明／指纹（含 CRLF）与已审核记录一致；真实 `ensureBundledWorkflows → listSkillsInDir → WorkflowsView / StartWorkflowDialog` 验证四项中文、选中尽调的中文说明，以及「开始」仍传原执行 ID。另验三语标签、自建同名、修改 H1／正文和先前两版尽调。应用 6 项／123 断言、服务端当前 27 原件覆盖在内的 5 项／114 断言、桌面 Node 解析器 3 项均通过，应用／服务端类型检查通过。集成负责人随后在真实 Electron 重新展开并选择尽调，确认四项中文、尽调中文说明和通用法域正确。本次未占用其 UI 端口。

<a id="content-question-source-check-20261208"></a>

### R5/R6 · 问题集、引据与法域标签事实复核（2026-12-08）

执行者：`sol_catalog`。本次逐题读取六份 `v1.0.1` 原件的 63 个问题及 151 条引据记录，核对命题形式、引据条号与主题、标注的公布／修订版和施行日；另读取五个原件所指的官方全文页面，按条号定位全部 94 个去重后的“法规＋条号”。**这次完成的是原文摘录边界与引据事实复核，六份仍为 `draft`；没有完成律师对个案适用、法律结论和完整覆盖的专业签收，也未用真实模型逐题运行 63 个答案。** 本次没有修改题库、原件取得日期或草稿状态。

| 原件 | 问题数 | 引据记录数（含重复） | LF 归一化 SHA-256 |
| --- | ---: | ---: | --- |
| [数据处理条款](../../../apps/server/resources/lexorder/review-packs/data-processing.json) | 12 | 37 | `528cdefec32ffe763e9b237e09a7355dbcb5672a7e212ae3475f3454930c1175` |
| [劳动合同](../../../apps/server/resources/lexorder/review-packs/employment-contract.json) | 10 | 24 | `31b4252a258cdc10bfaee647d8fd76d86aedca23e000ae4fe19865d6b58e6795` |
| [股权转让](../../../apps/server/resources/lexorder/review-packs/equity-transfer.json) | 10 | 18 | `69206bb014b0bdc0c12c000a369b18bb804f30132ff99b81f1c5a575ac5feb02` |
| [租赁](../../../apps/server/resources/lexorder/review-packs/lease.json) | 11 | 21 | `a78da069c5a088468236ac7a5a29c54a91644ca8c4b9a43e37e8c22c6f490b3c` |
| [借款与担保](../../../apps/server/resources/lexorder/review-packs/loan-and-security.json) | 10 | 32 | `910f845208c4ee3d5690031eac269222799c051597c741c1b93ddfeeb9fe2b92` |
| [买卖合同](../../../apps/server/resources/lexorder/review-packs/sales-contract.json) | 10 | 19 | `0691e16802f077e661410e810547091b7c6f6fe09deada648055509f245db31b` |
| 合计 | 63 | 151 | 同一法规条号在多题重复引用，不能当作 151 个独立法律依据 |

以下官方页面于 **2026-12-08** 重新在线读取。原件 `retrievedDate` 为 2026-12-06，保留其历史记录；本次日期不回写为原件取得日期。94 个条号均能在相应全文中定位，未发现缺号或问题与引据主题明显错配。该结果不证明这些条文足以支持某个具体法律结论。

| 官方全文／来源 | 所核公布或修订版 | 该版施行日 | 本批引用条号数／记录数 |
| --- | --- | --- | ---: |
| [个人信息保护法 · 中国网信网（来源：中国人大网）](https://www.cac.gov.cn/2021-08/20/c_1631050028355286.htm) | 2021-08-20 通过本 | 2021-11-01 | 19／31 |
| [网络数据安全管理条例 · 国家行政法规库](https://xzfg.moj.gov.cn/front/law/detail?LawID=1734) | 国务院令第 790 号，2024-09-24 公布 | 2025-01-01 | 3／6 |
| [劳动合同法 · 国家税务总局政策法规库](https://fgk.chinatax.gov.cn/zcfgk/c100009/c5193025/content.html) | 2012-12-28 修正本 | 2013-07-01（该修正决定施行日） | 18／24 |
| [民法典全文 · 工信部天津市通信管理局](https://tjca.miit.gov.cn/zwgk/zcwj/flfg/art/2020/art_20cf1a2e1b854924b5caa744c8045d1f.html) | 2020-05-28 通过本 | 2021-01-01 | 50／79 |
| [公司法 · 国家税务总局政策法规库](https://fgk.chinatax.gov.cn/zcfgk/c100009/c5233383/content.html) | 2023-12-29 修订本 | 2024-07-01 | 4／11 |

劳动合同法的施行日另以[北京市政府所载主席令第 73 号及修改决定](https://www.beijing.gov.cn/zhengce/zhengcefagui/qtwj/201307/t20130701_780700.html)交叉核对。这里记录的是所选 **2012 修正版本** 的施行日，不是声称全部被引条文均在 2013 年首次生效。

63 题均询问“文件写明什么／摘录什么”，未要求模型仅凭缺项断言违法、无效或合规。`data-scope` 明确按文件原有标识摘录敏感个人信息和重要数据；`purpose-and-basis` 提取文件所列依据，不代替合法性判断。安装投影继续要求引用文件原句，并区分完整文件未找到、文件原文支持的不适用、文字含混／冲突／识别不全；法条引据供人工复核，不能替代材料证据。[实际问题及说明投影](../../../apps/server/src/lexorder/review-pack-catalog.ts)

仍待律师专业签收的具体边界：

| 题目／范围 | 事实复核能确认的内容 | 不能据此签收的结论 |
| --- | --- | --- |
| `equity-transfer/unpaid-capital` | 引公司法第 88 条；问题只摘录未缴出资的分担约定 | 应先核转让发生日等事实。[最高法 2024-12-24 批复](https://www.court.gov.cn/zixun/xiangqing/450831.html)明确第 88 条第一款不溯及 2024-07-01 之前的相关转让，不能把新法默认套给旧交易 |
| `employment-contract/non-compete` | 引劳动合同法第 23、24 条，提取范围、地域、期限、补偿及违约金 | 竞业限制效力还涉及知悉／接触保密事项等事实；[劳动争议司法解释（二）](https://www.court.gov.cn/fabu/xiangqing/472691.html)自 2025-09-01 起施行，题目没有覆盖完整效力判断 |
| `data-processing/cross-border` | 引个人信息保护法第 38、39 条，提取所列出境安排 | 是否须安全评估、标准合同或认证还需核主体、人数、数据类别及[2024 年跨境流动规定](https://www.cac.gov.cn/2024-03/22/c_1712776611775634.htm)等适用条件，不能从合同文字直接推断全部合规 |
| 借款、担保、租赁、买卖各题 | 引据主题与所问合同事项相符 | 利率上限、保证期间、解除／违约责任、房屋或特殊交易规则等实际适用和计算，仍需具体事实、基准日、适用法及相关解释；本题库不是完整法律意见 |

**19 个法域标签单独核对。** `CONTENT_JURISDICTION_OPTIONS` 中 19 个具体选项有完整且互不重复的中／英／德显示名，`DE` 与 `US-DE`、`GB` 与 `GB-EW` 分开；内容目录的中国香港标签没有“占位”后缀。全部／通用／未标注另列，零项法域仍可选择；多法域内容在每个明确声明范围各计一次，总数按实际资源身份去重。选择中国内地不隐式包含通用。**19 个分类选项不等于已安装了 19 地区内容，更不证明当地法律覆盖。** 来源仍为作者声明或已审原件的正文指纹；律师改稿后的显式声明优先，不按语言或相似名称补法域。[标签与声明](../../../packages/types/src/content-applicability.ts) · [三语显示与筛选](../../../apps/app/src/lexorder/library-applicability.tsx) · [标签回归](../../../apps/app/tests/library-scope-filter.test.tsx)

可复验的工程检查如下；这些命令验证清单、分类、显式安装与版本关联，不替代上述专业签收：

```powershell
node scripts/ci/run-tests.mjs app tests/library-scope-filter.test.tsx tests/content-library-availability.test.tsx tests/review-library-applicability.test.tsx tests/workflow-library-return.test.tsx
node scripts/ci/run-tests.mjs server src/content-applicability.test.ts src/lexorder/review-packs.test.ts
```

本次结果：App 13 测／239 断言、Server 10 测／156 断言通过。清单数量可直接从六份 JSON 的 `columns`、`columns[].citations` 复算；去重键为 `citation.law + citation.article`。官方页面需按原件中每条 `citations[].article` 重查，不以 HTTP 可访问代替条文核对。

## 5. 六个原生面板不能直接等同于六条工作流

默认安装的四条是尽调、知识库、账单模板和工时建议。进入任务启动器时，按实际已安装列表与当前筛选显示。首次体验用未选装的库，走「任务 → 启动工作流 → 尽职调查」：读取本次任务和材料，确认关键缺项，按资料类别做原生表格审阅，保存有来源的报告，再从本次会话返回原任务。时间线和核引是律迹另供选装的两条流程，直接办案工具始终按本案权限提供。此前“六项”的证据来自已选装这两条的库。后续只以这个状态验已选装兼容、旧会话与产物重开；自建工作流以律师保存的实际名称和内容启动。[尽调原始步骤](../../../apps/server/resources/core-opencode/skills/workflow-assistant-due-diligence/SKILL.md) · [合审与复现结论](jurisdiction-switch-20261207.md#workflow-tools-joint-review) · [默认安装逻辑](../../../apps/server/src/bundled-workflows.ts#L25)

**本轮截图补正。** 普通工作流库曾把未选装的“生成事实时间线”“核对文书引文”及合成选装示例渲染成库内行，并计入搜索及法域结果。任务启动器已经读取可运行项，两个入口的基数不同。正式客户端的“全部”来源也额外挂载了律迹随包目录。提案将各入口的可运行列表统一为同一库范围内的已安装和已保存自建项，保留上游原有的添加、导入及团队权限。可选原件通过「内容库 → 工作流 → 添加工作流 → 随包目录」显式查看，选中一项再点「添加」。新建从同一菜单进入「新建工作流」，填写名称和描述后点「创建」。回归从干净库四项开始，核对零结果、取消返回、只装一项后的实际标题和数量、从任务返回原范围和选择。另走项目「办案工具」两张卡，确认它们始终直接打开工作页。[正式库挂载](../../../apps/app/src/react-app/domains/settings/pages/workflows-view.tsx#L216) · [任务加载来源](../../../apps/app/src/react-app/domains/tasks/start-workflow-dialog.tsx#L118) · [合审验收条件](jurisdiction-switch-20261207.md#workflow-tools-joint-review)

| 面板 | 已知操作与产物 | 模型／人工边界及审查缺口 | 源码证据 |
| --- | --- | --- | --- |
| 证据目录 | 保存清单修订，导出 Word／Excel／PDF 合订本 | UI 直接保存和导出，导出先保存当前编辑；转换／OCR 完整链待审 | `lexorder/evidence/evidence-panel.tsx:148,339` |
| 事实时间线 | 提取候选，逐条采用／排除／恢复待取舍，导出 Word | 面板明确不调用语言模型；扫描件可能使用当前远程 OCR；已采用导出与草稿有区别 | `lexorder/chronology/chronology-panel.tsx:87,203,247` |
| 材料脱敏 | 预览，统一代称，生成副本／还原副本 | 案件名单与规则可用，模型补充可选；先预览和选择；保留映射时仍能还原 | `lexorder/redaction/redaction-preview.tsx:292,336,430` |
| 起草法律文书 | 模板、版式、字段生成本案草稿，返回路径和 SHA | 直接生成 API 不等于模型写作；相同输入复用 draftId；生成成功和打开失败分开 | `lexorder/drafting/template-picker.tsx:164,231` |
| 引文核对 | 按真实会话保存报告、历史、标记与导出 | 保存版／显式宿主正文有来源区别；与工作流文字契约存在 R3 缺口；核对服务完整模型边界待审 | `lexorder/cite-check/cite-check-panel.tsx:372,388` |
| 法院短信 | 解析、归案、候选复核、登记日历；另可打开助手 | 日期缺失／候选过时不能登记；跨案助手有确认；助手与原生登记不是同一动作 | `lexorder/sms/sms-inbox.tsx:136,166,234` |

以上路径均相对 `apps/app/src/`。权限参考 `apps/server/src/routes/lexorder.ts:332`：通用 wrapper 的 GET 要求 viewer，写入要求 collaborator 并检查只读；这不能替代核引、时间线、短信独立路由的逐项审查。

运行级归属还需审查的输入／输出至少包括：任务 ID、运行／会话 ID、案件与真实服务端范围、输入路径及保存版、问题版本、执行法域快照、实际输出文件／SHA、报告 ID、日历登记回执、失败与取消状态。**这些是核对清单，不是已批准新增一套全局 run 表或工作流引擎的 schema。** 优先核查现有任务关联、领域 store 和 artifact 链能否承担。

## 6. 已修代码及待复核状态，避免重复实施

### 法域分类与内容

- 已撤回业务分组、中文专属区、诊断“内容总数／混合范围”；三个标签共用法域选择，原列表连续展示。
- 全部法域分类保留，空项 0。当前筛选为精确范围：选中国内地不隐式包含 general；是否另采用“通用 + 该法域”属于后续产品选型，不是当前已批准语义。
- 分类依据显式声明或已审原件正文指纹；不按名称／语言猜。用户改稿、无法识别的旧内容保留未标注。不要为消除“未标注 1”擅自按同名恢复声明。
- 已核产品技能／工作流源 31 项：21 通用、7 中国内地特定、3 其他精确法域（DE／GB-EW／US-FED）。其中六个工作流均为通用方法；这不是用户实际已安装库的条数。
- 已核上游 13 问题集／96 独立问题，其英德成对原件共 218 条为通用文档提取／初筛；六份内地草稿共 63 列（买卖 10、借款担保 10、租赁 11、股权 10、劳动 10、数据 12）有内地法律依赖。**未完成法律时效与实质正确性验收。**
- 文本中文化、来源国、可选／已安装状态不能替代适用法域。通用不等于无须本案法域即可下法律结论。
- 精确来源、版本与正文指纹相同的已装原件才去重；新版、用户改稿及无法确认的版本保留。期限技能按实际生成规则识别，没有改安装行为。

主要接点：`packages/types/src/content-applicability.ts`，App `lexorder/library-applicability*.tsx`、`content-catalog.tsx`、原 workflow/skills/review 库，Server `content-applicability.ts`、`calendar/skills.ts`、`lexorder/skills-install.ts`。

### 审阅请求、结果与文稿

- `reviews/legal-context.ts` 在每轮启动只读一次本案：法院地、受理机关／仲裁规则、准据法、比较法、法律基准日、捕获时间与来源。空值保留待确认，读取错误不默默改成中国法。
- `reviews/service.ts` 固定该轮快照，`executor.ts` 给 LLM 用户输入与 JEV state，逐结果保存；局部重跑保留其他格旧快照。动态案件值不写固定 system。
- `report-data.ts`、`opencode-plugins/review-export.ts` 保留最近运行与各结果快照、逐格 contextIndex；旧无记录不补当前值。R4 的常用查询／详情投影仍缺。
- 默认 Word helper 已将原生 `legalContextText`、`executionContextText[]` 追加到原 `scope_description`，保留原有 scope prose；旧 packet 显示未记录，空结果与旧无快照结果分开。输入／输出明确 UTF-8，修正 Windows cp936 实测读取失败。
- 最终默认 DOCX 已用合成数据生成并检查正文、未填 token、原模板、版面设置与样式部件保留；**无 bundled LibreOffice，未完成排版视检和实际页数验收**。自定义律所模板不能据此宣称同样通过。

### 其他截图反馈

| 项目 | 当前状态 | 未完成的条件或边界 |
| --- | --- | --- |
| 官方法律 MCP | 五预设复用 Token／OAuth；北大法宝法规／案例、威科综合、元典法规／案例；四个所指库的网站登录入口从集成／首次上手／聊天选择撤下 | 真实授权、配额、全文及检索未验；beck-online 未验证官方 MCP，不造预设；已有凭据未删除。元典研究 MCP 与案件监测服务分开 |
| 官方图标、品牌与名称 | 钉钉／飞书／企微使用官方资源；侧栏／应用操作／favicon／Office 图标恢复原蓝花；名称为“本应用操作” | 保留自定义 logo 和 Lexorder／律迹品牌文字；不要再换成 L 或未获确认的新名称 |
| 项目模板 | 系统模板／字段中文与创建语言已接，保留自定义、明确默认、删除和已有项目 | 不按法域切换重写通用模板或旧案件；具体法律模板的实质适用需另审 |
| WPS | Office / WPS 设置展示 WPS 资源部署与监听状态，MS Office 未检测到仍可见 | 未在真实 WPS 内完成安装／连接／当前文档验收；资源存在不是宿主已安装 |
| SystemOne | 三语说明为结构化判定模型，说明是非／多选／评分及概率；EU／US 是服务区域 | 默认模型不等于已连接；不跟案件法域自动换服务区；真实订阅未验 |
| 首页合并 | `306bc808` 已将从这里开始／通用任务合为原 carousel，宽布局 3 张，窄布局 1 张，保留原点击行为 | 工具集定位若变化，要重新核对快捷卡、会话菜单、演练和返回路径；不能把本次定位建议记为已重做首页 |
| 五步演练与引擎 | 既有 A/B/C 记录保留；演练由首次上手／帮助主动打开，使用合成副本；引擎未保存偏好时 enabled=true，按案按需连接 | 不自动恢复用户明确停用，不假定已安装；工具入口收敛后的全部演练路径、真实模型／OCR 和安装包仍需对应验收 |

## 7. 本轮已运行的证据与限制

以下是各自范围内的结果，不能相加当成一次全量端到端通过：

| 检查 | 结果与范围 |
| --- | --- |
| 最新分类选择器／任务选择器 | 项目隔离 runner：`node scripts/ci/run-tests.mjs app tests/library-scope-filter.test.tsx tests/library-applicability.test.tsx`，8 pass／74 assertions。含所有法域及空项、任务执行 ID、跨标签、保留改稿与来源去重 |
| 最新原件声明／普通法域提醒 | `bun test src/content-applicability.test.ts src/lexorder/jurisdiction-context-reminder.test.ts`（Server 目录），7 pass／123 assertions |
| 审阅执行／保存／报告与导出 | 本会话相关 6 文件组 87 pass／691 assertions；覆盖每轮／逐结果、局部重跑、未知值、源范围区别。不是 R4 查询投影的通过证据 |
| 默认 Word helper | bundled Python 跑 `apps/server/scripts/test-report-from-reviews.py`，18/18；合成 DOCX 正文结构已查，视觉未验 |
| 类型与依赖 | App、Server typecheck exit 0；`node apps/desktop/scripts/check-server-deps.mjs` exit 0 |
| 正常构建与 Node | 原 desktop launcher 重建服务端；最新 `node --test apps/server/scripts/content-applicability-node.test.mjs` 1/1。真实 Node 加载完整服务端入口，0 外网／监听尝试，隔离配置无写入 |
| 手册 | `pnpm docs:generate`、`pnpm docs:check`，131 files，exit 0；本交接为技术文档，不属于用户手册生成物 |
| 开发版 | 已用原 `electron-dev.mjs --engine-mode production` 启动，Vite 5184 和本机 UI control `/health` 均可达；这是复用已准备引擎的前端／桌面开发模式，不是发行包验收 |

直接 `bun test` 合跑 DOM 文件曾发生共享 fixture 清理干扰；已使用项目 runner 的文件隔离重跑。恢复空法域后的一条旧“法国不应出现”断言已随最新要求修正。不要把旧失败组合记为通过。

另有先前扩测中的 Windows EPERM／CRLF、旧 Word navigator fixture／SQLite EBUSY／旧品牌断言／OpenSSL 环境失败，详见原验收条目；未为本轮扩改无关生产逻辑。

私有证据根目录：`C:\Users\zaenz\.codex\tmp\lexorder-feedback-20261208`。可查 `final-app-classification.log`、`final-server-classification.log`、`final-server-typecheck.log`、`dev-final.log` 及 `report-native-scope/structure-checks.json`。完整开发日志可能包含本机真实路径或案件标识，**不可整份复制进报告、仓库或外部系统**；只摘取脱敏的启动／错误结论。合成 DOCX 不作为本次交付附件。

曾出现 Bun／tsc 通过但 Electron Node 启动失败：types 源相对 `.js` 导入不能解析。已按既有 leaf 约定增加 Server 本地 bundle，并纳入真实 Node smoke。后续构建不可只跑 emitting tsc 覆盖这些 bundled leaves 后便声称 native 已验。

## 8. 建议下一位审查者的工作方式与完成条件

1. 先读取当前差异与上游固定版本，确认本文接点仍对应当前代码。将已证实事实、候选风险、设计选型、外部条件分开；本文件中的源行号会随后续编辑变化。
2. 依 R1 的已定归属验入口。工具卡直接进入独立办理页，任务启动器从全范围的干净库验证四项默认，用「尽职调查」验一次完整运行，再用已选装库回归时间线和核引。按 R2/R3 判断各次输入和产物的归属，保留原领域存储、权限和执行入口。
3. 单独复核 R4，确认标准结果读取／详情能看到该格实际法域及问题版本。这是当前已确认但未修的具体问题，不应被目录命名讨论掩盖。
4. 按 R5/R6 做内容与数据审查：通用方法、特定法源、案件实际适用、合同原文及关键词分别判断。审查类文稿应写真实范围、时间、资料版本、来源和待确认事实，不能用标签代替。
5. 验两轮不同输入及不同法域、旧结果复开、改稿与未保存状态、只读权限、无模型场景。目录的标准名称和带前缀的安装名、旧显示名分别核查中英文。最近一次目录 7/7 与直接工具 9/9 通过，标题测试另有 1 项失败，详见[合审验证记录](jurisdiction-switch-20261207.md#workflow-tools-joint-review)。
6. 完成方案审查后再按最新授权实施；未经新增授权不推送、打包、装宿主插件、真实投递。不要自动扩展 D。

只读起点命令：

```powershell
git status --short
git diff --stat
git show a2e869df:docs/user-guide/skills-workflows.md
git show a2e869df:docs/tabular-review.md
git show a2e869df:apps/server/src/skills.ts
rg -n 'CiteCheckToolInputSchema|project_file|expectedSha256' packages/types/src/lexorder-cite-check.ts apps/app/src/lexorder/case-tools-controller.tsx
rg -n 'createSessionView|sendSessionPrompt|recordTaskSession|saveTaskSessionAssociation' apps/app/src/react-app/domains/tasks/start-workflow.ts
rg -n 'legalContext|provenance|executionContexts|contextIndex' apps/server/src/reviews/result-query-pages.ts apps/server/src/reviews/legal-context.ts apps/server/src/opencode-plugins/review-export.ts apps/app/src/react-app/domains/reviews/review-grid.tsx
```

本次实际执行：主代理负责整合与本交接；`a1_catalogs` 核对上游工作流／Skills 与工具入口；`a1_content` 核对问题库／原生审阅／法域读取；`a1_preferences` 核对六面板能力／任务归属和默认 Word helper。三位均已停止扩取证；综合方案与未结项留给下一位审查者。

## 9. 按办案地区自动切参考目录

12 月 8 日补审。核对当前 `Lexorder-lw@306bc808` 加未提交工作树，另读本机 `Lexorder-Goose-Desktop@70bc32b2` 的法域加载器与档案原件。以下区分已运行的行为和待实施的设计。本轮覆盖与选区相关的本地目录、读写入口、桌面打包配置和引擎宿主边界。

**建议给每个有内容的办案地区提供当地语言的独立业务原件。** 以尽调为例，选择中国内地可直接打开中文指令、问题清单和中文报告模板。选择德国打开德语版。地区版直接出现在原有入口，无需用户再安装一份“通用版”。同一地区支持多种交付语言时，先用地区包内的默认版本，任务或律所已明确指定的语言、模板可单独选。译文、版式、当地法律依据分别登记来源和覆盖程度。

### 地区、法系与真实覆盖

当前设置和建案下拉包含 16 个法域。内容库额外支持奥地利、国际法、欧洲人权公约，共 19 个。英国总项与英格兰和威尔士、苏格兰、北爱尔兰分列。内容库的“通用／未标注”也服务于上游及律师自建条目，地区业务包无须占用这些分类。[案件契约](../../../packages/types/src/lexorder-legal-context.ts) · [内容分类](../../../packages/types/src/content-applicability.ts)

本地 Rust 原项目的 `lexorder/jurisdictions/_families/` 已有 `civil-law`、`common-law`、`mixed`、`supranational`，另有 12 个地区目录。其加载器按特定版本由父档案读到具体地区，启用执行另有校验。香港档案列繁中、英文，欧盟档案列英、德、法文。本仓 TypeScript 随包的 `lexorder/jurisdictions/` 目前只有内地。Rust 侧档案的存在仅说明有可复用的来源；当前桌面各功能的覆盖以下表为据。引擎宿主另行提供法域根与引擎资料库根。[内地原件](../../../apps/server/resources/lexorder/jurisdictions/cn-mainland/profile.toml) · [宿主读取](../../../apps/server/src/lexorder/engine/runtime.ts) · [地区代码映射](../../../apps/server/src/lexorder/jurisdiction-map.ts)

逐一用 19 个真实下拉标识调用 `readRegionalResourceCatalog`。下表为服务实际返回的目录条目数。检索来源可含需登录网站，条目数不代表已授权或有本地全文。内地法规数为索引记录，模板数为文书定义，各有配套 DOCX。

| 资料地区 | 检索来源（每个地区） | 法规 / 文书 / 版式 | 引注能力 |
| --- | ---: | --- | --- |
| 中国内地 | 117 | 75 / 61 / 2 | 可在收录原文范围内核对 |
| 德国、英格兰和威尔士 | 3 | 0 / 0 / 0 | 格式识别 |
| 英国总项、苏格兰、北爱尔兰 | 3 | 0 / 0 / 0 | 暂无 |
| 法国 | 2 | 0 / 0 / 0 | 格式识别 |
| 欧盟、日本、新加坡 | 0 | 0 / 0 / 0 | 格式识别 |
| 美国联邦、加州、纽约州、特拉华州 | 6 | 0 / 0 / 0 | 格式识别 |
| 美国总项 | 6 | 0 / 0 / 0 | 暂无 |
| 奥地利 | 2 | 0 / 0 / 0 | 暂无 |
| 中国香港、国际法、欧洲人权公约 | 0 | 0 / 0 / 0 | 暂无 |

### 目录与读写归属

| 对象 | 目前真实的读取或保存位置 | 选地区时应发生什么 |
| --- | --- | --- |
| 地区目录与法源 | `apps/server/resources/lexorder` 内有法域档案、法规、来源索引、机构／法院／案由及引注。目录服务先读取内地来源、法规、文书和引注，再过滤。法规查询另读用户配置的外部目录，法规索引校验目前只接受内地。 [目录聚合](../../../apps/server/src/lexorder/resource-catalog.ts) · [法规读取](../../../apps/server/src/lexorder/statute-library.ts) | 把新地区发布为可寻址、可校验的只读目录。解析到对应来源后再加载，保留律师明确配置的兼容来源。来源清单应能独立可用，德国目录不应依赖内地模板完整。 |
| 程序、期限、仲裁、核引 | 内地程序用自己的规则 JSON、工作日日历与档案，DE／GB-EW／US-FED 有各自可执行范围。内地核引缓存一份内地专用语法；其他已覆盖地区从引注格式表读取。[内地规则](../../../apps/server/src/lexorder/deadlines/service.ts) · [期限案件校验](../../../apps/server/src/lexorder/deadlines/matter-context.ts) · [核引](../../../apps/server/src/lexorder/cite-check/multi-jurisdiction.ts) · [本地语法缓存](../../../apps/server/src/lexorder/cite-check/extract.ts) | 按本案法院地、法院或仲裁机构、具体规则和版本选择计算器。实体法律问题用已确认的准据法，比较资料标明用途。各地区互相隔离缓存。可选语言和地区条目本身不授予计算或全文核查能力。 |
| 核心助手、命令、技能和工作流 | 截图中的 `core-opencode/{agents,commands,skills}` 按文件清单构建。尽调的说明、字段表、Word 模板各自列入清单。已有尽调目录在启动安装时会跳过。律迹选装目录 `lexorder/skills/` 单独扫描一级目录，当前有 11 个技能和 2 个工作流，每项需要与目录同名的技能声明。[核心构建清单](../../../scripts/gen-core-skills.mjs) · [默认流程安装](../../../apps/server/src/bundled-workflows.ts) · [选装与改稿保护](../../../apps/server/src/lexorder/skills-install.ts) | 给地区业务原件独立标识、语言、附件和版本。选区即可发现，律师显式安装的技能或工作流继续由本人管理。需要在旧安装验证新附件送达、个人改稿与删除记录保留。文档提取、PDF 编辑等基础执行代码继续由原实现提供。 |
| 审阅问题集、建案字段、帮助和研究 wiki | 6 套中文问题集原件与用户导入副本分别管理，当前随包格式固定内地及简中。建案字段有自己的默认模板、版本和律师配置。手册由 `docs/user-guide`、`docs/user-guide-zh` 构建，研究 wiki 有独立的英文／德文生成入口。[问题集定义](../../../packages/types/src/lexorder-review-pack.ts) · [原件与个人副本](../../../apps/server/src/lexorder/review-packs.ts) · [建案字段](../../../apps/server/src/project-templates.ts) · [帮助构建](../../../scripts/help-docs.mjs) · [研究 wiki](../../../apps/server/src/wiki/legal-research-template.ts) | 新建案件时选地区字段预设。审阅显示当地原件及实际版本。帮助跟随界面语言，律师建好的字段、知识页、分组和手改问题继续从原位置打开。 |
| 文书、报告、财务和示例 | 办案文书从 `templates/`、`doc-styles/` 读取。尽调从工作流附件读取独立 Word，生成脚本另写固定英文。大事记导出指定 `court-common.json`，中文发票另读 `invoice-templates/`。样例材料从发行档案复制到一个可写项目。[文书](../../../apps/server/src/lexorder/drafting/service.ts) · [尽调渲染](../../../apps/server/resources/core-opencode/skills/docx-edit/assets/report-from-reviews.py) · [大事记](../../../apps/server/src/lexorder/chronology/export.ts) · [发票](../../../apps/server/src/lexorder/billing/invoice-template.ts) · [样例](../../../apps/server/src/lexorder/trial-case.ts) | 依各自用途选本地化原件。核对报告的封面、标题、风险等级、页码和来源说明。收费单据用客户与律所实际选择的币种及开票模板。示例原件可按包提供，已复制的练习案归用户。 |
| 桌面、服务器、引擎及 MCP | 桌面打包复制律迹资源树，样例另有白名单。桌面客户端、Agent 和引擎有不同读取入口。引擎区分法域目录、Rust 资料库格式、工具目录及按工作区绑定的案卷。连接器使用已配置的提供商、凭据与操作授权。[桌面打包](../../../apps/desktop/electron-builder.lexorder.yml) · [引擎目录](../../../apps/server/src/lexorder/engine/host-config.ts) · [案件绑定](../../../apps/server/src/lexorder/engine/binding.ts) · [企业应用](../../../apps/server/src/lexorder/notify/apps/store.ts) | 服务端按本次请求解析目录，桌面和 Agent 使用同一结果。引擎通过已有代码映射选择档案。地区可以推荐商业来源；网站登录、外部检索、同步、外发和服务区域由既有集成授权决定。 |
| 项目存储、同步、模型与产物 | 项目内容与私有支持目录分别按 project/workspace 身份定位，实例 SQLite、任务附件、案件引擎库均各有归属。OCR 准备按原件摘要、引擎和材料语言缓存。任务包、证据快照与本案产物有各自的重开路径。律所自托管的数据服务另管同步存储。[项目路径](../../../apps/server/src/project-storage-paths.ts) · [任务存储](../../../apps/server/src/task-store.ts) · [任务冻结](../../../apps/server/src/task-run-workflow.ts) · [材料识别](../../../apps/server/src/document-preparation/service.ts) · [案件同步](../../../apps/server/src/lexorder/sync.ts) · [律所数据服务](../../data-service.md) | 只读索引可按档案及版本缓存。结果继续存入原案。历史运行按当时采用的技能、模板、法源版本和实际保存的文件重开。模型、OCR 语言、Office/WPS 和同步目的地沿用用户配置，切换参考目录不会移动这些数据。 |
| 首页、项目工具、任务与设置 | 资料目录已有“有案读案，无案读个人偏好”，查询键包含服务器、凭据、案件和地区。办案卡片、部分分组与附加功能仍有写死的中文标签。侧栏、工具、任务已有各自的返回关系。[资料范围](../../../apps/app/src/lexorder/resource-catalog-client.ts) · [卡片组](../../../apps/app/src/lexorder/case-tool-cards.tsx) · [办案工具](../../../apps/app/src/lexorder/case-tools-page.tsx) · [任务选择器](../../../apps/app/src/react-app/domains/tasks/start-workflow-dialog.tsx) | 沿用原有上游页面。首页操作、项目独立工具页和任务运行都将同一案件范围带给服务端。界面文本走界面语言，地区决定可用原件，缺资源时就地说明。 |

### 优先修复的实际断点

1. **目录与真实办案入口返回了相反的结果。** 临时新建合成项目，用 `writeLegalContext` 保存德国法院地，分别调用地区目录和项目“选文书模板”的实际服务。结果为 `forum=DE, catalogTemplates=0, pickerTemplates=61, hasCivilComplaint=true`。项目模板清单在读取案件前已从内地模板目录生成，摘要模式直接返回。Agent 也调用同一文书路由。先让目录、选择、按 ID 加载以及最终渲染使用同一个已解析的地区和模板版本。[路由](../../../apps/server/src/routes/lexorder.ts#L477) · [项目文书服务](../../../apps/server/src/lexorder/drafting/service.ts#L140)
2. **地区工作流同名会折叠。** 客户端按 `name` 去重，任务选择值也是 `name`。桌面从本机全局库和律所库列举，服务端执行时从目标项目可见库和律所库按名选择。提供多个地区版时，建议共用同一业务标题，每个已发布版本有独立身份，服务端校验并冻结所选原件。地区、交付语言与实际模板一同登记。把每个地区整套法规塞进技能附件会让每次运行复制整套目录，现有单包限制为 32,000,000 字节和 10,000 文件。[列表去重](../../../apps/app/src/lexorder/content-library.ts) · [运行解析](../../../apps/server/src/server.ts#L4220) · [包大小与快照](../../../apps/server/src/skill-package.ts)
3. **仅翻译技能说明，交付件仍会带英文。** 尽调目前附一份英文 Word，报告生成器另写 `Draft`、页码和来源说明。为地区版提供当地语言的指令、审阅问题、字段表和可渲染的原始模板，将生成器写入的显示文字一并处理。客户指定模板按现有字段及重复表契约映射；外语原文证据仍保留原句。[尽调原件](../../../apps/server/resources/core-opencode/skills/workflow-assistant-due-diligence/SKILL.md) · [Word 固定字段](../../../apps/server/resources/core-opencode/skills/docx-edit/assets/report-from-reviews.py#L125)

**实施与验收。** 先用内地和德国打通同一项“起草／出报告”。对已有参考文件先由地区清单引用其真实位置，逐步替换绕过目录的读路径。清单逐项标注资料、模板、语言和可执行规则的实际可用版本。并开两案，中途切个人默认，分别从首页卡片、项目办案工具和任务启动；核对所见原件、实际执行的模板、输出语言、重开文件和返回位置。另验未设法院地、德国法院地加内地准据法、地区缺件、安装升级、用户改稿和远程连接。引擎版本无法执行时保留读取历史的路径。

**本轮证据。** 服务端 8 个相关测试文件共 58 项通过，覆盖真实资源目录、法域提醒、适用声明、个人偏好、引注档案、引擎案件绑定、任务产物及历史证据。前端按项目 runner 运行 `tests/library-scope-filter.test.tsx tests/task-return-routing.test.tsx tests/library-applicability.test.tsx`，11 项通过。直接用 Bun 同进程合跑上述 DOM 文件曾有 2 个文件在 DOMPurify 初始化报错，按项目 runner 隔离重跑后通过。另有上面的 19 项目录枚举和德国案模板分歧复现。尚未验收新版安装包、真实桌面逐路径操作、Rust 引擎执行或多地区成品 Word。本节只更新审查记录，未改应用行为。

## 10. 法域 Provider 的架构定位

用户补充希望由一个 Provider 为整个项目提供法域路径、参数和信息，集中处理切换。以下保留架构依据和实施接点。用户随后授权多轮审查后实施，已在当前工作树接入下文列出的业务入口。

### 已确认的现有架构

- `apps/app` 是 React 客户端，`apps/desktop` 是 Electron 宿主。桌面由 `runtime.mjs` 调用 `startEmbeddedServer`，与独立服务沿用同一服务器入口。项目约定要求客户端消费服务器 API。[桌面启动](../../../apps/desktop/electron/runtime.mjs#L1457) · [嵌入入口](../../../apps/server/src/embedded.ts) · [约定](../../../AGENTS.md)
- `apps/server` 负责 API、工作区访问、业务执行与持久化。`routes/lexorder.ts` 的项目路由包装器取得权限范围及 workspace 后调用领域服务。Agent 工具也通过带工作区身份的 HTTP 请求调用这些服务。表格 worker、任务与后台操作另有自己的服务端执行入口。[项目路由包装](../../../apps/server/src/routes/lexorder.ts#L333) · [Agent 请求](../../../apps/server/src/opencode-plugins/lexorder-tools.ts#L51) · [审阅快照](../../../apps/server/src/reviews/legal-context.ts#L8)
- 法域的真实记录已经拆成个人／组织默认和案件记录。案件保存法院地、准据法、比较用途和法律基准日，初始化与显式修改各有入口。Provider 应读取这些归属数据。[个人设置](../../../apps/server/src/lexorder/personal-preferences.ts) · [新案初始化](../../../apps/server/src/lexorder/org-defaults.ts) · [案件存储](../../../apps/server/src/lexorder/legal-context-store.ts)
- 现有 `ContentLibraryApplicabilityProvider` 管理筛选状态和计数；`useResourceCatalog` 组织前端查询；`readRegionalResourceCatalog` 投影来源和模板清单。文书服务、法规查询、期限、引擎与任务快照仍有各自的读路径。因此现有 Provider 和目录查询仅覆盖部分链路。[列表 Provider](../../../apps/app/src/lexorder/library-applicability-context.tsx#L10) · [目录客户端](../../../apps/app/src/lexorder/resource-catalog-client.ts#L18) · [目录服务](../../../apps/server/src/lexorder/resource-catalog.ts#L14)

### 建议的统一入口

在服务器业务层提供 `JurisdictionProvider`，由既有 API、任务、审阅和后台业务入口调用。服务器实例可以复用只读档案注册表；每次办理解析出独立的案件／操作快照。前端复用查询 hooks，按需提供 React Context 以共享服务器返回的状态。

```text
首页卡片／项目工具／任务界面／Agent
                    ↓
      既有服务器 API 与工作区权限校验
                    ↓
          JurisdictionProvider
     案件记录 + 本次用途 + 地区资源清单
                    ↓
     文书／核引／期限／审阅／工作流服务
                    ↓
     本次使用的资源、结果及可重开的版本

审阅 worker／任务运行／后台业务入口
                    └──→ 同一 Provider
```

Provider 统一提供以下信息，具体操作所需的原文和附件按需加载。

| 信息 | 提供方式 |
| --- | --- |
| 办理范围 | 当前服务器与 workspace、本案法院地／机构、准据法、比较用途、法律基准日及记录版本。无案的资料浏览才解析个人／组织／发行默认。单次参考地区另带查询范围，案件记录保持自己的归属。 |
| 地区原件 | 按具体业务提供地区、法系父档案、技能或工作流原件、审阅题库、模板、版式、法源和资料包的稳定标识与版本。已发布地区版使用自己的完整当地语言原件。 |
| 读取位置 | 服务器内部解析已校验资源路径，校验资源类型、目录边界及版本。客户端消费标识、标题、版本和读取 API。交给执行工具的路径须属于该执行环境，远程服务器资源按现有附件机制读取或落成该次运行的工作副本。 |
| 执行参数和能力 | 选择程序规则、日历和核引档案时保留各自用途，具体计算器继续验证输入及支持范围。报告语言先用明确交付要求，再用地区包内默认。返回缺少哪类资源及该能力实际达到的程度。 |
| 本次依据 | 为生成、计算、审阅和工作流提供当次采用的上下文与资源版本。运行可保存实际引用的模板、指令与证据，产物按该次记录重开。 |

跨境案由同一 Provider 同时解析多个用途。例如德国法院地用于程序资源，内地准据法用于实体问题，客户要求中文时选择可用的中文交付模板。原文转录的语言、材料时间和已选模型继续由对应输入和用户配置决定。

### 依赖方向和实施接点

1. 资源注册表和底层读取放在领域服务下方。现有目录服务会导入 `drafting/service.ts`；让文书服务反过来导入目录服务将形成循环。应把原始资源枚举／加载提取到资源层，Provider 和目录投影共同消费它，再由领域服务消费已解析资源。
2. 业务入口一次解析上下文，向下显式传递。实际读取模板、选择计算器和生成结果均消费同一个资源标识及版本。列表选择后上下文或资源变化时重新校验，避免列表显示德国、生成却取内地。继续使用领域服务已有的案件锁和写入检查。
3. 实例缓存以档案、资源类型、语言和版本为键；用户与案件视图继续带服务器、凭据作用域及 workspace。并开两案时，各自持有办理快照。任务启动保存所选版本，默认地区后续变化只影响采用该默认的新操作。
4. 前端显示、原生工具、Agent、审阅 worker 与任务启动逐个接入一次，以后新增地区集中登记原件和必要的规则实现。技能／模板的自建与显式选装继续使用既有生命周期。Provider 可为地区原件提供路径与信息，操作授权由已有路由和服务校验。
5. 法域变化通过已有的偏好／案件更新和查询失效机制通知界面。动态上下文进入普通提醒或当次业务输入，遵循固定系统提示词的缓存约定。[普通提醒机制](../../../apps/server/src/opencode-plugins/native-app-state-reminders.ts) · [规则](../../../AGENTS.md)

### 纳入 A、B、C 的顺序

A 先补服务端解析与资源清单，集中接通“地区目录 → 项目文书列表 → 按 ID 读取 → 最终生成”，用第 9 节德国案分歧作首个回归。再将核引、期限、审阅及任务原件接入，沿用各自已有的规则和结果契约。B 首次设置读写同一默认；C 三个入口消费同一解析结果，继续按原来路返回。D 另按原计划评估。

### 实施与审查记录

由主代理实现服务器 Provider、资源清单、项目资源 API、法条查询、Agent 接点、审阅及任务快照和打包接点。`dropdown_families` 实现文书底层加载、桌面与 WPS 选择版本、案件推荐查询。`scope_skill_resources` 实现两套核引入口和分文件引注加载。`dd_lang` 独立审查后修复日历时区与期限规则选择。均在原工作树按文件分工，沿用既有业务实现。

第一轮核对依赖方向，确认目录与生成分歧、无关内地资源加载、程序／实体／比较用途及历史回执优先顺序。第二轮沿真实调用发现并修复 Agent 新项目路由未获准、旧全局路径仍可绕过案件、标准桌面资源遗漏、独立样式目录漏列。第三轮补查跨境案件独立引注文件、只在错误文件出现的规则、时区和期限档案一致性、已生成文稿重开及原件更新后的选择版本。

当前注册表引用已发行的实际资源，资源能力按领域实现判断。外区现有引注格式、来源入口与 Rust 引擎档案各有自己的覆盖；本轮没有新增外区法规原文或当地语言尽调模板。现有工作流的完整附件仍按运行冻结，另外保存启动时的案件与目录快照。律师自建、选装内容及明确选择的模型、连接和文件目录继续沿用已有生命周期。

验证命令、最终结果及安装版范围更新在[本机验收账本](../acceptance/ACCEPTANCE-20261207.md)。第 9 节的原始分歧保留为修复前证据。
