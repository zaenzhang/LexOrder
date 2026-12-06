# LW-P10B 引擎接入的 TS 侧：案件绑定、每案配置、状态显示、对照脚本（长任务）
背景：Rust 引擎在老仓库 zaenzhang/LexOrder（分支 lexorder/electron-main，可执行 lexorder，子命令 lexorder mcp，stdio）。计划：引擎做成插件包（命令 ./bin/win-x64/lexorder.exe，用上游项目级导入），每个用到引擎的案件起一条 stdio 连接；引擎不能在非空目录建案，所以引擎案卷放在应用数据目录 lexorder-engine/cases/<workspaceId>/。Windows 构建和干净机样机不在本任务。上游插件导入看 apps/server/src/plugin-import-format.ts、plugin-imports.ts（命令相对路径、PLUGIN_ROOT 环境变量）、plugin-import-checks.ts。
## 你的范围
1. apps/server/src/lexorder/engine/binding.ts：workspaceId → {engineCaseId, engineCaseDir, createdAt, profileVersion}，存案件目录 .legalwork/lexorder/engine-binding.json；第一次用到有状态工具时建立，重试得到同一个；重开时用引擎 case.info 核对编号；案件目录搬到别的电脑后引擎案卷不在本机时返回「引擎案卷不在本机」状态，可重建。删除或重装插件包不动绑定和材料。
2. apps/server/src/lexorder/engine/host-config.ts：为每个案件生成放在案件目录之外的引擎配置（案卷目录、引擎案件编号、资料库目录、可写目录），连接参数带 --config；不用进程当前目录代替任何路径。连接配置处要注册的 1–2 行写进 INTEGRATION-P10B.md。
3. apps/server/src/lexorder/engine/status.ts + apps/app/src/lexorder/engine-status.tsx：分开显示 已安装 / 待配置 / 已连接 / 实际查询成功，加引擎版本和 sha256（只显示不校验）；设置里一个开关默认开；包不在时显示「未安装」，其他功能照常。并入阶段 5 包状态页（apps/app/src/lexorder/packs-section.tsx）的那几行写进 INTEGRATION。
4. scripts/lexorder/engine-compare.mjs + docs/lexorder/engine-compare.md：用 apps/server/resources/lexorder/samples/cn-set/（另一个对话 LW-P10S 正在建，按它的 expected.json 读，读不到就跳过该类）让 TS 和 Rust 各算一遍期限、条号规范化、引文抽取，出分歧表。只写不运行。
5. docs/lexorder/engine-prototype.md：干净 Windows x64 样机的验收清单（装包、两个案件各自连上不串案、重开、删包后其他功能照常、记时间和内存），留空表格给张填。
## 共同约定（本批并行对话都适用）
1. 环境：你在 ChatGPT 聊天模式，用你自己的云端环境 + GitHub 插件操作私有仓库 zaenzhang/Lexorder-lw（分支 main）。先把仓库拉下来，用相对路径读写；不要引用任何 D: 盘路径。这是律迹国内版，基于 eigenweltlabs/legalwork（Electron + Vite React 前端 apps/app + Node 服务 apps/server + 共享类型 packages/types）。老仓库 zaenzhang/LexOrder（下文 LexOrder-ref）是参考代码，能读就读，纯函数可以直接搬（许可证不用管）；读不到就按计划自己实现，并在交付里写明。
2. 先读：docs/lexorder/registration-points.md、docs/lexorder/integration/INTEGRATION-P2/P4/P5/P5C/P6.md、apps/server/src/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts，学已有写法，复用已有接口（期限 deadlines/service.ts 的 calculateCnDeadline、cn-periods.ts、lexorder-dates.ts、calc/cn-amount.ts 的 toChineseUppercaseAmount、案件信息 matter/store.ts、法域 legal-context-store.ts），别重定义。
3. 长任务：把「你的范围」每一项都做完再交付，不要做一小段就停下来问。不确定处自己按计划原则选合理做法，写进「我替你做的决定」。做完自己通读复查两轮（类型自洽、导入路径真实存在、严格模式能过）。
4. 只新增文件（除非「你的范围」明确允许改某个已有文件）。需要改已有文件的地方（routes/lexorder.ts 路由、opencode-plugins/lexorder-tools.ts 工具注册、project-home.tsx 等入口、设置页、i18n apps/app/src/i18n/*、main.mjs、registration-points.md），不要改，而是写进 docs/lexorder/integration/INTEGRATION-<编号>.md：逐个文件给出完整代码块和插入位置。之后由下一轮集成对话统一接入（本轮的集成对话 LW-INT2 正在改这些共享文件，你千万不要动它们）。fork 代码放 apps/server/src/lexorder/、apps/server/resources/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts、docs/user-guide-zh/。
5. 不跑测试（单个测试也不跑）。只能跑 typecheck 检查自己的新文件。
6. 法律数据一律标 "status": "draft"，每条带依据（法规全称+条号）和官方来源链接；可联网核对；不确定写进 notes，不要编。
7. 界面文字中文；沿用 apps/app/src/components/ui/ 组件和 --lw-* 样式变量，不自创样式。不加审批、确认弹窗、白名单之类的门槛；数据外发只显示、不拦。
8. 不建分支、不开 PR。提交直接进 main：先 git pull --rebase origin main（其它对话也在往 main 提交，文件不重叠），再 git push origin main。不能 git push 就用 GitHub 插件把文件直接提交到 main。实在推不上，立刻在回复里说清卡在哪一步。
9. 交付回复：第一行「【Codex 完成】<编号> <提交 sha>」；然后文件清单（每个一句话）、核对过的来源、我替你做的决定、尚存疑点、集成者要做的事摘要。
