# LW-ACCEPT-LOCAL · 本机修复与用户测试准备

日期：2026-12-07。核对起点：main@350eca217afef56e83397216c64ed0afcede7992。

## 总结论

本轮处理 7 组已确认的非 Rust 实现或启动问题；集中回归 **158 项 Bun 定向测试、31 项 Node 桌面运行时测试通过**，三端类型检查及服务端开发构建通过。开发版实际打开并创建了虚构案件。**完整业务验收尚待用户，不能据此把整个大计划标为 100% 完成。**

初次只读验收被依赖及准备模式阻断后，用户授权先修问题、启动开发版供本人测试，并要求改动提交 main；Rust 暂缓。没有分支/worktree、全量测试、应用打包或 Rust 构建，未使用真实案件或连接真实邮箱/OA/企业平台。Codex 主代理负责集成、权限接线、动态与桌面操作；GPT 子代理完成期限、证据、法规与 Markdown 模块，主代理复核后集中回归。

## 修复核对表

| 问题 | 修复及证据 | 状态 |
| --- | --- | --- |
| 开发版启动 | pnpm 11.4.0 冻结安装的 xlsx integrity 错误仍按原规则保留锁文件；本机以 corepack pnpm@11.3.0 --pm-on-fail=warn install --frozen-lockfile 恢复锁定依赖。Bun 1.4.4 通过 recipe 的归档和编译器摘要核验；既有生产 OpenCode 通过原完整准备检查。electron-dev.mjs 接受显式 --engine-mode production，仍校验产物，窗口及数据继续使用开发模式。 | 实际启动 |
| 期限 | 劳动仲裁答辩从次日起累计十个工作日，计补班，缺任一扫描年份的日历时提示人工核算，不写伪精确候选。补民事二审答辩、三年普通时效、二十年最长保护期间，规则共 59 条。旧登记不自动改写。见原 VERIFY-DL 及 deadlines/service.ts、cn-periods.ts。 | 60 项定向测试通过 |
| 合订隔页与后台 | 隔页默认关；启用后计入连续页码，separatorPage 单独保存，Word/Excel 范围和书签指向正文。POST evidence/export 建立有界 worker 任务，GET 同路径及 /:jobId 读进度；助手和面板消费同一状态。线程内处理，原子发布，历史输出保留。 | 12 项定向测试及编译后 Node 冒烟通过 |
| AI 输出标识 | AI 起草证据名称/证明目的以 generatedByAi 记录；Word 目录在摘要前标识并回读。机械目录、源证据及合订 PDF 不新增标识；XLSX 沿计划明确延后。lexorder_markdown_draft → document-markdown → drafting/markdown.ts 接通备忘录，保留 YAML、换行和稳定编号；改输入/手改文件不覆盖；标识失败仍交付并提示。 | Word 字节检查及 Markdown 5 项测试通过 |
| 法规内容 | 增补 13 部司法解释、21 个版本、500 条；当前 75 版本、8,305 条。包含公司法解释一至五/时间效力、民法典缺编解释、劳动争议解释二及历史版；原条号、部分废止、施行区间和 draft 保留。详见 ../review/STATUTES-ADDED.md。 | 38 项定向测试、75 版可读性及新增版本末条/日期边界核查通过 |
| 法域变更动态 | 从原 legal-context.history 只读投影近 30 天变更，进入案件动态/今日；读取失败只给该来源提示，保留其他动态。通知增加法域变更标签，匿名聚合策略保留，避免 undefined。 | 通知及假连接测试共 24 项通过 |
| Windows 选择目录 | 实际点击 Add folder 复现隔离 home/Desktop 缺失。runtime.ensureDevModePaths 在 Windows 上创建该隔离子目录，不回落真实用户目录。当前进程按同一规则补建后，原生选择器成功选择合成材料并建案。 | 31 项 Node 测试及原生操作通过 |

## 大计划逐阶段核对

计划首页“未开始”为旧编写快照。下表区分实现和本轮尚未执行的业务验收，不将代码入口视为运行通过。

| 阶段 | 当前实现/本轮证据 | 尚待 |
| --- | --- | --- |
| 0A | 独立配置、隔离 profile、Lexorder - Dev 窗口实际启动 | 旧四目录不变等完整安装/重启矩阵 |
| 0B | 订阅/遥测默认关闭，发行配置及准备链已有 | 自家更新发布与安装版更新；本轮不发布 |
| 1 | 法域/案件/查引接点已有；虚构案件创建后保留原合成记录 | 助手查引和完整持久化走查 |
| 1B | 八家预设、镜像和离线导入已有代码 | 部分预设元数据、模型对话/下载实测 |
| 2 | 工作日和缺失规则已补，2025—2027 日历及候选通路保留 | UI 登记/改期/法域复核；原法律适用疑点见 VERIFY-DL |
| 3 | 隔页、后台、共用映射和 AI Word 标识已接，7 页合成输出已核 | 面板排序、编辑、生成和下载操作 |
| 4 | 61 对模板、两套版式、DOCX/Markdown 标识已接 | Word/WPS/PDF 逐模板实际渲染 |
| 5 | 审阅包、来源及核引已接，法规补至 75 版本 | 实际审阅、工作屏点选、包导入和原文适用性 |
| 6 | 短信、送达、台账、今日入口已有，补法域动态/通知 | 短信改期和台账导入导出的 UI 流程 |
| 7A | 去向、国内转写和保管库接点存在 | 普通话转写与重启密钥；未连真实服务 |
| 7B | 脱敏、40 页样张及对比脚本存在 | OCR 仍 not-run，扫描 PDF 脱敏和准确率表 |
| 8 | 收费、发票、对账和财务台账有入口 | 合成账单/收款和导出的 UI 核对 |
| 9A | 邮件、微信、群摘要和 WPS 打开接点存在 | 真实服务不连；飞书/钉钉任意 ICS URL 直订仍未核实 |
| 9B | 企业应用、OA 通用适配、WPS 静态宿主已接 | 指定 OA/平台联调与 WPS 宿主操作 |
| 10 | 核引工作屏及 TS 宿主存在 | 按用户指令暂缓 Rust 样机和 TS/Rust 对照 |
| 11 | 中文手册、多法域、仲裁、同步和品牌入口已接 | 第二机同步、获准后的全量测试、安装版复验；本轮不打包 |

## 实际走查与测试场景

1. Vite 启动于 http://127.0.0.1:5184；先构建 Actaport/邮件 MCP、准备原有 Node/OpenCode 及 Electron 原生依赖，以 LEGALWORK_ELECTRON_SKIP_SHARED_PREPARE=1、LEGALWORK_WORD_ADDIN=0、--engine-mode production 启动。生产 OpenCode 是基础运行时，与暂缓的律迹 Rust 插件不同。
2. 真实桌面窗口标题为 Lexorder - Dev。通过普通 Add folder 和 Create 按钮建立“澄川设备买卖纠纷（合成验收）”；材料目录 D:\Projects\Lexorder-demo-cases\LW-ACCEPT-LOCAL-20261207\澄川设备买卖纠纷（合成验收），全部案件、法院、案号和人物为虚构。
3. 编译后的 Node worker 实际生成 7 页 PDF：正文范围 2–3、5、7，隔页 1、4、6；核对实际页数、映射、Word AI 属性和 Markdown 文件头/摘要/重复请求。普通建案保留上述记录；从登记后的工作区重新读取，确认案件事实、三条清单和 7 页映射仍在。
4. 首案创建后 OpenCode 会话接口返回 200。首案前研究工作区预取会话短暂返回 opencode_unavailable，是当前引导时序，不把该时刻当成引擎已就绪。
5. 最后停在首次引导第 6 步“Decide what needs your approval.”。权限/沙箱选项由用户自行确认；模型供应商尚未配置。后续完整业务走查与截图由用户测试推进。本次不提交含真实系统目录列表的原生对话框截图。

## 检查结果

| 命令/范围 | 实际结果 |
| --- | --- |
| bun test：deadlines 目录，以及 cite-check/statutes 两文件、engine/binding.tests-b、notify/digest、evidence/export-budget、drafting/markdown、wiki/agent-access 定向文件 | 集中一次运行，158 pass / 0 fail，784 assertions，10 files |
| 在 apps/desktop 运行 node --test electron/runtime.test.mjs | 31 pass / 0 fail；合成 profile，不启动 Rust |
| pnpm --filter @legalwork/app typecheck | exit 0 |
| pnpm --filter legalwork-server build | exit 0，包含服务端语义检查及当前原生插件/共享 schema 构建 |
| pnpm --filter @legalwork/desktop typecheck:electron | exit 0 |
| node apps/desktop/scripts/check-server-deps.mjs | 通过 |
| pnpm docs:generate / pnpm docs:check | 通过，128 files |
| 编译后 Node worker/Markdown/注册案件记录检查 | 通过；材料与状态目录分开后，原合成记录仍可读 |
| git diff --check | 通过 |

## 用户接手

完成当前权限页的个人选择后，进入左侧虚构案件的 Home。先测试证据目录的“每份证据前插入隔页”、保存/后台生成/进度/下载，再看期限、文书和核引。三份合成 PDF、Word/Excel/PDF 输出与合成 Markdown 备忘已备好。中文界面可在 Settings 中选择。Word/WPS 排版、OCR 评测、真实服务配置和第二机同步仍各自验收，Rust 暂缓。

## ABC 本机实施追加验收（2026-12-07）

本条追加记录 A→B→C，不改写上文旧轮次的已验和待验结论。A1/A2/A3 分别为 `e3e5819d`、`5d7fd73f`、`15878fc0`；B 为 `0b3395f5`。按本机共享执行单实施，规划方原评审正文与开工已有修改按块保留。D 留下一轮，未推送、打包或改 Rust。

主代理以 `node scripts/lexorder/accept-practice.mjs --out <新的绝对临时目录> --serve` 执行隔离验收；先运行 `pnpm --filter legalwork-server build`。测试进程的默认路径全部限制在该新目录，fetch 只允许 loopback。合成引擎只提供会话归属，不执行模型。实际 HTTP 建案保留德国个人偏好，再由编译后的 Node worker 输出八页合订本及同批 Word/Excel 目录，实际保存起诉稿、以原路径及完整哈希核引、补送达日期并复核后登记，五项状态都读到对应真实结果。

首轮证据：导出 ID `20261207T194338457Z-4ea17b83-25e2-4cc4-a531-6fd595478e6e`，PDF 971214 字节，SHA256 `fe3c76e208f442d12acff446d8cec7fda30009268e211018a163911039e247ce`。PDF 子代理使用随运行时 Poppler 150 dpi 逐页视检 8/8 页，连续页码 1–8，目录页段 1–2/3–5/6/7/8、五个书签及正文顺序一致，没有可见重叠、缺字或裁剪。同批目录由主代理用实际 `ArtifactDocxEditor` 打开，一页完整；源判决和回证各一页也已渲染视检。所有图片只在本机私有临时目录，未纳入仓库或共享媒体。

| 冒烟项 | 现象与证据 | 处理状态 |
| --- | --- | --- |
| C-DOCX-01 | 实际要素式起诉稿在原生编辑器中为两页，长签名段在页底显示不完整，日期独占第二页。原签名/日期段缺 `keepLines` / `keepNext`；原生分页已有对应支持。 | 已修复两套文书版式：签名段防拆、相邻签名/日期连续，链在普通段落、空段、表格或单元格边界终止。字体字号/行距/完整措辞未变。正式构建后在全新隔离案件再跑五步，原生编辑器逐页复核 2/2 页：完整签名和日期同在第二页，无截断或日期孤页；旧产物保留。15 项真实模板/边界与相关文书回归（70 断言）通过。 |

第二轮由主代理用真实卡片/原 EvidencePanel 操作：把第五项现场示意移至第二，保存、Escape 回原卡焦点，再重开、导出、打开 Word、返回原工具、打开 PDF、再次返回及 Escape。实际批次 `20261207T200205029Z-776984fb-6b6c-4fa7-b643-be38349e72e4` 的目录页段为 1–2/3/4–6/7/8，原生编辑器一页完整。子代理重新渲染并视检这个新 PDF 的 8/8 页，书签目标 1/3/4/7/8，未见缺字、重叠或裁剪；PDF 为 971219 字节，SHA256 `51856607f895f95690cbc4bb604a98fdcc1e3cbe2956608b77edbbc54a24b3c2`。脚本和子代理分别读取第 2 修订与实际文件，核对五份源文件和上次 Word/PDF/Excel、原草稿 SHA256 全部保留，五项状态仍有对应真实结果。普通核引原面板也从实际练习结果重开了指定历史报告，显示对应案件、会话、原路径和完整输入哈希。此开发组件组合使用真实服务端与原生文件组件，独立于已安装桌面包；开发构建有既存 `stream` 浏览器外置提示，未发生该流程业务错误。

| 命令/范围 | 最终结果 |
| --- | --- |
| `node scripts/ci/run-tests.mjs server src/lexorder/trial-practice.test.ts src/lexorder/trial-case.test.ts src/lexorder/cite-check` | 113 pass / 581 assertions，10 files |
| `node scripts/ci/run-tests.mjs server src/lexorder/drafting/closing-pagination.test.ts src/lexorder/drafting/amount-output-budget.test.ts src/lexorder/drafting/markdown.test.ts` | 15 pass / 70 assertions，3 files；服务端两组共 128 pass / 651 assertions |
| `node scripts/ci/run-tests.mjs app tests/cite-check-input.test.tsx tests/word-cite-check-snapshot.test.ts tests/wps-document-adapter.tests-b.test.ts tests/trial-practice.test.tsx tests/lexorder-onboarding.test.tsx tests/lexorder-onboarding-links.test.ts tests/app-link.test.ts tests/onboarding-transitions.test.tsx tests/onboarding-permissions-policy.test.ts` | 65 pass / 393 assertions，9 files |
| `node scripts/ci/run-tests.mjs app tests/case-tools.test.tsx tests/task-reference.test.ts tests/task-draft-cache.test.ts tests/task-format.test.ts tests/calendar-format.test.ts` | 工具子代理执行，47 pass / 160 assertions，5 files；App 两组共 112 pass / 553 assertions |
| `pnpm --filter @legalwork/app typecheck`、`pnpm --filter legalwork-server typecheck`、`pnpm --filter @legalwork/app typecheck:wps-addin` | exit 0；版式修复后正式服务端 build 内的 tsc 也通过 |
| `pnpm --filter legalwork-server build`、`node apps/desktop/scripts/check-server-deps.mjs` | exit 0；编译后的 Node 路径实际出件成功 |
| `pnpm docs:generate`、`pnpm docs:check`、`git diff --check` | 131 files / exit 0；按最终源文档集中生成、校验 |

提交前按索引再做 App 语义检查，使用索引中的九个保留源码覆盖工作区差异，诊断 0；确认本轮提交自身仍可编译。共享手册中短信和工具新入口由 C 接管重写，邻接的既有“今日”撤除等修改仍留未暂存；评审文档只暂存本机实施状态块。

不把 API fixture 的短用时换算成安装版十分钟验收。验收进程与渲染图仅保存在本机私有临时目录；仓库只保存可复现脚本、合成原件及文本记录。

真实模型/OCR、Word/WPS 宿主排版和连接、外部账号与投递、实包干净机器首启及升级仍未执行；原系统权限页仍由用户明确选择。原生任务与多次会话的恢复按独立合成组件证据验收，未声称实际模型工作流已运行。
