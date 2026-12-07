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
