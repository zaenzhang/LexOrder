# LW-REVIEW-B4 第四批只读审查（长任务）
只读，不改代码，只新增报告。对象：
- LW-FIX-B2（f7bbe9e、6b5e8b8）：B2-01～05、07 是否真的修好，有无引入新问题；
- LW-CONTENT-B（baaacfb）：新模板与期限规则的结构是否和现有加载代码兼容；
- LW-UIREVIEW2（886cb4f、3584920、1e71c4d、4a5e4e8）：界面修复是否改动了业务逻辑；
- LW-DOCS2（396eb88）：手册描述是否与实际界面入口一致（对照 apps/app/src/lexorder/ 与项目首页、设置页注册）；帮助技能是否能被加载；
- LW-INT3 已提交的接入（4521220、e7524fe、1705d38 及之后的 Wire LW-* 提交）：接线是否和 INTEGRATION 文档一致、有无漏三语 i18n。
交付 docs/lexorder/review/CODE-REVIEW-B4.md（P0/P1/P2，文件:行、证据、建议代码），回复第一行「【Codex 完成】LW-REVIEW-B4 <sha>」。
## 共同约定（本批并行对话都适用）
1. 环境：你在 ChatGPT 聊天模式，用你自己的云端环境 + GitHub 插件操作私有仓库 zaenzhang/Lexorder-lw（分支 main）。先把仓库拉下来，用相对路径读写；不要引用任何 D: 盘路径。这是律迹国内版，基于 eigenweltlabs/legalwork（Electron + Vite React 前端 apps/app + Node 服务 apps/server + 共享类型 packages/types）。老仓库 zaenzhang/LexOrder（下文 LexOrder-ref）是参考代码，能读就读，纯函数可以直接搬（许可证不用管）；读不到就按计划自己实现，并在交付里写明。
2. 先读：docs/lexorder/registration-points.md、docs/lexorder/integration/INTEGRATION-P2/P4/P5/P5C/P6.md、apps/server/src/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts，学已有写法，复用已有接口（期限 deadlines/service.ts 的 calculateCnDeadline、cn-periods.ts、lexorder-dates.ts、calc/cn-amount.ts 的 toChineseUppercaseAmount、案件信息 matter/store.ts、法域 legal-context-store.ts），别重定义。
3. 长任务：把「你的范围」每一项都做完再交付，不要做一小段就停下来问。不确定处自己按计划原则选合理做法，写进「我替你做的决定」。做完自己通读复查两轮（类型自洽、导入路径真实存在、严格模式能过）。
4. 只新增文件（除非「你的范围」明确允许改某个已有文件）。需要改已有文件的地方（routes/lexorder.ts 路由、opencode-plugins/lexorder-tools.ts 工具注册、project-home.tsx 等入口、设置页、i18n apps/app/src/i18n/*、main.mjs、registration-points.md），不要改，而是写进 docs/lexorder/integration/INTEGRATION-<编号>.md：逐个文件给出完整代码块和插入位置。之后由下一轮集成对话统一接入（本轮的集成对话 LW-INT3 正在改这些共享文件，你千万不要动它们）。fork 代码放 apps/server/src/lexorder/、apps/server/resources/lexorder/、apps/app/src/lexorder/、packages/types/src/lexorder-*.ts、docs/user-guide-zh/。
5. 不跑测试（单个测试也不跑）。只能跑 typecheck 检查自己的新文件。
6. 法律数据一律标 "status": "draft"，每条带依据（法规全称+条号）和官方来源链接；可联网核对；不确定写进 notes，不要编。
7. 界面文字中文；沿用 apps/app/src/components/ui/ 组件和 --lw-* 样式变量，不自创样式。不加审批、确认弹窗、白名单之类的门槛；数据外发只显示、不拦。
8. 不建分支、不开 PR。提交直接进 main：先 git pull --rebase origin main（其它对话也在往 main 提交，文件不重叠），再 git push origin main。不能 git push 就用 GitHub 插件把文件直接提交到 main。实在推不上，立刻在回复里说清卡在哪一步。
9. 交付回复：第一行「【Codex 完成】<编号> <提交 sha>」；然后文件清单（每个一句话）、核对过的来源、我替你做的决定、尚存疑点、集成者要做的事摘要。
