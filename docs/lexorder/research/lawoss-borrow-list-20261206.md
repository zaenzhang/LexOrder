# lawoss 可借鉴清单（对照 Lexorder-lw 阶段计划）

日期：2026-12-06。只读调研，没有改任何代码。
对象：github.com/Omni-Legal-Products/lawoss（dev 分支 777eb661，2026-12-05）和它的插件仓库 github.com/Omni-Legal-Products/lawoss-marketplace（c0e38584）。对照的是 eigenweltlabs/legalwork（dev 6169cb99）和我们的计划 `/mnt/project-files/research/lexorder-lw-phase-plan-20261205.md`。

## 0. 结论先说

lawoss 和我们走的是同一条路：在 legalwork 上面做一个国家的本地化（他们是斯洛伐克和捷克）。他们已经做了约 3 个月、2,900 多个提交，有几样东西可以直接照抄做法：

1. **法律数据源做成插件包，放在单独的仓库里**，用的是标准的 Claude Code 插件格式，靠 legalwork 自带的插件安装器装进去。这一条最值得学，几乎不用改上游代码。
2. **改上游文件时在当行写标记、并在一个台账里记下来**，再配两个 CI 守卫脚本（防止上游的联网、品牌回流）。
3. **上游的功能不删，统一用一个开关文件隐藏。**
4. **AI 生成文件加隐藏标识**：只在新生成的 docx 和 md 文件的元数据里加，正文不变。我们可以照着做中国版。
5. **案件文件夹里放 markdown 格式的案件卡和案件记忆**，律师和助手都能读写。

他们也有教训：自称要“少改上游”，实际改了 217 个上游文件，PATCHES.md 长到 2,827 行；合并上游很痛苦（一次合并有 85 个冲突文件），现在落后上游 14 个版本（他们停在 v0.3.9，11-06 发布，11-09 合入；上游已到 v0.3.23，12-02）。2,900 个提交里没有一个以 PR 的形式回馈上游。这一点我们要避免。

## 1. 合并上游的做法

**他们怎么做**
- 只合并上游的**发布标签**（如 `v0.3.9`），不追开发分支。每次合并开一个 `sync/upstream-vX.Y.Z` 分支，合并后写一份记录 `docs/upstream-sync-vX.Y.Z.md`（已有 5 份），写清上游新增了什么、在我们这边是接入、隐藏还是不要。
- 版本号：`v<上游版本>-lawoss.<n>`。
- 把代码分三个区（`AGENTS.md` 第 55–62 行）：绿区是自己的目录（`lawoss/`、`apps/app/src/lawoss/`、`apps/server/src/lawoss/`，共约 1,350 个文件），随便改；黄区是上游文件，改一处就必须在同一个 PR 里往 `PATCHES.md` 记一笔；红区（OpenCode 版本、上游扩展核心）要先写决策记录才能改。
- 上游文件里每一处改动都在行尾写 `// 🟡 LAWOSS: 原因`，现在全仓库有 710 处，分布在 217 个上游文件里。
- 两个守卫脚本在 CI 里跑：`lawoss/scripts/check-no-eigenwelt.mjs`（发现新的 Eigenwelt 地址、PostHog、遥测就报错）和 `lawoss/scripts/check-branding.mjs`（应用名、发布地址只能从 `lawoss/branding.mjs` 取，上游新冒出的 “LegalWork” 字样会被拦下）。
- 合并清单 `docs/upstream-sync-checklist.md`：逐项检查遥测、账号、模型目录、OCR 模型是否偷偷下载、品牌、更新源。
- 应用的包标识、`legalwork://` 协议和数据目录**故意保持和上游一样**，理由是少冲突、老用户数据不用迁移。

**和我们的关系**
- 对应计划 §1.3（注册点台账 `docs/lexorder/registration-points.md`）和 §1.4（每周合并上游）、阶段 0A、0B。
- 我们已经有“注册点台账”的想法，和 PATCHES.md 是一回事。可以加上的有三样：
  - 行尾标记：上游文件里每个注册行写 `// 🟠 LEXORDER: 阶段号 原因`。合并时搜一下就知道哪些行该留，比只看台账可靠。
  - 守卫脚本：照抄 check-no-eigenwelt 的思路，写一个 `check-lexorder-guards.mjs`：检查遥测、订阅入口、上游更新地址有没有回来，应用名有没有被上游改回去。合并后先跑一遍，再看界面。
  - 每次合并写一页记录：上游这次新增了什么，我们是接入、隐藏还是不要。
- 合并节奏：计划写的是“每周合并上游 dev”。lawoss 只合并发布标签，结果越落越远，因为每次合并的跨度太大。上游现在大约每 2–3 天发一个标签。**建议每周合并一次最新的发布标签**（不合并 dev 的中间提交）：跨度小，冲突少，合并的东西也是上游自己验过的。
- 数据目录：我们 0A 决定改包标识和数据目录，是因为张的电脑上同时装着原版 legalwork（D:\lw），不改就会混用数据。这和 lawoss 的情况不同，保持我们的决定。lawoss 的经验只说明一点：这类身份改动集中在一个文件里，上游文件里只留一行 import。我们 0A 的计划本来就是这么写的。
- 防止台账膨胀：lawoss 定的目标是黄区不超过 10 行，最后写了 177 节。原因是功能做着做着就直接改进上游的页面里去了。我们应该把“注册点数量”当成每个阶段验收时要看的一项。

## 2. 法律数据库连接器做成插件包

**他们怎么做**
- 单独开一个仓库 `lawoss-marketplace`，放了 24 个插件：斯洛伐克法规库 Slov-Lex、裁判文书（judikaty）、商事登记（ORSR）、法人登记、财报登记、合同登记、破产登记、不动产登记、法律计算器、捷克法规库 e-Sbírka、捷克判例、欧盟 EUR-Lex 等。
- 每个插件都是**标准的 Claude Code / Codex 插件目录**：`.claude-plugin/plugin.json`、`.codex-plugin/plugin.json`、`.mcp.json`、`skills/<名字>/SKILL.md`（告诉助手什么时候用、怎么按顺序调用）、`runtime/dist/index.js`（已经打好包的本地 MCP，只通过 stdio 通信，不开端口）、`runtime/provenance.json`（来源仓库的提交号和每个文件的哈希）。同一个包在 Claude Code、Codex 和 LAWOSS 应用里都能用。
- 目录文件 `lawoss-catalog.json` 列出所有插件和“套餐”，比如“SK 基础包”= 法规 + 商事登记 + 判例 + 计算器 + 财报 + 法人登记。新手引导时按律所所在法域默认勾上对应套餐；安装要律师点一下，不会自动安装。
- 应用里有一份目录快照 `apps/app/src/lawoss/domains/marketplace/marketplace-snapshot.json`，每个插件都固定到某个提交号。安装用的是 **legalwork 自带的插件安装器**（`apps/server/src/cloud-plugins.ts` 里的 `installCloudPlugin`），他们只加了一个“装到全局、所有客户都能用”的选项。每周查一次插件有没有新版本，可以关掉，只提示，不自动装。
- 文档：`docs/marketplace.md`，以及合并清单第 2 节的 Marketplace 部分。

**怎么挂进 legalwork**：几乎不用挂。插件格式和安装器都是上游现成的，fork 只加了目录页面和全局安装这一个选项。

**合不合我们的小钩子路线**：非常合适。

**对应我们的计划**：阶段 1（法条查引）、阶段 5（检索来源、法规扩充、核对引文）、阶段 2（期限计算器可以做成计算器插件）、阶段 10（Rust 引擎作为外挂）。

**建议**
- **我们的插件核心是 Rust 引擎，不只是技能说明**（张 12-06 追问后补充）。lawoss 的插件大多也不只是技能：24 个里有 16 个自带本地 MCP 服务（15 个 Node、1 个 Python）。插件里的 `.mcp.json` 可以启动任意可执行文件，所以 Rust 引擎可以直接作为插件的 MCP 服务运行。我们的插件 = Rust 引擎可执行文件（真正做计算和核对）+ SKILL.md（告诉助手什么时候调用）+ 来源记录（编译用的提交号和文件哈希）。和 lawoss 的区别只在分发方式：Rust 要按平台各编一份（Windows x64 等），插件里同时放几个平台的文件，或者安装时按平台下载对应的那一份。这就是阶段 10 的“引擎打包”，等于换成插件的形式来交付。
- 新开一个插件仓库（比如 `zaenzhang/lexorder-packs`，建不建由张决定），第一批插件：
  - `cn-statutes`：法规原文和核对，由 Rust 引擎提供 MCP 工具（取原文、核对引文），法规库和引擎一起发。
  - `cn-cite-check`：阶段 5 的核引，同样由 Rust 引擎实现（对应阶段 10）。
  - `cn-research-sources`：只有技能、不跑服务的包，内容是国家法律法规数据库、人民法院案例库、裁判文书网、企业信用信息公示系统的检索方法和引注格式（阶段 5 第 5–7 项）。
  - `cn-calculators`：诉讼费、利息、期限（阶段 2），也由 Rust 引擎计算。
  - 套餐“中国内地基础包”，新手引导时默认勾上。
- 这样做，阶段 1 和阶段 5 计划里的 `lexorder-tools.ts` 插件、技能安装器、`resources/lexorder/statutes/` 打包，大部分可以改成插件仓库里的新文件，上游的注册点会更少。法规库更新也不用重新出安装包。
- 一个注意点（v0.2.9 合并记录里写的）：上游会把配置里带 `${...}` 的 MCP 自动禁用，所以 `${CLAUDE_PLUGIN_ROOT}` 要在规整配置之前替换掉。我们照抄时要注意。

## 3. 用户手册的结构

**他们怎么做**
- 手册在 `lawoss/user-guide/`，分 `sk/` 和 `cs/` 两个目录，文件名一一对应（`zaciatok.md` 入门、`dnes-a-lehoty.md` 今日与期限、`klienti-a-pripady.md` 客户与案件、`integracie.md` 集成、`ai-a-modely.md` 模型、`nastavenia.md` 设置、`riesenie-problemov.md` 故障排查等 12 页）。
- `lawoss/user-guide/screens.mjs` 把**每个路由和每个设置标签页对应到一页手册**；隐藏的上游页面写 `null`。生成脚本 `scripts/help-docs.mjs` 会读应用的路由表，**上游新增的页面在这里没有对应项时，生成直接报错**，这样手册不会漏页。
- 手册被打包成内置帮助技能（`legalwork-help`），助手回答“怎么用”时读的就是它。上游原来的英文手册留在原处，不打包。
- 在上游文件里的改动只有 `scripts/help-docs.mjs` 里几行带 🟡 的。

**对应我们的计划**：阶段 1 第 12 项、阶段 11 第 6 项（`docs/user-guide-zh/`，帮助技能能检索中文手册）。

**建议**：照这个做。手册放 `lexorder/user-guide/zh/`（或沿用计划里的 `docs/user-guide-zh/`），加一个 `screens.mjs` 做页面对应，把“上游新页面没有手册就报错”加进合并后的检查。帮助技能改成读中文手册，就是阶段 11 的“帮助技能能检索中文手册”，可以提前到阶段 1 先把架子搭好。

## 4. 案件文件夹结构和案件记忆（OKF）

**他们怎么做**
- 每个客户、每个案件都是磁盘上的文件夹，里面放 markdown 卡片：
  - 客户：`client.md`（老名字 `klient.md`）、`MEMORY.md`、`AGENTS.md`、`CLAUDE.md`
  - 案件：`matter.md`（`spis.md`），YAML 头里记客户、对方、IČO（相当于统一社会信用代码）、案号、法院、法域、案件类型、语言、承办律师；另有 `_STATUS.md`（从记忆自动生成的概况）、`VSTUPY.md`（待处理的收件）、`PRACOVNY-PROFIL.md`（文件夹和文件命名规则）、`memory/`（一条记录一个文件）
- 默认的工作子文件夹：`00_待分类 / 01_材料 / 02_检索 / 03_草稿 / 04_成品 / 05_往来`，按语言出不同的名字（`lawoss/okf/src/profile.ts`）。
- 记忆分三层（`lawoss/okf-pamat/README.md`）：L1 律所规则和教训，只有人能写；L2 案件事实（决定、主体、问题、主张、证据、任务），助手可以写；L3 法律依据，只有人能写。主张和证据双向关联，校验器会检查两边是否一致。
- 写入时先出一个“计划”，律师确认后才写；有锁、有快照、有日志，写坏了能退回。
- 怎么挂进 legalwork：一个 OpenCode 插件（`lawoss/okf-handoff/plugin.mjs`）在对话开始时把案件记忆读进来；服务端加了几条 `/workspace/:id/lawoss/memory/*` 路由；界面在 `apps/app/src/lawoss/lite/`。上游文件里的改动是：`server.ts` 加路由，`agent-access.ts` 加 1 行，`legalwork-runtime-config.ts` 加 3 处。

**对应我们的计划**：阶段 1（案件信息存在 `.legalwork/lexorder/matter-facts.json`）、阶段 3（证据目录、大事记）、阶段 11（律所同步）。

**建议**
- 学结构：案件信息除了存 JSON，**再生成一份给人看的 `案件.md` 卡片**（YAML 头 + 正文），律师可以直接在文件夹里看和改。这对我们原来的“文件夹即案件”的习惯是加分的。默认子文件夹可以做中文版：`00_待分类 / 01_证据材料 / 02_检索 / 03_草稿 / 04_提交件 / 05_往来与送达`。
- 学“主张—证据双向关联 + 校验”：直接对应阶段 3 的证据目录（证据名称、证明目的、对应的主张），可以作为证据目录的数据底子。
- 学“律所层的记忆只有人能写，助手只能提议”。
- **不要照搬**他们那一整套写入协议（锁、快照、日志、恢复），太重了。我们按阶段 1 原来的“原子写入 + 保留 history”就够了。

## 5. 今日页（截止日期视图）

**他们怎么做**
- 打开应用默认进“今日”（`apps/app/src/lawoss/lite/landing.tsx`、`lehoty-dashboard.tsx`、`agenda-model.ts`、`agenda-views.tsx`）。页面上有：本周摘要（“最近一个期限……”/“本周没有着急的事”）、紧急期限（已过期或 7 天内）、未完成任务、待归档文件数、未来 14 天的期限、案件里的日期、“你的案件”列表、按天或按月看的日程，能按“期限 / 工作 / 待确认”筛选。
- 区分得很清楚：**登记的期限**、**案件任务里的日期**、**助手建议但还没确认的期限**，三样分开显示。没确认的不计入期限。
- 期限登记表只读，不帮你算日期；算期限的功能放在实验开关后面（`LAWOSS_DEADLINE_WORKFLOW=1`），规则标着“仅限合成数据”，要律师审核过才能正式用。确认后的期限导出成本地 ICS 文件。
- 怎么挂进 legalwork：在 `app-root.tsx` 里加 2 个 import 和 1 条路由（`/` → LawossLanding），左侧菜单在 `shell-config.tsx` 里加注册。数据全部来自案件文件夹里的记忆，不用上游的日历存储。

**对应我们的计划**：阶段 2（中国期限，写进日历）、阶段 6（案件动态和每日检查）。我们之前做的 Gallery 映射是“今日 → 首页”。

**建议**
- 页面结构可以照抄：紧急、14 天、待确认、我的案件、日程。上游文件只加 1 条路由和 1 个菜单注册。
- “建议的期限和确认过的期限分开显示”这一点要学，和我们阶段 6 的“粘贴法院短信 → 建议日程和期限”正好接上：短信解析出来的先进“待确认”，律师点确认后才算正式期限。
- 和他们不同的地方：我们阶段 2 是要真算期限（上诉期、答辩期、节假日顺延），而且张已经要求去掉各种审批门槛，所以**不学**他们“规则要律师审核过才能用”的那道门槛。

## 6. AI 生成内容标识（欧盟 AI 法案第 50 条第 2 款）

**他们怎么做**（`docs/lawoss-ai-oznacovanie-obsahu.md`，代码在 `apps/server/src/lawoss/ai-content-marking.ts`、`docx-writer.ts`、`file-create.ts`）
- 只给**助手新建的文件**加标识，正文不变，律师看不到：
  - `.docx`：在 `docProps/custom.xml` 里加自定义属性 `AIGenerated=true`、`AIGenerator=LAWOSS`、`DigitalSourceType=…trainedAlgorithmicMedia`（IPTC 词表，和 C2PA 通用）、`AILegalBasis`。
  - `.md`：文件最后一行加一个 HTML 注释 `<!-- lawoss:ai-generated … -->`。
  - `.txt`：不加（没地方放）。
- 标识内容是固定的（不带时间和模型名），这样“写入前审批卡片上的文件哈希”和实际写入的文件能对上。
- 不加标识的情况：聊天回复、修改已有文档、模板。

**和我们的关系**：中国有对应的规定，是《人工智能生成合成内容标识办法》（2025-09-01 起施行）和强制性国标 GB 45438-2025。办法要求服务提供者在生成文件的**元数据里加隐式标识**，内容包括生成合成属性、服务提供者名称或编码、内容编号等；某些场景还要加显式标识。我们计划里还没有这一项。

**建议**
- 加一个小任务，放在阶段 4（文书模板与排版）里做最顺：所有生成文书的地方都要经过同一个写入点。照 lawoss 的做法，在新生成的 docx 元数据里写隐式标识，字段名和取值**按 GB 45438-2025 的元数据格式**来写（具体字段写代码时对照标准原文核实）。md 文件也用尾部注释。正文里不加显式标识，除非张另有要求。
- 上游改动：只要 docx 写入的地方加一个钩子；最好能做成通用的“写入后处理”钩子，然后作为小 PR 提给上游（欧盟用户也需要这个）。

## 7. 内测安装包

**他们怎么做**（`docs/lawoss-build-pre-testerov.md`，工作流 `.github/workflows/alpha-macos-aarch64.yml`、`alpha-windows-x64.yml`、`refresh-alpha-feeds.yml`）
- GitHub Actions 打三种安装包：macOS Apple 芯片、Windows x64、Windows ARM64。Mac 只做了临时签名、没公证；Windows 没签名。版本号形如 `0.2.1-alpha.33.gaa38d1d`（带源码提交号）。
- 测试说明是写给律师看的，不是写给开发看的：说明这是内测版，只能用合成数据；怎么下载、Gatekeeper / SmartScreen 拦了怎么办；跟上一版比**多了什么**（用律师的话写）；配一套**合成的律所数据**（`SYNTHETIC_DATA.md`），让测试者照着几步做。技术核验放在最后。
- 应用里有“报告问题或建议”的窗口：自动附带诊断信息，先把客户名、路径、邮箱、密钥都去掉，发送前给用户预览。
- 还有一份“给测试者的 AI 助手看的步骤”（`docs/tester-agent.md`）。

**对应我们的计划**：阶段 0B（第一个 Lexorder 安装包、接通自己的更新源）、阶段 11（统一测试）。

**建议**
- 学说明的写法：“这一版多了什么”+ 合成案件 + 3 步试用。我们已经有合成的演示案件（D:\Projects\Lexorder-demo-cases\），可以直接用。
- 学 alpha 版本号带提交号、Actions 自动出包。这件事属于 0B，不用另开阶段。
- 应用内报错窗口（自动脱敏诊断）可以放到阶段 11，或者以后再做，不急。
- 签名和公证先不做（他们也没做）。

## 8. 另外两条值得一提

- **上游功能不删，统一隐藏**：`apps/app/src/lawoss/feature-flags.ts`（249 行）一个文件管着隐藏哪些设置页、哪些菜单、哪些商业入口、哪些上游连接器默认不显示；上游文件里只写 `isXxxHidden()` 一个调用。我们 Lexorder-lw 之前为了去掉订阅**删了 49 个文件**，计划 0B 已经打算改回“开关，默认关”。lawoss 证明这种做法在合并上游时更省事，0B 照这个做就行。
- **模型目录打包进应用，不在线拉取**（`lawoss/models-catalog/api.json`，用 `OPENCODE_MODELS_PATH` 指过去）；OCR 模型要用户手动打开才下载。可以和阶段 1B 的国内模型预设、模型镜像一起考虑：国内预设也可以放进打包的目录里，不依赖海外的目录服务。

## 9. 不建议学的

- 写入协议、审批卡、锁、恢复的复杂程度（PATCHES.md 里大量篇幅在讲这些），对我们来说过重。
- 期限规则要律师审核才能用的那道门槛（和张“去掉所有门槛”的要求冲突）。
- 他们庞大的 CI 矩阵和各种重试（我们现在的规矩是开发中不跑测试）。
- 一个单独的、有访问限制的“协调仓库”放规格和决策（我们用项目文件夹和记忆就够了）。

## 10. 改动建议汇总（按阶段）

| 阶段 | 建议加的或改的 | 来自 lawoss 的哪里 |
|---|---|---|
| §1.3 / §1.4 | 上游注册行加 `🟠 LEXORDER` 行尾标记；注册点台账照 PATCHES.md 的格式（文件 / 改了什么 / 合并时保留什么）；每周合并最新的上游发布标签，不合并 dev；每次合并写一页记录 | AGENTS.md、PATCHES.md、docs/upstream-sync-*.md |
| 0A / 0B | 守卫脚本 `check-lexorder-guards.mjs`（遥测、订阅、上游更新地址、品牌）；订阅和遥测改成在一个 `feature-flags.ts` 里统一隐藏；alpha 安装包的版本号带提交号，配面向律师的说明 | check-no-eigenwelt.mjs、check-branding.mjs、feature-flags.ts、lawoss-build-pre-testerov.md |
| 1 / 5 / 10 | 法规、核引、检索来源、计算器做成独立仓库里的标准插件包，配“中国内地基础包”套餐，用上游安装器装；Rust 引擎当核引插件的 MCP | lawoss-marketplace、marketplace-snapshot.json、cloud-plugins.ts |
| 1 / 3 | 案件信息同时生成 `案件.md` 卡片；中文的默认子文件夹；主张—证据双向关联作为证据目录的底子 | lawoss/okf、okf-pamat |
| 1 / 11 | 中文手册 + `screens.mjs` 页面对应 + 上游新页面没有手册就报错；帮助技能读中文手册 | lawoss/user-guide、scripts/help-docs.mjs |
| 2 / 6 | 今日页：紧急、14 天、待确认、我的案件、日程；建议的期限和确认的期限分开 | lite/landing.tsx、lehoty-dashboard.tsx、dnes-a-lehoty.md |
| 4（新增一项） | 生成的 docx / md 按 GB 45438-2025 在元数据里加隐式标识；做成通用写入后钩子，可以提给上游 | ai-content-marking.ts、lawoss-ai-oznacovanie-obsahu.md |

## 来源

- lawoss 仓库：https://github.com/Omni-Legal-Products/lawoss （README.md、AGENTS.md、PATCHES.md、docs/upstream-sync-checklist.md、docs/upstream-sync-v0.2.9.md、docs/marketplace.md、docs/lawoss-ai-oznacovanie-obsahu.md、docs/lawoss-build-pre-testerov.md、lawoss/okf/README.md、lawoss/okf-pamat/README.md、lawoss/user-guide/、apps/app/src/lawoss/）
- lawoss-marketplace：https://github.com/Omni-Legal-Products/lawoss-marketplace
- 《人工智能生成合成内容标识办法》：https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm
- GB 45438-2025 英文介绍：https://www.sidley.com/en/-/media/resource-pages/ai-monitor/20250314-china-standard-gb-454382025-labeling-method-for-content-generated-by-ai.pdf
